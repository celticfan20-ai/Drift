import * as THREE from 'three'
import { appHeight } from '../../lib/viewport.js'
import { createRenderer } from '../../lib/gl/index.js'
import { sunAtSite, earthFromSite, starsAtSite } from '../../lib/astro/index.js'
import { planetsFromSite, moonsFromSite, galacticRowsAtSite } from '../../lib/astro/skyobjects.js'
import { buildSky, DUST } from './marsSky.js'
import { bgVert, bgFrag } from './skyShaders.js'
import { MarsGround } from './mars/MarsGround.js'
import { PhotoPano } from './mars/PhotoPano.js'
import { startLoop, pixelCap } from '../../lib/perf/power.js'
import { Flick, follow } from '../../lib/motionFeel.js'
import { motionRate } from '../../lib/motion.js'
import { startTilt, stopTilt, tiltInto } from '../../lib/tilt.js'
import { probe } from '../../lib/perf/probe.js'

const DEG = Math.PI / 180

// The sky over a site, drawn from real ephemerides: a single-scattering Mars-dust sky (marsSky.js:
// butterscotch day, the blue glow around the Sun, a long twilight), the Sun's disc (true angular
// size), stars/planets/moons at their real positions for this world's spin axis, the Milky Way,
// and the site's 3D ground (mars/MarsGround.js). Azimuth is measured clockwise from north; yaw uses the
// same convention (north = +z, east = +x). setMode('photo') shows NASA's panorama instead, same heading.

// ---- stars, planets, Earth: point sprites with per-object twinkle -------------------------------
const starVert = /* glsl */ `
attribute float aSize; attribute vec3 aColor; attribute float aAlpha; attribute float aPhase;
varying vec3 vColor; varying float vAlpha;
uniform float uPx, uMaxPt, uTw, uTwTime;
void main(){
  vColor = aColor;
  // Two-frequency scintillation with a per-star phase; stronger low down where the air is thicker.
  float sinAlt = position.y * 0.2;
  float low = 1.0 + 1.3 * exp(-max(sinAlt, 0.0) * 9.0);
  float s = 0.6 * sin(uTwTime * (2.3 + 1.7 * fract(aPhase * 7.31)) + aPhase * 6.2831)
          + 0.4 * sin(uTwTime * (5.9 + 2.1 * fract(aPhase * 3.71)) + aPhase * 17.0);
  float k = uTw * 0.16 * low * s;
  vAlpha = aAlpha * (1.0 + k);
  gl_PointSize = min(aSize * uPx * (1.0 + 0.35 * k), uMaxPt);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`
const starFrag = /* glsl */ `
precision highp float; varying vec3 vColor; varying float vAlpha;
void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c);
  float a = smoothstep(0.5, 0.0, d); a = a * a; gl_FragColor = vec4(vColor, a * vAlpha); }
`
// Diffraction spikes + soft bloom for the brightest stars (aSpike > 0) and bloom alone for planets.
const spikeVert = /* glsl */ `
attribute float aSize; attribute vec3 aColor; attribute float aAlpha; attribute float aPhase; attribute float aSpike;
varying vec3 vColor; varying float vAlpha; varying float vSpike;
uniform float uPx, uMaxPt, uTw, uTwTime;
void main(){
  vColor = aColor; vSpike = aSpike;
  float s = 0.6 * sin(uTwTime * (2.3 + 1.7 * fract(aPhase * 7.31)) + aPhase * 6.2831) + 0.4 * sin(uTwTime * (5.9 + 2.1 * fract(aPhase * 3.71)) + aPhase * 17.0);
  float low = 1.0 + 1.3 * exp(-max(position.y * 0.2, 0.0) * 9.0);
  vAlpha = aAlpha * (1.0 + uTw * 0.1 * low * s);
  gl_PointSize = min(aSize * uPx, uMaxPt);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`
const spikeFrag = /* glsl */ `
precision highp float; varying vec3 vColor; varying float vAlpha; varying float vSpike;
void main(){
  vec2 c = gl_PointCoord - 0.5; float r2 = dot(c, c);
  float bloom = exp(-r2 * 120.0) * 0.40 + exp(-r2 * 700.0) * 0.55;
  float sx = exp(-abs(c.y) * 150.0) * exp(-abs(c.x) * 7.5);
  float sy = exp(-abs(c.x) * 150.0) * exp(-abs(c.y) * 7.5);
  float edge = smoothstep(0.5, 0.32, max(abs(c.x), abs(c.y)));
  float a = (bloom * (0.35 + 0.25 * vSpike) + (sx + sy) * vSpike * 0.30) * edge;
  gl_FragColor = vec4(vColor, a * vAlpha);
}`
// Phobos and Deimos: small lit discs with real phase. aLight is the Sun's direction on screen.
const moonVert = /* glsl */ `
attribute float aSize; attribute vec3 aColor; attribute float aAlpha; attribute float aDisc; attribute float aPhaseAng; attribute vec2 aLight;
varying vec3 vColor; varying float vAlpha, vDisc, vPh; varying vec2 vLight;
uniform float uPx, uMaxPt;
void main(){
  vColor = aColor; vAlpha = aAlpha; vDisc = aDisc; vPh = aPhaseAng; vLight = aLight;
  gl_PointSize = min(aSize * uPx, uMaxPt);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`
const moonFrag = /* glsl */ `
precision highp float; varying vec3 vColor; varying float vAlpha, vDisc, vPh; varying vec2 vLight;
void main(){
  vec2 c = gl_PointCoord - 0.5; vec2 q = vec2(c.x, -c.y); float r = length(q);
  float rd = max(vDisc, 0.02);
  float inside = smoothstep(rd, rd * 0.88, r);
  vec2 p = q / rd; float z = sqrt(max(0.0, 1.0 - dot(p, p)));
  vec3 n = vec3(p, z);
  vec3 l = vec3(sin(vPh) * vLight, cos(vPh));
  float lit = smoothstep(-0.03, 0.14, dot(n, l));
  float halo = exp(-r * r * 260.0) * 0.5;
  vec3 col = vColor * 0.78 * (0.05 + 0.95 * lit);
  gl_FragColor = vec4(col * inside + vColor * halo * (0.25 + 0.75 * (1.0 + cos(vPh)) * 0.5), (inside * (0.12 + 0.88 * lit) + halo) * vAlpha);
}`

function bvToRGB(bv) {
  const t = Math.min(1.8, Math.max(-0.3, bv))
  const r = t < 0.4 ? 0.75 + 0.6 * t : 1
  const b = t < 0.8 ? 1 - 0.55 * Math.max(0, t) : 0.55 - 0.3 * (t - 0.8)
  const g = t < 0.6 ? 0.86 + 0.2 * t : 1 - 0.25 * (t - 0.6)
  return [Math.min(1, r), Math.min(1, g), Math.max(0.35, Math.min(1, b))]
}

const clampPitch = (p) => Math.min(89.5 * DEG, Math.max(-30 * DEG, p)) // how far up and down you can look
const clamp01 = (x) => Math.min(1, Math.max(0, x))
const smooth = (x) => x * x * (3 - 2 * x)
// Faintest magnitude you can see when the Sun is at `alt` degrees (night 6.4 .. full day -3.2).
export function limitingMagnitude(alt) { return 6.4 - 9.6 * smooth(clamp01((alt + 18) / 24)) }
const visibility = (mag, lim) => clamp01((lim - mag) / 1.2)
const starSize = (mag) => Math.max(3.4, 8.2 - 1.0 * mag)
const starAlpha = (mag) => Math.min(1, 0.5 + 0.25 * (5.6 - mag))
const BRIGHT_SPIKES = 15

export class SkyViewer {
  constructor(canvas, siteId, world = null) {
    this.world = world // null for Mars; modes/stand/WorldViewer.js sets it
    this.canvas = canvas
    this.siteId = siteId
    this.renderer = createRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.pixelRatio = pixelCap(2)
    this.renderer.setPixelRatio(this.pixelRatio)
    const gl = this.renderer.getContext()
    this.maxPt = (gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) || [1, 64])[1]
    this.fov = 75 * DEG
    this.targetFov = this.fov
    this.dragYaw = 270 * DEG // start looking west, where Mars's evenings glow
    this.dragPitch = 0
    this.yaw = this.dragYaw
    this.pitch = this.dragPitch
    this.reveal = 0
    this.time = 0
    this.twTime = 0
    this.calm = 0 // 0..1: the sleep timer slows twinkle and motion as it rises
    this.reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    this.tiltOn = false
    this.tiltYaw = 0
    this.tiltPitch = 0
    this.sky = null
    this.base = null // { date, wall } so the sky keeps moving between setTime calls

    this.bg = {
      uRes: { value: new THREE.Vector2(1, 1) }, uYaw: { value: 0 }, uPitch: { value: 0 }, uFov: { value: this.fov },
      uReveal: { value: 0 }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunAlt: { value: 0 }, uSunSize: { value: 0.006 },
      uGal: { value: new THREE.Matrix3() }, uMW: { value: 0 },
      uOcc: { value: [new THREE.Vector4(0, 1, 0, 0), new THREE.Vector4(0, 1, 0, 0)] },
      uSkyLUT: { value: null }, uLutSize: { value: new THREE.Vector2(96, 64) }, uSunColor: { value: new THREE.Vector3(1, 0.95, 0.88) }, uVeil: { value: world ? 0 : 0.10 }, // how strongly drifting dust or haze mottles the sky
    }
    // baked sky table (half float so it can be filtered on any WebGL2 device); rebuilt when the Sun moves
    this.lutTex = new THREE.DataTexture(new Uint16Array(96 * 64 * 4), 96, 64, THREE.RGBAFormat, THREE.HalfFloatType)
    this.lutTex.minFilter = this.lutTex.magFilter = THREE.LinearFilter
    this.lutTex.wrapS = this.lutTex.wrapT = THREE.ClampToEdgeWrapping
    this.lutTex.generateMipmaps = false
    this.bg.uSkyLUT.value = this.lutTex
    this.lutAlt = null
    this.tau = DUST.tau0 // dust optical depth in use; setClimate() moves it
    this.climate = null
    this.bgScene = new THREE.Scene()
    this.bgScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), (this.bgMat = new THREE.ShaderMaterial({ vertexShader: bgVert, fragmentShader: this._bgFrag(), uniforms: this.bg, depthTest: false }))))
    this.bgCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

    this.cam = new THREE.PerspectiveCamera(75, 1, 0.1, 10)
    this.starScene = new THREE.Scene()
    this.starU = { uPx: { value: 1 }, uMaxPt: { value: this.maxPt }, uTw: { value: 1 }, uTwTime: { value: 0 } }
    this._buildPoints()
    const share = Object.fromEntries(['uRes', 'uYaw', 'uPitch', 'uFov', 'uReveal', 'uTime', 'uSun', 'uSunAlt', 'uSkyLUT', 'uLutSize'].map((k) => [k, this.bg[k]]))
    this.mode = '3d'
    this.ground = this._makeGround(share)
    this.photo = world ? null : new PhotoPano(this.renderer, share)
    this.ground.build()

    this._bind()
    this._resize = this._resize.bind(this)
    window.addEventListener('resize', this._resize)
    this._resize()
    this._last = performance.now()
    this._loop = this._loop.bind(this)
    // late in the sleep timer the frame rate drops further (the picture is nearly still by then)
    this._stopLoop = startLoop(this._loop, { gl: this.renderer.getContext(), fps: () => (this.calm > 0.5 ? 15 : 1e9), onResume: () => { this._last = performance.now() } })
  }

  /** Everything the scene needs is here, so it can be shown whole. */
  get loaded() { return !!(this.ground.ready || this.photo?.ready) }
  get failed() { return !!this.ground.failed }

  // ---- what another world replaces ----
  _bgFrag() { return bgFrag }
  _makeGround(share) { return new MarsGround(this.renderer, this.siteId, share) }
  _stars(date) { return starsAtSite(this.siteId, date, { minAlt: -90, maxMag: 5.6 }) }
  _model(alt) { return buildSky(alt, { tau0: this.tau }) }
  /** Everything in the sky at a moment: { sun, points: planets and Earth, stars, rows: galactic frame }. */
  _ephem(date) {
    const earth = earthFromSite(this.siteId, date), planets = planetsFromSite(this.siteId, date)
    const points = [...planets.map((p) => ({ ...p, kind: 'planet', data: p })), { ...earth, id: 'earth', name: 'Earth', kind: 'earth', color: [0.62, 0.8, 1.0], big: 1, data: earth }]
    return { sun: sunAtSite(this.siteId, date), earth, planets, points, stars: this._stars(date), rows: galacticRowsAtSite(this.siteId, date) }
  }
  _nPoints() { return 4 } // Venus, Jupiter, Saturn, Earth

  // Persistent buffers: built once, then only written into (setTime never rebuilds geometry).
  _buildPoints() {
    const stars = this._stars(new Date())
    this.starInfo = stars.map((s) => ({ name: s.name, mag: s.mag, bv: s.bv, ra: s.ra, dec: s.dec }))
    const NS = stars.length
    const K = this._nPoints(), N = NS + K
    this.NS = NS
    this.N = N
    const a = (this.attr = {
      pos: new Float32Array(N * 3), col: new Float32Array(N * 3), size: new Float32Array(N), alpha: new Float32Array(N), phase: new Float32Array(N),
    })
    // fixed per-object random phase for scintillation
    let seed = 1234567
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
    for (let i = 0; i < N; i++) a.phase[i] = rnd()
    stars.forEach((s, i) => a.col.set(bvToRGB(s.bv), i * 3))
    const g = new THREE.BufferGeometry()
    this.bAttr = {
      position: new THREE.BufferAttribute(a.pos, 3), aColor: new THREE.BufferAttribute(a.col, 3), aSize: new THREE.BufferAttribute(a.size, 1),
      aAlpha: new THREE.BufferAttribute(a.alpha, 1), aPhase: new THREE.BufferAttribute(a.phase, 1),
    }
    for (const [k, v] of Object.entries(this.bAttr)) { v.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, v) }
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: starVert, fragmentShader: starFrag, uniforms: this.starU, transparent: true, depthTest: false, blending: THREE.AdditiveBlending }))
    this.points.frustumCulled = false
    this.starScene.add(this.points)

    // spikes + bloom: the ~15 brightest stars (by catalogue magnitude, fixed) and the planets/Earth
    const order = stars.map((s, i) => [s.mag, i]).sort((x, y) => x[0] - y[0]).slice(0, BRIGHT_SPIKES).map((x) => x[1])
    this.spikeIdx = [...order, ...Array.from({ length: K }, (_, i) => NS + i)] // planets get bloom, no spikes
    this.nSpike = this.spikeIdx.length
    const M = this.nSpike
    this.sAttr = {
      pos: new Float32Array(M * 3), col: new Float32Array(M * 3), size: new Float32Array(M), alpha: new Float32Array(M), phase: new Float32Array(M), spike: new Float32Array(M),
    }
    const sg = new THREE.BufferGeometry()
    this.sBuf = {
      position: new THREE.BufferAttribute(this.sAttr.pos, 3), aColor: new THREE.BufferAttribute(this.sAttr.col, 3), aSize: new THREE.BufferAttribute(this.sAttr.size, 1),
      aAlpha: new THREE.BufferAttribute(this.sAttr.alpha, 1), aPhase: new THREE.BufferAttribute(this.sAttr.phase, 1), aSpike: new THREE.BufferAttribute(this.sAttr.spike, 1),
    }
    for (const [k, v] of Object.entries(this.sBuf)) { v.setUsage(THREE.DynamicDrawUsage); sg.setAttribute(k, v) }
    this.spikes = new THREE.Points(sg, new THREE.ShaderMaterial({ vertexShader: spikeVert, fragmentShader: spikeFrag, uniforms: this.starU, transparent: true, depthTest: false, blending: THREE.AdditiveBlending }))
    this.spikes.frustumCulled = false
    this.starScene.add(this.spikes)

    // Phobos and Deimos
    this.mAttr = { pos: new Float32Array(6), col: new Float32Array(6), size: new Float32Array(2), alpha: new Float32Array(2), disc: new Float32Array(2), ph: new Float32Array(2), light: new Float32Array(4) }
    const mg = new THREE.BufferGeometry()
    this.mBuf = {
      position: new THREE.BufferAttribute(this.mAttr.pos, 3), aColor: new THREE.BufferAttribute(this.mAttr.col, 3), aSize: new THREE.BufferAttribute(this.mAttr.size, 1),
      aAlpha: new THREE.BufferAttribute(this.mAttr.alpha, 1), aDisc: new THREE.BufferAttribute(this.mAttr.disc, 1), aPhaseAng: new THREE.BufferAttribute(this.mAttr.ph, 1), aLight: new THREE.BufferAttribute(this.mAttr.light, 2),
    }
    for (const [k, v] of Object.entries(this.mBuf)) { v.setUsage(THREE.DynamicDrawUsage); mg.setAttribute(k, v) }
    this.moonPoints = new THREE.Points(mg, new THREE.ShaderMaterial({ vertexShader: moonVert, fragmentShader: moonFrag, uniforms: this.starU, transparent: true, depthTest: false, blending: THREE.AdditiveBlending }))
    this.moonPoints.frustumCulled = false
    this.starScene.add(this.moonPoints)
    this.moons = []
  }

  static dir(alt, az) {
    return [Math.cos(alt * DEG) * Math.sin(az * DEG), Math.sin(alt * DEG), Math.cos(alt * DEG) * Math.cos(az * DEG)]
  }

  /** The moment being shown, kept moving in real time between setTime calls. */
  now() { return this.base ? new Date(this.base.date.getTime() + (performance.now() - this.base.wall)) : new Date() }

  // Recompute the sky for a moment (call every few seconds, or when scrubbing). Writes into the
  // existing buffers: no geometry or material is created here.
  setTime(date) {
    this.base = { date, wall: performance.now() }
    const E = this._ephem(date), { sun, points, stars, rows } = E
    this.ephem = E
    this._bakeSky(sun.alt)
    const lim = this.skyModel.limMag // faintest visible star against this very sky (from its luminance)
    this.limMag = lim
    this.sky = { sun, earth: E.earth, planets: E.planets, date, objects: [], lim, stars }
    const u = this.bg
    u.uSun.value.set(...SkyViewer.dir(sun.alt, sun.az))
    u.uSunAlt.value = sun.alt
    u.uSunSize.value = sun.angularDiameterDeg * DEG
    u.uGal.value.set(rows[0][0], rows[0][1], rows[0][2], rows[1][0], rows[1][1], rows[1][2], rows[2][0], rows[2][1], rows[2][2])
    u.uMW.value = smooth(clamp01((lim - 2.2) / 3.4)) // the band shows once faint stars do

    const a = this.attr
    const horizonFade = (alt) => smooth(clamp01((alt + 0.5) / 2))
    for (let i = 0; i < this.NS; i++) {
      const s = stars[i]
      const d = SkyViewer.dir(s.alt, s.az)
      a.pos[i * 3] = -d[0] * 5; a.pos[i * 3 + 1] = d[1] * 5; a.pos[i * 3 + 2] = d[2] * 5 // three looks down −z with +x right: mirror east/west
      a.size[i] = starSize(s.mag)
      a.alpha[i] = starAlpha(s.mag) * visibility(s.mag, lim) * horizonFade(s.alt) * (s.hidden ? 0 : 1)
    }
    const put = (i, alt, az, mag, color, size, alphaBase) => {
      const d = SkyViewer.dir(alt, az)
      a.pos[i * 3] = -d[0] * 5; a.pos[i * 3 + 1] = d[1] * 5; a.pos[i * 3 + 2] = d[2] * 5
      a.col[i * 3] = color[0]; a.col[i * 3 + 1] = color[1]; a.col[i * 3 + 2] = color[2]
      a.size[i] = size
      a.alpha[i] = alphaBase * visibility(mag, lim) * horizonFade(alt)
    }
    const planetSize = (mag) => Math.min(13, Math.max(3.4, 5.4 - 1.1 * mag))
    const pAlpha = (mag) => Math.min(1, 0.6 + 0.2 * -mag)
    // brightness is estimated, and a planet washes out in a bright sky as the faintest visible magnitude passes it
    points.forEach((p, k) => put(this.NS + k, p.alt, p.az, p.magnitude, p.color, p.hidden ? 0 : planetSize(p.magnitude) + (p.big ?? 0), p.hidden ? 0 : pAlpha(p.magnitude)))
    for (const k of Object.keys(this.bAttr)) this.bAttr[k].needsUpdate = true

    // spikes + bloom layer: copies of the bright entries (position, colour, alpha) with its own size
    const sa = this.sAttr
    this.spikeIdx.forEach((src, j) => {
      sa.pos.set(a.pos.subarray(src * 3, src * 3 + 3), j * 3)
      sa.col.set(a.col.subarray(src * 3, src * 3 + 3), j * 3)
      sa.phase[j] = a.phase[src]
      const mag = src < this.NS ? this.starInfo[src].mag : points[src - this.NS].magnitude
      const isStar = src < this.NS
      sa.spike[j] = isStar ? clamp01(0.55 + 0.4 * (1 - mag) / 2.4) : 0
      sa.size[j] = Math.min(96, (isStar ? 34 : 24) + 16 * clamp01((1.5 - mag) / 5) * (isStar ? 1.6 : 2.2))
      sa.alpha[j] = a.alpha[src] * (isStar ? 0.9 : 0.8)
    })
    for (const k of Object.keys(this.sBuf)) this.sBuf[k].needsUpdate = true

    // objects for labels / cards
    const o = this.sky.objects
    points.forEach((p) => o.push({ id: p.id, name: p.name, kind: p.kind, alt: p.alt, az: p.az, mag: p.magnitude, vis: p.hidden ? 0 : visibility(p.magnitude, lim) * horizonFade(p.alt), data: p.data }))
    this._updateMoons(date)
    this.reveal = Math.max(this.reveal, 0.001)
  }

  /**
   * Conditions link: dust optical depth thickens the sky haze and horizon fog; wind and dust-devil chance set how much
   * dust drifts along the horizon. Cheap and idempotent: the sky table is only rebuilt when tau moves by 0.02 or more.
   * (No dust devils are drawn: only the drifting-dust amount follows the devil chance.)
   */
  setClimate(c) {
    if (!c) return
    this.climate = c
    const tau = Math.min(4, Math.max(0.15, c.tau))
    if (Math.abs(tau - this.tau) >= 0.02) {
      this.tau = tau
      this.ground.U.uBeta.value = tau / DUST.H
      if (this.sky) this._bakeSky(this.sky.sun.alt)
    }
    this.ground.U.uDust.value = Math.min(2, 0.4 + 0.12 * c.windMs + 0.5 * (c.devil ?? 0))
  }

  // Rebuild the baked sky table when the Sun has moved enough to matter (0.02 degrees); in place.
  _bakeSky(alt) {
    if (this.lutAlt !== null && Math.abs(alt - this.lutAlt) < 0.02 && this.lutTau === this.tau) return
    this.lutAlt = alt
    this.lutTau = this.tau
    const m = (this.skyModel = this._model(alt))
    const d = this.lutTex.image.data
    for (let i = 0; i < m.lut.length; i++) d[i] = THREE.DataUtils.toHalfFloat(Math.min(60000, m.lut[i]))
    this.lutTex.needsUpdate = true
    this.bg.uSunColor.value.set(...m.sunColor)
    this.ground.setLight(m)
  }

  // Phobos crosses the sky in ~4 hours, so moons are recomputed every frame from the running clock.
  _updateMoons(date) {
    if (!this.sky) return
    const lim = this.limMag
    const ms = moonsFromSite(this.siteId, date)
    const o = this.sky.objects
    this.sky.moons = ms
    ms.forEach((m, k) => {
      const d = SkyViewer.dir(m.alt, m.az)
      const A = this.mAttr
      A.pos[k * 3] = -d[0] * 5; A.pos[k * 3 + 1] = d[1] * 5; A.pos[k * 3 + 2] = d[2] * 5
      A.col.set(m.color, k * 3)
      A.ph[k] = m.phaseAngleDeg * DEG
      const vis = visibility(m.magnitude, lim) * smooth(clamp01((m.alt + 0.5) / 2))
      A.alpha[k] = Math.min(1, vis) * (m.eclipsed ? 0.25 : 1)
      // disc size in CSS px from its true angular size, never below a visible dot
      const pxPerRad = appHeight() / (2 * Math.tan(this.fov / 2))
      const discPx = Math.max(3.2, m.angularDiameterDeg * DEG * pxPerRad)
      A.size[k] = Math.max(34, discPx * 3.2)
      A.disc[k] = discPx / A.size[k] / 2
      // Sun's direction on screen at this moon, for the lit side
      const p0 = this._projRaw(d), t = this._towardSun(d)
      const p1 = t && this._projRaw(t)
      let lx = 0, ly = 1
      if (p0 && p1) { const dx = p1.x - p0.x, dy = -(p1.y - p0.y), n = Math.hypot(dx, dy) || 1; lx = dx / n; ly = dy / n }
      A.light[k * 2] = lx; A.light[k * 2 + 1] = ly
      // transit occluder for the Sun disc in the background shader
      const occ = this.bg.uOcc.value[k]
      if (m.sunCoverage > 0 && m.alt > 0) occ.set(d[0], d[1], d[2], (m.angularDiameterDeg / 2) * DEG)
      else occ.w = 0
      let ob = o.find((x) => x.id === m.id)
      if (!ob) { ob = { id: m.id, name: m.name, kind: 'moon' }; o.push(ob) }
      Object.assign(ob, { alt: m.alt, az: m.az, mag: m.magnitude, vis: A.alpha[k], data: m })
    })
    for (const k of Object.keys(this.mBuf)) this.mBuf[k].needsUpdate = true
  }

  _towardSun(d) {
    const s = this.bg.uSun.value
    const k = d[0] * s.x + d[1] * s.y + d[2] * s.z
    const t = [s.x - d[0] * k, s.y - d[1] * k, s.z - d[2] * k]
    const n = Math.hypot(...t)
    if (n < 1e-4) return null
    return [d[0] + (t[0] / n) * 0.03, d[1] + (t[1] / n) * 0.03, d[2] + (t[2] / n) * 0.03]
  }

  // screen position (CSS px) of a direction vector, even off-screen; null if behind the view
  _projRaw(d) {
    const fw = [Math.cos(this.pitch) * Math.sin(this.yaw), Math.sin(this.pitch), Math.cos(this.pitch) * Math.cos(this.yaw)]
    const rt = [Math.cos(this.yaw), 0, -Math.sin(this.yaw)]
    const up = [fw[1] * rt[2] - fw[2] * rt[1], fw[2] * rt[0] - fw[0] * rt[2], fw[0] * rt[1] - fw[1] * rt[0]]
    const z = d[0] * fw[0] + d[1] * fw[1] + d[2] * fw[2]
    if (z <= 0.02) return null
    const th = Math.tan(this.fov / 2)
    return {
      x: innerWidth / 2 + (((d[0] * rt[0] + d[1] * rt[1] + d[2] * rt[2]) / z / th) * appHeight()) / 2,
      y: appHeight() / 2 - (((d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) / z / th) * appHeight()) / 2,
    }
  }

  /**
   * The thing nearest a screen point (CSS px), or null: a visible star, planet, Earth, moon or the Sun.
   * Brighter things win ties, so tapping a crowded patch picks the star you most likely meant.
   */
  pick(x, y, radius = 30) {
    if (!this.sky || this.mode === 'photo') return null // the photo has no live sky to tap
    let best = null, bestScore = Infinity
    const consider = (o, alt, az, weight) => {
      const p = this.project(alt, az)
      if (!p) return
      const d = Math.hypot(p.x - x, p.y - y)
      if (d > radius) return
      const score = d - weight
      if (score < bestScore) { bestScore = score; best = o }
    }
    const { sun, objects, stars } = this.sky
    if (sun.alt > -1) {
      const p = this.project(sun.alt, sun.az)
      if (p && Math.hypot(p.x - x, p.y - y) < radius + 14) { best = { kind: 'sun', id: 'sun', name: 'Sun', alt: sun.alt, az: sun.az, data: sun }; bestScore = -100 }
    }
    for (const o of objects) if (o.vis > 0.12 && o.alt > -0.5) consider({ kind: o.kind, id: o.id, name: o.name, alt: o.alt, az: o.az, data: o.data }, o.alt, o.az, 14)
    for (let i = 0; i < this.NS; i++) {
      const st = stars[i]
      if (this.attr.alpha[i] < 0.12 || st.alt < -0.5) continue
      consider({ kind: 'star', id: `star${i}`, name: st.name, alt: st.alt, az: st.az, data: st }, st.alt, st.az, Math.max(0, 5 - st.mag) * 3)
    }
    return best
  }

  /** 0..1: the sleep timer's calm. Slows twinkle and any drifting motion. */
  setCalm(c) { this.calm = clamp01(c) }

  /** '3d' or 'photo' (Jezero only). The heading does not change. Resolves once that view can be drawn. */
  async setMode(mode) {
    if (mode === 'photo') await this.photo.load()
    this.mode = mode
  }

  /** Where Recenter goes back to. */
  setHome(az, alt, fov = 75) { this.home = [az, alt]; this.homeFov = fov * DEG; this.fov = this.targetFov = this.homeFov; this.lookAt(az, alt) }
  recenter() { if (this.home) { this.lookAt(...this.home); this.targetFov = this.homeFov } }

  lookAt(az, alt) {
    this._turning = true; this.vel = [0, 0]
    let d = az * DEG - this.dragYaw
    d = ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI
    this.dragYaw += d
    this.dragPitch = clampPitch(alt * DEG)
  }

  /** Where the viewer is looking: azimuth (deg clockwise from north) and elevation (deg). */
  getLook() { return { az: ((this.yaw / DEG) % 360 + 360) % 360, alt: this.pitch / DEG } }

  // screen position of an az/alt direction, or null
  project(alt, az) {
    const p = this._projRaw(SkyViewer.dir(alt, az))
    if (!p) return null
    return p.x < -30 || p.x > innerWidth + 30 || p.y < -30 || p.y > appHeight() + 30 ? null : p
  }

  _resize() {
    const w = innerWidth, h = appHeight()
    this.renderer.setSize(w, h, false)
    this.canvas.style.width = w + 'px'
    this.canvas.style.height = h + 'px'
    const size = new THREE.Vector2()
    this.renderer.getDrawingBufferSize(size)
    this.bg.uRes.value.copy(size)
    this.cam.aspect = w / h
    this.cam.updateProjectionMatrix()
    this.starU.uPx.value = this.renderer.getPixelRatio()
  }

  _bind() {
    const ptrs = new Map()
    let last = null, pinch = null
    const flick = new Flick()
    this.vel = [0, 0]
    this._down = (e) => {
      if (e.target !== this.canvas) return
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY })
      flick.start(); this.vel = [0, 0]
      if (ptrs.size === 1) { last = { x: e.clientX, y: e.clientY }; this._tap = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false } }
      else this._tap = null
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), fov: this.targetFov }; last = null }
    }
    this._move = (e) => {
      if (!ptrs.has(e.pointerId)) return
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (ptrs.size === 2 && pinch) {
        const [a, b] = [...ptrs.values()]
        this.targetFov = Math.min(95 * DEG, Math.max(28 * DEG, pinch.fov * (pinch.d / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)))))
      } else if (last) {
        if (this._tap && Math.hypot(e.clientX - this._tap.x, e.clientY - this._tap.y) > 9) this._tap.moved = true
        const k = this.fov / appHeight(), dx = -(e.clientX - last.x) * k, dy = (e.clientY - last.y) * k
        if (this._turning) { this._turning = false; this.dragYaw = this.yaw - this.tiltYaw; this.dragPitch = this.pitch - this.tiltPitch } // the finger takes over from where the view is now
        this.dragYaw += dx
        this.dragPitch = clampPitch(this.dragPitch + dy)
        flick.add(dx, dy, performance.now())
        last = { x: e.clientX, y: e.clientY }
      }
    }
    this._up = (e) => {
      const tp = this._tap
      if (tp && !tp.moved && e.type === 'pointerup' && performance.now() - tp.t < 450 && this.onTap) this.onTap(tp.x, tp.y)
      this._tap = null
      if (!ptrs.delete(e.pointerId)) return
      if (ptrs.size < 2) pinch = null
      if (ptrs.size === 1) { const [p] = [...ptrs.values()]; last = { ...p }; flick.start() } // one finger left after a pinch: it goes on dragging
      if (ptrs.size) return
      last = null
      const [x, y] = flick.end(performance.now()); this.vel = [Math.min(1.8, Math.max(-1.8, x)), Math.min(1.2, Math.max(-1.2, y))]
    }
    this._wheel = (e) => { e.preventDefault(); this.targetFov = Math.min(95 * DEG, Math.max(28 * DEG, this.targetFov * Math.exp(e.deltaY * 0.0012))) }
    addEventListener('pointerdown', this._down); addEventListener('pointermove', this._move)
    addEventListener('pointerup', this._up); addEventListener('pointercancel', this._up)
    this.canvas.addEventListener('wheel', this._wheel, { passive: false })
  }

  enableTilt() { return startTilt() }
  disableTilt() { stopTilt() }

  dispose() {
    this._stopLoop?.()
    removeEventListener('resize', this._resize)
    removeEventListener('pointerdown', this._down); removeEventListener('pointermove', this._move)
    removeEventListener('pointerup', this._up); removeEventListener('pointercancel', this._up)
    this.points?.geometry.dispose(); this.spikes?.geometry.dispose(); this.moonPoints?.geometry.dispose()
    this.ground.dispose(); this.photo?.dispose(); this.lutTex.dispose(); this.bgMat.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }

  _loop(now) {
    if (!this._reported) { this._reported = true; const i = { pixelRatio: +this.pixelRatio.toFixed(2), canvas: `${this.canvas.width}x${this.canvas.height}` }; probe.tier({ why: 'start', ...i }); probe.info(i) }
    const dt = Math.max(0, Math.min(0.1, (now - this._last) / 1000)) // after a stall a frame's own time can lie before the last one: never run backwards, it would throw the view far off
    this._last = now
    // motion (twinkle, drifting dust) runs slower as the sleep timer calms the scene
    const speed = 1 - 0.8 * this.calm
    this.time += dt * speed * motionRate(dt)
    this.twTime += dt * speed
    this.starU.uTw.value = (this.reduced ? 0.18 : 1) * (1 - 0.7 * this.calm)
    this.starU.uTwTime.value = this.twTime
    if (this.sky) this._updateMoons(this.now())
    if (this.sky && this.reveal < 1 && this.loaded) this.reveal = Math.min(1, this.reveal + dt / 1.2)
    if (this.vel[0] || this.vel[1]) { // gliding on after a flick
      this.dragYaw += this.vel[0] * dt; this.dragPitch = clampPitch(this.dragPitch + this.vel[1] * dt)
      const f = Math.exp(-dt * 4); this.vel = Math.hypot(...this.vel) < 0.002 ? [0, 0] : [this.vel[0] * f, this.vel[1] * f]
    }
    tiltInto(this)
    if (this._turning && Math.abs(this.dragYaw + this.tiltYaw - this.yaw) + Math.abs(clampPitch(this.dragPitch + this.tiltPitch) - this.pitch) < 0.002) this._turning = false
    const e = follow(dt, this._turning, 7)
    this.yaw += (this.dragYaw + this.tiltYaw - this.yaw) * e
    this.pitch += (clampPitch(this.dragPitch + this.tiltPitch) - this.pitch) * e
    this.fov += (this.targetFov - this.fov) * (1 - Math.exp(-dt * (this._turning ? 6 : 16)))
    const b = this.bg
    b.uYaw.value = this.yaw; b.uPitch.value = this.pitch; b.uFov.value = this.fov; b.uTime.value = this.time
    b.uReveal.value = this.reveal * this.reveal * (3 - 2 * this.reveal)
    // same orientation for the stars
    const fw = new THREE.Vector3(Math.cos(this.pitch) * Math.sin(this.yaw), Math.sin(this.pitch), Math.cos(this.pitch) * Math.cos(this.yaw))
    this.cam.fov = (this.fov / DEG)
    this.cam.updateProjectionMatrix()
    this.cam.position.set(0, 0, 0)
    this.cam.up.set(0, 1, 0)
    this.cam.lookAt(-fw.x, fw.y, fw.z)
    if (this.mode === 'photo' && this.photo.ready) { this.photo.render(); return }
    this.renderer.autoClear = true
    this.renderer.render(this.bgScene, this.bgCam)
    this.renderer.autoClear = false
    this.renderer.render(this.starScene, this.cam)
    this.ground.render(this.yaw, this.pitch, this.fov, innerWidth / appHeight()) // hills and ground cover anything below the horizon
  }
}
