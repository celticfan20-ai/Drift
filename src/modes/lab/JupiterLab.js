// Experiment: Jupiter's sky with takram's three-clouds + three-atmosphere instead of our own
// ray-marcher. Vanilla three + pmndrs `postprocessing`. Visual test only (no sound/stations).
import * as THREE from 'three'
import { createRenderer } from '../../lib/gl/index.js'
import {
  EffectComposer, RenderPass, EffectPass, ToneMappingEffect, ToneMappingMode, Effect, BlendFunction,
} from 'postprocessing'
import { AerialPerspectiveEffect, AtmosphereParameters, PrecomputedTexturesGenerator } from '@takram/three-atmosphere'
import { CloudsEffect } from '@takram/three-clouds'
import * as TC from '@takram/three-clouds'
import { Ellipsoid, STBNLoader, DataTextureLoader, parseUint8Array } from '@takram/three-geospatial'
import { makeJupiterAtmosphere } from './jupiterAtmosphere.js'
import { JupiterWeather } from './weather.js'
import { makeDeck } from './deck.js'
import { SUN_DEG_PER_SEC } from '../drift/jupiter.js'
import { sunAtSite } from '../../lib/astro/site.js'
import { now as astroNow } from '../../lib/astro/clock.js'
import { startLoop } from '../../lib/perf/power.js'

const DEG = Math.PI / 180
const R = 6378137 // planet radius (m). Must equal WGS84 equatorial radius: the clouds library measures camera height against WGS84, so any other radius desyncs it from the sphere intersections
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

// Quality ladder: the auto-picker walks along this. rs = CloudsEffect.resolutionScale (cloud buffer),
// pr = renderer pixel ratio cap. Temporal upscaling stays on for all of them.
export const LEVELS = [
  { name: 'low', preset: 'low', pr: 0.75, rs: 0.6 },
  { name: 'low+', preset: 'low', pr: 1, rs: 0.8 },
  { name: 'medium', preset: 'medium', pr: 1, rs: 0.85 },
  { name: 'high', preset: 'high', pr: 1.5, rs: 1 },
]

const base = import.meta.env.BASE_URL || '/'

// Exposure: sunlight is dimmed 27x in the atmosphere parameters; a real camera (or eye) adapts. We
// give back about 2/3 of that in stops so Jupiter still reads as a dim, dusky place.
const EXPOSURE = 26

export class JupiterLab {
  constructor(canvas, { debug = {}, onStatus } = {}) {
    this.canvas = canvas
    this.debug = debug
    this.onStatus = onStatus || (() => {})
    this.renderer = createRenderer({
      canvas, antialias: false, depth: true, stencil: false, powerPreference: 'high-performance',
    })
    this.renderer.setClearColor(0x000000, 1)
    this.levelIndex = debug.level ?? 2
    this.forced = debug.level !== undefined
    this.pixelRatioBase = Math.min(window.devicePixelRatio || 1, 2)

    this.camAlt = (debug.alt ?? 7) * 1000 // metres above the 1-bar level
    this.camera = new THREE.PerspectiveCamera(72, 1, 20, 2.0e6)
    this.camera.position.set(0, this.camAlt, 0)

    // look
    this.yaw = (debug.yaw ?? 0) * DEG
    this.pitch = (debug.pitch ?? 6) * DEG
    this.dragYaw = this.yaw
    this.dragPitch = this.pitch
    this.tiltYaw = 0
    this.tiltPitch = 0
    this.tiltOn = false

    // clock
    this.time = debug.time ?? 0
    this.fixedSun = debug.sunDeg !== undefined
    this.sunDeg = debug.sunDeg ?? this._realSunDeg()
    this.sunDir = new THREE.Vector3(1, 0.1, 0.16).normalize()

    this.frameMs = 16
    this.frames = 0
    this.window = []
    this.ready = false

    // planet frame: world is y-up with the origin on the 1-bar surface; ECEF is where takram's effects live.
    // world x -> east, y -> up, z -> -north, at (lat 0, lon 0) where up = ECEF +X.
    this.worldToECEF = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1),
    ).setPosition(R, 0, 0)

    this._init()
  }

  _init() {
    const { renderer } = this
    this.atmosphere = this.debug.earth ? new AtmosphereParameters({ bottomRadius: 6378137, topRadius: 6378137 + 60000 }) : makeJupiterAtmosphere()
    this.sphere = new Ellipsoid(R, R, R)

    // --- scene: just the deck (albedo). Clouds and sky come from post-processing.
    this.scene = new THREE.Scene()
    this.deckUniforms = {
      uTime: { value: 0 }, uYaw: { value: 0 }, uPitch: { value: 0 }, uFov: { value: 72 * DEG },
      uCamAlt: { value: this.camAlt / 1000 }, uSunDir: { value: this.sunDir.clone() },
      uFlash: { value: 0 }, uFlashPos: { value: new THREE.Vector2() },
      uPixelAngle: { value: 0.002 }, uCamPos: { value: new THREE.Vector3() },
    }
    this.scene.add(makeDeck(R, this.deckUniforms))

    // --- precomputed atmosphere (re-run with Jupiter's parameters)
    this.generator = new PrecomputedTexturesGenerator(renderer)
    // The generator works in requestIdleCallback slices, which a busy render loop starves, so we hold
    // the loop until it is done (Jupiter's LUTs are computed on-device, ~1 s on a phone-class GPU).
    const t0 = performance.now()
    this.lutPromise = this.generator.update(this.atmosphere).then(() => {
      this.lutMs = Math.round(performance.now() - t0)
      this.onStatus(`atmosphere LUT ${this.lutMs} ms`)
    })
    const textures = this.generator.textures

    // --- aerial perspective: sky + sun/sky light on the deck + atmosphere over everything
    this.aerial = new AerialPerspectiveEffect(this.camera, {
      ...textures,
      ellipsoid: this.sphere,
      correctAltitude: false,
      reconstructNormal: true,
      sky: true, sun: true, moon: false,
      sunLight: true, skyLight: true,
      ground: true,
    }, this.atmosphere)

    // --- clouds
    this.clouds = new CloudsEffect(this.camera, undefined, this.atmosphere)
    Object.assign(this.clouds, textures)
    this.clouds.ellipsoid = this.sphere
    this.clouds.correctAltitude = false
    this._setupCloudTextures()
    // HACK: the cloud shader's beer-shadow-map lookup returns NaN once the sun is below ~17 deg
    // (it poisons every pixel it touches, incl. the temporal history). We want low suns, so
    // switch the BSM lookup off; clouds still self-shadow through the secondary march to the sun.
    const cm = this.clouds.cloudsPass.currentMaterial
    const needle = 'float distanceToTop = getDistanceToShadowTop(rayPosition);'
    if (cm.fragmentShader.includes(needle)) {
      cm.fragmentShader = cm.fragmentShader.replace(needle, needle + ' return 0.0;')
      cm.needsUpdate = true
    }
    this._setupLayers()
    this.clouds.coverage = 0.3
    this.clouds.localWeatherRepeat.setScalar(160) // ~60 km weather tiles
    this.clouds.localWeatherVelocity.set(0.00002, 0)
    this.clouds.shapeRepeat.setScalar(0.00012)
    this.clouds.shapeDetailRepeat.setScalar(0.0021)
    this.clouds.shapeVelocity.set(0.01, 0, 0)
    this.clouds.shapeDetailVelocity.set(0.02, 0, 0)
    this.clouds.turbulenceDisplacement = 600

    // --- composer. Order matters: clouds render into buffers, aerial perspective composites them.
    this.exposure = new Effect(
      'JupiterExposure',
      'uniform float uExposure; void mainImage(const in vec4 c, const in vec2 uv, out vec4 o) { o = vec4(c.rgb * uExposure, c.a); }',
      { blendFunction: BlendFunction.SET, uniforms: new Map([['uExposure', new THREE.Uniform(EXPOSURE)]]) },
    )
    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType })
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.effectPass = new EffectPass(
      this.camera, this.clouds, this.aerial, this.exposure,
      new ToneMappingEffect({ mode: ToneMappingMode.AGX }),
    )
    this.composer.addPass(this.effectPass)

    // wire the cloud buffers into aerial perspective (what R3F's <Atmosphere> does for us)
    const link = () => {
      this.aerial.overlay = this.clouds.atmosphereOverlay
      // NOTE: cloud shadow cascade (atmosphereShadow) renders white on the deck here; left detached
      this.aerial.shadowLength = this.clouds.atmosphereShadowLength
    }
    link()
    this.clouds.events.addEventListener('change', link)

    this.TC = TC
    this._bindInput()
    this._resize = this._resize.bind(this)
    window.addEventListener('resize', this._resize)
    this._applyLevel()
    this._resize()
    this._loop = this._loop.bind(this)
    this.onStatus('computing atmosphere…')
    this.lutPromise.then(() => {
      if (this.disposed) return
      this._last = performance.now()
      this._stopLoop = startLoop(this._loop, { gl: this.renderer.getContext() })
    }).catch((e) => { if (this.disposed) return; console.error(e); this.onStatus('atmosphere failed: ' + (e?.message || 'unknown')) }) // left while it was still computing: nothing to say
  }

  _setupCloudTextures() {
    this.weather = new JupiterWeather()
    this.clouds.localWeatherTexture = this.weather
    const mk3 = (url, n) => new DataTextureLoader(THREE.Data3DTexture, parseUint8Array, {
      width: n, height: n, depth: n, format: THREE.RedFormat,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping,
      colorSpace: THREE.NoColorSpace,
    }).load(url)
    // generic tileable noise volumes from the library's own assets (copied to /public/lab, MIT)
    this.clouds.shapeTexture = mk3(`${base}lab/shape.bin`, 128)
    this.clouds.shapeDetailTexture = mk3(`${base}lab/shape_detail.bin`, 32)
    this.clouds.turbulenceTexture = new THREE.TextureLoader().load(`${base}lab/turbulence.png`, (t) => {
      t.minFilter = THREE.LinearMipMapLinearFilter; t.magFilter = THREE.LinearFilter
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true
    })
    this.clouds.stbnTexture = new STBNLoader().load(`${base}lab/stbn.bin`)
  }

  _setupLayers() {
    // heights in metres above the deck. Four layers max; three used.
    this.clouds.cloudLayers.set([
      // low, broad cumulus field
      {
        channel: 'r', altitude: 400, height: 5200, densityScale: 0.08, shapeAmount: 1, shapeDetailAmount: 1,
        shapeAlteringBias: 0.45, coverageFilterWidth: 0.55, shadow: true,
      },
      // scattered convective towers: tall, dense, top-heavy
      {
        channel: 'g', altitude: 700, height: 16000, densityScale: 0.1, shapeAmount: 1, shapeDetailAmount: 0.8,
        shapeAlteringBias: 0.7, coverageFilterWidth: 0.35, weatherExponent: 1.4, shadow: true,
      },
      // thin high wisps
      {
        channel: 'b', altitude: 17000, height: 1600, densityScale: 0.02, shapeAmount: 0.5, shapeDetailAmount: 0,
        shapeAlteringBias: 0.5, coverageFilterWidth: 0.7, shadow: false,
      },
      { channel: 'a', height: 0 }, // unused fourth layer
    ])
  }

  _realSunDeg() {
    const s = sunAtSite('jupiter', astroNow())
    const alt = s.alt * DEG
    const west = -Math.cos(alt) * Math.sin(s.az * DEG)
    return Math.atan2(Math.sin(alt), west) / DEG
  }

  // ---- input -------------------------------------------------------------
  _bindInput() {
    let drag = null
    this._onDown = (e) => { if (e.target !== this.canvas) return; drag = { x: e.clientX, y: e.clientY, yaw: this.dragYaw, pitch: this.dragPitch } }
    this._onMove = (e) => {
      if (!drag) return
      this.dragYaw = drag.yaw - (e.clientX - drag.x) * 0.0055
      this.dragPitch = clamp(drag.pitch + (e.clientY - drag.y) * 0.0045, -1.2, 1.3)
    }
    this._onUp = () => { drag = null }
    window.addEventListener('pointerdown', this._onDown)
    window.addEventListener('pointermove', this._onMove)
    window.addEventListener('pointerup', this._onUp)
    window.addEventListener('pointercancel', this._onUp)
  }

  async enableTilt() {
    const DOE = window.DeviceOrientationEvent
    if (!DOE) return false
    if (typeof DOE.requestPermission === 'function') {
      try { if ((await DOE.requestPermission()) !== 'granted') return false } catch { return false }
    }
    let b = null
    this._onOrient = (e) => {
      if (e.alpha == null || e.beta == null) return
      if (!b) b = { alpha: e.alpha, beta: e.beta }
      let da = e.alpha - b.alpha
      if (da > 180) da -= 360
      if (da < -180) da += 360
      this.tiltYaw = -da * DEG
      this.tiltPitch = (e.beta - b.beta) * DEG * 0.8
    }
    window.addEventListener('deviceorientation', this._onOrient)
    this.tiltOn = true
    return true
  }

  disableTilt() {
    window.removeEventListener('deviceorientation', this._onOrient)
    this.tiltOn = false; this.tiltYaw = 0; this.tiltPitch = 0
  }

  // ---- quality -----------------------------------------------------------
  _applyLevel() {
    const lv = LEVELS[this.levelIndex]
    this.clouds.qualityPreset = lv.preset
    this.clouds.resolutionScale = lv.rs
    this.pixelRatio = Math.min(this.pixelRatioBase, lv.pr)
    this.renderer.setPixelRatio(this.pixelRatio)
    if (this.composer) this._resize()
  }

  _adapt(ms) {
    if (this.forced) return
    this.window.push(ms)
    if (this.window.length < 45) return
    const avg = this.window.reduce((a, b) => a + b, 0) / this.window.length
    this.window = []
    if (avg > 34 && this.levelIndex > 0) { this.levelIndex--; this._applyLevel() }
    else if (avg < 15 && this.levelIndex < LEVELS.length - 1) { this.levelIndex++; this._applyLevel() }
  }

  _resize() {
    const w = window.innerWidth, h = window.innerHeight
    this.renderer.setSize(w, h, false)
    this.canvas.style.width = w + 'px'
    this.canvas.style.height = h + 'px'
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    const size = new THREE.Vector2()
    this.renderer.getDrawingBufferSize(size)
    this.composer.setSize(w, h, false)
    this.deckUniforms.uPixelAngle.value = (2 * Math.tan((this.camera.fov * DEG) / 2)) / size.y
  }

  // ---- frame -------------------------------------------------------------
  _loop(nowMs) {
    const dt = Math.min(0.1, (nowMs - this._last) / 1000)
    this._last = nowMs
    this.step(dt)
    const t0 = performance.now()
    this.composer.render(dt)
    // CPU-side time only; GPU time shows up as the gap between frames (frameMs)
    this.cpuMs = performance.now() - t0
    this.frameMs += (dt * 1000 - this.frameMs) * 0.1
    this.frames++
    this._adapt(dt * 1000)
    if (!this.ready && this.frames > 3) { this.ready = true }
  }

  step(dt) {
    this.time += dt
    const ease = 1 - Math.exp(-dt * 8)
    this.yaw += (this.dragYaw + this.tiltYaw - this.yaw) * ease
    this.pitch += (this.dragPitch + this.tiltPitch - this.pitch) * ease
    if (this.debug.freeze) { this.yaw = this.dragYaw; this.pitch = this.dragPitch }

    // camera: look direction in the y-up world
    const cp = Math.cos(this.pitch)
    this.camera.position.set(0, this.camAlt + Math.sin(this.time * 0.05) * 120, 0)
    this.camera.lookAt(
      this.camera.position.x + cp * Math.cos(this.yaw),
      this.camera.position.y + Math.sin(this.pitch),
      this.camera.position.z + cp * Math.sin(this.yaw),
    )
    this.camera.updateMatrixWorld()

    // the sun really moves (Jupiter turns once in ~9 h 56 min), unless a debug angle pins it
    if (!this.fixedSun) this.sunDeg -= SUN_DEG_PER_SEC * dt
    const r = this.sunDeg * DEG
    this.sunDir.set(Math.cos(r), Math.sin(r), 0.16).normalize()
    const sunECEF = this.sunDir.clone().transformDirection(this.worldToECEF)
    for (const fx of [this.aerial, this.clouds]) {
      fx.sunDirection.copy(sunECEF)
      fx.worldToECEFMatrix.copy(this.worldToECEF)
    }

    const u = this.deckUniforms
    u.uTime.value = this.time
    u.uYaw.value = this.yaw; u.uPitch.value = this.pitch
    u.uCamAlt.value = this.camAlt / 1000
    u.uSunDir.value.copy(this.sunDir)
  }

  getStats() {
    const lv = LEVELS[this.levelIndex]
    return {
      frameMs: this.frameMs, cpuMs: this.cpuMs ?? 0, level: lv.name, pixelRatio: this.pixelRatio,
      cloudScale: lv.rs, sunDeg: this.sunDeg, alt: this.camAlt / 1000,
    }
  }

  dispose() {
    this.disposed = true
    this._stopLoop?.()
    window.removeEventListener('resize', this._resize)
    window.removeEventListener('pointerdown', this._onDown)
    window.removeEventListener('pointermove', this._onMove)
    window.removeEventListener('pointerup', this._onUp)
    window.removeEventListener('pointercancel', this._onUp)
    this.disableTilt()
    this.composer.dispose()
    this.generator.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
