import * as THREE from 'three'
import { tiltInto } from '../../lib/tilt.js'
import { createRenderer } from '../../lib/gl/index.js'
import { STARS } from '../../lib/astro/stars.data.js'
import { startLoop, isSaver, isLow, pixelCap } from '../../lib/perf/power.js'
import { Flick, follow } from '../../lib/motionFeel.js'
import { probe } from '../../lib/perf/probe.js'
import { now as clockNow } from '../../lib/astro/clock.js'
import { stationSky, horizonDipDeg } from '../../lib/astro/station.js'
import { sceneFrame } from '../globe/geo.js'
import { skyTable, LUT_W, LUT_H } from '../../lib/astro/skycolor.js'
import { CLOUDS, toLinear, cloudLight, nightAmount, sunAmount, MOON_SCALE } from './accurate.js'
import { quadVert, skyFrag, starVert, starFrag } from './skyShader.js'
import { loadSkyPanoramas } from './skyPanorama.js'
import { clampPitch, turnDrag } from './look.js'
import { flowNoise } from './flow.js'
import { Lightning } from './lightning.js'
import { motionRate, getMotion } from '../../lib/motion.js'

const D2R = Math.PI / 180
const FOV = 64 // degrees, top to bottom
const DRIFT = [0.13, 0.34] // degrees a second each cloud layer moves on Lively: the far deck, the nearer towers

/**
 * The Station: ONE fixed point inside Jupiter's atmosphere. The camera never moves and never turns by itself; only a
 * drag turns it, and it stays where it is left. The clouds are baked panoramas lit by the real Sun (one full-screen draw).
 */
export class StationScene {
  constructor(canvas, { site, onFrame, onThunder, debug = {} }) {
    this.canvas = canvas
    this.site = { ...site }
    if (debug.lat !== undefined) this.site.lat = debug.lat
    this.debug = debug
    this.onFrame = onFrame
    this.onThunder = onThunder
    const r = (this.renderer = createRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'default', preserveDrawingBuffer: !!debug.keep }))
    const v3 = () => ({ value: new THREE.Vector3() }), tex = (n) => { const t = new THREE.TextureLoader().load(`/station/${n}.webp`); t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t }
    this.moonTex = ['moon-io', 'moon-europa', 'moon-ganymede'].map(tex)
    this.skyData = new Uint16Array(LUT_W * LUT_H * 4)
    this.skyTex = new THREE.DataTexture(this.skyData, LUT_W, LUT_H, THREE.RGBAFormat, THREE.HalfFloatType)
    this.skyTex.minFilter = this.skyTex.magFilter = THREE.LinearFilter
    const col = (k) => ({ value: new THREE.Vector3(...toLinear(CLOUDS[k])) })
    this.U = {
      uCamF: { value: new THREE.Vector3(0, 0, 1) }, uCamR: { value: new THREE.Vector3(1, 0, 0) }, uCamU: { value: new THREE.Vector3(0, 1, 0) }, uTan: { value: new THREE.Vector2(0.3, 0.6) },
      uSky: { value: this.skyTex }, uM0: { value: this.moonTex[0] }, uM1: { value: this.moonTex[1] }, uM2: { value: this.moonTex[2] },
      uDa: { value: null }, uDb: { value: null }, uTa: { value: null }, uTb: { value: null }, uDh: { value: null }, uTh: { value: null }, uHd: { value: 0 },
      uTurn: { value: new THREE.Vector2() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunR: { value: 0.001 }, uSunK: { value: 1 }, uPx: { value: 0.001 }, uT: { value: 0 }, uNight: { value: 0 }, uDim: { value: 0 }, uSeed: { value: 0 }, uReveal: { value: 0 },
      uDirect: v3(), uAmbient: v3(), uDisc: v3(), uBrown: col('brown'), uOchre: col('ochre'), uTan_: col('tan'), uCream: col('cream'), uWhite: col('white'),
      uMoonP: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uMoonS: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0, 1, 0)) }, uFlash: { value: new THREE.Vector4() }, uNoise: { value: (this.noiseTex = flowNoise()) },
      uEqj2World: { value: new THREE.Matrix3() }, uDpr: { value: 1 }, uK: { value: 0 },
    }
    this.mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: quadVert, fragmentShader: skyFrag, uniforms: this.U, depthTest: false, depthWrite: false })
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.quad.frustumCulled = false
    this.scene = new THREE.Scene(); this.scene.add(this.quad)
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this._buildStars()

    this.fov = FOV
    this.frames = 0; this.t = 0; this.dimAmt = 0
    this.bolt = new Lightning({ onStrike: (p) => this.onThunder?.(p), gentle: !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches })
    if (debug.flash === 0) this.bolt.next = 1e12
    this._updateSky(true)
    const h = this._home()
    this.look = { yaw: debug.yaw ?? h.yaw, pitch: clampPitch(debug.pitch ?? h.pitch) } // where the drag has put the view
    this.view = { ...this.look } // what is drawn: follows the drag with a touch of smoothing
    this._bind()
    this.resize()
    this.ready = false
    loadSkyPanoramas(r, { hd: !isSaver() && !isLow(), alive: () => !this.disposed }).then((P) => {
      if (!P) return
      this.pano = P
      for (const k of ['uDa', 'uDb', 'uTa', 'uTb', 'uDh', 'uTh']) this.U[k].value = P[k] ?? null
      this.U.uHd.value = P.hd ? 1 : 0
      this.ready = true
    }).catch(() => { this.failed = true })
    this.stop = startLoop((t) => this._frame(t), { gl: r.getContext(), fps: () => this._fps() })
    if (debug.freeze) { this.stop(); this.stop = null }
  }

  // the clouds move slowly, so half rate is enough once nothing else is happening
  _fps() { return this.debug.fps ?? (this._calm && !this.dragging ? 24 : 60) } // startLoop holds it to the power setting

  _buildStars() {
    const n = STARS.length, dir = new Float32Array(n * 3), mag = new Float32Array(n), col = new Float32Array(n * 3)
    STARS.forEach(([ra, dec, m, bv], i) => {
      const a = ra * D2R, d = dec * D2R, t = Math.min(1, Math.max(0, (bv + 0.3) / 2))
      dir.set([Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)], i * 3)
      mag[i] = m
      col.set([0.8 + 0.3 * t, 0.9 - 0.1 * Math.abs(t - 0.4), 1.0 - 0.45 * t], i * 3)
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3)); g.setAttribute('aMag', new THREE.BufferAttribute(mag, 1)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 3))
    this.starMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: starVert, fragmentShader: starFrag, uniforms: this.U, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending })
    this.stars = new THREE.Points(g, this.starMat); this.stars.frustumCulled = false
    this.starScene = new THREE.Scene(); this.starScene.add(this.stars)
  }

  _bind() {
    const c = this.canvas
    let id = null, x = 0, y = 0
    const flick = new Flick()
    this.vel = [0, 0]
    c.style.touchAction = 'none'
    this._pd = (e) => { if (id !== null) return; id = e.pointerId; x = e.clientX; y = e.clientY; this.dragging = true; this.vel = [0, 0]; flick.start(); try { c.setPointerCapture(id) } catch { /* ignore */ } }
    this._pm = (e) => {
      if (e.pointerId !== id) return
      if (this._turning) { this._turning = false; this.look = { yaw: this.view.yaw - this.tiltYaw / D2R, pitch: clampPitch(this.view.pitch - this.tiltPitch / D2R) } } // the finger takes over from where the view is now
      const dx = e.clientX - x, dy = e.clientY - y
      this.look = turnDrag(this.look, dx, dy, this.fov / c.clientHeight); flick.add(dx, dy, performance.now()); x = e.clientX; y = e.clientY
    }
    this._pu = (e) => { if (e.pointerId === id) { id = null; this.dragging = false; const lim = 1.2 * c.clientHeight; this.vel = flick.end(performance.now()).map((v) => Math.min(lim, Math.max(-lim, v))) } }
    c.addEventListener('pointerdown', this._pd); c.addEventListener('pointermove', this._pm)
    c.addEventListener('pointerup', this._pu); c.addEventListener('pointercancel', this._pu)
    this._onResize = () => this.resize()
    window.addEventListener('resize', this._onResize)
  }

  resize() {
    // Installed iOS apps can report a layout viewport a few dozen px short of the screen: size the Station from the real screen height there so no bar shows under the picture
    const standalone = window.navigator.standalone === true || window.matchMedia?.('(display-mode: standalone), (display-mode: fullscreen)').matches
    const sh = Math.max(window.screen.width, window.screen.height), sw = Math.min(window.screen.width, window.screen.height)
    const land = window.innerWidth > window.innerHeight, root = document.documentElement
    if (standalone && window.screen.height > 0) root.style.setProperty('--st-h', Math.max(land ? sw : sh, window.innerHeight) + 'px')
    else root.style.removeProperty('--st-h')
    const vv = window.visualViewport
    const w = this.canvas.clientWidth || window.innerWidth, h = Math.round(Math.max(this.canvas.clientHeight || 0, window.innerHeight, vv ? vv.height : 0))
    this.W = w; this.H = h
    this.dpr = pixelCap(2)
    this.renderer.setPixelRatio(this.dpr)
    this.renderer.setSize(w, h, false)
    this.U.uDpr.value = this.dpr
    this.U.uPx.value = (2 * Math.tan((this.fov * D2R) / 2)) / (h * this.dpr)
  }

  /** The opening view, and where Recenter returns to: the Sun when it is low, otherwise the tall tower the Sun lights best. */
  _home() {
    const s = this.sky.sun
    return s.el > -6 && s.el < 32 ? { yaw: s.az, pitch: 1 } : { yaw: s.el > 0 && s.az > 180 ? 122 : 305, pitch: 1 }
  }
  _turnTo(yaw, pitch) {
    this._turning = true; this.vel = [0, 0]
    const d = ((yaw - this.look.yaw + 540) % 360 + 360) % 360 - 180
    this.look = { yaw: this.look.yaw + d, pitch: clampPitch(pitch) }
  }
  recenter() { const h = this._home(); this._turnTo(h.yaw, h.pitch) }
  faceSun() { const s = this.sky.sun; this._turnTo(s.az, s.el) }

  /** The clock was moved (Preview time): show the new moment at once. */
  showNow() { this._updateSky(true); this._activeAt = performance.now() }

  _updateSky(force) {
    const t = performance.now()
    if (!force && t - this._skyT < 500) return
    this._skyT = t
    const date = (this.date = clockNow()), U = this.U
    const sky = (this.sky = stationSky(this.site, date, this.site.altKm)), el = sky.sun.el
    const sd = this.dirOf(sky.sun.enu)
    U.uSunDir.value.copy(sd)
    U.uSunR.value = sky.sun.radiusDeg * D2R
    U.uSunK.value = sunAmount(el) * (1 - sky.sunCover)
    if (this._skyEl === undefined || Math.abs(el - this._skyEl) > 0.1) { // the colour table only changes when the Sun has moved
      this._skyEl = el
      const T = skyTable(el)
      for (let i = 0; i < T.length; i++) this.skyData[i] = THREE.DataUtils.toHalfFloat(T[i])
      this.skyTex.needsUpdate = true
      const L = cloudLight(el)
      U.uDirect.value.set(...L.direct); U.uAmbient.value.set(...L.ambient); U.uDisc.value.set(...L.disc)
      U.uNight.value = nightAmount(el)
    }
    const slot = { io: 0, europa: 1, ganymede: 2, callisto: 3 }
    for (const m of sky.moons) {
      const i = slot[m.id], d = this.dirOf(m.enu), up = m.el > -horizonDipDeg(this.site.altKm) - 1 && !m.eclipsedByJupiter
      U.uMoonP.value[i].set(d.x, d.y, d.z, up ? m.angRadiusDeg * D2R * MOON_SCALE : 0)
      // the phase sets how far round the light comes; the Sun's direction in the sky sets which side
      const cz = Math.min(1, Math.max(-1, 2 * m.phase - 1)), side = sd.clone().addScaledVector(d, -sd.dot(d)).normalize()
      U.uMoonS.value[i].copy(side).multiplyScalar(Math.sqrt(1 - cz * cz)).addScaledVector(d, -cz)
    }
    // J2000 equatorial -> world, from the same frame the Globe and the Sun use
    const f = sceneFrame('jupiter', date), fr = sky.frame, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    const c = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((e) => { const s = f(e); return [dot(s, fr.east), dot(s, fr.up), dot(s, fr.north)] })
    U.uEqj2World.value.set(c[0][0], c[1][0], c[2][0], c[0][1], c[1][1], c[2][1], c[0][2], c[1][2], c[2][2])
  }

  get dragYaw() { return this.look.yaw * D2R } set dragYaw(v) { this.look.yaw = v / D2R }
  get dragPitch() { return this.look.pitch * D2R } set dragPitch(v) { this.look.pitch = clampPitch(v / D2R) }
  _camera(dt) {
    if (this.vel[0] || this.vel[1]) { // gliding on after a flick
      this.look = turnDrag(this.look, this.vel[0] * dt, this.vel[1] * dt, this.fov / this.H)
      const f = Math.exp(-dt * 4); this.vel = Math.hypot(...this.vel) < 1 ? [0, 0] : [this.vel[0] * f, this.vel[1] * f]
    }
    tiltInto(this); const V = this.view, L = { yaw: this.look.yaw + this.tiltYaw / D2R, pitch: clampPitch(this.look.pitch + this.tiltPitch / D2R) }
    if (this._turning && Math.abs(L.yaw - V.yaw) + Math.abs(L.pitch - V.pitch) < 0.1) this._turning = false
    const k = follow(dt, this._turning, 7)
    V.yaw += (L.yaw - V.yaw) * k; V.pitch += (L.pitch - V.pitch) * k
    const az = V.yaw * D2R, p = V.pitch * D2R, U = this.U
    U.uCamF.value.set(Math.cos(p) * Math.sin(az), Math.sin(p), Math.cos(p) * Math.cos(az))
    U.uCamR.value.set(Math.cos(az), 0, -Math.sin(az))
    U.uCamU.value.crossVectors(U.uCamF.value, U.uCamR.value).normalize()
    const th = Math.tan((this.fov * D2R) / 2)
    U.uTan.value.set(th * (this.W / this.H), th)
  }

  /** Screen position (CSS px) of a world direction, or null when behind the camera. */
  project(d) {
    const U = this.U, z = d.dot(U.uCamF.value)
    if (z <= 0.02) return null
    const x = d.dot(U.uCamR.value) / (z * U.uTan.value.x), y = d.dot(U.uCamU.value) / (z * U.uTan.value.y)
    return { x: (x * 0.5 + 0.5) * this.W, y: (-y * 0.5 + 0.5) * this.H, vis: Math.abs(x) < 1.1 && Math.abs(y) < 1.1 }
  }
  /** East-north-up vector -> world (x east, y up, z north). */
  dirOf(enu) { return new THREE.Vector3(enu[0], enu[2], enu[1]).normalize() }
  setDim(d) { this.dimAmt = d }
  /** Where you are looking: azimuth and elevation in degrees (for the sound). */
  getLook() { return { az: ((this.view.yaw % 360) + 360) % 360, alt: this.view.pitch } }
  /** Sky for another moment (used by the "next event" search); never touches the live state. */
  skyAt(date) { return stationSky(this.site, date, this.site.altKm) }

  /** Screen position (CSS px) of a tappable hotspot, or null. */
  spotScreen(id) {
    const sky = this.sky, at = (az, el) => new THREE.Vector3(Math.sin(az * D2R) * Math.cos(el * D2R), Math.sin(el * D2R), Math.cos(az * D2R) * Math.cos(el * D2R))
    let d = null
    if (id === 'sun') d = sky.sun.el > -1 ? this.dirOf(sky.sun.enu) : null
    else if (id === 'moon') { const m = [...sky.moons].filter((x) => x.el > 0 && !x.eclipsedByJupiter).sort((a, b) => b.angRadiusDeg - a.angRadiusDeg)[0]; d = m ? this.dirOf(m.enu) : null }
    else if (id === 'towers') d = at(307 + this.U.uTurn.value.y / D2R, 9)
    else if (id === 'deck') d = at(275 + this.U.uTurn.value.x / D2R, -20)
    else if (id === 'sky') d = at(300, 34)
    return d ? this.project(d) : null
  }

  // ---- lightning (lightning.js): a storm lights a cloud from inside ----
  spawnFlash(az = this.view.yaw, el = -4, hold = false) { this.bolt.strike(performance.now() / 1000, { az, el, km: 20 }, hold) }
  _lightning(now, dt) {
    const h = this.fov / 2, w = this.bolt.update(now / 1000, dt, { night: this.U.uNight.value, real: getMotion() === 'real', look: { az: this.view.yaw, alt: this.view.pitch }, half: { x: Math.atan(this.U.uTan.value.x) / D2R, y: h }, calm: this.dimAmt, steady: true })
    this.U.uFlash.value.set(...this.bolt.dir, w * (1 + 0.4 * this.U.uNight.value)) // stands out against the brightened night
    this._flashing = w > 0
  }

  /** Debug / screenshots: run n frames synchronously (the loop is stopped with ?freeze). */
  step(n = 1, ms = 33) {
    for (let i = 0; i < n; i++) this._frame((this._lastT || 0) + ms)
    this.renderer.getContext().finish()
    return this.frames
  }

  _frame(t) {
    if (this.disposed) return
    const t0 = performance.now(), dt = this._lastT ? Math.max(0, Math.min(100, t - this._lastT)) / 1000 : 0.033, U = this.U
    this._lastT = t; this.frames++
    this._updateSky(false)
    this._camera(dt)
    this._lightning(t0, dt)
    if (this.dragging || this.tiltOn || this._flashing || Math.abs(this.look.yaw - this.view.yaw) + Math.abs(this.look.pitch - this.view.pitch) > 0.05 || U.uReveal.value < 1) this._activeAt = t0
    const calm = t0 - (this._activeAt ?? 0) > 6000 && this.frames > 120
    if (calm !== this._calm) probe.idle(calm) // tell the perf lab this slowdown is on purpose
    this._calm = calm
    this.t += dt * (this.debug.speed ?? 1) * motionRate(dt) * (1 - 0.8 * this.dimAmt) // the sleep timer slows the clouds
    U.uT.value = this.t
    U.uTurn.value.set((this.t * DRIFT[0] * D2R) % (2 * Math.PI), (this.t * DRIFT[1] * D2R) % (2 * Math.PI))
    U.uDim.value = this.dimAmt
    U.uSeed.value = (this.frames % 17) * 3.1
    if (!this.ready) { this.onFrame?.(this); return } // nothing to draw until the clouds have loaded
    U.uReveal.value = Math.min(1, U.uReveal.value + dt / 0.9)
    this.renderer.autoClear = true
    this.renderer.render(this.scene, this.cam)
    U.uK.value = U.uNight.value * 0.95 * (1 - this.dimAmt) * U.uReveal.value
    if (U.uK.value > 0.01) { this.renderer.autoClear = false; this.renderer.render(this.starScene, this.cam) }
    this.cpuMs = performance.now() - t0
    this.onFrame?.(this)
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.stop?.(); this.stop = null
    window.removeEventListener('resize', this._onResize)
    document.documentElement.style.removeProperty('--st-h')
    const c = this.canvas
    c.removeEventListener('pointerdown', this._pd); c.removeEventListener('pointermove', this._pm)
    c.removeEventListener('pointerup', this._pu); c.removeEventListener('pointercancel', this._pu)
    this.pano?.dispose()
    for (const t of [...this.moonTex, this.noiseTex, this.skyTex, this.mat, this.starMat, this.quad.geometry, this.stars.geometry]) t.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss() // iOS keeps only a few WebGL contexts: free this one now
  }
}
