// Bakes the Station's cloud panoramas (run through bake.mjs, never shipped). A slow, many-sample ray march through a
// procedural cloud field, seen from the Station's fixed point. Nothing here is a picture of a sky: only how much light
// from five directions reaches each point, so the app can light the clouds from the real Sun at any moment.
import * as THREE from 'three'
import { makeNoiseTextures } from '../../src/modes/drift/scene/noiseTex.js'

const vert = 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }'
const frag = /* glsl */ `
precision highp float; precision highp sampler3D;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform sampler3D uShape, uDetail; uniform sampler2D uEnv;
uniform vec2 uSize, uElev; uniform float uExt, uLayer, uPass; uniform vec2 uOff;
const float PI = 3.14159265, RJ = 71000.0;
float fb3(vec3 v){ return v.x * 0.55 + v.y * 0.3 + v.z * 0.15; }
float env(vec2 p){ return texture(uEnv, p / (2.0 * uExt) + 0.5).r; }
float up(vec3 p){ return p.y + dot(p.xz, p.xz) / (2.0 * RJ); }   // height above the camera level, along the curve of the planet
float dens(vec3 p, float E, float h, float lod){
  float k = uLayer;                                            // 0 deck, 1 towers
  float d = E - h;
  float A1 = mix(5.0, 11.0, k), A2 = mix(2.4, 6.0, k), A3 = mix(0.8, 1.3, k);
  if (d < -(A1 + A2 + A3) * 0.55) return 0.0;
  vec3 q = p + vec3(13.0, 40.0, 7.0);
  d += (textureLod(uShape, q / 52.0, 0.0).r - 0.62) * A1 * 1.6;
  d += (fb3(textureLod(uShape, q.zxy / 26.0, lod).gba) - 0.52) * A2 * 1.7;
  if (d < -A3) return 0.0;
  d += (fb3(textureLod(uDetail, q / 6.2, lod).rgb) - 0.52) * A3 * 1.9;
  d += (fb3(textureLod(uDetail, q.yzx / 1.9, lod + 0.5).rgb) - 0.52) * 0.42;
  return clamp(d / 0.55, 0.0, 1.0) * mix(1.0, smoothstep(-9.5, -4.5, h + (textureLod(uShape, q / 40.0, 0.0).g - 0.5) * 5.0), k);
}
float sig(){ return 2.2; }
float tauTo(vec3 p, vec3 l, float j){
  float t = 0.0, s = 0.22, a = 0.0;
  for (int i = 0; i < 11; i++) { float m = t + s * (0.35 + 0.5 * j); vec3 q = p + l * m; a += dens(q, env(q.xz), up(q), 0.0) * s; t += s; s *= 1.62; if (a > 9.0) break; }
  return a * sig();
}
// several scatterings, cheaply: each octave sees a thinner cloud (Wrenninge)
float reach(float tau){ return (exp(-tau) + 0.55 * exp(-tau * 0.32) + 0.34 * exp(-tau * 0.09)) / 1.89; }
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main(){
  vec2 px = gl_FragCoord.xy + uOff - 0.5 + vec2(h12(vec2(uPass, 1.7)), h12(vec2(uPass, 5.1)));
  float az = px.x / uSize.x * 2.0 * PI, el = mix(uElev.x, uElev.y, px.y / uSize.y) * PI / 180.0;
  vec3 rd = vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el));
  float j = fract(h12(gl_FragCoord.xy + uOff) + uPass * 0.618034), j2 = fract(h12(gl_FragCoord.yx + uOff + 9.0) + uPass * 0.754877);
  float t = mix(2.5, 6.0, uLayer), T = 1.0, D = 0.0, W = 0.0; float acc[6]; for (int i = 0; i < 6; i++) acc[i] = 0.0;
  t += j * 0.15;
  float tMax = uLayer > 0.5 ? 300.0 : 900.0;
  for (int i = 0; i < 900; i++) {
    vec3 p = rd * t; float h = up(p), E = env(p.xz);
    float lod = clamp(log2(t * 0.0016 / 0.2), 0.0, 5.0);
    float d = h > 48.0 ? 0.0 : dens(p, E, h, lod);
    float fine = max(0.07, t * 0.0018);
    if (d > 0.002) {
      float a = 1.0 - exp(-d * sig() * fine);
      float s0 = reach(tauTo(p, normalize(vec3(1.0, 0.16, 0.0)), j2)), s1 = reach(tauTo(p, normalize(vec3(0.0, 0.16, 1.0)), j2));
      float s2 = reach(tauTo(p, normalize(vec3(-1.0, 0.16, 0.0)), j2)), s3 = reach(tauTo(p, normalize(vec3(0.0, 0.16, -1.0)), j2));
      float s4 = reach(tauTo(p, vec3(0.0, 1.0, 0.0), j2));
      float open = clamp(0.5 + (h - E) / 14.0, 0.0, 1.0);                                // deep between towers: less sky
      float ao = (0.55 * s4 + 0.1125 * (s0 + s1 + s2 + s3)) * mix(0.55, 1.0, open);
      float w = T * a;
      acc[0] += w * s0; acc[1] += w * s1; acc[2] += w * s2; acc[3] += w * s3; acc[4] += w * s4; acc[5] += w * ao;
      D += w * log2(t); W += w; T *= 1.0 - a;
      if (T < 0.006) break;
      t += fine;
    } else {
      float gap = (h - E) - 9.0 * mix(0.7, 1.0, uLayer);
      t += max(fine * 1.3, min(gap * 0.5, t * 0.014));
    }
    if (t > tMax || (h < -40.0) || (rd.y > 0.0 && h > 48.0) || (uLayer > 0.5 && h < -13.0 && rd.y < 0.0)) break;
  }
  float iw = W > 1e-4 ? 1.0 / W : 0.0;
  // sums are kept weighted by coverage so passes average correctly
  o0 = vec4(acc[0], acc[1], acc[2], acc[3]); o1 = vec4(acc[4], acc[5], W, D * iw * W / 10.0);
}`

// ---- where the clouds stand: a height map seen from above, centred on the Station (km) ----
const N = 2048
function rng(a) { return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
function noise(seed) {
  const r = rng(seed), g = Float32Array.from({ length: 65536 }, () => r())
  return (x, y) => { const X = Math.floor(x), Y = Math.floor(y), f = x - X, h = y - Y, u = f * f * (3 - 2 * f), v = h * h * (3 - 2 * h), q = (a, b) => g[((b & 255) << 8) | (a & 255)]; return (q(X, Y) * (1 - u) + q(X + 1, Y) * u) * (1 - v) + (q(X, Y + 1) * (1 - u) + q(X + 1, Y + 1) * u) * v }
}
export function envelope(layer) {
  const ext = layer ? 320 : 950, a = new Float32Array(N * N), n = noise(layer ? 4 : 9), r = rng(layer ? 1234 : 77), list = []
  if (layer) {
    // towers: a few near and tall, more behind them; gaps are left so the sky and far deck show
    const near = [[307, 70, 19, 24], [338, 120, 24, 24], [238, 92, 15, 15], [250, 190, 18, 10], [15, 74, 17, 17], [52, 130, 26, 27], [92, 58, 13, 12], [118, 112, 22, 23], [160, 80, 16, 16], [196, 60, 12, 10], [205, 140, 28, 26], [228, 118, 16, 12]]
    for (const [az, d, R, top] of near) list.push([az, d, R, top])
    const west = (az) => az > 252 && az < 288 // kept low, so the setting Sun has an open horizon
    for (let i = 0; i < 34; i++) { const az = r() * 360; list.push([az, 90 + 190 * r(), 7 + 12 * r(), west(az) ? -5 : 2 + 13 * r() * r()]) }
    for (let i = 0; i < 26; i++) { const az = r() * 360; list.push([az, 30 + 70 * r(), 4 + 6 * r(), west(az) ? -6 : -4 + 6 * r()]) }
  } else for (let i = 0; i < 260; i++) list.push([r() * 360, 230 + 560 * r(), 10 + 26 * r(), -2 + 17 * r() * r()])
  const T = list.flatMap(([az, d, R, top0]) => {
    const top = Math.min(top0, -13 + 2 * R, az > 252 && az < 288 ? -7 : 99) // no thin pegs; low in the west
    const A = az * Math.PI / 180, x = Math.sin(A) * d, z = Math.cos(A) * d, out = [[x, z, R, top]]
    // shoulders round each main column, so it grows like a cumulus and not like a cone
    const m = Math.round(4 + R / 4)
    for (let i = 0; i < m; i++) { const b = r() * 6.283, q = R * (0.5 + 0.6 * r()); out.push([x + Math.cos(b) * q, z + Math.sin(b) * q, R * (0.35 + 0.3 * r()), -6 + (top + 6) * (0.25 + 0.55 * r())]) }
    // and a skirt of low cumulus where it leaves the deck
    if (layer) for (let i = 0; i < m * 2; i++) { const b = r() * 6.283, q = R * (0.9 + 0.9 * r()); out.push([x + Math.cos(b) * q, z + Math.sin(b) * q, R * (0.25 + 0.35 * r()), Math.min(top, -11 + R * (0.15 + 0.35 * r()))]) }
    return out
  })
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = ((i + 0.5) / N * 2 - 1) * ext, z = ((j + 0.5) / N * 2 - 1) * ext
    a[j * N + i] = layer ? -60 : -9.5 + 5 * (n(x / 90, z / 38) - 0.5) + 4.5 * (n(x / 34 + 9, z / 20) - 0.5) + 2 * (n(x / 11, z / 9 + 4) - 0.5) - 9 * Math.max(0, n(x / 120 + 40, z / 34 + 3) - 0.62) / 0.38
  }
  for (const [x, z, R, top] of T) {
    const c = (v) => Math.floor((v / ext + 1) / 2 * N), i0 = Math.max(0, c(x - R)), i1 = Math.min(N - 1, c(x + R)), j0 = Math.max(0, c(z - R)), j1 = Math.min(N - 1, c(z + R))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const X = ((i + 0.5) / N * 2 - 1) * ext, Z = ((j + 0.5) / N * 2 - 1) * ext, d = Math.hypot(X - x, Z - z) / R
      if (d < 1) { const base = -14, h = base + (top - base) * Math.pow(1 - Math.pow(d, 2.1), 0.85); const k = j * N + i; if (h > a[k]) a[k] = h }
    }
  }
  return { a, ext }
}

window.bake = async ({ layer, w, h, e0, e1, passes }) => {
  const canvas = document.createElement('canvas'), r = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' })
  const noiseT = makeNoiseTextures(r), E = envelope(layer)
  const envT = new THREE.DataTexture(E.a, N, N, THREE.RedFormat, THREE.FloatType); r.getContext().getExtension('OES_texture_float_linear'); envT.minFilter = envT.magFilter = THREE.LinearFilter; envT.needsUpdate = true
  const TILE = 256, rt = new THREE.WebGLRenderTarget(TILE, TILE, { count: 2, type: THREE.FloatType, depthBuffer: false })
  r.getContext().getExtension('EXT_float_blend')
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: frag, depthTest: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    uniforms: { uShape: { value: noiseT.shape }, uDetail: { value: noiseT.detail }, uEnv: { value: envT }, uSize: { value: new THREE.Vector2(w, h) }, uElev: { value: new THREE.Vector2(e0, e1) }, uExt: { value: E.ext }, uLayer: { value: layer }, uPass: { value: 0 }, uOff: { value: new THREE.Vector2() } } })
  const sc = new THREE.Scene(); sc.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m)); const cam = new THREE.Camera()
  const out = [new Uint8Array(w * h * 4), new Uint8Array(w * h * 4)], buf = [new Float32Array(TILE * TILE * 4), new Float32Array(TILE * TILE * 4)]
  r.autoClear = false; r.setClearColor(0, 0)
  for (let y = 0; y < h; y += TILE) for (let x = 0; x < w; x += TILE) {
    m.uniforms.uOff.value.set(x, y)
    r.setRenderTarget(rt); r.clear()
    for (let p = 0; p < passes; p++) { m.uniforms.uPass.value = p; r.render(sc, cam) }
    for (const k of [0, 1]) await r.readRenderTargetPixelsAsync(rt, 0, 0, TILE, TILE, buf[k], undefined, k)
    for (let j = 0; j < TILE && y + j < h; j++) for (let i = 0; i < TILE && x + i < w; i++) {
      const s = (j * TILE + i) * 4, d = ((h - 1 - y - j) * w + x + i) * 4, W = buf[1][s + 2], n = W > 1e-4 ? 1 / W : 0
      const put = (k, c, v) => { out[k][d + c] = Math.max(0, Math.min(255, Math.round(v * 255))) }
      for (let c = 0; c < 4; c++) put(0, c, buf[0][s + c] * n)
      put(1, 0, buf[1][s] * n); put(1, 1, buf[1][s + 1] * n); put(1, 2, W / passes); put(1, 3, buf[1][s + 3] * n)
    }
  }
  const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s) }
  return out.map(b64)
}
window.ready = true
