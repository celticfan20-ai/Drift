// Moving clouds from still pictures. Every parcel of a baked cloud picture is carried along its own path: upward with
// the warm air, and round in slow eddies. A path cannot go on for ever without smearing, so each parcel is drawn twice,
// half a cycle apart, and whichever copy is about to start again is faded out first. Each new cycle takes a different
// path and neighbours are out of step, so nothing repeats and nothing jumps.
// The noise is one small lattice of random numbers read from a texture (much cheaper than working it out per pixel);
// it tiles every 64 cells, and FK makes 64 cells one full turn, so there is no seam due south either.
import * as THREE from 'three'

export function flowNoise() {
  const n = 64, d = new Uint8Array(n * n * 4)
  let s = 20261223
  for (let i = 0; i < d.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; d[i] = (s >>> 8) & 255 }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.UnsignedByteType)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true
  return t
}

export const flowGLSL = /* glsl */ `
uniform sampler2D uNoise;
const float FK = 10.18591636;                          // 64 cells round the horizon
vec4 n4(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return textureLod(uNoise, (i + f + 0.5) / 64.0, 0.0); }
float vn(vec2 p) { return n4(p).x; }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 5.3; a *= 0.5; } return s; }
struct Flow { vec2 a, b; float w; };                   // where to read the picture (azimuth, elevation; radians) for each copy, and how much of b to use
Flow flowAt(vec2 p, float t, float rise, float swirl, float along) {
  vec4 s = n4(vec2(p.x * FK, p.y * 9.0 - t * 0.012)), d = n4(vec2(p.x * FK * 2.0, p.y * 19.0 - t * 0.045) + 7.0);
  float x = t / 15.0 + s.x * 0.7, ka = floor(x), kb = floor(x + 0.5), fa = x - ka, fb = x + 0.5 - kb;
  vec2 r = d.xy - 0.5, q = d.zw - 0.5; float ca = cos(ka * 2.4), sa = sin(ka * 2.4), cb = cos(kb * 2.4 + 1.0), sb = sin(kb * 2.4 + 1.0);
  vec2 way = vec2(along, rise), slow = (s.yz - 0.5) * 0.020;                      // slow: the whole shape leans and swells
  Flow f;
  f.a = p - slow - (way + swirl * vec2(ca * r.x - sa * r.y, sa * r.x + ca * r.y)) * (fa - 0.5);
  f.b = p - slow - (way + swirl * vec2(cb * q.x - sb * q.y, sb * q.x + cb * q.y)) * (fb - 0.5);
  f.w = abs(1.0 - 2.0 * fa); f.w = f.w * f.w * (3.0 - 2.0 * f.w);
  return f;
}
// thin torn wisps blown past in front of the banks. az, el in radians; 0..1
float wisps(float az, float el, float t) {
  if (el < -0.24 || el > 0.13) return 0.0;
  float bend = (n4(vec2(az * FK - t * 0.05, el * 5.0 + 3.0)).x - 0.5) * 2.2;
  vec2 p = vec2(az * FK - t * 0.17, el * 46.0 + bend * 1.6);
  float n = 0.55 * n4(p).x + 0.29 * n4(vec2(p.x * 3.0 - t * 0.10, p.y * 2.3) + 9.0).y + 0.16 * n4(vec2(p.x * 6.0 - t * 0.2, p.y * 4.9)).z;
  return smoothstep(0.46, 0.90, n) * smoothstep(-0.24, -0.07, el) * smoothstep(0.13, 0.0, el);
}
// a flash inside a cloud: the cloud itself glows, thin parts most. No bolt is drawn, because none would show
uniform vec4 uFlash;                                   // direction, strength
vec3 flashGlow(vec3 d, float open, float detail) {
  if (uFlash.w <= 0.0) return vec3(0.0);
  float r2 = 2.0 - 2.0 * dot(d, uFlash.xyz);
  float body = (0.25 + 1.2 * open) * (0.55 + 0.9 * n4(d.xy * 24.0 + d.zx * 19.0).x) * (1.0 + 1.8 * detail);
  return uFlash.w * (vec3(1.0, 0.97, 0.95) * exp(-r2 / 0.0060) * (0.22 + 0.78 * body) * 1.6 + vec3(0.86, 0.90, 1.0) * exp(-r2 / 0.050) * body * 0.80 + vec3(0.62, 0.70, 1.0) * exp(-r2 / 0.22) * 0.045);
}
`
