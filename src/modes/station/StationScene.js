import * as THREE from 'three'
import { createRenderer } from '../../lib/gl/index.js'
import { STARS } from '../../lib/astro/stars.data.js'
import { startLoop, getFpsCap, isSaver, isLow, pixelCap } from '../../lib/perf/power.js'
import { probe } from '../../lib/perf/probe.js'
import { now as clockNow } from '../../lib/astro/clock.js'
import { stationSky, horizonDipDeg } from '../../lib/astro/station.js'
import { sceneFrame } from '../globe/geo.js'
import { quadVert, presentFrag } from './shaders.js'
import { sceneFrag, accumFrag } from './cloudShader.js'
import { puffVert, puffFrag } from './puffShader.js'
import { bakePuffAtlas } from './puffBake.js'
import { buildPuffs, packPuffs } from './puffField.js'
import { compositionFor } from './composition.js'
import { photoFrag } from './photoShader.js'
import { gradeFor, sunV, sunAmount, moonsInView } from './grade.js'
import { accurateFrag } from './accurateShader.js'
import { CLOUDS, toLinear, cloudLight, nightAmount, moonRadius, sunRadius } from './accurate.js'
import { skyTable, LUT_W, LUT_H } from '../../lib/astro/skycolor.js'
import { makeNoiseTextures, makeBlueNoise } from '../drift/scene/noiseTex.js'
import { zonalWind } from '../../lib/astro/station.js'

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
  constructor(canvas, { site, onFrame, onThunder, debug = {} }) {
    this.canvas = canvas
    this.site = { ...site }
    if (debug.lat !== undefined) this.site.lat = debug.lat
    this.debug = debug
    this.onFrame = onFrame
    this.renderer = createRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'default', preserveDrawingBuffer: !!debug.keep })
    this.renderer.autoClear = true
    // look: the painted panorama brought to life (default); ?look=puffs = the lit-puff scene (remembered)
    let look = debug.look
    try { if (look) localStorage.setItem('drift.station.look', look); else look = localStorage.getItem('drift.station.look') || undefined } catch { /* private mode */ }
    // colours of the painted look: 'accurate' (computed, default) or 'painted' (the art palette)
    let colors = debug.colors
    try { if (colors) localStorage.setItem('drift.station.colors', colors); else colors = localStorage.getItem('drift.station.colors') } catch { /* private mode */ }
    this.colors = colors === 'painted' ? 'painted' : 'accurate'
    this.photo = look !== 'puffs' && debug.clouds !== 'raymarch' // the painted look is the default; ?look=puffs switches back (remembered)
    this.puff = debug.clouds !== 'raymarch' // lit puffs by default; ?clouds=raymarch keeps the volumetric march
    this.comp = compositionFor(debug.comp)
    this.fov = this.puff ? this.comp.camera.fov : 62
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
      uPix: { value: 0.001 }, uT: { value: 0 }, uSunVis: { value: 0.0015 }, uFrame: { value: 0 }, uSunI: { value: 1 }, uSteps: { value: 84 }, uLightSteps: { value: 5 },
      uU0: { value: 0 }, uKv: { value: 0 }, uStrain: { value: 0 }, uBelt: { value: 0.6 }, uDeepGlow: { value: 0.3 },
      uFlash: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) }, uFlashI: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
      uMoonL: { value: new THREE.Vector3(0, 1, 0) }, uMoonLC: { value: new THREE.Vector3() },
      uHead: { value: 0 }, uVeil: { value: 0 }, uAmbK: { value: 1 }, uPuffK: { value: 1 }, uSoftHz: { value: this.puff ? 1 : 0 },
    }
    if (!this.photo) {
      this.noise = makeNoiseTextures(this.renderer) // Drift's baked 3D noise (about 11 MB), generated once on the GPU
      this.blue = makeBlueNoise(THREE)
      Object.assign(this.U, { uShapeTex: { value: this.noise.shape }, uDetailTex: { value: this.noise.detail }, uWeatherTex: { value: this.noise.weather }, uBlue: { value: this.blue } })
    }
    this.A = { // accumulation pass
      uCur: { value: null }, uCurA: { value: null }, uHist: { value: null }, uHistA: { value: null }, uTexel: { value: new THREE.Vector2() },
      uCamF: this.U.uCamF, uCamR: this.U.uCamR, uCamU: this.U.uCamU, uPF: { value: new THREE.Vector3(0, 0, 1) }, uPR: { value: new THREE.Vector3(1, 0, 0) }, uPU: { value: new THREE.Vector3(0, 1, 0) },
      uTan: this.U.uTan, uPTan: { value: new THREE.Vector2(0.5, 0.7) }, uCamAlt: this.U.uCamAlt, uU0: this.U.uU0, uKv: this.U.uKv, uDT: { value: 0 }, uDStrain: { value: 0 }, uBlend: { value: 0.12 }, uReset: { value: 1 },
    }
    this.matB = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: quadVert, fragmentShader: accumFrag, uniforms: this.A, depthTest: false, depthWrite: false })
    this.cloudT = 0 // seconds of cloud time (the clouds are advanced faster than real time, see TIME_SCALE)
    this.strainT = 0
    this.matA = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: quadVert, fragmentShader: sceneFrag, uniforms: this.U, depthTest: false, depthWrite: false })
    this.P = {
      uTex: { value: null }, uTexel: { value: new THREE.Vector2() }, uExposure: { value: 1 }, uSunScr: { value: new THREE.Vector2(0.5, 0.5) },
      uSunGlow: { value: 0 }, uNightK: { value: 0 }, uDim: { value: 0 }, uGrain: { value: 0.012 }, uRays: { value: 0 }, uAspect: { value: 0.46 }, uSeed: { value: 0 },
    }
    this.matC = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: quadVert, fragmentShader: presentFrag, uniforms: this.P, depthTest: false, depthWrite: false })
    this._buildStars()
    if (this.photo) this._buildPhoto()
    else if (this.puff) this._buildPuffs()

    this.timeScale = debug.speed ?? 8
    this.scale = debug.scale ?? (this.puff ? (isSaver() ? 0.7 : isLow() ? 0.75 : 1.0) : isSaver() ? 0.4 : 0.5)
    this.cur = null
    this.look = { yaw: 0, pitch: 0, ty: 0, tp: 0, drag: false, last: 0 }
    this.heading = 0 // degrees, follows the Sun slowly
    this.sky = null
    this._skyT = 0
    this.frames = 0
    this.dimAmt = 0
    this.flashes = []
    this.nextFlash = performance.now() + (debug.flash === 0 ? 1e12 : 2500)
    this.onThunder = onThunder
    this._bind()
    this.resize()
    this._updateSky(true)
    this.heading = this._targetHeading()
    this.stop = startLoop((t) => this._frame(t), { gl: this.renderer.getContext(), fps: () => this._fps() })
    if (debug.freeze) { this.stop(); this.stop = null }
  }

  // 24-30 fps (the clouds move slowly); once the picture has converged and nothing is happening, 15 fps
  _fps() { return Math.min(getFpsCap(), this.debug.fps ?? (this._calm ? 15 : 30)) }

  // adaptive internal resolution: shrink the low-res target when frames take too long, grow it back when there is room
  _adapt(dtMs) {
    this.U.uSteps.value = this.puff ? 0 : isSaver() ? 54 : 84
    this.U.uLightSteps.value = this.puff ? 0 : isSaver() ? 3 : 5
    if (this.debug.scale !== undefined || this.debug.freeze) return
    const target = 1000 / this._fps()
    this._slow = dtMs > target * 1.45 ? (this._slow || 0) + 1 : Math.max(0, (this._slow || 0) - 1)
    this._fast = dtMs < target * 1.12 ? (this._fast || 0) + 1 : 0
    const maxS = this.puff ? (isSaver() ? 0.8 : isLow() ? 0.85 : 1.0) : isSaver() ? 0.42 : 0.55
    if (this._slow > 12 && this.scale > 0.3) { this.scale = Math.max(0.3, this.scale * 0.9); this._slow = 0; this.resize() }
    else if (this._fast > 240 && this.scale < maxS) { this.scale = Math.min(maxS, this.scale * 1.06); this._fast = 0; this.resize() }
  }

  _buildPuffs() {
    const list = buildPuffs(this.comp, this.site.altKm, isSaver() ? 0.6 : isLow() ? 0.75 : 1)
    this.atlas = bakePuffAtlas(this.renderer)
    this.U.uAtlas = { value: this.atlas.texture }
    const P = packPuffs(list)
    this.puffCount = P.n
    const base = new THREE.PlaneGeometry(2, 2)
    const g = new THREE.InstancedBufferGeometry()
    g.index = base.index; g.setAttribute('position', base.getAttribute('position'))
    g.setAttribute('aCenter', new THREE.InstancedBufferAttribute(P.center, 3))
    g.setAttribute('aSize', new THREE.InstancedBufferAttribute(P.size, 4))
    g.setAttribute('aShape', new THREE.InstancedBufferAttribute(P.shape, 4))
    g.instanceCount = P.n
    this.puffMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: puffVert, fragmentShader: puffFrag, uniforms: this.U, depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    })
    this.puffMesh = new THREE.Mesh(g, this.puffMat); this.puffMesh.frustumCulled = false
    this.puffScene = new THREE.Scene(); this.puffScene.add(this.puffMesh)
  }

  // ---- the painted look: textures, one material, one full-screen draw per frame ----
  _buildPhoto() {
    const ld = new THREE.TextureLoader()
    const tex = (url, srgb) => { const t = ld.load(url, () => { 0 }); t.colorSpace = THREE.NoColorSpace; t.flipY = false; void srgb; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; return t }
    this.photoTex = [tex('/station/photo.webp', true), tex('/station/aux.webp', false)]
    this.IMG = { w: 2576, h: 1032, sunX: 0.681, flashAt: [0.6, 0.8] }
    const v3 = () => ({ value: new THREE.Vector3() })
    this.PH = {
      uPhoto: { value: this.photoTex[0] }, uAux: { value: this.photoTex[1] },
      uT: { value: 0 }, uAspect: { value: 0.46 }, uImgAspect: { value: this.IMG.w / this.IMG.h }, uCenter: { value: new THREE.Vector2(0.66, 0) }, uSway: { value: 0 },
      uFlash: { value: 0 }, uFlashAt: { value: new THREE.Vector2(...this.IMG.flashAt) }, uNight: { value: 0 }, uVw: { value: 1 }, uImgH: { value: 0.2 }, uDim: { value: 0 }, uGrain: { value: 0.012 }, uSeed: { value: 0 },
      uTexel: { value: new THREE.Vector2(1 / this.IMG.w, 1 / this.IMG.h) }, uSharp: { value: 0.7 }, uGrainD: { value: this.debug.grain ?? (isSaver() ? 0 : 0.11) },
      uShadow: v3(), uTop: v3(), uHor: v3(), uLight: v3(), uRim: v3(), uSunCol: v3(), uRimK: { value: 1 },
      uSun: { value: new THREE.Vector2(this.IMG.sunX, 0.5) }, uMotion: { value: 1 }, uSunK: { value: 1 },
      uMoonP: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uMoonCol: { value: [0, 1, 2].map(() => new THREE.Vector4()) },
    }
    this.matP = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: quadVert, fragmentShader: photoFrag, uniforms: this.PH, depthTest: false, depthWrite: false })
    this.fov = 64

    // ---- accurate colours: its own material, sharing the geometry, motion and flash uniforms ----
    const extra = [tex('/station/cloud.webp'), tex('/station/moon-io.webp'), tex('/station/moon-europa.webp'), tex('/station/moon-ganymede.webp')]
    this.photoTex.push(...extra)
    this.skyData = new Uint16Array(LUT_W * LUT_H * 4)
    this.skyTex = new THREE.DataTexture(this.skyData, LUT_W, LUT_H, THREE.RGBAFormat, THREE.HalfFloatType)
    this.skyTex.minFilter = this.skyTex.magFilter = THREE.LinearFilter
    this.photoTex.push(this.skyTex)
    const col = (k) => ({ value: new THREE.Vector3(...toLinear(CLOUDS[k])) })
    const share = ['uPhoto', 'uAux', 'uT', 'uImgAspect', 'uCenter', 'uVw', 'uImgH', 'uSway', 'uFlash', 'uFlashAt', 'uDim', 'uSeed', 'uSharp', 'uMotion', 'uSunK', 'uSun', 'uTexel']
    this.AC = {
      ...Object.fromEntries(share.map((k) => [k, this.PH[k]])),
      uCloud: { value: extra[0] }, uM0: { value: extra[1] }, uM1: { value: extra[2] }, uM2: { value: extra[3] }, uSky: { value: this.skyTex },
      uNight: { value: 0 }, uPx: { value: 0.001 }, uSunR: { value: 0.0008 }, uDirect: v3(), uAmbient: v3(), uDisc: v3(),
      uBrown: col('brown'), uOchre: col('ochre'), uTan_: col('tan'), uCream: col('cream'), uWhite: col('white'),
      uMoonP: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uMoonL: { value: [0, 1, 2].map(() => new THREE.Vector3(0, 0, 1)) },
    }
    this.matAcc = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: quadVert, fragmentShader: accurateFrag, uniforms: this.AC, depthTest: false, depthWrite: false })
  }
  setColors(mode) {
    this.colors = mode === 'painted' ? 'painted' : 'accurate'
    try { localStorage.setItem('drift.station.colors', this.colors) } catch { /* private mode */ }
    this._activeAt = performance.now()
  }
  /** Uniforms for the accurate colours; the sky table is rebuilt only when the Sun has moved. */
  _accurate(vwFill) {
    const A = this.AC, el = this.sky.sun.el
    if (this._skyEl === undefined || Math.abs(el - this._skyEl) > 0.1) {
      this._skyEl = el
      const t = skyTable(el)
      for (let i = 0; i < t.length; i++) this.skyData[i] = THREE.DataUtils.toHalfFloat(t[i])
      this.skyTex.needsUpdate = true
      const L = cloudLight(el)
      A.uDirect.value.set(...L.direct); A.uAmbient.value.set(...L.ambient); A.uDisc.value.set(...L.disc)
      A.uNight.value = nightAmount(el)
    }
    A.uSunR.value = sunRadius(this.sky.sun.radiusDeg)
    A.uPx.value = 1 / (this.H * this.dpr * this.PH.uImgH.value)
    const moons = this._moons = moonsInView(this.sky.moons).map((m) => ({
      ...m, u: this.IMG.sunX - 0.012 + (m.x - 0.5) * vwFill, v: Math.max(0.15, sunV(this.sky.moons.find((k) => k.id === m.id).el)),
    }))
    const slot = { io: 0, europa: 1, ganymede: 2 }
    for (const v of A.uMoonP.value) v.w = 0
    for (const m of moons) {
      const i = slot[m.id], full = this.sky.moons.find((k) => k.id === m.id)
      A.uMoonP.value[i].set(m.u, m.v, moonRadius(full.angRadiusDeg), 1)
      // the Sun as seen on the disc: phase sets how far round, the screen direction toward the Sun sets which side
      const dx = (this.IMG.sunX - m.u) * this.IMG.w / this.IMG.h, dy = sunV(el) - m.v, n = Math.hypot(dx, dy) || 1
      const cz = clamp(2 * full.phase - 1, -1, 1), s = Math.sqrt(1 - cz * cz)
      A.uMoonL.value[i].set((dx / n) * s, (-dy / n) * s, cz)
    }
  }
  /** Painting uv -> CSS px on screen (photo look). */
  _photoScreen(u, v) {
    const vw = this.PH.uVw.value
    const cx = clamp(this.PH.uCenter.value.x, vw * 0.5, 1 - vw * 0.5)
    const x = (u - (cx - vw * 0.5)) / vw
    const y = 0.5 + (v - 0.5) * this.PH.uImgH.value
    return { x: x * this.W, y: y * this.H, vis: x > -0.02 && x < 1.02 }
  }
  /** Zoom steps: the whole painting, a middle view, or filling the screen's height. Tap-tap or the Readouts chip cycles them. */
  cycleZoom() { this.zoomStep = (this.zoomStep ?? 2) === 2 ? 0 : 2; return this.zoomStep } // Fill <-> Fit (the whole picture); the middle step is still reachable with ?zoom=
  _photoFrame(t) {
    const PH = this.PH, L = this.look
    PH.uT.value = this.cloudT / (this.timeScale || 1) // real seconds (the puff look runs the clouds faster)
    PH.uAspect.value = this.W / this.H
    // zoom: 0 = the whole painting fits the width, 1 = it fills the screen's height; eased towards the chosen step
    const asp = this.W / this.H, imgA = this.IMG.w / this.IMG.h
    const vwFill = Math.min(1, asp / imgA)
    const tz = this.debug.zoom ?? [0, 0.5, 1][this.zoomStep ?? 2]
    this._z = (this._z ?? tz) + (tz - (this._z ?? tz)) * 0.08
    PH.uVw.value = Math.exp(this._z * Math.log(vwFill))
    PH.uImgH.value = Math.min(1, asp / (imgA * PH.uVw.value)) * (1 + 0.03 * this._z) // a hair of overscan hides the painting's border rows
    // fixed camera: only a drag moves the view
    PH.uCenter.value.x = (this.debug.pan ?? this.IMG.sunX - 0.012) + L.yaw * 0.006 * (0.3 + this._z)
    PH.uSway.value = Math.sin(t / 1000 * 0.19) * 0.8 + Math.sin(t / 1000 * 0.07 + 1) * 0.6 + L.pitch * 0.05
    const el = this.sky.sun.el, g = gradeFor(el)
    for (const [u, k] of [['uShadow', 'shadow'], ['uTop', 'top'], ['uHor', 'hor'], ['uLight', 'light'], ['uRim', 'rim'], ['uSunCol', 'sun']]) PH[u].value.set(...g[k])
    PH.uRimK.value = g.rimK
    PH.uNight.value = g.night
    PH.uSun.value.set(this.IMG.sunX, sunV(el))
    PH.uSunK.value = sunAmount(el) * (1 - this.sky.sunCover)
    const moons = this._moons = moonsInView(this.sky.moons).map((m) => ({ ...m, u: this.IMG.sunX - 0.012 + (m.x - 0.5) * vwFill, v: m.y }))
    for (let i = 0; i < 3; i++) {
      const m = moons[i]
      if (m) { PH.uMoonP.value[i].set(m.u, m.v, m.r, m.phase); PH.uMoonCol.value[i].set(...m.color, 0.6 + 0.4 * g.night) } else PH.uMoonCol.value[i].w = 0
    }
    PH.uDim.value = this.dimAmt
    PH.uSeed.value = (this.frames % 17) * 3.1
    let fl = 0
    for (const v of this.U.uFlashI.value) fl += Math.max(v.x, v.y, v.z)
    // soften the pulses: quick to brighten, slow to fade
    const want = Math.min(1, fl / 0.07), dt = Math.min(0.1, (t - (this._flT ?? t)) / 1000)
    this._flT = t
    this._fl = (this._fl ?? 0) + (want - (this._fl ?? 0)) * (1 - Math.exp(-dt / (want > (this._fl ?? 0) ? 0.07 : 0.3)))
    PH.uFlash.value = this._fl < 0.005 ? 0 : this._fl * (0.55 + 0.35 * g.night)
    // a flash happens somewhere in the current view, inside the deck, a tower or the cloud bank above the horizon
    const vw = PH.uVw.value, cxv = clamp(PH.uCenter.value.x, vw * 0.5, 1 - vw * 0.5)
    const lf = this.flashes[this.flashes.length - 1]
    if (lf) { if (!lf.u) lf.u = [cxv + (Math.random() - 0.5) * vw * 0.9, 0.55 + Math.random() * 0.32]; PH.uFlashAt.value.set(lf.u[0], lf.u[1]) }
    if (this.colors === 'accurate') this._accurate(vwFill)
    this.renderer.setRenderTarget(null)
    this.quad.material = this.colors === 'accurate' ? this.matAcc : this.matP
    this.renderer.render(this.scene, this.cam)
    this.cpuMs = performance.now() - this._t0
    this.onFrame?.(this)
  }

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
    this._pd = (e) => { id = e.pointerId; x0 = e.clientX; y0 = e.clientY; y1 = L.ty; p1 = L.tp; L.drag = true; try { c.setPointerCapture(id) } catch { /* ignore */ } }
    this._pm = (e) => {
      if (!L.drag || e.pointerId !== id) return
      const k = this.fov / c.clientHeight // degrees per CSS pixel at this field of view
      L.ty = clamp(y1 - (e.clientX - x0) * k * 0.9, -30, 30)
      L.tp = clamp(p1 + (e.clientY - y0) * k * 0.9, -20, 25)
    }
    this._pu = (e) => {
      L.drag = false; L.last = performance.now()
      if (this.photo && e.type === 'pointerup') { // double tap: change zoom
        const n = performance.now(), moved = Math.hypot(e.clientX - x0, e.clientY - y0)
        if (moved < 12 && n - (this._tapAt || 0) < 320) { this.cycleZoom(); this._tapAt = 0 } else if (moved < 12) this._tapAt = n
      }
    }
    c.addEventListener('pointerdown', this._pd); c.addEventListener('pointermove', this._pm)
    c.addEventListener('pointerup', this._pu); c.addEventListener('pointercancel', this._pu)
    this._onResize = () => this.resize()
    window.addEventListener('resize', this._onResize)
  }

  resize() {
    // Installed iOS apps can report a layout viewport a few dozen px short of the screen: size the Station from the real screen height there so no bar shows under the picture
    const standalone = window.navigator.standalone === true || window.matchMedia?.('(display-mode: standalone), (display-mode: fullscreen)').matches
    const sh = Math.max(window.screen.width, window.screen.height), sw = Math.min(window.screen.width, window.screen.height)
    const land = window.innerWidth > window.innerHeight
    const root = document.documentElement
    if (standalone && window.screen.height > 0) root.style.setProperty('--st-h', Math.max(land ? sw : sh, window.innerHeight) + 'px')
    else root.style.removeProperty('--st-h')
    const vv = window.visualViewport
    const w = this.canvas.clientWidth || window.innerWidth, h = Math.round(Math.max(this.canvas.clientHeight || 0, window.innerHeight, vv ? vv.height : 0))
    this.W = w; this.H = h
    this.dpr = pixelCap(2)
    this.renderer.setPixelRatio(this.dpr)
    this.renderer.setSize(w, h, false)
    this.SU.uDpr.value = this.dpr; this.P.uAspect.value = w / h
    this._allocRT()
  }
  _allocRT() {
    if (this.photo) return
    const w = Math.max(64, Math.round(this.W * this.dpr * this.scale)), h = Math.max(64, Math.round(this.H * this.dpr * this.scale))
    if (this.cur && this.cur.width === w && this.cur.height === h) return
    for (const r of [this.cur, ...(this.hist || [])]) r?.dispose()
    const mk = () => new THREE.WebGLRenderTarget(w, h, { count: 2, type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false })
    this.cur = mk(); this.hist = this.puff ? [] : [mk(), mk()]; this.hi = 0 // the puff path has no history buffers
    this.reset = 4
    this.P.uTexel.value.set(1 / w, 1 / h)
    this.A.uTexel.value.set(1 / w, 1 / h)
    this.U.uPix.value = (2 * Math.tan((this.fov * D2R) / 2)) / h
    this.U.uSunVis.value = 1.6 * this.U.uPix.value
  }

  // The view direction: the Sun's azimuth while the Sun is up (re-aimed very slowly), otherwise holds still.
  _targetHeading() {
    const s = this.sky.sun
    if (s.el <= -4) return this.heading
    if (this.puff) { // put the low Sun where the composition wants it on the screen
      const hfov = 2 * Math.atan(Math.tan((this.fov * D2R) / 2) * (this.W / this.H)) / D2R
      return s.az - (this.comp.sun.screen[0] - 0.5) * hfov
    }
    return s.az
  }
  faceSun() { this.look.ty = 0; this.look.tp = 0; this.heading = this._targetHeading() }

  _updateSky(force) {
    const t = performance.now()
    if (!force && t - this._skyT < 500) return
    this._skyT = t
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
    this.exposure = clamp(0.55 / (0.03 + lum * lum), 0.5, 26)
    U.uStarK.value = 1 - smooth(-0.14, -0.02, sinEl)
    U.uCover.value = sky.sunCover
    U.uSunI.value = 1 - sky.sunCover
    // moonlight on the clouds: the best-placed moon, much brighter than real so a night scene is readable (labelled in the sheet)
    const nightK = smooth(0.02, 0.2, -sinEl)
    let best = null, bf = 0
    for (const m of sky.moons) {
      if (m.el < -1) continue
      const lum = 0.3 * m.color[0] + 0.55 * m.color[1] + 0.15 * m.color[2]
      const f = (m.angRadiusDeg / 0.21) ** 2 * m.phase * lum / 0.6 * (m.eclipsedByJupiter ? 0 : 1)
      if (f > bf) { bf = f; best = m }
    }
    if (best) { const d = w(best.enu).normalize(); U.uMoonL.value.copy(d); U.uMoonLC.value.set(best.color[0], best.color[1], best.color[2]).multiplyScalar(0.012 * Math.min(2, bf) * nightK) } else U.uMoonLC.value.set(0, 0, 0)
    this.P.uExposure.value = this.exposure * (this.puff ? (this.comp.camera.exposure ?? 0.7) : 1)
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
    let base = clamp(-6 + Math.max(0, sunEl - 8) * 0.75, -6, 16)
    if (this.puff) { // composition: the horizon sits where the config says; the pitch only rises once the Sun climbs out of the frame
      const dip = horizonDipDeg(this.site.altKm)
      const hp = -dip - (0.5 - this.comp.camera.horizon) * this.fov
      base = clamp(hp + Math.max(0, sunEl - (this.comp.sun.hold - 6)) * 0.8, -12, 18)
    }
    const az = (this.heading + L.yaw + sway * 0.6) * D2R
    const p = (base + L.pitch + Math.sin(t / 1000 * 0.17 + 1) * 0.15) * D2R
    const f = new THREE.Vector3(Math.cos(p) * Math.sin(az), Math.sin(p), Math.cos(p) * Math.cos(az))
    const r = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az))
    const u = new THREE.Vector3().crossVectors(f, r).normalize()
    this.U.uCamF.value.copy(f); this.U.uCamR.value.copy(r); this.U.uCamU.value.copy(u)
    const th2 = Math.tan((this.fov * D2R) / 2) // vertical half-fov
    this.U.uTan.value.set(th2 * (this.W / this.H), th2)
    this.camState = { az: az / D2R, pitch: p / D2R, fov: this.fov }
    this.U.uHead.value = this.heading * D2R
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

  /** Sky for another moment (used by the "next event" search); never touches the live state. */
  skyAt(date) { return stationSky(this.site, date, this.site.altKm) }

  /** Screen position (CSS px) of a tappable hotspot, or null. */
  spotScreen(id) {
    const sky = this.sky
    if (!sky) return null
    if (this.photo && this.IMG) {
      const I = this.IMG
      if (id === 'sun') return this.PH.uSunK.value > 0 ? this._photoScreen(I.sunX, this.PH.uSun.value.y) : null
      if (id === 'moon') return this._moons?.[0] ? this._photoScreen(this._moons[0].u, this._moons[0].v) : null
      if (id === 'towers') return this._photoScreen(0.43, 0.78)
      if (id === 'deck') return this._photoScreen(0.56, 0.86)
      if (id === 'sky') return this._photoScreen(0.45, 0.2)
      return null
    }
    let d = null
    if (id === 'sun') d = sky.sun.el > -1 ? this.dirOf(sky.sun.enu) : null
    else if (id === 'moon') {
      const m = [...sky.moons].filter((x) => x.el > -1.5).sort((a, b) => b.angRadiusDeg - a.angRadiusDeg)[0]
      d = m ? this.dirOf(m.enu) : null
    } else {
      const az = this.camState.az * D2R
      const f = (el, off = 0) => new THREE.Vector3(Math.sin(az + off) * Math.cos(el * D2R), Math.sin(el * D2R), Math.cos(az + off) * Math.cos(el * D2R))
      d = id === 'towers' ? f(1.5, 0.12) : id === 'deck' ? f(-30) : id === 'sky' ? f(34) : null
    }
    return d ? this.project(d) : null
  }

  // ---- lightning ----------------------------------------------------------------------------------------------
  // Three kinds, all at fixed distances in real km, none of them random "screen flashes":
  //  deep: a big storm well below the deck, lighting the undersides and the dark deck (warm white)
  //  shallow: Juno's shallow lightning, inside the ammonia-water clouds not far from the tops (cooler, small, sharp)
  //  distant: a flash on the horizon, hundreds of km away
  spawnFlash(kind, az, hold = false) {
    const r = Math.random
    const cam = this.camState?.az ?? 0
    const a = ((az ?? cam + (r() - 0.5) * 150) * D2R)
    const spec = {
      deep: { dist: 45 + r() * 190, h: -14 + r() * 12, rad: 38 + r() * 30, I: 0.028 + r() * 0.02, col: [1.0, 0.80, 0.58] },
      shallow: { dist: 28 + r() * 110, h: 12 + r() * 16, rad: 10 + r() * 12, I: 0.05 + r() * 0.04, col: [0.78, 0.86, 1.0] },
      distant: { dist: 260 + r() * 420, h: 4 + r() * 18, rad: 110 + r() * 90, I: 0.05 + r() * 0.03, col: [1.0, 0.88, 0.74] },
    }[kind]
    const y = spec.h - this.site.altKm
    const pos = new THREE.Vector3(Math.sin(a) * spec.dist, y, Math.cos(a) * spec.dist)
    const n = 2 + Math.floor(r() * 3)
    const pulses = []
    let tt = 0
    for (let i = 0; i < n; i++) { pulses.push([tt, 0.06 + r() * 0.12, (i === 0 ? 1 : 0.4 + r() * 0.6)]); tt += 0.08 + r() * 0.16 }
    const f = { t0: performance.now(), kind, pos, spec, pulses, hold, dist: Math.hypot(pos.x, pos.z) }
    this.flashes.push(f)
    this.onThunder?.({ strength: kind === 'deep' ? 1.1 : kind === 'shallow' ? 0.8 : 0.9, dist: Math.min(400, f.dist) })
    return f
  }
  _lightning(nowMs) {
    const sunEl = this.sky.sun.el
    if (nowMs > this.nextFlash) {
      const k = Math.random()
      this.spawnFlash(k < 0.5 ? 'deep' : k < 0.8 ? 'shallow' : 'distant')
      const night = sunEl < -3 ? 1 : 0.5
      const rare = this.photo && this.colors === 'accurate' ? 2 : 1
      this.nextFlash = nowMs + (rare * (4000 + Math.random() * 14000)) / night
    }
    const slots = this.U.uFlashI.value, pos = this.U.uFlash.value
    let n = 0, active = false
    this.flashes = this.flashes.filter((f) => f.hold || nowMs - f.t0 < 1400)
    for (const f of this.flashes) {
      if (n >= 6) break
      const t = (nowMs - f.t0) / 1000
      let a = 0
      if (f.hold) a = 1
      else for (const [off, len, amp] of f.pulses) { const x = (t - off) / len; if (x >= 0 && x < 1) a = Math.max(a, amp * Math.pow(1 - x, 1.6) * Math.min(1, x * 12 + 0.1)) }
      if (a < 0.01) continue
      const c = f.spec.col, I = f.spec.I * a * (this.debug.flashGain ?? 1)
      slots[n].set(c[0] * I, c[1] * I, c[2] * I, f.spec.rad)
      pos[n].copy(f.pos)
      n++; active = true
    }
    for (; n < 6; n++) slots[n].set(0, 0, 0, 0)
    this._flashing = active
  }

  /** Debug / screenshots: run n frames synchronously (the loop is stopped with ?freeze). */
  step(n = 1, ms = 33) {
    for (let i = 0; i < n; i++) this._frame((this._lastT || 0) + ms)
    this.renderer.getContext().finish()
    return this.frames
  }

  /** One simulation + render step. `dtMs` is the time since the last drawn frame. */
  _frame(t, force = false) {
    if (this.disposed) return
    const t0 = performance.now()
    const dtMs = this._lastT ? Math.min(100, t - this._lastT) : 33
    this._lastT = t
    this._updateSky(false)
    this._camera(t)
    this.frames++
    this._adapt(dtMs)
    if (this.look.drag || this._flashing || this.dimAmt < 0) this._activeAt = performance.now()
    const calm = performance.now() - (this._activeAt ?? 0) > 8000 && this.frames > 120
    if (calm !== this._calm) probe.idle(calm) // tell the perf lab this slowdown is on purpose
    this._calm = calm
    const U = this.U, A = this.A
    // cloud time: advances faster than real time (real winds would look frozen over minutes); the sleep timer slows it
    const dtc = (dtMs / 1000) * this.timeScale * (1 - 0.8 * this.dimAmt)
    this.cloudT += dtc
    this._wind(dtc)
    this._lightning(performance.now())
    U.uTime.value = this.cloudT
    U.uT.value = this.cloudT
    U.uFrame.value = this.frames
    if (this.photo) { this._t0 = t0; this._photoFrame(t); return }
    this._allocRT()
    // sub-pixel jitter (Halton 2,3) in NDC units of the low-res target
    const hj = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b) } return r }
    const k = 1 + (this.frames % 16)
    U.uJit.value.set((hj(k, 2) - 0.5) * 2 / this.cur.width, (hj(k, 3) - 0.5) * 2 / this.cur.height)
    // pass A: the backdrop (sky, Sun, Moons, the dark deck below) into cur
    this.quad.material = this.matA
    this.renderer.setRenderTarget(this.cur)
    this.renderer.render(this.scene, this.cam)
    let next
    if (this.puff) {
      // lit puffs, back to front, straight on top of the backdrop: no marching, no accumulation
      const sEl = this.sky.sun.el
      U.uVeil.value = smooth(-6, 0.5, sEl) * (1 - smooth(18, 38, sEl)) * (1 - this.sky.sunCover * 0.0)
      this.renderer.autoClear = false
      if (!this.debug.nopuffs) this.renderer.render(this.puffScene, this.cam)
      this.renderer.autoClear = true
      next = this.cur
      this.P.uRays.value = 0.0
    } else {
    // pass B: accumulate with the reprojected history
    const prev = this.hist[this.hi]; next = this.hist[1 - this.hi]
    A.uCur.value = this.cur.textures[0]; A.uCurA.value = this.cur.textures[1]
    A.uHist.value = prev.textures[0]; A.uHistA.value = prev.textures[1]
    A.uReset.value = this.reset > 0 ? 1 : 0
    if (this.reset > 0) this.reset--
    A.uBlend.value = this._flashing ? 0.7 : this.look.drag || this._moved ? 0.4 : this.blend ?? 0.1
    this.quad.material = this.matB
    this.renderer.setRenderTarget(next)
    this.renderer.render(this.scene, this.cam)
    this.hi = 1 - this.hi
    }
    A.uPF.value.copy(U.uCamF.value); A.uPR.value.copy(U.uCamR.value); A.uPU.value.copy(U.uCamU.value); A.uPTan.value.copy(U.uTan.value)
    // present
    this.P.uTex.value = next.textures[0]
    this.SU.uScene.value = next.textures[0]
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

  /** Wind: the camera drifts with the air at its own height, so only shear moves the clouds past it. */
  _wind(dtc) {
    const U = this.U, A = this.A
    U.uU0.value = 0
    U.uKv.value = -0.001 // km/s per km: winds strengthen ~1 m/s per km downward (Galileo), so the deck slides east of the camera
    const perDeg = (zonalWind(this.site.lat + 3) - zonalWind(this.site.lat - 3)) / 6 // m/s per degree of latitude, smoothed over +-3 deg
    const S = perDeg / 1220 / 1000 // 1/s: horizontal shear (1 deg of latitude ~ 1220 km at Jupiter)
    this.strainT += dtc
    const strain = Math.tanh(S * this.strainT) // saturates at 1 so hours-long sessions cannot shear the field to streaks
    A.uDStrain.value = strain - (this._strain || 0)
    this._strain = strain
    U.uStrain.value = strain
    A.uDT.value = dtc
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
    for (const r of [this.cur, ...(this.hist || [])]) r?.dispose()
    this.cur = null; this.hist = []
    this.noise?.dispose(); this.blue?.dispose(); this.atlas?.dispose()
    for (const t of this.photoTex || []) t.dispose()
    for (const m of [this.matA, this.matB, this.matC, this.matP, this.matAcc, this.starMat, this.puffMat]) m?.dispose()
    this.quad.geometry.dispose(); this.stars.geometry.dispose(); this.puffMesh?.geometry.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss() // iOS keeps only a few WebGL contexts: free this one now
  }
}
