// Jupiter's "cloud-top" look: fake 3D from the colour map's luminance, soft self-shadowing from the real Sun,
// and a few thin transparent shells that slide over each other at slightly different speeds.
// Approximate on purpose: heights are not measured; they are only derived from brightness.
import * as THREE from 'three'
import { liveGlsl, liveUniforms } from './jupiterLive.js'

export const JUP_HEIGHT_ARC = 0.0042 // artistic cloud height in radii, for shadow length and bump

const common = /* glsl */ `
precision highp float;
varying vec2 vUv; varying vec3 vN; varying vec3 vP;
const float PI = 3.14159265;
// differential rotation: the equatorial zone runs ahead, belts and temperate bands lag (artistic, slow)
// 3D value noise: no seam at lon +-180 and no pole pinching
float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float jet(float lat, float k) { return 0.55 + 0.45 * cos(lat * 7.0 + k) * (0.6 + 0.4 * cos(lat * 2.0)); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
`

export const jupVert = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vP;
void main() { vUv = uv; vN = position; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

export const jupFrag = /* glsl */ `${common}${liveGlsl}
uniform sampler2D uMap, uHeight;
uniform vec3 uSun, uCam, uAtmo, uRim;
uniform float uAmb, uBump, uHA, uTime, uDetail, uAtmoK, uPix;
// Invented close-up cloud structure: warped fbm, isotropic (no east-west stretch; the real puffs are in jupiterFluff.js).
// Octaves fade out when their cells get smaller than ~2 pixels, so it never shimmers.
vec3 dbase(vec3 n) { return vec3(n.x, n.y * 1.0, n.z) * 120.0; }
vec3 dwarp(vec3 q) { return 1.1 * vec3(vn3(q * 0.5 + 3.1), vn3(q * 0.5 + 7.7), vn3(q * 0.5 + 1.3)) - 0.55; }
float dtlq(vec3 q, int oct) {                       // q is already warped
  float s = 0.0, w = 1.0, tw = 0.0, cell = 0.0100;
  for (int i = 0; i < 5; i++) {
    if (i >= oct) break;
    float k = clamp(cell / (uPix * 2.5) - 0.5, 0.0, 1.0);
    if (k <= 0.0) break;
    s += vn3(q) * w * k; tw += w * k;
    q = q * 2.17 + vec3(5.2, 1.7, 9.2); w *= 0.5; cell *= 0.46;
  }
  return tw > 0.001 ? s / tw : 0.5;
}
const float HD = 0.0026;   // detail cloud height in radii (invented; exaggerated so it reads in 3D)
float H(vec2 uv) { return texture2D(uHeight, vec2(fract(uv.x), clamp(uv.y, 0.0005, 0.9995))).r; }
void main() {
  vec3 n = normalize(vN);
  vec3 east = cross(vec3(0.0, 1.0, 0.0), n);
  east = length(east) < 1e-3 ? vec3(0.0, 0.0, -1.0) : normalize(east);
  vec3 north = cross(n, east);
  float lat = asin(clamp(n.y, -1.0, 1.0));
  float cl = max(cos(lat), 0.22);
  float shRev = bandShiftRev(lat * 57.29578);             // differential rotation: this latitude's slide, in revolutions
  float shA = shRev * 6.2831853;
  vec3 nr = vec3(n.x * cos(shA) - n.z * sin(shA), n.y, n.z * cos(shA) + n.x * sin(shA)); // n moved back by the slide, for the invented detail
  vec2 uv = vec2(vUv.x - shRev, vUv.y);
  vec3 alb = pow(textureGrad(uMap, vec2(fract(uv.x), uv.y), dFdx(vUv), dFdy(vUv)).rgb, vec3(1.14));

  vec3 sun = uSun;
  float sd = dot(n, sun);

  // map-scale height + invented fine height
  vec2 tx = vec2(1.0 / 2048.0, 1.0 / 1024.0);
  float h0 = H(uv);
  float he = H(uv + vec2(tx.x, 0.0)) - H(uv - vec2(tx.x, 0.0));
  float hs = H(uv - vec2(0.0, tx.y)) - H(uv + vec2(0.0, tx.y));
  vec3 gradv = (he * east / cl + hs * north) * uBump;   // slope from the map height
  float d0 = 0.0; vec3 wv = vec3(0.0);
  bool useDet = uDetail > 0.01 && sd > -0.15;      // nothing to see of the fine detail on the night side
  if (useDet) {
    vec3 q0 = dbase(nr);
    wv = dwarp(q0);
    float d = dtlq(q0 + wv, 5);
    d0 = d - 0.5;
    // slope from screen-space derivatives (one noise evaluation instead of three)
    vec3 dpx = dFdx(vP), dpy = dFdy(vP);
    vec3 r1 = cross(dpy, n), r2 = cross(n, dpx);
    float det = dot(dpx, r1);
    vec3 sg = sign(det) * (dFdx(d) * r1 + dFdy(d) * r2) / max(abs(det), 1e-20);
    vec3 dg = sg * HD * uDetail * 1.5;
    float dl = length(dg); if (dl > 1.3) dg *= 1.3 / dl;
    gradv += dg;
    // puffs: cream and bright on top, tan-brown in the troughs
    vec3 hi = alb * 1.22 + vec3(0.05, 0.04, 0.03);
    vec3 lo = alb * vec3(0.62, 0.5, 0.4);
    alb = mix(alb, mix(lo, hi, smoothstep(0.28, 0.72, d)), 0.85 * uDetail);
  }
  vec3 nn = normalize(n - gradv);

  // pole haze
  float lum = dot(alb, vec3(0.299, 0.587, 0.114));
  float pol = smoothstep(0.92, 1.3, abs(lat));
  alb = mix(alb, vec3(0.2, 0.27, 0.4) * (0.55 + 0.9 * lum), pol * 0.6);

  // soft self-shadowing: walk toward the Sun along the cloud deck; a taller neighbour blocks the light.
  // The step shrinks with the pixel size, so close up it resolves the invented puffs too.
  vec2 tan2 = vec2(dot(sun, east), dot(sun, north));
  float tl = length(tan2);
  float shade = 0.0;
  if (sd > -0.12 && tl > 1e-3) {
    vec2 dir = tan2 / tl;
    float slope = max(sd, 0.0) / tl;
    float stepA = clamp(uPix * 3.0, 0.00025, 0.0022);
    for (int i = 1; i <= 6; i++) {
      if (useDet && i > 4) break;                  // close up each tap is dear and the steps are short anyway
      float a = float(i) * stepA;
      vec2 off = vec2(dir.x * a / (2.0 * PI * cl), -dir.y * a / PI);
      float hh = H(uv + off) * uHA;
      if (useDet && i <= 3) {
        vec3 pn = normalize(nr + (east * dir.x + north * dir.y) * a);
        hh += (dtlq(dbase(pn) + wv, 2) - 0.5) * HD * 2.0 * uDetail;
      }
      float over = hh - (h0 * uHA + d0 * HD * 2.0 * uDetail) - a * slope;
      shade = max(shade, smoothstep(0.0, max(0.0004, stepA * 0.7), over));
    }
  }
  float lit = smoothstep(-0.07, 0.18, sd);
  float diff = max(dot(nn, sun), 0.0);
  diff = mix(diff, max(sd, 0.0), 0.3 * (1.0 - 0.6 * uDetail));
  diff *= 1.0 - 0.7 * shade * clamp(1.5 - sd * 1.2, 0.0, 1.0);
  diff *= 1.0 - 0.88 * moonShadow(n);                     // a Galilean moon's shadow
  vec3 col = alb * (uAmb + lit * diff * 1.12);
  // a hint of warm light bleeding through the terminator
  col += alb * vec3(0.9, 0.45, 0.2) * 0.06 * smoothstep(0.0, -0.12, sd) * smoothstep(-0.3, -0.05, sd);

  // lightning on the night side: soft warm-white glows that light the cloud around them
  if (uFlN > 0) col += vec3(1.0, 0.86, 0.66) * flashGlow(n) * smoothstep(0.06, -0.12, sd) * (0.3 + 1.2 * lum);

  // limb: darkening, then a thin blue-ish haze at grazing angles, warm toward the Sun
  vec3 V = normalize(uCam - vP);
  float ndv = clamp(dot(n, V), 0.0, 1.0);
  float rim = pow(1.0 - ndv, 2.6);
  vec3 ac = mix(uRim, uAtmo, smoothstep(0.0, 0.5, sd));
  col *= mix(0.55, 1.0, pow(ndv, 0.35));
  col = mix(col, col * 0.85 + ac * (0.08 + lit) * 0.15, clamp(rim * uAtmoK, 0.0, 0.8));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`

export const shellFrag = /* glsl */ `${common}${liveGlsl}
uniform sampler2D uMap, uHeight;
uniform vec3 uSun, uCam;
uniform float uAmb, uTime, uRate, uShear, uThr, uAlpha, uSeed, uScale, uClose;
void main() {
  vec3 n = normalize(vN);
  float lat = asin(clamp(n.y, -1.0, 1.0));
  float shift = uTime * uRate * jet(lat, uSeed) * 0.0001 * uShear; // revolutions
  vec2 uv = vec2(vUv.x - shift - bandShiftRev(lat * 57.29578), vUv.y);
  vec2 q = vec2(fract(uv.x), clamp(uv.y, 0.001, 0.999));
  float h = texture2D(uHeight, q).r;
  float h2 = texture2D(uHeight, vec2(fract(uv.x * uScale + uSeed), clamp(uv.y * uScale * 0.5 + 0.2, 0.001, 0.999))).r;
  float m = smoothstep(uThr, uThr + 0.16, h * 0.75 + h2 * 0.35);
  if (m < 0.01) discard;                               // most of a shell is empty: skip the rest of the work
  if (uClose > 0.01) { // close up: break the layer into fine puffs that drift with it (invented)
    vec3 pn = vec3(n.x, n.y * 1.15, n.z) * (60.0 + uSeed * 8.0);
    pn.x += shift * 40.0;
    float pf = vn3(pn);
    m = mix(m, m * smoothstep(0.3, 0.75, pf) * 1.35, uClose);
    if (m < 0.01) discard;
  }
  vec3 alb = mix(vec3(0.98, 0.78, 0.6), vec3(1.0, 0.95, 0.88), h);   // warm in the low parts, cream on top (no extra map fetch)
  float sd = dot(n, uSun);
  float lit = smoothstep(-0.07, 0.18, sd);
  vec3 V = normalize(uCam - vP);
  float ndv = clamp(dot(n, V), 0.0, 1.0);
  float a = m * uAlpha * (0.5 + 1.6 * (1.0 - ndv)) * (1.0 + 0.9 * uClose);      // thicker along the line of sight at the limb
  vec3 col = alb * (uAmb + lit * (0.35 + 0.85 * max(sd, 0.0)) * 1.1);
  float alpha = clamp(a, 0.0, 0.8) * (0.25 + 0.75 * smoothstep(-0.25, 0.1, sd));
  if (uFlN > 0) {                                      // the same flashes, scattered by this cloud layer
    float g = flashGlow(n) * smoothstep(0.06, -0.12, sd);
    col += vec3(1.0, 0.86, 0.66) * g * 1.1;
    alpha = max(alpha, clamp(g * 0.7, 0.0, 0.7) * smoothstep(0.01, 0.2, m));
  }
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}`

export function makeJupiterBase(map, height, w, live = liveUniforms()) {
  const a = w.atmosphere
  return new THREE.ShaderMaterial({
    vertexShader: jupVert, fragmentShader: jupFrag,
    uniforms: {
      uMap: { value: map }, uHeight: { value: height },
      uSun: { value: new THREE.Vector3(1, 0, 0) }, uCam: { value: new THREE.Vector3() },
      uAtmo: { value: new THREE.Vector3(...a.color) }, uRim: { value: new THREE.Vector3(...a.rim) }, uAtmoK: { value: a.strength },
      uAmb: { value: w.ambient }, uBump: { value: 2.4 }, uHA: { value: JUP_HEIGHT_ARC }, uTime: { value: 0 }, uDetail: { value: 0 }, uPix: { value: 0.001 },
      ...live,
    },
  })
}

// radius offset, rotation rate (arbitrary, scaled by 1e-4 rev/s), height threshold, opacity
const SHELLS = [
  { r: 1.0022, rate: 5.5, thr: 0.52, alpha: 0.2, seed: 0.9, scale: 2.6 },
  { r: 1.0052, rate: 9.0, thr: 0.6, alpha: 0.15, seed: 2.3, scale: 3.4 },
  { r: 1.0095, rate: 13.0, thr: 0.68, alpha: 0.11, seed: 4.1, scale: 4.3 },
]

export function makeJupiterShells(map, height, w, live = liveUniforms()) {
  return SHELLS.map((s, i) => {
    const mat = new THREE.ShaderMaterial({
      vertexShader: jupVert, fragmentShader: shellFrag, transparent: true, depthWrite: false, side: THREE.FrontSide,
      uniforms: {
        uMap: { value: map }, uHeight: { value: height }, uSun: { value: new THREE.Vector3(1, 0, 0) }, uCam: { value: new THREE.Vector3() },
        uAmb: { value: w.ambient }, uTime: { value: 0 }, uRate: { value: s.rate }, uShear: { value: 1 }, uThr: { value: s.thr }, uAlpha: { value: s.alpha }, uSeed: { value: s.seed }, uScale: { value: s.scale }, uClose: { value: 0 },
        ...live,
      },
    })
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(s.r, 192, 96), mat)
    // SphereGeometry's v runs from the other pole: rebuild it as latitude like the base
    const uv = mesh.geometry.attributes.uv, pos = mesh.geometry.attributes.position
    for (let k = 0; k < uv.count; k++) {
      const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k), L = Math.hypot(x, y, z)
      uv.setXY(k, uv.getX(k), (Math.PI / 2 - Math.asin(y / L)) / Math.PI) // u already runs west to east from lon -180
    }
    mesh.renderOrder = 20 + i
    mesh.frustumCulled = false
    return mesh
  })
}
