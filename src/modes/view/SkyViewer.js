import * as THREE from 'three'
import { sunAtSite, earthFromSite, starsAtSite } from '../../lib/astro/index.js'
import { planetsFromSite, moonsFromSite, galacticRowsAtSite } from '../../lib/astro/skyobjects.js'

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
uniform mat3 uGal;          // horizon frame -> galactic frame (x to the centre, z to the pole)
uniform float uMW;          // Milky Way visibility 0..1 (from the sky's darkness)
uniform vec4 uOcc[2];       // moons that may cross the Sun: xyz direction, w angular radius (rad)
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float h31(vec3 p){ p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h31(i), h31(i+vec3(1,0,0)), f.x), mix(h31(i+vec3(0,1,0)), h31(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i+vec3(0,0,1)), h31(i+vec3(1,0,1)), f.x), mix(h31(i+vec3(0,1,1)), h31(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm3(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }

// The Milky Way, built in galactic coordinates: a thin disc brightest toward the centre in
// Sagittarius (l = 0), a bulge, patchy structure (fbm), and the Great Rift, the dark dust lane
// that splits the band from Cygnus (l ~ 80) down to the centre. Returns linear colour.
vec3 milkyWay(vec3 rd){
  vec3 g = uGal * rd;
  float bd = degrees(asin(clamp(g.z, -1.0, 1.0)));
  if (abs(bd) > 34.0) return vec3(0.0);
  float ld = degrees(atan(g.y, g.x));                       // -180..180, 0 at the galactic centre
  float aldeg = abs(ld);
  float warp = (fbm3(g * 2.6) - 0.5) * 9.0;                 // the band is not a clean stripe
  float b = bd + warp * 0.55;
  float w = mix(8.5, 5.2, smoothstep(0.0, 100.0, aldeg));
  float disc = exp(-pow(b / w, 2.0));
  float lon = 0.30 + 0.70 * exp(-pow(ld / 58.0, 2.0)) + 0.14 * exp(-pow((ld - 78.0) / 20.0, 2.0)); // Sagittarius, Cygnus
  float bulge = 1.35 * exp(-pow(ld / 26.0, 2.0) - pow(bd / 10.5, 2.0));
  float clump = 0.45 + 0.9 * fbm3(g * 7.0 + 3.0);
  float cloud = 1.0 - 0.55 * smoothstep(0.52, 0.78, fbm3(g * 11.0 + 9.0)) * disc;
  float I = (disc * lon * clump + bulge * (0.7 + 0.5 * fbm3(g * 5.0))) * cloud;
  // the Great Rift: lane a little north of the plane, rising toward the centre (the Dark Horse, Pipe Nebula)
  float laneB = 0.8 + 4.2 * exp(-pow(ld / 16.0, 2.0));
  float mask = smoothstep(-34.0, -8.0, ld) * (1.0 - smoothstep(75.0, 105.0, ld));
  float lane = exp(-pow((bd + warp * 0.3 - laneB) / (2.2 + 1.6 * exp(-pow(ld / 18.0, 2.0))), 2.0));
  lane *= mask * (0.45 + 0.75 * fbm3(g * 8.0 + 21.0));
  I *= 1.0 - clamp(lane, 0.0, 1.0) * 0.82;
  // unresolved stars: fine grain that follows the band
  float grain = pow(h31(floor(g * 330.0)), 14.0) * 5.0;
  I += grain * disc * 0.25 * (0.4 + lon);
  // colour: warm old stars toward the centre, bluer young stars in the arms
  vec3 warm = vec3(1.0, 0.82, 0.58), cool = vec3(0.7, 0.8, 1.0);
  vec3 c = mix(cool, warm, clamp(exp(-pow(ld / 40.0, 2.0)) * 0.9 + bulge * 0.4, 0.0, 1.0));
  return c * I;
}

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
  // the Milky Way, fading toward the horizon (haze) and with the brightening sky
  if (uMW > 0.004 && rd.y > -0.02) sky += milkyWay(rd) * 0.085 * uMW * smoothstep(-0.02, 0.22, rd.y);
  // the Sun itself
  float r = uSunSize * 0.5;
  float disc = smoothstep(r * 1.15, r * 0.85, ang) * step(-2.0, uSunAlt);
  // a moon crossing the Sun is a dark disc in front of it
  for (int i = 0; i < 2; i++) {
    float rm = uOcc[i].w;
    if (rm > 0.0) disc *= 1.0 - smoothstep(rm * 1.08, rm * 0.92, acos(clamp(dot(rd, uOcc[i].xyz), -1.0, 1.0)));
  }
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

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const smooth = (x) => x * x * (3 - 2 * x)
// Faintest magnitude you can see when the Sun is at `alt` degrees (night 6.4 .. full day -3.2).
export function limitingMagnitude(alt) { return 6.4 - 9.6 * smooth(clamp01((alt + 18) / 24)) }
const visibility = (mag, lim) => clamp01((lim - mag) / 1.2)
const starSize = (mag) => Math.max(2.2, 6.4 - 0.9 * mag)
const starAlpha = (mag) => Math.min(1, 0.55 + 0.25 * (4.6 - mag))
const BRIGHT_SPIKES = 15

export class SkyViewer {
  constructor(canvas, siteId) {
    this.canvas = canvas
    this.siteId = siteId
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    const gl = this.renderer.getContext()
    this.maxPt = (gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) || [1, 64])[1]
    this.fov = 75 * DEG
    this.targetFov = this.fov
    this.dragYaw = 270 * DEG // start looking west, where Mars's evenings glow
    this.dragPitch = 12 * DEG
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
    }
    this.bgScene = new THREE.Scene()
    this.bgScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: bgVert, fragmentShader: bgFrag, uniforms: this.bg, depthTest: false })))
    this.bgCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

    this.cam = new THREE.PerspectiveCamera(75, 1, 0.1, 10)
    this.starScene = new THREE.Scene()
    this.starU = { uPx: { value: 1 }, uMaxPt: { value: this.maxPt }, uTw: { value: 1 }, uTwTime: { value: 0 } }
    this._buildPoints()

    this._bind()
    this._resize = this._resize.bind(this)
    window.addEventListener('resize', this._resize)
    this._resize()
    this._last = performance.now()
    this._loop = this._loop.bind(this)
    this._raf = requestAnimationFrame(this._loop)
  }

  // Persistent buffers: built once, then only written into (setTime never rebuilds geometry).
  _buildPoints() {
    const stars = starsAtSite(this.siteId, new Date(), { minAlt: -90, maxMag: 4.8 })
    this.starInfo = stars.map((s) => ({ name: s.name, mag: s.mag, bv: s.bv, ra: s.ra, dec: s.dec }))
    const NS = stars.length
    const N = NS + 4 // + Venus, Jupiter, Saturn, Earth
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
    this.spikeIdx = [...order, NS, NS + 1, NS + 2, NS + 3] // planets get bloom, no spikes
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
    const sun = sunAtSite(this.siteId, date)
    const earth = earthFromSite(this.siteId, date)
    const planets = planetsFromSite(this.siteId, date)
    const stars = starsAtSite(this.siteId, date, { minAlt: -90, maxMag: 4.8 })
    const lim = limitingMagnitude(sun.alt)
    this.limMag = lim
    this.sky = { sun, earth, planets, date, objects: [], lim }
    const u = this.bg
    u.uSun.value.set(...SkyViewer.dir(sun.alt, sun.az))
    u.uSunAlt.value = sun.alt
    u.uSunSize.value = sun.angularDiameterDeg * DEG
    const rows = galacticRowsAtSite(this.siteId, date)
    u.uGal.value.set(rows[0][0], rows[0][1], rows[0][2], rows[1][0], rows[1][1], rows[1][2], rows[2][0], rows[2][1], rows[2][2])
    u.uMW.value = smooth(clamp01((lim - 2.2) / 3.4)) // the band shows once faint stars do

    const a = this.attr
    const horizonFade = (alt) => smooth(clamp01((alt + 0.5) / 2))
    for (let i = 0; i < this.NS; i++) {
      const s = stars[i]
      const d = SkyViewer.dir(s.alt, s.az)
      a.pos[i * 3] = -d[0] * 5; a.pos[i * 3 + 1] = d[1] * 5; a.pos[i * 3 + 2] = d[2] * 5 // three looks down −z with +x right: mirror east/west
      a.size[i] = starSize(s.mag)
      a.alpha[i] = starAlpha(s.mag) * visibility(s.mag, lim) * horizonFade(s.alt)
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
    planets.forEach((p, k) => put(this.NS + k, p.alt, p.az, p.magnitude, p.color, planetSize(p.magnitude), pAlpha(p.magnitude)))
    // Earth is bluish. Its brightness is the Lambert-sphere estimate, and it washes out in a bright sky
    // (visibility drops as the limiting magnitude passes it), which is the daylight fade the old code
    // meant to apply (its "* 0.0" term disabled it).
    put(this.NS + 3, earth.alt, earth.az, earth.magnitude, [0.62, 0.8, 1.0], planetSize(earth.magnitude) + 1, pAlpha(earth.magnitude))
    for (const k of Object.keys(this.bAttr)) this.bAttr[k].needsUpdate = true

    // spikes + bloom layer: copies of the bright entries (position, colour, alpha) with its own size
    const sa = this.sAttr
    this.spikeIdx.forEach((src, j) => {
      sa.pos.set(a.pos.subarray(src * 3, src * 3 + 3), j * 3)
      sa.col.set(a.col.subarray(src * 3, src * 3 + 3), j * 3)
      sa.phase[j] = a.phase[src]
      const mag = src < this.NS ? this.starInfo[src].mag : [planets[0].magnitude, planets[1].magnitude, planets[2].magnitude, earth.magnitude][src - this.NS]
      const isStar = src < this.NS
      sa.spike[j] = isStar ? clamp01(0.55 + 0.4 * (1 - mag) / 2.4) : 0
      sa.size[j] = Math.min(96, (isStar ? 34 : 24) + 16 * clamp01((1.5 - mag) / 5) * (isStar ? 1.6 : 2.2))
      sa.alpha[j] = a.alpha[src] * (isStar ? 0.9 : 0.8)
    })
    for (const k of Object.keys(this.sBuf)) this.sBuf[k].needsUpdate = true

    // objects for labels / cards
    const o = this.sky.objects
    planets.forEach((p) => o.push({ id: p.id, name: p.name, kind: 'planet', alt: p.alt, az: p.az, mag: p.magnitude, vis: visibility(p.magnitude, lim) * horizonFade(p.alt), data: p }))
    o.push({ id: 'earth', name: 'Earth', kind: 'earth', alt: earth.alt, az: earth.az, mag: earth.magnitude, vis: visibility(earth.magnitude, lim) * horizonFade(earth.alt), data: earth })
    this._updateMoons(date)
    this.reveal = Math.max(this.reveal, 0.001)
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
      const pxPerRad = innerHeight / (2 * Math.tan(this.fov / 2))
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
      x: innerWidth / 2 + (((d[0] * rt[0] + d[1] * rt[1] + d[2] * rt[2]) / z / th) * innerHeight) / 2,
      y: innerHeight / 2 - (((d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) / z / th) * innerHeight) / 2,
    }
  }

  /** 0..1: the sleep timer's calm. Slows twinkle and any drifting motion. */
  setCalm(c) { this.calm = clamp01(c) }

  lookAt(az, alt) {
    let d = az * DEG - this.dragYaw
    d = ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI
    this.dragYaw += d
    this.dragPitch = Math.max(-60 * DEG, Math.min(80 * DEG, alt * DEG))
  }

  /** Where the viewer is looking: azimuth (deg clockwise from north) and elevation (deg). */
  getLook() { return { az: ((this.yaw / DEG) % 360 + 360) % 360, alt: this.pitch / DEG } }

  // screen position of an az/alt direction, or null
  project(alt, az) {
    const p = this._projRaw(SkyViewer.dir(alt, az))
    if (!p) return null
    return p.x < -30 || p.x > innerWidth + 30 || p.y < -30 || p.y > innerHeight + 30 ? null : p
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
    this.points?.geometry.dispose(); this.spikes?.geometry.dispose(); this.moonPoints?.geometry.dispose()
    this.renderer.dispose()
  }

  _loop(now) {
    this._raf = requestAnimationFrame(this._loop)
    const dt = Math.min(0.1, (now - this._last) / 1000)
    this._last = now
    // motion (twinkle, drifting dust) runs slower as the sleep timer calms the scene
    const speed = 1 - 0.8 * this.calm
    this.time += dt * speed
    this.twTime += dt * speed
    this.starU.uTw.value = (this.reduced ? 0.18 : 1) * (1 - 0.7 * this.calm)
    this.starU.uTwTime.value = this.twTime
    if (this.sky) this._updateMoons(this.now())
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
