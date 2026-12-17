// Live Jupiter: lightning on the night side, auroras at both poles, the Galilean moons.
// Everything is cheap on purpose: a handful of uniforms in the cloud shaders, one noise-animated shell, four small spheres.
import * as THREE from 'three'
import { toVec3 } from './geo.js'
import { bandShift, magNorth, RATE_I, RATE_III, GRS_RATE_E } from '../../lib/astro/jovian.js'

const D2R = Math.PI / 180

// ---- shared GLSL: flashes, moon shadows ---------------------------------------------------------------------
export const liveUniforms = () => ({
  uFl: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 1, 0, 0)) }, uFlN: { value: 0 },
  uShd: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 1, 0, 0)) }, uShdK: { value: new THREE.Vector4(0, 0, 0, 0) },
  uBandSh: { value: new THREE.Vector3(0, 0, 0) }, uBand: { value: new THREE.Vector4(RATE_I - RATE_III, GRS_RATE_E, 1.2, 0) },
})
export const liveGlsl = /* glsl */ `
uniform vec4 uFl[8]; uniform int uFlN;
uniform vec4 uShd[4]; uniform vec4 uShdK;
// soft warm glow around each flash: a tight core plus a wide scattered halo
float flashGlow(vec3 n) {
  float g = 0.0;
  for (int i = 0; i < 8; i++) {
    if (i >= uFlN) break;
    float d = 1.0 - dot(n, uFl[i].xyz);
    g += uFl[i].w * (0.8 * exp(-d * 1500.0) + 0.45 * exp(-d * 220.0) + 0.2 * exp(-d * 55.0));
  }
  return g;
}
// the moons' shadows: dark discs with a soft edge, radius in radians
float moonShadow(vec3 n) {
  float s = 0.0;
  for (int i = 0; i < 4; i++) {
    float k = uShdK[i];
    if (k <= 0.0) continue;
    float r2 = uShd[i].w * uShd[i].w;
    float d2 = 2.0 * (1.0 - dot(n, uShd[i].xyz));
    s = max(s, k * (1.0 - smoothstep(r2 * 0.35, r2 * 1.35, d2)));
  }
  return s;
}
// differential rotation: the map is slid east by a latitude-dependent angle (see bandRate in astro/jovian.js)
uniform vec3 uBandSh; // x = rigid shift (revolutions), y = days since the anchor, z unused
uniform vec4 uBand;  // x = equatorial gain (deg/day), y = belt rate, z = pole extra lag, w unused
float shearSmooth(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
float bandShiftRev(float latDeg) {
  float a = abs(latDeg);
  float eq = 1.0 - shearSmooth(6.0, 15.0, a);
  float rate = uBand.x * eq + (uBand.y - uBand.z * shearSmooth(40.0, 75.0, a)) * (1.0 - eq);
  return uBandSh.x + rate * uBandSh.y / 360.0;
}
`

// ---- lightning ----------------------------------------------------------------------------------------------------
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

/**
 * Seeded storm regions (the same places flash again and again), mostly 40-80 degrees both hemispheres
 * (Juno saw lightning clustered near the poles), a few at mid and low latitudes. Flashes are random inside them.
 */
export function makeStorms(seed = 20160705) {
  const r = rng(seed)
  const storms = []
  for (let i = 0; i < 30; i++) {
    const u = r()
    const absLat = u < 0.8 ? 40 + 40 * r() : u < 0.95 ? 18 + 22 * r() : 4 + 12 * r()
    storms.push({ lat: (r() < 0.5 ? -1 : 1) * absLat, lonTex: -180 + 360 * r(), radius: 1.2 + 2.2 * r(), weight: 0.4 + r() })
  }
  return storms
}

export class Lightning {
  constructor(seed = 7) {
    this.storms = makeStorms()
    this.r = rng(seed)
    this.flashes = [] // { pos: Vector3, t0, dur, peak }
    this.pos = Array.from({ length: 8 }, () => new THREE.Vector3())
  }

  /** Spawn flashes for this frame and write the live ones into `uni` (liveUniforms). */
  update(tMs, dtSec, sun, camDir, days, shift0, saver, uni) {
    const r = this.r
    // storms on the visible night side
    const vis = []
    let wsum = 0
    for (const s of this.storms) {
      const lon = s.lonTex + bandShift(s.lat, days, shift0)
      const n = toVec3(s.lat, lon)
      const night = -(n[0] * sun.x + n[1] * sun.y + n[2] * sun.z)
      const face = n[0] * camDir.x + n[1] * camDir.y + n[2] * camDir.z
      if (night > 0.12 && face > -0.05) { vis.push({ s, n }); wsum += s.weight }
    }
    const maxPer = saver ? 3 : 8
    if (vis.length && dtSec > 0) {
      // at most about one flash per second across the whole visible night side: calm, not a storm of sparks
      const rate = Math.min(0.9, 0.05 * vis.length * (wsum / vis.length)) * (saver ? 0.5 : 1)
      let k = rate * dtSec
      while (k > 0) {
        if (r() < k) this._spawn(vis, tMs, saver)
        k -= 1
      }
    }
    this.flashes = this.flashes.filter((f) => tMs - f.t0 < f.dur * 1000 + 40)
    let n = 0
    for (const f of this.flashes) {
      const t = (tMs - f.t0) / 1000
      if (t < 0) continue
      const env = t < 0.07 ? t / 0.07 : Math.exp(-(t - 0.07) / (f.dur * 0.32))
      const w = f.peak * env
      if (w < 0.02 || n >= maxPer) continue
      this.pos[n].copy(f.pos); uni.uFl.value[n].set(f.pos.x, f.pos.y, f.pos.z, w); n++
    }
    uni.uFlN.value = n
    return n
  }

  _spawn(vis, tMs, saver) {
    const r = this.r
    let pick = r() * vis.reduce((a, v) => a + v.s.weight, 0), v = vis[0]
    for (const c of vis) { pick -= c.s.weight; if (pick <= 0) { v = c; break } }
    const cluster = !saver && r() < 0.3 ? 2 + Math.floor(r() * 3) : 1 // sometimes 2-4 flashes in one storm
    const base = new THREE.Vector3(...v.n)
    const up = Math.abs(base.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
    const e1 = new THREE.Vector3().crossVectors(base, up).normalize(), e2 = new THREE.Vector3().crossVectors(base, e1)
    for (let i = 0; i < cluster; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * v.s.radius * D2R
      const p = base.clone().addScaledVector(e1, Math.cos(a) * d).addScaledVector(e2, Math.sin(a) * d).normalize()
      this.flashes.push({ pos: p, t0: tMs + (i ? 80 + r() * 520 : 0), dur: 0.3 + r() * 0.5, peak: 0.7 + 0.5 * r() })
    }
  }
}

// ---- aurora -----------------------------------------------------------------------------------------------------------
const aurVert = /* glsl */ `varying vec3 vN; varying vec3 vP;
void main() { vN = position; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const aurFrag = /* glsl */ `precision highp float;
varying vec3 vN; varying vec3 vP;
uniform vec3 uMag, uIo, uSun, uCam;
uniform float uTime, uLite, uK;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// one oval around the magnetic pole a; returns (ring, edge, glow) intensities
vec3 oval(vec3 n, vec3 a, vec3 fp) {
  float c = clamp(dot(n, a), -1.0, 1.0);
  float colat = acos(c);
  if (colat > 0.62) return vec3(0.0);
  vec3 t1 = normalize(cross(a, abs(a.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
  vec3 t2 = cross(a, t1);
  float az = atan(dot(n, t2), dot(n, t1));
  float egg = 0.022 * cos(az - 1.2) + 0.012 * cos(2.0 * az + 0.5);    // the oval is not a circle and not centred
  float wob = egg + 0.02 * sin(az * 2.0 + uTime * 0.07) + 0.016 * vnoise(vec2(az * 3.0 + 4.0, uTime * 0.05));
  float r0 = 0.272 + wob;
  float d = colat - r0;
  float ring = exp(-pow((d + 0.012) / 0.034, 2.0));                  // blue-violet body of the oval
  float edge = exp(-pow((d - 0.014) / 0.011, 2.0));                  // thin bright pink-white edge on the outer side
  // slow curtains: soft vertical rays that drift along the oval, plus a little flicker
  float curt = 0.72 + 0.28 * sin(az * 26.0 + 5.0 * vnoise(vec2(az * 2.5, uTime * 0.04)) + uTime * 0.3);
  curt = mix(1.0, curt, 1.0 - uLite);
  float flick = 0.9 + 0.1 * sin(uTime * 6.0 + az * 9.0 + vnoise(vec2(az * 6.0, uTime * 0.7)) * 6.0);
  float inner = smoothstep(r0, 0.02, colat) * 0.1 * (0.6 + 0.8 * vnoise(vec2(az * 4.0, colat * 18.0 + uTime * 0.05))); // faint polar cap glow
  float cap = inner * (1.0 - smoothstep(0.0, 0.05, colat));
  float io = exp(-(1.0 - dot(n, fp)) * 3200.0);                      // Io's magnetic footprint: a hot spot on the oval
  return vec3(ring * curt * flick + inner, edge * (0.55 + 0.45 * curt) * flick, io);
}
void main() {
  vec3 n = normalize(vN);
  float sd = dot(n, uSun);
  float night = smoothstep(0.3, -0.25, sd);              // strongest on the night side, faint by day
  float k = 0.2 + 0.8 * night;
  vec3 A = dot(n, uMag) >= 0.0 ? uMag : -uMag;
  float side = dot(n, uMag) >= 0.0 ? 1.0 : -1.0;
  vec3 fp = normalize(uIo - dot(uIo, A) * A);            // same magnetic longitude as Io, on the oval
  fp = normalize(A * cos(0.272) + fp * sin(0.272));
  vec3 o = oval(n, A, fp);
  vec3 V = normalize(uCam - vP);
  float ndv = clamp(dot(n, V), 0.0, 1.0);
  float path = 0.45 + 1.25 * (1.0 - ndv);                // glows at the limb: more emitting air along the line of sight
  vec3 violet = vec3(0.22, 0.18, 1.0), pink = vec3(1.0, 0.38, 0.78), white = vec3(1.0, 0.9, 1.0);
  vec3 col = violet * o.x * 1.25 + mix(pink, white, 0.3) * o.y * 0.9 + white * o.z * 1.8;
  gl_FragColor = vec4(col * k * path * uK, 1.0);
  #include <colorspace_fragment>
}`

export function makeAurora() {
  const mat = new THREE.ShaderMaterial({
    vertexShader: aurVert, fragmentShader: aurFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
    uniforms: {
      uMag: { value: new THREE.Vector3(...magNorth()) }, uIo: { value: new THREE.Vector3(1, 0, 0) }, uSun: { value: new THREE.Vector3(1, 0, 0) },
      uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uLite: { value: 0 }, uK: { value: 1 },
    },
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1.012, 128, 64), mat)
  mesh.renderOrder = 45
  mesh.frustumCulled = false
  return mesh
}

// ---- moons -------------------------------------------------------------------------------------------------------------
const moonVert = /* glsl */ `varying vec3 vN; void main() { vN = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const moonFrag = /* glsl */ `precision highp float; varying vec3 vN;
uniform vec3 uSunL, uCol; uniform float uLit;
void main() {
  float d = max(dot(normalize(vN), uSunL), 0.0);
  vec3 c = uCol * (0.025 + 1.1 * d * uLit);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`

/** Four small lit spheres. `sizeFor(distance)` keeps them a few pixels wide when they are tiny. */
export function makeMoons(defs) {
  return defs.map((m) => {
    const mat = new THREE.ShaderMaterial({ vertexShader: moonVert, fragmentShader: moonFrag, uniforms: { uSunL: { value: new THREE.Vector3(1, 0, 0) }, uCol: { value: new THREE.Vector3(...m.color) }, uLit: { value: 1 } } })
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), mat)
    mesh.frustumCulled = false
    mesh.renderOrder = 10
    mesh.userData.id = m.id
    return mesh
  })
}
