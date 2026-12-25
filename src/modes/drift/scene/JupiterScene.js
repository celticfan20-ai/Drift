import * as THREE from 'three'
import { startTilt, stopTilt, tiltInto } from '../../../lib/tilt.js'
import { createRenderer } from '../../../lib/gl/index.js'
import { vertexShader, fragmentShader } from './jupiterShader.js'
import { cloudVertex, cloudFragment, shadowFragment } from './cloudShader.js'
import { IceParticles } from './particles.js'
import { STATIONS, SUN_DEG_PER_SEC, SUN_START_DEG } from '../jupiter.js'
import { sunAtSite } from '../../../lib/astro/site.js'
import { now as astroNow } from '../../../lib/astro/clock.js'
import { startLoop, pixelCap, isSaver, isLow, getFpsCap, sceneFps, getPowerMode, moving } from '../../../lib/perf/power.js'
import { Flick, follow } from '../../../lib/motionFeel.js'
import { probe } from '../../../lib/perf/probe.js'
import { makeNoiseTextures, makeBlueNoise } from './noiseTex.js'

const DEG = Math.PI / 180
const LAYER_ALTS = [42, 22, 12, 4.2, 2, -20, -50]
const STORM = { yaw: 38 * DEG, dist: 150, alt: -50 }

// Quality tiers for the volumetric cloud pass: buffer scale (of the drawing buffer),
// primary ray steps and steps toward the Sun. The adaptive system walks along these.
const TIERS = [
  { scale: 0.75, steps: 40, light: 5 },
  { scale: 0.62, steps: 32, light: 4 },
  { scale: 0.52, steps: 24, light: 3 },
  { scale: 0.44, steps: 18, light: 3 },
]
const WATER_IN = -23 // camera below this: the water-cloud volume replaces the upper field
const WATER_OUT = -19

// Owns the WebGL canvas, camera look, descent, sun clock and lightning.
// React only reads state from it (getState) and calls its methods.
export class JupiterScene {
  constructor(canvas, { onFlash, debug = {} } = {}) {
    this.canvas = canvas
    this.onFlash = onFlash
    this.renderer = createRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.pixelRatio = pixelCap(this._prBase())
    this.renderer.setPixelRatio(this.pixelRatio)

    this.noise = makeNoiseTextures(this.renderer) // baked 3D cloud noise: generated once on the GPU
    this.uniforms = {
      uBlue: { value: (this.blue = makeBlueNoise(THREE)) },
      uShapeTex: { value: this.noise.shape },
      uDetailTex: { value: this.noise.detail },
      uWeatherTex: { value: this.noise.weather },
      uRes: { value: new THREE.Vector2(1, 1) },
      uTime: { value: 0 },
      uYaw: { value: 0 },
      uPitch: { value: 0 },
      uFov: { value: 70 * DEG },
      uCamAlt: { value: STATIONS[0].alt },
      uSunDir: { value: new THREE.Vector3(1, 0.1, 0.15).normalize() },
      uFlash: { value: 0 },
      uFlashPos: { value: new THREE.Vector2(100, 80) },
      uInCloud: { value: 0 },
      uGrain: { value: 0.012 },
      // cloud pass
      uWater: { value: 0 },
      uCRes: { value: new THREE.Vector2(1, 1) },
      uFrame: { value: 0 },
      uSteps: { value: TIERS[1].steps },
      uLightSteps: { value: TIERS[1].light },
      uReset: { value: 1 },
      uPYaw: { value: 0 },
      uPPitch: { value: 0 },
      uPAlt: { value: STATIONS[0].alt },
      uPTime: { value: 0 },
      uHistC: { value: null },
      uHistD: { value: null },
      // main pass reads the cloud target
      uCloudTex: { value: null },
      uCloudDepth: { value: null },
      uCloudRes: { value: new THREE.Vector2(1, 1) },
      uShadowTex: { value: null },
    }
    const mat = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: this.uniforms, depthTest: false })
    this.scene = new THREE.Scene()
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat))
    const cmat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: cloudVertex,
      fragmentShader: cloudFragment,
      uniforms: this.uniforms,
      depthTest: false,
    })
    this.cloudScene = new THREE.Scene()
    this.cloudScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), cmat))
    const smat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: cloudVertex,
      fragmentShader: shadowFragment,
      uniforms: this.uniforms,
      depthTest: false,
    })
    this.shadowScene = new THREE.Scene()
    this.shadowScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), smat))
    this.shadowRT = new THREE.WebGLRenderTarget(192, 192, {
      type: THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    })
    this.uniforms.uShadowTex.value = this.shadowRT.texture
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this.tier = debug.tier ?? (isSaver() || isLow() ? 2 : 1)
    this._touched = performance.now() // last time the user did anything (drives the idle cloud rate)
    this._cloudFrame = 0
    this.water = false
    this.rt = [null, null]
    this.rtIdx = 0
    this.perf = debug.perf ? this._makePerfOverlay() : null
    this.flashHold = !!debug.flashHold

    // life in the air: ice crystals streaming past, gust buffeting, and a storm cell that has a life
    this.particles = new IceParticles()
    this.buffet = 0
    this.audioSeen = -1e9
    this.nextGust = 6 + Math.random() * 6
    this.stormYaw = STORM.yaw

    // look state
    this.dragYaw = (debug.yawDeg ?? 0) * DEG
    this.dragPitch = -10 * DEG
    this.tiltYaw = 0
    this.tiltPitch = 0
    this.yaw = 0
    this.pitch = this.dragPitch
    this.tiltOn = false

    // descent
    this.stationIndex = debug.station ?? 0
    this.alt = STATIONS[this.stationIndex].alt
    this.uniforms.uCamAlt.value = this.alt
    this.descentFrom = this.alt
    this.descentTo = this.alt
    this.descentT = 1

    // clock
    // The sun is REAL: its angle over a fixed spot at the Great Red Spot's latitude
    // (see SITES.jupiter) comes from Jupiter's IAU rotation, re-synced every 30 s and
    // advanced smoothly in between. ?sun=<deg> still overrides it for testing.
    this.fixedSun = debug.sunDeg !== undefined
    this.sunDeg = debug.sunDeg ?? this._realSunDeg()
    this._syncAt = performance.now()
    this.time = debug.time ?? 0
    this.noFlash = !!debug.noFlash
    this.nextStorm = this.noFlash ? 1e9 : 3 + Math.random() * 4
    this.flashQueue = []

    // perf
    this.frameTimes = []

    this._bindInput()
    this._resize = this._resize.bind(this)
    window.addEventListener('resize', this._resize)
    window.visualViewport?.addEventListener('resize', this._resize)
    this._resize()
    this._last = performance.now()
    this._loop = this._loop.bind(this)
    // one frame loop for everything: capped rate, stopped while hidden / locked, clean resume
    this._stopLoop = startLoop(this._loop, { gl: this.renderer.getContext(), onResume: () => { this._last = performance.now(); this.uniforms.uReset.value = 1 } })
  }

  dispose() {
    this._stopLoop?.()
    window.removeEventListener('resize', this._resize)
    window.visualViewport?.removeEventListener('resize', this._resize)
    this._unbindInput()
    this.rt.forEach((t) => t?.dispose())
    this.shadowRT.dispose()
    this.noise.dispose(); this.blue.dispose()
    this.particles.dispose()
    this.perf?.el.remove()
    this.renderer.dispose()
    this.renderer.forceContextLoss() // free the GPU context now (iOS keeps a few at most)
  }

  // Convert the engine's sun position into this scene's sunDeg: the sun's angle in
  // the east-west vertical plane (0 = west horizon, 90 = overhead, 180 = east horizon).
  // Jupiter's axial tilt is only 3°, so the Sun runs nearly straight across and one
  // arc angle is enough. It stays continuous through local noon.
  _realSunDeg() {
    const s = sunAtSite('jupiter', astroNow())
    const alt = s.alt * DEG
    const west = -Math.cos(alt) * Math.sin(s.az * DEG)
    return Math.atan2(Math.sin(alt), west) / DEG
  }

  _resize() {
    // The canvas is sized by CSS (fixed, inset 0, large-viewport height) so it always reaches under the iOS
    // toolbars and safe areas; read the real size back from layout rather than trusting innerHeight.
    const vv = window.visualViewport
    const w = Math.round(this.canvas.clientWidth || window.innerWidth)
    const h = Math.round(Math.max(this.canvas.clientHeight || 0, window.innerHeight, vv ? vv.height : 0))
    this.renderer.setSize(w, h, false)
    const size = new THREE.Vector2()
    this.renderer.getDrawingBufferSize(size)
    this.uniforms.uRes.value.copy(size)
    this._makeTargets(size)
    // wider view on tall phones
    this.uniforms.uFov.value = (w < h ? 62 : 70) * DEG
  }

  // ---- cloud target ---------------------------------------------------------
  _makeTargets(size) {
    const sc = TIERS[this.tier].scale
    const w = Math.max(16, Math.round(size.x * sc))
    const h = Math.max(16, Math.round(size.y * sc))
    if (this.rt[0] && this.rt[0].width === w && this.rt[0].height === h) return
    this.rt.forEach((t) => t?.dispose())
    this.rt = [0, 1].map(() => {
      const t = new THREE.WebGLRenderTarget(w, h, {
        count: 2,
        type: THREE.HalfFloatType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
      })
      t.textures.forEach((x) => {
        x.minFilter = THREE.LinearFilter
        x.magFilter = THREE.LinearFilter
        x.generateMipmaps = false
      })
      return t
    })
    this.uniforms.uCRes.value.set(w, h)
    this.uniforms.uCloudRes.value.set(w, h)
    this.uniforms.uReset.value = 1
    this.rtIdx = 0
  }

  _applyTier() {
    const t = TIERS[this.tier]
    this.uniforms.uSteps.value = t.steps
    this.uniforms.uLightSteps.value = t.light
    const size = new THREE.Vector2()
    this.renderer.getDrawingBufferSize(size)
    this._makeTargets(size)
  }

  _makePerfOverlay() {
    const el = document.createElement('div')
    el.style.cssText =
      'position:fixed;left:6px;top:6px;z-index:99;font:11px/1.35 ui-monospace,monospace;color:#9fffa0;background:rgba(0,0,0,.55);padding:4px 6px;border-radius:4px;pointer-events:none;white-space:pre'
    document.body.appendChild(el)
    // GPU timer where the browser offers it (desktop; iOS Safari does not)
    const gl = this.renderer.getContext()
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
    return { el, ext, gl, sync: new URLSearchParams(location.search).has('sync'), cloudMs: 0, mainMs: 0, pending: null, gpuMs: null, frames: 0, sum: 0, avg: 0, max: 0, log: [] }
  }

  // debug only (?perf&sync): block until the GPU has finished, by reading back one pixel,
  // so each pass can be timed on its own
  _syncGpu(target) {
    const gl = this.renderer.getContext()
    this.renderer.setRenderTarget(target)
    const buf = new Uint16Array(4)
    const px = new Uint8Array(4)
    if (target) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.HALF_FLOAT, buf)
    else gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
    this.renderer.setRenderTarget(null)
  }

  _perfBegin() {
    const p = this.perf
    if (!p?.ext || p.pending) return
    p.q = p.gl.createQuery()
    p.gl.beginQuery(p.ext.TIME_ELAPSED_EXT, p.q)
    p.open = true
  }

  _perfEnd(dt) {
    const p = this.perf
    if (!p) return
    if (p.open) {
      p.gl.endQuery(p.ext.TIME_ELAPSED_EXT)
      p.pending = p.q
      p.open = false
    }
    if (p.pending && p.gl.getQueryParameter(p.pending, p.gl.QUERY_RESULT_AVAILABLE)) {
      if (!p.gl.getParameter(p.ext.GPU_DISJOINT_EXT)) p.gpuMs = p.gl.getQueryParameter(p.pending, p.gl.QUERY_RESULT) / 1e6
      p.gl.deleteQuery(p.pending)
      p.pending = null
    }
    p.frames++
    p.sum += dt
    p.max = Math.max(p.max, dt)
    if (p.frames >= 30) {
      p.avg = (p.sum / p.frames) * 1000
      const t = TIERS[this.tier]
      const c = this.uniforms.uCRes.value
      const line = 'frame ' + p.avg.toFixed(1) + ' ms (max ' + (p.max * 1000).toFixed(0) + ')  ' + (1000 / p.avg).toFixed(0) + ' fps' +
        '\ngpu ' + (p.gpuMs == null ? 'n/a' : p.gpuMs.toFixed(1) + ' ms') +
        (p.sync ? '\npass (synced) cloud ' + p.cloudMs.toFixed(0) + ' ms + main ' + p.mainMs.toFixed(0) + ' ms' : '') +
        '\ntier ' + this.tier + '  ' + c.x + 'x' + c.y + '  steps ' + t.steps + '/' + t.light + '  pr ' + this.pixelRatio.toFixed(2) +
        (this.water ? '  WATER' : '')
      p.el.textContent = line
      window.__driftPerf = { cloudMs: p.cloudMs, mainMs: p.mainMs, avgMs: p.avg, gpuMs: p.gpuMs, tier: this.tier, w: c.x, h: c.y, pixelRatio: this.pixelRatio }
      p.log.push(p.avg)
      if (p.log.length % 4 === 0) console.log('[perf]', line.replace(/\n/g, ' | '))
      p.frames = 0
      p.sum = 0
      p.max = 0
    }
  }

  // ---- input -------------------------------------------------------------
  _bindInput() {
    let down = null
    const flick = new Flick()
    this.vel = [0, 0]
    this._onDown = (e) => {
      if (e.target !== this.canvas || down) return // one finger turns the view
      this._touched = performance.now()
      this.vel = [0, 0]; flick.start()
      down = { id: e.pointerId, x: e.clientX, y: e.clientY }
    }
    this._onMove = (e) => {
      if (e.pointerId !== down?.id) return
      this._touched = performance.now()
      const k = this.uniforms.uFov.value / window.innerHeight
      const dx = -(e.clientX - down.x) * k, dy = (e.clientY - down.y) * k
      this.dragYaw += dx
      this.dragPitch = clamp(this.dragPitch + dy, -80 * DEG, 75 * DEG)
      flick.add(dx, dy, performance.now()); down.x = e.clientX; down.y = e.clientY
    }
    this._onUp = (e) => {
      if (e.pointerId !== down?.id) return
      down = null
      const [x, y] = flick.end(performance.now()); this.vel = [clamp(x, -1.8, 1.8), clamp(y, -1.2, 1.2)]
    }
    window.addEventListener('pointerdown', this._onDown)
    window.addEventListener('pointermove', this._onMove)
    window.addEventListener('pointerup', this._onUp)
    window.addEventListener('pointercancel', this._onUp)
  }

  _unbindInput() {
    window.removeEventListener('pointerdown', this._onDown)
    window.removeEventListener('pointermove', this._onMove)
    window.removeEventListener('pointerup', this._onUp)
    window.removeEventListener('pointercancel', this._onUp)
  }

  enableTilt() { return startTilt() }
  disableTilt() { stopTilt() }

  // ---- descent -----------------------------------------------------------
  goToStation(i) {
    i = clamp(i, 0, STATIONS.length - 1)
    if (i === this.stationIndex && this.descentT >= 1) return
    this.stationIndex = i
    this.descentFrom = this.alt
    this.descentTo = STATIONS[i].alt
    this.descentT = 0
    this.descentDur = 18 + Math.abs(this.descentTo - this.descentFrom) * 0.25
  }

  isMoving() {
    return this.descentT < 1
  }

  // A gust of wind hits: a short buffeting of the view. Called by the audio when it plays a gust
  // (fromAudio), or by the scene's own timer when sound is off.
  gust(k = 1, fromAudio = false) {
    if (fromAudio) this.audioSeen = performance.now()
    this.buffet = Math.min(1.6, this.buffet + 0.5 * k)
  }

  // ---- hotspots: direction vectors in world space -------------------------
  hotspotDirs() {
    const a = this.alt
    const dirs = {}
    const s = this.uniforms.uSunDir.value
    if (s.y > -0.04) dirs.sun = [s.x, s.y, s.z]
    dirs.storm = norm([Math.cos(this.stormYaw) * STORM.dist, STORM.alt - a, Math.sin(this.stormYaw) * STORM.dist])
    if (a > -5) dirs.grs = norm([0, (2 - a) / 3200, -1])
    dirs.below = norm([Math.cos(-12 * DEG), -0.8, Math.sin(-12 * DEG)])
    dirs.above = norm([Math.cos(-25 * DEG), 1.1, Math.sin(-25 * DEG)])
    return dirs
  }

  // world dir -> screen px, or null if behind / off screen
  project(d) {
    const yaw = this.yaw
    const pitch = this.pitch
    const fw = [Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw)]
    const rt = norm(cross(fw, [0, 1, 0]))
    const up = cross(rt, fw)
    const z = dot(d, fw)
    if (z <= 0.05) return null
    const th = Math.tan(this.uniforms.uFov.value / 2)
    const w = window.innerWidth
    const h = window.innerHeight
    const x = dot(d, rt) / z / th
    const y = dot(d, up) / z / th
    const px = w / 2 + (x * h) / 2
    const py = h / 2 - (y * h) / 2
    if (px < 20 || px > w - 20 || py < 60 || py > h - 90) return null
    return { x: px, y: py }
  }

  getState() {
    return {
      alt: this.alt,
      sunDeg: this.sunDeg,
      stationIndex: this.stationIndex,
      moving: this.isMoving(),
    }
  }

  // ---- frame -------------------------------------------------------------
  _loop(now) {
    if (!this._reported) this._reportTier('start')
    const dt = Math.max(0, Math.min(0.1, (now - this._last) / 1000))
    this._last = now
    this.time += dt
    const u = this.uniforms
    u.uTime.value = this.time

    // look: drag + tilt + a slow breathing sway, all eased; gusts add a short buffeting on top
    this.buffet *= Math.exp(-dt * 0.55)
    if (performance.now() - this.audioSeen > 30000) {
      this.nextGust -= dt
      if (this.nextGust <= 0) {
        this.gust(0.4 + Math.random() * 0.6)
        this.nextGust = 8 + Math.random() * 14
      }
    }
    const bf = this.buffet
    const sway = Math.sin(this.time * 0.071) * 0.012 + bf * 0.01 * Math.sin(this.time * 6.1)
    const swayP = Math.sin(this.time * 0.113) * 0.007 + bf * 0.007 * Math.sin(this.time * 8.3 + 1.0)
    if (probe.autoPan) {
      // performance test: a slow simulated drag, back and forth
      this.dragYaw += 0.105 * dt
      this.dragPitch = -0.17 + 0.25 * Math.sin(this.time * 0.35)
      this._touched = performance.now()
    }
    if (this.vel[0] || this.vel[1]) { // gliding on after a flick
      this.dragYaw += this.vel[0] * dt; this.dragPitch = clamp(this.dragPitch + this.vel[1] * dt, -80 * DEG, 75 * DEG); this._touched = performance.now()
      const f = Math.exp(-dt * 4); this.vel = Math.hypot(...this.vel) < 0.002 ? [0, 0] : [this.vel[0] * f, this.vel[1] * f]
    }
    tiltInto(this)
    // your own turning is followed closely; only the sway and buffeting are soft
    const near = follow(dt), soft = 1 - Math.exp(-dt * 5)
    this._yawIn = (this._yawIn ?? this.yaw) + (this.dragYaw + this.tiltYaw - (this._yawIn ?? this.yaw)) * near
    this._pitchIn = (this._pitchIn ?? this.pitch) + (this.dragPitch + this.tiltPitch - (this._pitchIn ?? this.pitch)) * near
    this._sway = (this._sway ?? 0) + (sway - (this._sway ?? 0)) * soft; this._swayP = (this._swayP ?? 0) + (swayP - (this._swayP ?? 0)) * soft
    this.yaw = this._yawIn + this._sway
    this.pitch = clamp(this._pitchIn + this._swayP, -82 * DEG, 78 * DEG)
    u.uYaw.value = this.yaw
    u.uPitch.value = this.pitch

    // descent with smootherstep
    if (this.descentT < 1) {
      this.descentT = Math.min(1, this.descentT + dt / this.descentDur)
      const x = this.descentT
      const s = x * x * x * (x * (x * 6 - 15) + 10)
      this.alt = this.descentFrom + (this.descentTo - this.descentFrom) * s
    }
    const bob = Math.sin(this.time * 0.05) * 0.35
    u.uCamAlt.value = this.alt + bob
    let inCloud = 0
    // (index 3 is the volumetric field now: it is real cloud you can see, not a fog fade)
    LAYER_ALTS.forEach((la, i) => {
      if (i !== 3) inCloud = Math.max(inCloud, Math.exp(-Math.abs(this.alt + bob - la) / 1.2))
    })
    u.uInCloud.value = la0(inCloud)

    // the sun really moves: Jupiter turns once every ~9h56m
    if (!this.fixedSun && performance.now() - this._syncAt > 30000) {
      this.sunDeg = this._realSunDeg()
      this._syncAt = performance.now()
    } else {
      this.sunDeg -= SUN_DEG_PER_SEC * dt
    }
    const r = this.sunDeg * DEG
    u.uSunDir.value.set(Math.cos(r), Math.sin(r), 0.16).normalize()

    this._updateLightning(dt)

    // water-cloud volume below ~-22 km (hysteresis so it does not flicker)
    const camAlt = this.alt + bob
    const wasWater = this.water
    if (!this.water && camAlt < WATER_IN) this.water = true
    else if (this.water && camAlt > WATER_OUT) this.water = false
    u.uWater.value = this.water ? 1 : 0
    if (this.water !== wasWater) u.uReset.value = 1

    this._perfBegin()
    let sync = this.perf && this.perf.sync
    let tA = 0
    // The cloud pass is the expensive one. While you are not touching anything and no lightning is
    // flashing, the view barely moves, so it is refreshed only every 2nd (after 15 s every 3rd)
    // frame and the last result is reused. Touch, a descent or a flash brings it back to every frame.
    const sinceTouch = performance.now() - this._touched
    const calm = !this.isMoving() && sinceTouch > 1500 && u.uFlash.value < 0.02 && !this.flashQueue.length && !u.uReset.value && this.buffet < 0.08 && !this.tiltOn
    const every = calm ? (sinceTouch > 15000 ? 3 : 2) : 1
    const runClouds = every === 1 || this._cloudFrame % every === 0
    this._cloudFrame++
    // performance test: one frame in ~90 is timed pass by pass (a pixel read-back waits for the GPU;
    // iOS has no GPU timer query). The stall is one frame in 90 and only while a test records.
    const sample = !sync && !!probe.rec?.passes && runClouds && this._cloudFrame % 90 === 0
    if (sample) { this._syncGpu(null); sync = true }
    if (sync) tA = performance.now()
    let cur
    if (runClouds) {
      // deck shadow map: refreshed every 3rd cloud frame (the field only drifts at 80 m/s)
      if (!this.water && u.uFrame.value % 3 === 0) {
        this.renderer.setRenderTarget(this.shadowRT)
        this.renderer.render(this.shadowScene, this.camera)
        this.renderer.setRenderTarget(null)
      }
      cur = this.rt[this.rtIdx]
      const prev = this.rt[1 - this.rtIdx]
      u.uHistC.value = prev.textures[0]
      u.uHistD.value = prev.textures[1]
      this.renderer.setRenderTarget(cur)
      this.renderer.render(this.cloudScene, this.camera)
      this.renderer.setRenderTarget(null)
      if (sync) {
        this._syncGpu(cur)
        this._cloudMs = performance.now() - tA
        if (this.perf) this.perf.cloudMs = this._cloudMs
      }
    } else {
      cur = this.rt[1 - this.rtIdx] // the newest cloud result, reused
    }
    const tB = sync ? performance.now() : 0
    u.uCloudTex.value = cur.textures[0]
    u.uCloudDepth.value = cur.textures[1]
    this.renderer.render(this.scene, this.camera)
    this._renderParticles(dt)
    if (sync) {
      this._syncGpu(null)
      const mainMs = performance.now() - tB
      if (this.perf) this.perf.mainMs = mainMs
      if (sample) probe.pass(this._cloudMs, mainMs)
    }
    if (runClouds) {
      this.rtIdx = 1 - this.rtIdx
      u.uPYaw.value = this.yaw
      u.uPPitch.value = this.pitch
      u.uPAlt.value = u.uCamAlt.value
      u.uPTime.value = this.time
      u.uFrame.value = (u.uFrame.value + 1) % 4096
      u.uReset.value = 0
    }
    this._perfEnd(dt)
    this._adaptQuality(dt)
  }

  // Ice crystals and ammonia snow streaming past, strongest where you are among the clouds.
  _renderParticles(dt) {
    const u = this.uniforms
    const deepF = clamp((10 - this.alt) / 45, 0, 1)
    const band = clamp(1 - Math.abs(this.alt - 4) / 40, 0, 1)
    const amount = clamp(0.25 + 0.75 * band + u.uInCloud.value, 0, 1.2)
    const day = clamp(u.uSunDir.value.y * 4 + 0.3, 0, 1) * (1 - 0.7 * deepF)
    this.particles.render(this.renderer, {
      yaw: this.yaw,
      pitch: this.pitch,
      fov: u.uFov.value,
      aspect: u.uRes.value.x / u.uRes.value.y,
      time: this.time,
      dt,
      speed: 0.08 * (1 + 0.5 * deepF) * (1 + this.buffet * 0.6),
      amount,
      day,
      px: u.uRes.value.y / 800,
    })
  }

  _updateLightning(dt) {
    const u = this.uniforms
    // the storm cell has a life: it wanders a little and swells and fades over a few minutes
    const life = 0.5 + 0.5 * Math.sin(this.time * 0.018 + 1.3)
    const intensity = 0.2 + 0.8 * life * life
    this.stormYaw = STORM.yaw + 0.3 * Math.sin(this.time * 0.0045)
    this.nextStorm -= dt
    if (this.nextStorm <= 0) {
      const shallowZone = this.alt < 14 && this.alt > -20
      if (shallowZone && Math.random() < 0.5) {
        // "shallow lightning" (found by Juno): quick flashes inside the ammonia-water clouds,
        // much closer than the deep storm and with no thunder you could hear
        const ang = Math.random() * Math.PI * 2
        const sd = 14 + Math.random() * 30
        const sx = Math.cos(ang) * sd
        const sz = Math.sin(ang) * sd
        const m = 1 + Math.floor(Math.random() * 2)
        let t = 0
        for (let i = 0; i < m; i++) {
          t += 0.06 + Math.random() * 0.2
          this.flashQueue.push({ at: t, x: sx + (Math.random() - 0.5) * 6, z: sz + (Math.random() - 0.5) * 6, k: 0.6 + Math.random() * 0.4 })
        }
        this.nextStorm = 3 + Math.random() * 8
      } else {
        // a burst: 1-4 flickers close together in one cell
        const deep = clamp((10 - this.alt) / 45, 0, 1) // 0 up high, 1 at the water clouds
        // among the water clouds the storm is close enough (30-70 km) to light the columns you can see
        const near = deep > 0.8
        const sy = near ? this.stormYaw + (Math.random() - 0.5) * 1.4 : this.stormYaw
        const sd = near ? 30 + Math.random() * 40 : STORM.dist
        const jit = near ? 12 : 70
        const cx = Math.cos(sy) * sd + (Math.random() - 0.5) * jit
        const cz = Math.sin(sy) * sd + (Math.random() - 0.5) * jit
        const n = 1 + Math.floor(Math.random() * (4 + deep * 3))
        let at = 0
        for (let i = 0; i < n; i++) {
          at += 0.05 + Math.random() * 0.25
          this.flashQueue.push({
            at,
            x: cx + (Math.random() - 0.5) * 10,
            z: cz + (Math.random() - 0.5) * 10,
            k: (0.6 + Math.random() * 0.6) * (0.55 + 0.45 * intensity),
          })
        }
        const strength = this.flashQueue.reduce((mx, f) => Math.max(mx, f.k), 0)
        const dist = Math.hypot(cx, cz, STORM.alt - this.alt)
        this.onFlash?.({ strength, dist })
        this.nextStorm = Math.min(60, ((4 + Math.random() * 11) * (1 - 0.7 * deep)) / intensity)
      }
    }
    let flash = u.uFlash.value * Math.exp(-dt * 9)
    for (const f of this.flashQueue) f.at -= dt
    while (this.flashQueue.length && this.flashQueue[0].at <= 0) {
      const f = this.flashQueue.shift()
      flash = Math.max(flash, f.k)
      u.uFlashPos.value.set(f.x, f.z)
    }
    u.uFlash.value = flash
    if (this.flashHold) {
      u.uFlash.value = 0.9
      u.uFlashPos.value.set(34, 18)
    }
  }

  // Walk the cloud tiers first (fewer steps, smaller buffer); only then give up pixel ratio.
  // Recover in the opposite order after two good windows in a row.
  _adaptQuality(dt) {
    const want = sceneFps() // lower on purpose under a sheet or at rest: start counting afresh, never judge one rate by another
    if (want !== this._want) { this._want = want; this.frameTimes = []; return }
    this.frameTimes.push(dt)
    if (this.frameTimes.length < 90) return
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length
    this.frameTimes = []
    // thresholds are relative to the frame rate we are aiming for (30 by default, not 60)
    const target = 1 / (want === 24 ? 20 : want) // on a 60 Hz screen a cap of 24 lands on 20: that is not slowness
    const maxPr = pixelCap(this._prBase())
    const minTier = this._minTier()
    const t = performance.now()
    let pr = this.pixelRatio
    let tier = this.tier
    // Step down quickly when we miss the target; step back up only after a long calm stretch,
    // and wait longer each time we had to step down again (no hunting: every change rebuilds buffers).
    if (avg > target * 1.2) {
      this._good = 0
      this._lock = Math.min(600, (this._lock || 45) * 2)
      this._lockUntil = t + this._lock * 1000
      if (tier < 2) tier++
      else if (pr > 1.0) pr = Math.max(1.0, pr * 0.9)
      else if (tier < TIERS.length - 1) tier++
      else if (pr > 0.85) pr = Math.max(0.85, pr * 0.9)
    } else if (avg < target * 1.05 && want >= getFpsCap() && !moving() && t > (this._lockUntil || 0)) { // few frames on purpose is no sign of time to spare
      this._good = (this._good || 0) + 1
      if (this._good >= 4) {
        this._good = 0
        if (pr < maxPr) pr = Math.min(maxPr, pr * 1.1)
        else if (tier > minTier) tier--
      }
    } else if (avg >= target * 1.05) this._good = 0
    const tierChanged = tier !== this.tier
    if (tierChanged) {
      this.tier = tier
      this._applyTier()
    }
    const prChanged = Math.abs(pr - this.pixelRatio) > 0.01
    if (prChanged) {
      this.pixelRatio = pr
      this.renderer.setPixelRatio(pr)
      this._resize()
    }
    if (tierChanged || prChanged) this._reportTier(tierChanged ? 'tier' : 'pixel-ratio')
    probe.info(this._renderInfo())
  }

  // Headroom beats the last bit of quality: on a phone the default is 1.25x and cloud tier 1 at best
  // (about 85% GPU load at 1.5x / tier 0 measured on an iPhone, enough to run hot). "Smooth 60"
  // (plugged in) allows 1.5x and tier 0; Battery saver is lower still.
  _prBase() { return getPowerMode() === '60' ? 1.5 : 1.25 }
  _minTier() { return isSaver() || isLow() ? 2 : getPowerMode() === '60' ? 0 : 1 }

  _renderInfo() {
    const c = this.uniforms.uCRes.value
    const r = this.uniforms.uRes.value
    return { pixelRatio: +this.pixelRatio.toFixed(2), canvas: `${r.x}x${r.y}`, cloudBuf: `${c.x}x${c.y}`, tier: this.tier, steps: TIERS[this.tier].steps, lightSteps: TIERS[this.tier].light, fpsCap: getFpsCap() }
  }

  _reportTier(why) {
    this._reported = true
    probe.tier({ why, ...this._renderInfo() })
  }
}

function la0(x) {
  return x < 0.02 ? 0 : x
}
function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v))
}
function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
function norm(a) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
