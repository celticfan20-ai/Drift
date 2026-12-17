import * as THREE from 'three'
import { STARS } from '../../lib/astro/stars.data.js'
import { startLoop, getFpsCap, isSaver, pixelCap } from '../../lib/perf/power.js'
import { now as clockNow } from '../../lib/astro/clock.js'
import { stationSky, horizonDipDeg } from '../../lib/astro/station.js'
import { sceneFrame } from '../globe/geo.js'
import { quadVert, sceneFrag, presentFrag } from './shaders.js'

const D2R = Math.PI / 180
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

const starVert = /* glsl */ `
in vec3 aDir; in float aMag; in vec3 aCol;
uniform mat3 uEqj2World; uniform vec3 uCamF, uCamR, uCamU; uniform vec2 uTan; uniform float uDpr; uniform float uK;
out vec3 vCol; out vec2 vUv;
void main() {
  vec3 d = uEqj2World * aDir;
  float z = dot(d, uCamF);
  if (z < 0.05 || d.y < -0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  vec2 ndc = vec2(dot(d, uCamR) / (z * uTan.x), dot(d, uCamU) / (z * uTan.y));
  gl_Position = vec4(ndc, 0.0, 1.0);
  vUv = ndc * 0.5 + 0.5;
  float b = pow(10.0, -0.4 * (aMag - 1.0));
  gl_PointSize = (1.3 + 1.8 * clamp(b, 0.0, 1.0)) * uDpr;
  vCol = aCol * (0.18 + 0.82 * clamp(b * 3.0, 0.0, 1.0)) * uK;
}`
const starFrag = /* glsl */ `
precision highp float;
in vec3 vCol; in vec2 vUv;
uniform sampler2D uScene;
out vec4 outCol;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float a = exp(-dot(q, q) * 3.0);
  float open = texture(uScene, vUv).a;
  outCol = vec4(vCol * a * open, 1.0);
}`

/**
 * The Station scene: ONE fixed point inside Jupiter's atmosphere. The camera never moves; the sky and the clouds do.
 * Pass A draws the scene into a low-resolution HDR target, pass C exposes, tone-maps and upsamples it, then the stars.
 */
export class StationScene {
  constructor(canvas, { site, onFrame, debug = {} }) {
    this.canvas = canvas
    this.site = { ...site }
    if (debug.lat !== undefined) this.site.lat = debug.lat
    this.debug = debug
    this.onFrame = onFrame
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'default', preserveDrawingBuffer: !!debug.keep })
    this.renderer.autoClear = true
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
    this.quad.frustumCulled = false
    this.scene = new THREE.Scene(); this.scene.add(this.quad)
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

    this.U = {
      uCamF: { value: new THREE.Vector3(0, 0, 1) }, uCamR: { value: new THREE.Vector3(1, 0, 0) }, uCamU: { value: new THREE.Vector3(0, 1, 0) },
      uTan: { value: new THREE.Vector2(0.5, 0.7) }, uCamAlt: { value: this.site.altKm }, uTime: { value: 0 }, uJit: { value: new THREE.Vector2() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunRad: { value: 0.00087 }, uSunEl: { value: 0 },
      uMoon: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 1, 0, 0)) }, uMoonC: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(1, 1, 1, 0.5)) },
      uEqj2World: { value: new THREE.Matrix3() }, uStarK: { value: 0 }, uCover: { value: 0 },
    }
    this.matA = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: quadVert, fragmentShader: sceneFrag, uniforms: this.U, depthTest: false, depthWrite: false })
    this.P = {
      uTex: { value: null }, uTexel: { value: new THREE.Vector2() }, uExposure: { value: 1 }, uSunScr: { value: new THREE.Vector2(0.5, 0.5) },
      uSunGlow: { value: 0 }, uNightK: { value: 0 }, uDim: { value: 0 }, uGrain: { value: 0.012 }, uAspect: { value: 0.46 }, uSeed: { value: 0 },
    }
    this.matC = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: quadVert, fragmentShader: presentFrag, uniforms: this.P, depthTest: false, depthWrite: false })
    this._buildStars()

    this.scale = debug.scale ?? (isSaver() ? 0.4 : 0.5)
    this.rt = null
    this.look = { yaw: 0, pitch: 0, ty: 0, tp: 0, drag: false, last: 0 }
    this.heading = 0 // degrees, follows the Sun slowly
    this.sky = null
    this.skyAt = 0
    this.frames = 0
    this.dimAmt = 0
    this._bind()
    this.resize()
    this._updateSky(true)
    this.heading = this._targetHeading()
    this.stop = startLoop((t) => this._frame(t), { gl: this.renderer.getContext(), fps: () => this._fps() })
  }

  _fps() { return Math.min(getFpsCap(), this.debug.fps ?? 30) }

  _buildStars() {
    const n = STARS.length
    const dir = new Float32Array(n * 3), mag = new Float32Array(n), col = new Float32Array(n * 3)
    STARS.forEach(([ra, dec, m, bv], i) => {
      const a = ra * D2R, d = dec * D2R
      dir.set([Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)], i * 3)
      mag[i] = m
      const t = clamp((bv + 0.3) / 2, 0, 1)
      col.set([0.8 + 0.3 * t, 0.9 - 0.1 * Math.abs(t - 0.4), 1.0 - 0.45 * t], i * 3)
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3)); g.setAttribute('aMag', new THREE.BufferAttribute(mag, 1)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 3))
    this.SU = { uEqj2World: this.U.uEqj2World, uCamF: this.U.uCamF, uCamR: this.U.uCamR, uCamU: this.U.uCamU, uTan: this.U.uTan, uDpr: { value: 1 }, uK: { value: 0 }, uScene: { value: null } }
    this.starMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: starVert, fragmentShader: starFrag, uniforms: this.SU, transparent: false, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending })
    this.stars = new THREE.Points(g, this.starMat); this.stars.frustumCulled = false
    this.starScene = new THREE.Scene(); this.starScene.add(this.stars)
  }

  _bind() {
    const c = this.canvas
    const L = this.look
    let id = null, x0 = 0, y0 = 0, y1 = 0, p1 = 0
    c.style.touchAction = 'none'
    c.addEventListener('pointerdown', (e) => { id = e.pointerId; x0 = e.clientX; y0 = e.clientY; y1 = L.ty; p1 = L.tp; L.drag = true; try { c.setPointerCapture(id) } catch { /* ignore */ } })
    c.addEventListener('pointermove', (e) => {
      if (!L.drag || e.pointerId !== id) return
      const k = 62 / c.clientHeight // degrees per CSS pixel at this field of view
      L.ty = clamp(y1 - (e.clientX - x0) * k * 0.9, -30, 30)
      L.tp = clamp(p1 + (e.clientY - y0) * k * 0.9, -20, 25)
    })
    const up = () => { L.drag = false; L.last = performance.now() }
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up)
    this._onResize = () => this.resize()
    window.addEventListener('resize', this._onResize)
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight
    this.W = w; this.H = h
    this.dpr = pixelCap(2)
    this.renderer.setPixelRatio(this.dpr)
    this.renderer.setSize(w, h, false)
    this.SU.uDpr.value = this.dpr; this.P.uAspect.value = w / h
    this._allocRT()
  }
  _allocRT() {
    const w = Math.max(64, Math.round(this.W * this.dpr * this.scale)), h = Math.max(64, Math.round(this.H * this.dpr * this.scale))
    if (this.rt && this.rt.width === w && this.rt.height === h) return
    this.rt?.dispose()
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false })
    this.P.uTexel.value.set(1 / w, 1 / h)
    this.P.uTex.value = this.rt.texture
    this.SU.uScene.value = this.rt.texture
  }

  // The view direction: the Sun's azimuth while the Sun is up (re-aimed very slowly), otherwise holds still.
  _targetHeading() {
    const s = this.sky.sun
    return s.el > -4 ? s.az : this.heading
  }
  faceSun() { this.look.ty = 0; this.look.tp = 0; this.heading = this.sky.sun.az }

  _updateSky(force) {
    const t = performance.now()
    if (!force && t - this.skyAt < 500) return
    this.skyAt = t
    const date = this.date = clockNow()
    const sky = this.sky = stationSky(this.site, date, this.site.altKm)
    const U = this.U
    const w = (v) => new THREE.Vector3(v[0], v[2], v[1]) // ENU -> world (x east, y up, z north)
    const sd = w(sky.sun.enu).normalize()
    U.uSunDir.value.copy(sd)
    U.uSunRad.value = sky.sun.radiusDeg * D2R
    U.uSunEl.value = sky.sun.el * D2R
    sky.moons.forEach((m, i) => {
      const d = w(m.enu).normalize()
      const visible = m.el > -horizonDipDeg(this.site.altKm) - m.angRadiusDeg
      U.uMoon.value[i].set(d.x, d.y, d.z, visible ? m.angRadiusDeg * D2R : 0)
      U.uMoonC.value[i].set(m.color[0], m.color[1], m.color[2], m.phase)
    })
    // J2000 equatorial -> world, from the same frame the Globe and the Sun use
    const f = sceneFrame('jupiter', date)
    const fr = sky.frame
    const cols = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((e) => {
      const s = f(e) // scene axes
      const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
      return [dot(s, fr.east), dot(s, fr.up), dot(s, fr.north)] // world (e, u, n)
    })
    U.uEqj2World.value.set(cols[0][0], cols[1][0], cols[2][0], cols[0][1], cols[1][1], cols[2][1], cols[0][2], cols[1][2], cols[2][2])
    // light level -> exposure (the eye adapts), star visibility
    const sinEl = Math.sin(sky.sun.el * D2R)
    const lum = smooth(-0.30, 0.2, sinEl)
    this.exposure = clamp(0.7 / (0.03 + lum * lum), 0.65, 26)
    U.uStarK.value = 1 - smooth(-0.14, -0.02, sinEl)
    U.uCover.value = sky.sunCover
    this.P.uExposure.value = this.exposure * (1 - 0.0)
  }

  _camera(t) {
    const L = this.look
    if (!L.drag) { const k = performance.now() - L.last > 700 ? 1 - Math.exp(-0.9 / 3) : 0; L.ty -= L.ty * k * 0.5; L.tp -= L.tp * k * 0.5 }
    L.yaw += (L.ty - L.yaw) * 0.25; L.pitch += (L.tp - L.pitch) * 0.25
    // slow follow of the Sun's azimuth
    const th = this._targetHeading()
    let d = ((th - this.heading + 540) % 360) - 180
    this.heading += clamp(d, -0.05, 0.05)
    const sway = Math.sin(t / 1000 * 0.21) * 0.25 // a very slight breathing sway, degrees
    const sunEl = this.sky.sun.el
    const base = clamp(-6 + Math.max(0, sunEl - 8) * 0.75, -6, 16)
    const az = (this.heading + L.yaw + sway * 0.6) * D2R
    const p = (base + L.pitch + Math.sin(t / 1000 * 0.17 + 1) * 0.15) * D2R
    const f = new THREE.Vector3(Math.cos(p) * Math.sin(az), Math.sin(p), Math.cos(p) * Math.cos(az))
    const r = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az))
    const u = new THREE.Vector3().crossVectors(f, r).normalize()
    this.U.uCamF.value.copy(f); this.U.uCamR.value.copy(r); this.U.uCamU.value.copy(u)
    const th2 = Math.tan((62 * D2R) / 2) // vertical half-fov
    this.U.uTan.value.set(th2 * (this.W / this.H), th2)
    this.camState = { az: az / D2R, pitch: p / D2R, fov: 62 }
  }

  /** Screen position (CSS px) of a world direction, or null when behind the camera. */
  project(dirWorld) {
    const d = dirWorld, U = this.U
    const z = d.dot(U.uCamF.value)
    if (z <= 0.02) return null
    const x = d.dot(U.uCamR.value) / (z * U.uTan.value.x), y = d.dot(U.uCamU.value) / (z * U.uTan.value.y)
    return { x: (x * 0.5 + 0.5) * this.W, y: (-y * 0.5 + 0.5) * this.H, vis: Math.abs(x) < 1.1 && Math.abs(y) < 1.1 }
  }
  dirOf(enu) { return new THREE.Vector3(enu[0], enu[2], enu[1]).normalize() }

  setDim(d) { this.dimAmt = d }

  _frame(t) {
    const t0 = performance.now()
    this._updateSky(false)
    this._camera(t)
    this.frames++
    const U = this.U
    U.uTime.value = t / 1000
    this._allocRT()
    this.quad.material = this.matA
    this.renderer.setRenderTarget(this.rt)
    this.renderer.render(this.scene, this.cam)
    // present
    this.renderer.setRenderTarget(null)
    const sd = U.uSunDir.value
    const sp = this.project(sd)
    this.P.uSunScr.value.set(sp ? sp.x / this.W : -5, sp ? 1 - sp.y / this.H : -5)
    this.P.uSunGlow.value = sp && sd.y > -0.03 ? smooth(-0.03, 0.04, sd.y) * (1 - this.sky.sunCover) : 0
    this.P.uDim.value = this.dimAmt
    this.P.uSeed.value = (this.frames % 17) * 3.1
    this.quad.material = this.matC
    this.renderer.render(this.scene, this.cam)
    this.SU.uK.value = U.uStarK.value * 0.9 * (1 - this.dimAmt)
    if (this.SU.uK.value > 0.01) {
      this.renderer.autoClear = false
      this.renderer.render(this.starScene, this.cam)
      this.renderer.autoClear = true
    }
    this.cpuMs = performance.now() - t0
    this.onFrame?.(this)
  }

  dispose() {
    this.stop?.()
    window.removeEventListener('resize', this._onResize)
    this.rt?.dispose(); this.matA.dispose(); this.matC.dispose(); this.starMat.dispose(); this.stars.geometry.dispose()
    this.renderer.dispose()
  }
}
