import * as THREE from 'three'
import { vertexShader, fragmentShader } from './jupiterShader.js'
import { STATIONS, SUN_DEG_PER_SEC, SUN_START_DEG } from '../jupiter.js'
import { sunAtSite } from '../../../lib/astro/site.js'
import { now as astroNow } from '../../../lib/astro/clock.js'

const DEG = Math.PI / 180
const LAYER_ALTS = [42, 22, 12, 4.2, 2, -20, -50]
const STORM = { yaw: 38 * DEG, dist: 150, alt: -50 }

// Owns the WebGL canvas, camera look, descent, sun clock and lightning.
// React only reads state from it (getState) and calls its methods.
export class JupiterScene {
  constructor(canvas, { onFlash, debug = {} } = {}) {
    this.canvas = canvas
    this.onFlash = onFlash
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5)
    this.renderer.setPixelRatio(this.pixelRatio)

    this.uniforms = {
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
    }
    const mat = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: this.uniforms, depthTest: false })
    this.scene = new THREE.Scene()
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat))
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

    // look state
    this.dragYaw = 0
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
    this._resize()
    this._last = performance.now()
    this._loop = this._loop.bind(this)
    this._raf = requestAnimationFrame(this._loop)
  }

  dispose() {
    cancelAnimationFrame(this._raf)
    window.removeEventListener('resize', this._resize)
    this._unbindInput()
    window.removeEventListener('deviceorientation', this._onOrient)
    this.renderer.dispose()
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
    const w = window.innerWidth
    const h = window.innerHeight
    this.renderer.setSize(w, h, false)
    this.canvas.style.width = w + 'px'
    this.canvas.style.height = h + 'px'
    const size = new THREE.Vector2()
    this.renderer.getDrawingBufferSize(size)
    this.uniforms.uRes.value.copy(size)
    // wider view on tall phones
    this.uniforms.uFov.value = (w < h ? 62 : 70) * DEG
  }

  // ---- input -------------------------------------------------------------
  _bindInput() {
    let down = null
    this._onDown = (e) => {
      if (e.target !== this.canvas) return
      down = { x: e.clientX, y: e.clientY, yaw: this.dragYaw, pitch: this.dragPitch }
    }
    this._onMove = (e) => {
      if (!down) return
      const k = this.uniforms.uFov.value / window.innerHeight
      this.dragYaw = down.yaw - (e.clientX - down.x) * k
      this.dragPitch = clamp(down.pitch + (e.clientY - down.y) * k, -80 * DEG, 75 * DEG)
    }
    this._onUp = () => (down = null)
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

  async enableTilt() {
    const DOE = window.DeviceOrientationEvent
    if (!DOE) return false
    if (typeof DOE.requestPermission === 'function') {
      try {
        if ((await DOE.requestPermission()) !== 'granted') return false
      } catch {
        return false
      }
    }
    let base = null
    this._onOrient = (e) => {
      if (e.alpha == null || e.beta == null) return
      if (!base) base = { alpha: e.alpha, beta: e.beta }
      let da = e.alpha - base.alpha
      if (da > 180) da -= 360
      if (da < -180) da += 360
      this.tiltYaw = -da * DEG
      this.tiltPitch = (e.beta - base.beta) * DEG * 0.8
    }
    window.addEventListener('deviceorientation', this._onOrient)
    this.tiltOn = true
    return true
  }

  disableTilt() {
    window.removeEventListener('deviceorientation', this._onOrient)
    this.tiltOn = false
    this.tiltYaw = 0
    this.tiltPitch = 0
  }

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

  // ---- hotspots: direction vectors in world space -------------------------
  hotspotDirs() {
    const a = this.alt
    const dirs = {}
    const s = this.uniforms.uSunDir.value
    if (s.y > -0.04) dirs.sun = [s.x, s.y, s.z]
    dirs.storm = norm([Math.cos(STORM.yaw) * STORM.dist, STORM.alt - a, Math.sin(STORM.yaw) * STORM.dist])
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
    this._raf = requestAnimationFrame(this._loop)
    const dt = Math.min(0.1, (now - this._last) / 1000)
    this._last = now
    this.time += dt
    const u = this.uniforms
    u.uTime.value = this.time

    // look: drag + tilt + a slow breathing sway, all eased
    const sway = Math.sin(this.time * 0.071) * 0.012
    const swayP = Math.sin(this.time * 0.113) * 0.007
    const tYaw = this.dragYaw + this.tiltYaw + sway
    const tPitch = clamp(this.dragPitch + this.tiltPitch + swayP, -82 * DEG, 78 * DEG)
    const ease = 1 - Math.exp(-dt * 5)
    this.yaw += (tYaw - this.yaw) * ease
    this.pitch += (tPitch - this.pitch) * ease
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
    for (const la of LAYER_ALTS) inCloud = Math.max(inCloud, Math.exp(-Math.abs(this.alt + bob - la) / 1.2))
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

    this.renderer.render(this.scene, this.camera)
    this._adaptQuality(dt)
  }

  _updateLightning(dt) {
    const u = this.uniforms
    this.nextStorm -= dt
    if (this.nextStorm <= 0) {
      // a burst: 1-4 flickers close together in one cell
      const cx = Math.cos(STORM.yaw) * STORM.dist + (Math.random() - 0.5) * 70
      const cz = Math.sin(STORM.yaw) * STORM.dist + (Math.random() - 0.5) * 70
      const deep = clamp((10 - this.alt) / 45, 0, 1) // 0 up high, 1 at the water clouds
      const n = 1 + Math.floor(Math.random() * (4 + deep * 3))
      let at = 0
      for (let i = 0; i < n; i++) {
        at += 0.05 + Math.random() * 0.25
        this.flashQueue.push({ at, x: cx + (Math.random() - 0.5) * 10, z: cz + (Math.random() - 0.5) * 10, k: 0.6 + Math.random() * 0.6 })
      }
      const strength = this.flashQueue.reduce((m, f) => Math.max(m, f.k), 0)
      const dist = Math.hypot(cx, cz, STORM.alt - this.alt)
      this.onFlash?.({ strength, dist })
      this.nextStorm = (4 + Math.random() * 11) * (1 - 0.7 * deep)
    }
    let flash = u.uFlash.value * Math.exp(-dt * 9)
    for (const f of this.flashQueue) f.at -= dt
    while (this.flashQueue.length && this.flashQueue[0].at <= 0) {
      const f = this.flashQueue.shift()
      flash = Math.max(flash, f.k)
      u.uFlashPos.value.set(f.x, f.z)
    }
    u.uFlash.value = flash
  }

  _adaptQuality(dt) {
    this.frameTimes.push(dt)
    if (this.frameTimes.length < 90) return
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length
    this.frameTimes = []
    let pr = this.pixelRatio
    if (avg > 1 / 40 && pr > 0.6) pr = Math.max(0.6, pr * 0.8)
    else if (avg < 1 / 57 && pr < Math.min(window.devicePixelRatio || 1, 1.5)) pr = Math.min(1.5, pr * 1.1)
    if (Math.abs(pr - this.pixelRatio) > 0.01) {
      this.pixelRatio = pr
      this.renderer.setPixelRatio(pr)
      this._resize()
    }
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
