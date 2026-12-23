import * as THREE from 'three'
import { appHeight } from '../../lib/viewport.js'
import { createRenderer } from '../../lib/gl/index.js'
import { startLoop, pixelCap } from '../../lib/perf/power.js'
import { probe } from '../../lib/perf/probe.js'

const DEG = Math.PI / 180

// A still 360° viewer for wide rover mosaics.
//
// The image is mapped cylindrically (equirectangular: u = heading, v = elevation)
// onto the view rays in a fullscreen shader. Where the mosaic ends above and
// below, it fades into per-column colours sampled from its own top and bottom
// edges, and then into a smooth zenith / nadir gradient, so there is no black
// hole or hard edge anywhere on the sphere.

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`

const fragmentShader = /* glsl */ `
precision highp float;
uniform sampler2D uTex;
uniform sampler2D uEdge;   // 2 rows: row 0 = bottom-edge colour per column, row 1 = top-edge colour
uniform vec3 uZenith;
uniform vec3 uNadir;
uniform vec2 uRes;
uniform float uYaw;
uniform float uPitch;
uniform float uFov;        // vertical fov, radians
uniform float uU0;         // heading offset
uniform float uElTop;      // elevation of the image's top row, radians
uniform float uElBot;      // elevation of the image's bottom row, radians
uniform float uReveal;     // 0..1 fade-in
uniform float uPole;       // 1 = blend the poles to zenith/nadir colour (0 for full-sphere images)
uniform float uTime;
varying vec2 vUv;

const float PI = 3.14159265;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void main() {
  vec2 uv = vUv * 2.0 - 1.0;
  uv.x *= uRes.x / uRes.y;
  float th = tan(uFov * 0.5);
  vec3 fw = vec3(cos(uPitch) * cos(uYaw), sin(uPitch), cos(uPitch) * sin(uYaw));
  vec3 rt = normalize(cross(fw, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(rt, fw);
  vec3 rd = normalize(fw + uv.x * th * rt + uv.y * th * up);

  float phi = atan(rd.z, rd.x);
  float el = asin(clamp(rd.y, -1.0, 1.0));
  float u1 = phi / (2.0 * PI) + uU0;
  float u2 = fract(u1 + 0.5) - 0.5;        // same angle, seam moved to the other side
  // pick the continuous one for texture gradients so the wrap line never shows
  vec2 g1x = dFdx(vec2(u1, 0.0)), g1y = dFdy(vec2(u1, 0.0));
  vec2 g2x = dFdx(vec2(u2, 0.0)), g2y = dFdy(vec2(u2, 0.0));
  bool use1 = abs(g1x.x) + abs(g1y.x) <= abs(g2x.x) + abs(g2y.x);
  float u = use1 ? u1 : u2;
  vec2 dx = use1 ? g1x : g2x;
  vec2 dy = use1 ? g1y : g2y;

  float span = uElTop - uElBot;
  float v = (uElTop - el) / span;          // 0 top .. 1 bottom (image coordinates)
  float vv = 1.0 - v;                      // texture v (flip)
  dx.y = dFdx(vv); dy.y = dFdy(vv);
  vec3 img = textureGrad(uTex, vec2(u, clamp(vv, 0.0005, 0.9995)), dx, dy).rgb;

  // per-column edge colours (heavily blurred in advance), wrapped around
  float ue = fract(u);
  vec3 topC = texture2D(uEdge, vec2(ue, 0.75)).rgb;
  vec3 botC = texture2D(uEdge, vec2(ue, 0.25)).rgb;

  // fade the picture into its edge colour over the last few degrees
  float band = 7.0 * PI / 180.0;
  float inTop = smoothstep(uElTop, uElTop - band, el);
  float inBot = smoothstep(uElBot, uElBot + band, el);
  vec3 col = img;
  col = mix(topC, col, inTop);
  col = mix(botC, col, inBot);

  // past the edges: ease toward a smooth zenith / nadir colour, plus a whisper of grain
  float above = max(el - uElTop, 0.0);
  float below = max(uElBot - el, 0.0);
  col = mix(col, mix(topC, uZenith, smoothstep(0.0, 1.1, above * 2.2)), smoothstep(0.0, 0.18, above));
  col = mix(col, mix(botC, uNadir, smoothstep(0.0, 1.1, below * 2.2)), smoothstep(0.0, 0.18, below));
  // blend the poles across all headings so there is no radial seam
  float pole = smoothstep(1.0, 1.5, abs(el)) * uPole;
  col = mix(col, el > 0.0 ? uZenith : uNadir, pole);

  // very soft vignette + grain (also hides banding in the smooth sky)
  float vig = smoothstep(1.7, 0.4, length(vUv * 2.0 - 1.0));
  col *= mix(0.8, 1.0, vig);
  col += (hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * 0.012;
  col *= uReveal;
  gl_FragColor = vec4(col, 1.0);
}
`

export class PanoramaViewer {
  constructor(canvas, place) {
    this.canvas = canvas
    this.place = place
    this.renderer = createRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace // the image is already display-referred
    this.pixelRatio = pixelCap(1.35)
    this.renderer.setPixelRatio(this.pixelRatio)

    this.fovMin = 28 * DEG
    this.fovMax = 95 * DEG
    this.fov = place.startFov * DEG
    this.targetFov = this.fov
    this.dragYaw = place.startYaw * DEG
    this.dragPitch = place.startPitch * DEG
    this.yaw = this.dragYaw
    this.pitch = this.dragPitch
    this.tiltYaw = 0
    this.tiltPitch = 0
    this.tiltOn = false
    this.velYaw = 0
    this.velPitch = 0
    this.reveal = 0
    this.loaded = false
    this.time = 0

    const span = (360 * place.imageAspectInv) // degrees covered vertically (equirectangular)
    const top = span * place.horizonV
    this.elTop = top * DEG
    this.elBot = (top - span) * DEG

    this.uniforms = {
      uTex: { value: null },
      uEdge: { value: null },
      uZenith: { value: new THREE.Vector3(...place.zenith) },
      uNadir: { value: new THREE.Vector3(...place.nadir) },
      uRes: { value: new THREE.Vector2(1, 1) },
      uYaw: { value: 0 },
      uPitch: { value: 0 },
      uFov: { value: this.fov },
      uU0: { value: place.u0 },
      uElTop: { value: this.elTop },
      uElBot: { value: this.elBot },
      uReveal: { value: 0 },
      uPole: { value: place.fullSphere ? 0 : 1 },
      uTime: { value: 0 },
    }
    const mat = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: this.uniforms, depthTest: false })
    this.scene = new THREE.Scene()
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat))
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

    this._bindInput()
    this._resize = this._resize.bind(this)
    window.addEventListener('resize', this._resize)
    this._resize()
    this._last = performance.now()
    this._loop = this._loop.bind(this)
    this.calm = 0
    this._dirty = 3
    // A still image: the loop wakes at 10 Hz when nothing moves and only draws when it must.
    this._stopLoop = startLoop(this._loop, {
      gl: this.renderer.getContext(),
      fps: () => (this._busy() ? (this.calm > 0.5 ? 15 : 1e9) : 10),
      skip: () => !this._busy(),
      onResume: () => { this._last = performance.now(); this._dirty = 3 },
    })
  }

  /** 0..1: the sleep timer's calm. Late in the fade the frame rate drops further. */
  setCalm(c) { this.calm = Math.max(0, Math.min(1, c)) }

  // true while anything on screen is changing: the reveal, a flick, easing towards a new look
  _busy() {
    return !this.loaded || this.reveal < 1 || this._dirty > 0 || Math.abs(this.velYaw) > 1e-4 || Math.abs(this.velPitch) > 1e-4 ||
      Math.abs(this.dragYaw + this.tiltYaw - this.yaw) > 1e-5 || Math.abs(this.dragPitch + this.tiltPitch - this.pitch) > 1e-5 ||
      Math.abs(this.targetFov - this.fov) > 1e-5
  }

  get maxTexture() {
    return this.renderer.capabilities.maxTextureSize
  }

  // Resolves once the picture is on screen.
  async load(url) {
    const img = await loadImage(url)
    if (this.disposed) return // left the screen while loading: do not touch the dead renderer
    const tex = new THREE.Texture(img)
    tex.colorSpace = THREE.LinearSRGBColorSpace
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.ClampToEdgeWrapping
    tex.minFilter = THREE.LinearMipmapLinearFilter
    tex.magFilter = THREE.LinearFilter
    tex.generateMipmaps = true
    tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    tex.needsUpdate = true
    this.uniforms.uTex.value = tex
    this.uniforms.uEdge.value = makeEdgeTexture(img, this.place)
    this.loaded = true
  }

  dispose() {
    this.disposed = true
    this._stopLoop?.()
    window.removeEventListener('resize', this._resize)
    this._unbindInput()
    window.removeEventListener('deviceorientation', this._onOrient)
    this.uniforms.uTex.value?.dispose()
    this.uniforms.uEdge.value?.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }

  _resize() {
    this._dirty = 3
    const w = window.innerWidth
    const h = appHeight()
    this.renderer.setSize(w, h, false)
    this.canvas.style.width = w + 'px'
    this.canvas.style.height = h + 'px'
    const size = new THREE.Vector2()
    this.renderer.getDrawingBufferSize(size)
    this.uniforms.uRes.value.copy(size)
  }

  // ---- input: drag, pinch, wheel ------------------------------------------
  _bindInput() {
    const pointers = new Map()
    let pinch0 = null
    let last = null
    this._onDown = (e) => {
      if (e.target !== this.canvas) return
      this.canvas.setPointerCapture?.(e.pointerId)
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointers.size === 1) last = { x: e.clientX, y: e.clientY, t: performance.now() }
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()]
        pinch0 = { d: Math.hypot(a.x - b.x, a.y - b.y), fov: this.targetFov }
        last = null
      }
      this.velYaw = this.velPitch = 0
    }
    this._onMove = (e) => {
      if (!pointers.has(e.pointerId)) return
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointers.size === 2 && pinch0) {
        const [a, b] = [...pointers.values()]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        this.targetFov = clamp(pinch0.fov * (pinch0.d / Math.max(d, 1)), this.fovMin, this.fovMax)
      } else if (pointers.size === 1 && last) {
        const k = this.fov / appHeight()
        const dx = e.clientX - last.x
        const dy = e.clientY - last.y
        this.dragYaw -= dx * k
        this.dragPitch = clamp(this.dragPitch + dy * k, -80 * DEG, 80 * DEG)
        const now = performance.now()
        const dt = Math.max(1, now - last.t) / 1000
        this.velYaw = -(dx * k) / dt
        this.velPitch = (dy * k) / dt
        last = { x: e.clientX, y: e.clientY, t: now }
      }
    }
    this._onUp = (e) => {
      pointers.delete(e.pointerId)
      if (pointers.size < 2) pinch0 = null
      if (pointers.size === 0) last = null
      // a flick keeps a little momentum, clamped so it never feels slippery
      this.velYaw = clamp(this.velYaw, -1.2, 1.2)
      this.velPitch = clamp(this.velPitch, -0.8, 0.8)
    }
    this._onWheel = (e) => {
      e.preventDefault()
      this.targetFov = clamp(this.targetFov * Math.exp(e.deltaY * 0.0012), this.fovMin, this.fovMax)
    }
    window.addEventListener('pointerdown', this._onDown)
    window.addEventListener('pointermove', this._onMove)
    window.addEventListener('pointerup', this._onUp)
    window.addEventListener('pointercancel', this._onUp)
    this.canvas.addEventListener('wheel', this._onWheel, { passive: false })
  }

  _unbindInput() {
    window.removeEventListener('pointerdown', this._onDown)
    window.removeEventListener('pointermove', this._onMove)
    window.removeEventListener('pointerup', this._onUp)
    window.removeEventListener('pointercancel', this._onUp)
    this.canvas.removeEventListener('wheel', this._onWheel)
  }

  // Same iOS permission flow as Drift mode.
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

  // Look somewhere (used by hotspot taps): a slow, eased turn.
  lookAt(yawDeg, pitchDeg) {
    let dy = yawDeg * DEG - this.dragYaw
    dy = ((dy + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI
    this.dragYaw += dy
    this.dragPitch = clamp(pitchDeg * DEG, -80 * DEG, 80 * DEG)
    this.velYaw = this.velPitch = 0
  }

  // ---- hotspots -----------------------------------------------------------
  // image coords (u: 0..1 left to right, v: 0 top .. 1 bottom) -> world direction
  dirFromImage(u, v) {
    const phi = (u - this.place.u0) * 2 * Math.PI
    const el = this.elTop - v * (this.elTop - this.elBot)
    return [Math.cos(el) * Math.cos(phi), Math.sin(el), Math.cos(el) * Math.sin(phi)]
  }

  angleFromImage(u, v) {
    const phi = (u - this.place.u0) * 360
    const el = (this.elTop - v * (this.elTop - this.elBot)) / DEG
    return { yaw: phi, pitch: el }
  }

  project(d) {
    const yaw = this.yaw
    const pitch = this.pitch
    const fw = [Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw)]
    const rt = norm(cross(fw, [0, 1, 0]))
    const up = cross(rt, fw)
    const z = dot(d, fw)
    if (z <= 0.05) return null
    const th = Math.tan(this.fov / 2)
    const w = window.innerWidth
    const h = appHeight()
    const x = dot(d, rt) / z / th
    const y = dot(d, up) / z / th
    const px = w / 2 + (x * h) / 2
    const py = h / 2 - (y * h) / 2
    if (px < -40 || px > w + 40 || py < -40 || py > h + 40) return null
    return { x: px, y: py }
  }

  // ---- frame --------------------------------------------------------------
  _loop(now) {
    if (!this._reported) { this._reported = true; probe.tier({ why: 'start', pixelRatio: +this.pixelRatio.toFixed(2), canvas: `${this.canvas.width}x${this.canvas.height}` }); probe.info({ pixelRatio: +this.pixelRatio.toFixed(2), canvas: `${this.canvas.width}x${this.canvas.height}` }) }
    const dt = Math.max(0, Math.min(0.1, (now - this._last) / 1000))
    this._last = now
    this.time += dt
    const u = this.uniforms
    u.uTime.value = this.time

    if (this.loaded && this.reveal < 1) this.reveal = Math.min(1, this.reveal + dt / 2.2)
    u.uReveal.value = easeInOut(this.reveal)

    // gentle inertia after a flick, decaying quickly
    this.dragYaw += this.velYaw * dt
    this.dragPitch = clamp(this.dragPitch + this.velPitch * dt, -80 * DEG, 80 * DEG)
    const decay = Math.exp(-dt * 3.2)
    this.velYaw *= decay
    this.velPitch *= decay

    const ease = 1 - Math.exp(-dt * 7)
    this.yaw += (this.dragYaw + this.tiltYaw - this.yaw) * ease
    this.pitch += (clamp(this.dragPitch + this.tiltPitch, -82 * DEG, 82 * DEG) - this.pitch) * ease
    this.fov += (this.targetFov - this.fov) * (1 - Math.exp(-dt * 6))
    u.uYaw.value = this.yaw
    u.uPitch.value = this.pitch
    u.uFov.value = this.fov

    if (this._dirty > 0) this._dirty--
    this.renderer.render(this.scene, this.camera)
  }
}

// ---- helpers ---------------------------------------------------------------
function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('image failed to load'))
    img.src = url
  })
}

// Per-column colours of the mosaic's own top and bottom edges, averaged over a
// strip and blurred, so the fill beyond the edges matches what is next to it.
function makeEdgeTexture(img, place) {
  const W = 128
  const c = document.createElement('canvas')
  c.width = W
  c.height = 64
  const g = c.getContext('2d', { willReadFrequently: true })
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, 0, 0, W, 64) // heavily downscaled copy
  const px = g.getImageData(0, 0, W, 64).data
  const strip = 3
  const row = (y0) => {
    const out = new Float32Array(W * 3)
    for (let x = 0; x < W; x++) {
      let r = 0, gg = 0, b = 0, n = 0
      for (let y = y0; y < y0 + strip; y++) {
        const i = (y * W + x) * 4
        // skip pure-black fill pixels some mosaics have outside their footprint
        if (px[i] + px[i + 1] + px[i + 2] < 12) continue
        r += px[i]; gg += px[i + 1]; b += px[i + 2]; n++
      }
      out[x * 3] = n ? r / n : -1
      out[x * 3 + 1] = n ? gg / n : -1
      out[x * 3 + 2] = n ? b / n : -1
    }
    return out
  }
  const top = row(1)
  const bot = row(64 - 1 - strip)
  const blur = (a) => {
    const out = new Float32Array(a.length)
    const R = 6
    for (let x = 0; x < W; x++) {
      let r = 0, gg = 0, b = 0, n = 0
      for (let k = -R; k <= R; k++) {
        const j = (((x + k) % W) + W) % W
        if (a[j * 3] < 0) continue
        r += a[j * 3]; gg += a[j * 3 + 1]; b += a[j * 3 + 2]; n++
      }
      const f = n ? 1 / (n * 255) : 0
      out[x * 3] = n ? r * f : place.zenith[0]
      out[x * 3 + 1] = n ? gg * f : place.zenith[1]
      out[x * 3 + 2] = n ? b * f : place.zenith[2]
    }
    return out
  }
  const t = blur(top), bt = blur(bot)
  const data = new Uint8Array(W * 2 * 4)
  for (let x = 0; x < W; x++) {
    for (let k = 0; k < 3; k++) {
      data[x * 4 + k] = Math.round(clamp(bt[x * 3 + k], 0, 1) * 255) // row 0: bottom
      data[(W + x) * 4 + k] = Math.round(clamp(t[x * 3 + k], 0, 1) * 255) // row 1: top
    }
    data[x * 4 + 3] = data[(W + x) * 4 + 3] = 255
  }
  const tex = new THREE.DataTexture(data, W, 2, THREE.RGBAFormat)
  tex.colorSpace = THREE.LinearSRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.minFilter = tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}

function easeInOut(x) {
  return x * x * (3 - 2 * x)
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
