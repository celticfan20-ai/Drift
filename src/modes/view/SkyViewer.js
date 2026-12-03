import * as THREE from 'three'
import { sunAtSite, earthFromSite, starsAtSite } from '../../lib/astro/index.js'

const DEG = Math.PI / 180

// The sky over a site, drawn from real ephemerides: a twilight gradient with the
// Martian blue sunset glow around the Sun, the Sun's disc (true angular size),
// stars at their real positions for this world's spin axis, and Earth.
// Azimuth is measured clockwise from north; yaw uses the same convention
// (north = +z, east = +x). When a photo panorama is available it replaces the
// plain ground; `headingDeg` is the compass bearing of the photo's centre.

const bgVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`
const bgFrag = /* glsl */ `
precision highp float;
uniform vec2 uRes; uniform float uYaw, uPitch, uFov, uReveal, uTime;
uniform vec3 uSun;          // unit vector toward the Sun
uniform float uSunAlt;      // degrees
uniform float uSunSize;     // angular diameter, radians
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
void main(){
  vec2 uv = vUv * 2.0 - 1.0; uv.x *= uRes.x / uRes.y;
  float th = tan(uFov * 0.5);
  vec3 fw = vec3(cos(uPitch) * sin(uYaw), sin(uPitch), cos(uPitch) * cos(uYaw));
  vec3 rt = normalize(vec3(cos(uYaw), 0.0, -sin(uYaw)));
  vec3 up = normalize(cross(fw, rt));
  vec3 rd = normalize(fw + uv.x * th * rt + uv.y * th * up);

  float day = smoothstep(-8.0, 8.0, uSunAlt);
  float twil = smoothstep(-20.0, -2.0, uSunAlt) * (1.0 - smoothstep(2.0, 14.0, uSunAlt));
  float h = max(rd.y, 0.0);
  float cosSun = dot(rd, uSun);
  float ang = acos(clamp(cosSun, -1.0, 1.0));

  // butterscotch daytime sky (dust), darker overhead
  vec3 dayHorizon = vec3(0.74, 0.52, 0.36), dayZenith = vec3(0.46, 0.33, 0.24);
  vec3 sky = mix(dayHorizon, dayZenith, pow(h, 0.55)) * day;
  // night: almost black with the faintest warm lift at the horizon
  vec3 night = mix(vec3(0.012, 0.011, 0.016), vec3(0.002, 0.003, 0.008), pow(h, 0.4));
  sky = mix(night, sky, day);
  // the blue Martian sunset: a cool glow centred on the Sun, strongest when it is low
  float blueAmt = (twil * 0.9 + (1.0 - twil) * 0.25 * day * smoothstep(40.0, 0.0, uSunAlt));
  vec3 blue = vec3(0.16, 0.34, 0.78);
  float halo = exp(-ang * 3.2) * 0.8 + exp(-ang * 9.0) * 0.9;
  sky += blue * halo * blueAmt;
  // warm horizon band on the sun side at twilight
  sky += vec3(0.5, 0.26, 0.14) * twil * exp(-h * 9.0) * (0.25 + 0.75 * max(cosSun, 0.0)) * 0.55;
  // the Sun itself
  float r = uSunSize * 0.5;
  float disc = smoothstep(r * 1.15, r * 0.85, ang) * step(-2.0, uSunAlt);
  sky = mix(sky, vec3(1.0, 0.95, 0.88) * 3.0, disc);
  sky += vec3(1.0, 0.86, 0.7) * exp(-max(ang - r, 0.0) * 40.0) * 0.5 * step(-2.0, uSunAlt);

  // ground: dusty regolith, lit by the Sun, fading to the horizon colour
  vec3 col = sky;
  if (rd.y < 0.0) {
    float lit = max(uSun.y, 0.0) * 0.8 + 0.12 * day;
    vec3 g = vec3(0.36, 0.2, 0.12) * (0.25 + lit) * (0.78 + 0.34 * vnoise(rd.xz / max(abs(rd.y), 0.03) * 1.6) + 0.14 * vnoise(rd.xz / max(abs(rd.y), 0.03) * 7.0));
    g = mix(g, vec3(0.004, 0.004, 0.006), 1.0 - day);
    float fade = smoothstep(0.0, -0.12, rd.y);
    vec3 horiz = sky * 0.9 + g * 0.1;
    col = mix(horiz, g, fade);
    col = mix(col, vec3(0.006, 0.005, 0.007), (1.0 - day) * fade);
  }
  col = col / (1.0 + col * 0.35);            // soft shoulder
  col = pow(col, vec3(1.0 / 2.2));
  col *= mix(0.82, 1.0, smoothstep(1.7, 0.4, length(vUv * 2.0 - 1.0)));
  col += (hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * 0.012;
  gl_FragColor = vec4(col * uReveal, 1.0);
}
`

const starVert = /* glsl */ `
attribute float aSize; attribute vec3 aColor; attribute float aAlpha;
varying vec3 vColor; varying float vAlpha;
uniform float uPx;
void main(){ vColor = aColor; vAlpha = aAlpha; gl_PointSize = aSize * uPx; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`
const starFrag = /* glsl */ `
precision highp float; varying vec3 vColor; varying float vAlpha;
void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c);
  float a = smoothstep(0.5, 0.0, d); a = a * a; gl_FragColor = vec4(vColor, a * vAlpha); }
`

function bvToRGB(bv) {
  const t = Math.min(1.8, Math.max(-0.3, bv))
  const r = t < 0.4 ? 0.75 + 0.6 * t : 1
  const b = t < 0.8 ? 1 - 0.55 * Math.max(0, t) : 0.55 - 0.3 * (t - 0.8)
  const g = t < 0.6 ? 0.86 + 0.2 * t : 1 - 0.25 * (t - 0.6)
  return [Math.min(1, r), Math.min(1, g), Math.max(0.35, Math.min(1, b))]
}

export class SkyViewer {
  constructor(canvas, siteId) {
    this.canvas = canvas
    this.siteId = siteId
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.fov = 75 * DEG
    this.targetFov = this.fov
    this.dragYaw = 270 * DEG // start looking west, where Mars's evenings glow
    this.dragPitch = 12 * DEG
    this.yaw = this.dragYaw
    this.pitch = this.dragPitch
    this.reveal = 0
    this.time = 0
    this.tiltOn = false
    this.tiltYaw = 0
    this.tiltPitch = 0
    this.sky = null

    this.bg = {
      uRes: { value: new THREE.Vector2(1, 1) }, uYaw: { value: 0 }, uPitch: { value: 0 }, uFov: { value: this.fov },
      uReveal: { value: 0 }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunAlt: { value: 0 }, uSunSize: { value: 0.006 },
    }
    this.bgScene = new THREE.Scene()
    this.bgScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: bgVert, fragmentShader: bgFrag, uniforms: this.bg, depthTest: false })))
    this.bgCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

    this.cam = new THREE.PerspectiveCamera(75, 1, 0.1, 10)
    this.starScene = new THREE.Scene()
    this.starU = { uPx: { value: 1 } }
    this.points = null

    this._bind()
    this._resize = this._resize.bind(this)
    window.addEventListener('resize', this._resize)
    this._resize()
    this._last = performance.now()
    this._loop = this._loop.bind(this)
    this._raf = requestAnimationFrame(this._loop)
  }

  static dir(alt, az) {
    return [Math.cos(alt * DEG) * Math.sin(az * DEG), Math.sin(alt * DEG), Math.cos(alt * DEG) * Math.cos(az * DEG)]
  }

  // Recompute the sky for a moment (call every few seconds, or when scrubbing).
  setTime(date) {
    const sun = sunAtSite(this.siteId, date)
    const earth = earthFromSite(this.siteId, date)
    const stars = starsAtSite(this.siteId, date, { minAlt: -8, maxMag: 4.6 })
    this.sky = { sun, earth, date }
    const u = this.bg
    u.uSun.value.set(...SkyViewer.dir(sun.alt, sun.az))
    u.uSunAlt.value = sun.alt
    u.uSunSize.value = sun.angularDiameterDeg * DEG
    // stars fade out as the sky brightens; none by day
    const dark = 1 - Math.min(1, Math.max(0, (sun.alt + 14) / 12)) // 1 when sun below −14°, 0 above −2°
    const n = stars.length + 1
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), alpha = new Float32Array(n)
    stars.forEach((s, i) => {
      const d = SkyViewer.dir(s.alt, s.az)
      pos.set([-d[0] * 5, d[1] * 5, d[2] * 5], i * 3) // three looks down −z with +x right: mirror east/west
      col.set(bvToRGB(s.bv), i * 3)
      size[i] = Math.max(2.2, 6.4 - 0.9 * s.mag)
      alpha[i] = Math.min(1, 0.55 + 0.25 * (4.6 - s.mag)) * dark
    })
    // Earth: a bluish point, brightness from its estimated magnitude
    const ed = SkyViewer.dir(earth.alt, earth.az)
    const e = stars.length
    pos.set([-ed[0] * 5, ed[1] * 5, ed[2] * 5], e * 3)
    col.set([0.62, 0.8, 1.0], e * 3)
    size[e] = 11
    alpha[e] = earth.alt > -1 ? Math.min(1, 0.55 + 0.25 * (-earth.magnitude)) * (1 - 0.7 * Math.min(1, Math.max(0, (sun.alt + 2) / 14)) * 0.0) : 0
    if (this.points) { this.starScene.remove(this.points); this.points.geometry.dispose() }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3))
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1))
    g.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1))
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: starVert, fragmentShader: starFrag, uniforms: this.starU, transparent: true, depthTest: false, blending: THREE.AdditiveBlending }))
    this.points.frustumCulled = false
    this.starScene.add(this.points)
    this.reveal = Math.max(this.reveal, 0.001)
  }

  lookAt(az, alt) {
    let d = az * DEG - this.dragYaw
    d = ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI
    this.dragYaw += d
    this.dragPitch = Math.max(-60 * DEG, Math.min(80 * DEG, alt * DEG))
  }

  // screen position of an az/alt direction, or null
  project(alt, az) {
    const d = SkyViewer.dir(alt, az)
    const fw = [Math.cos(this.pitch) * Math.sin(this.yaw), Math.sin(this.pitch), Math.cos(this.pitch) * Math.cos(this.yaw)]
    const rt = [Math.cos(this.yaw), 0, -Math.sin(this.yaw)]
    const up = [fw[1] * rt[2] - fw[2] * rt[1], fw[2] * rt[0] - fw[0] * rt[2], fw[0] * rt[1] - fw[1] * rt[0]]
    const z = d[0] * fw[0] + d[1] * fw[1] + d[2] * fw[2]
    if (z <= 0.05) return null
    const th = Math.tan(this.fov / 2)
    const x = (d[0] * rt[0] + d[1] * rt[1] + d[2] * rt[2]) / z / th
    const y = (d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) / z / th
    const px = innerWidth / 2 + (x * innerHeight) / 2
    const py = innerHeight / 2 - (y * innerHeight) / 2
    return px < -30 || px > innerWidth + 30 || py < -30 || py > innerHeight + 30 ? null : { x: px, y: py }
  }

  _resize() {
    const w = innerWidth, h = innerHeight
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
    this._down = (e) => {
      if (e.target !== this.canvas) return
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (ptrs.size === 1) last = { x: e.clientX, y: e.clientY }
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), fov: this.targetFov }; last = null }
    }
    this._move = (e) => {
      if (!ptrs.has(e.pointerId)) return
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (ptrs.size === 2 && pinch) {
        const [a, b] = [...ptrs.values()]
        this.targetFov = Math.min(95 * DEG, Math.max(28 * DEG, pinch.fov * (pinch.d / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)))))
      } else if (last) {
        const k = this.fov / innerHeight
        this.dragYaw -= (e.clientX - last.x) * k
        this.dragPitch = Math.max(-60 * DEG, Math.min(80 * DEG, this.dragPitch + (e.clientY - last.y) * k))
        last = { x: e.clientX, y: e.clientY }
      }
    }
    this._up = (e) => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; if (!ptrs.size) last = null }
    this._wheel = (e) => { e.preventDefault(); this.targetFov = Math.min(95 * DEG, Math.max(28 * DEG, this.targetFov * Math.exp(e.deltaY * 0.0012))) }
    addEventListener('pointerdown', this._down); addEventListener('pointermove', this._move)
    addEventListener('pointerup', this._up); addEventListener('pointercancel', this._up)
    this.canvas.addEventListener('wheel', this._wheel, { passive: false })
  }

  async enableTilt() {
    const DOE = window.DeviceOrientationEvent
    if (!DOE) return false
    if (typeof DOE.requestPermission === 'function') {
      try { if ((await DOE.requestPermission()) !== 'granted') return false } catch { return false }
    }
    let base = null
    this._orient = (e) => {
      if (e.alpha == null || e.beta == null) return
      if (!base) base = { a: e.alpha, b: e.beta }
      let da = e.alpha - base.a
      if (da > 180) da -= 360
      if (da < -180) da += 360
      this.tiltYaw = -da * DEG
      this.tiltPitch = (e.beta - base.b) * DEG * 0.8
    }
    addEventListener('deviceorientation', this._orient)
    this.tiltOn = true
    return true
  }
  disableTilt() { removeEventListener('deviceorientation', this._orient); this.tiltOn = false; this.tiltYaw = this.tiltPitch = 0 }

  dispose() {
    cancelAnimationFrame(this._raf)
    removeEventListener('resize', this._resize)
    removeEventListener('pointerdown', this._down); removeEventListener('pointermove', this._move)
    removeEventListener('pointerup', this._up); removeEventListener('pointercancel', this._up)
    removeEventListener('deviceorientation', this._orient)
    this.points?.geometry.dispose()
    this.renderer.dispose()
  }

  _loop(now) {
    this._raf = requestAnimationFrame(this._loop)
    const dt = Math.min(0.1, (now - this._last) / 1000)
    this._last = now
    this.time += dt
    if (this.sky && this.reveal < 1) this.reveal = Math.min(1, this.reveal + dt / 2)
    const e = 1 - Math.exp(-dt * 7)
    this.yaw += (this.dragYaw + this.tiltYaw - this.yaw) * e
    this.pitch += (Math.max(-62 * DEG, Math.min(82 * DEG, this.dragPitch + this.tiltPitch)) - this.pitch) * e
    this.fov += (this.targetFov - this.fov) * (1 - Math.exp(-dt * 6))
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
    this.renderer.autoClear = true
    this.renderer.render(this.bgScene, this.bgCam)
    this.renderer.autoClear = false
    this.renderer.render(this.starScene, this.cam)
  }
}
