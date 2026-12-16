// Jupiter's "cloud-top" look: fake 3D from the colour map's luminance, soft self-shadowing from the real Sun,
// and a few thin transparent shells that slide over each other at slightly different speeds.
// Approximate on purpose: heights are not measured; they are only derived from brightness.
import * as THREE from 'three'

export const JUP_HEIGHT_ARC = 0.0042 // artistic cloud height in radii, for shadow length and bump

const common = /* glsl */ `
precision highp float;
varying vec2 vUv; varying vec3 vN; varying vec3 vP;
const float PI = 3.14159265;
// differential rotation: the equatorial zone runs ahead, belts and temperate bands lag (artistic, slow)
float jet(float lat, float k) { return 0.55 + 0.45 * cos(lat * 7.0 + k) * (0.6 + 0.4 * cos(lat * 2.0)); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
`

export const jupVert = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vP;
void main() { vUv = uv; vN = position; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

export const jupFrag = /* glsl */ `${common}
uniform sampler2D uMap, uHeight;
uniform vec3 uSun, uCam, uAtmo, uRim;
uniform float uAmb, uBump, uHA, uTime, uDetail, uAtmoK;
vec2 east_north(vec3 n, out vec3 east, out vec3 north) {
  east = cross(vec3(0.0, 1.0, 0.0), n);
  east = length(east) < 1e-3 ? vec3(0.0, 0.0, -1.0) : normalize(east);
  north = cross(n, east);
  return vec2(0.0);
}
// fine cloud swirl for close-ups: warped, stretched along the flow. Invented, not measured.
float dtl(vec2 uv, float cl) {
  vec2 p = vec2(uv.x * cl * 2.0, uv.y) * vec2(60.0, 150.0);
  p += 1.5 * vec2(vnoise(p * 0.7 + 3.1), vnoise(p * 0.7 + 9.7)) - 0.75;
  float n = vnoise(p) * 0.55 + vnoise(p * 2.1 + 5.0) * 0.3 + vnoise(p * 4.3 + 1.0) * 0.15;
  return n;
}
float H(vec2 uv) { return texture2D(uHeight, vec2(fract(uv.x), clamp(uv.y, 0.0005, 0.9995))).r; }
void main() {
  vec3 n = normalize(vN);
  vec3 east, north; east_north(n, east, north);
  float lat = asin(clamp(n.y, -1.0, 1.0));
  float cl = max(cos(lat), 0.22);
  vec2 uv = vUv;
  vec3 alb = pow(texture2D(uMap, uv).rgb, vec3(1.14));
  // close up the 107 km/px map runs out: stretch cloud streaks along the flow so it still reads as cloud
  float detail = 0.0; vec3 dn = vec3(0.0);
  if (uDetail > 0.01) {
    float e = 0.0011;
    detail = (dtl(uv, cl) - 0.5);
    float dx = dtl(uv + vec2(e, 0.0), cl) - dtl(uv - vec2(e, 0.0), cl);
    float dy = dtl(uv - vec2(0.0, e), cl) - dtl(uv + vec2(0.0, e), cl);
    dn = vec3(dx, dy, 0.0) * uDetail;
    alb *= 1.0 + detail * uDetail * 0.55;
  }
  float lum = dot(alb, vec3(0.299, 0.587, 0.114));
  // poles are bluish-dark haze
  float pol = smoothstep(0.92, 1.3, abs(lat));
  alb = mix(alb, vec3(0.2, 0.27, 0.4) * (0.55 + 0.9 * lum), pol * 0.6);

  // bump from the height map
  vec2 tx = vec2(1.0 / 2048.0, 1.0 / 1024.0);
  float h0 = H(uv);
  float he = H(uv + vec2(tx.x, 0.0)) - H(uv - vec2(tx.x, 0.0));
  float hs = H(uv - vec2(0.0, tx.y)) - H(uv + vec2(0.0, tx.y));
  vec3 nn = normalize(n - (he * east / cl + hs * north) * uBump - (dn.x * east / cl + dn.y * north) * 0.9);

  float sd = dot(n, uSun);
  // soft self-shadowing: walk toward the Sun along the cloud deck; a taller neighbour blocks the light
  vec2 tan2 = vec2(dot(uSun, east), dot(uSun, north));
  float tl = length(tan2);
  float shade = 0.0;
  if (sd > -0.12 && tl > 1e-3) {
    vec2 dir = tan2 / tl;
    float slope = max(sd, 0.0) / tl;                         // rise of the light ray per unit distance
    for (int i = 1; i <= 6; i++) {
      float a = float(i) * 0.0022;                           // arc in radians
      vec2 off = vec2(dir.x * a / (2.0 * PI * cl), -dir.y * a / PI);
      float hh = H(uv + off);
      float over = (hh - h0) * uHA - a * slope;
      shade = max(shade, smoothstep(0.0, 0.0016, over));
    }
  }
  float lit = smoothstep(-0.07, 0.18, sd);
  float diff = max(dot(nn, uSun), 0.0);
  diff = mix(diff, max(sd, 0.0), 0.3);
  diff *= 1.0 - 0.62 * shade * clamp(1.4 - sd * 1.2, 0.0, 1.0);
  vec3 col = alb * (uAmb + lit * diff * 1.08);
  // a hint of warm light bleeding through the terminator
  col += alb * vec3(0.9, 0.45, 0.2) * 0.06 * smoothstep(0.0, -0.12, sd) * smoothstep(-0.3, -0.05, sd);

  // limb: blue-ish thin haze at grazing angles, warm toward the Sun
  vec3 V = normalize(uCam - vP);
  float ndv = clamp(dot(n, V), 0.0, 1.0);
  float rim = pow(1.0 - ndv, 2.6);
  vec3 ac = mix(uRim, uAtmo, smoothstep(0.0, 0.5, sd));
  col *= mix(0.55, 1.0, pow(ndv, 0.35));                   // limb darkening
  col = mix(col, col * 0.85 + ac * (0.08 + lit) * 0.15, clamp(rim * uAtmoK, 0.0, 0.8));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`

export const shellFrag = /* glsl */ `${common}
uniform sampler2D uMap, uHeight;
uniform vec3 uSun, uCam;
uniform float uAmb, uTime, uRate, uShear, uThr, uAlpha, uSeed, uScale;
void main() {
  vec3 n = normalize(vN);
  float lat = asin(clamp(n.y, -1.0, 1.0));
  float shift = uTime * uRate * jet(lat, uSeed) * 0.0001 * uShear; // revolutions
  vec2 uv = vec2(vUv.x - shift, vUv.y);
  vec2 q = vec2(fract(uv.x), clamp(uv.y, 0.001, 0.999));
  float h = texture2D(uHeight, q).r;
  float h2 = texture2D(uHeight, vec2(fract(uv.x * uScale + uSeed), clamp(uv.y * uScale * 0.5 + 0.2, 0.001, 0.999))).r;
  float m = smoothstep(uThr, uThr + 0.16, h * 0.75 + h2 * 0.35);
  vec3 alb = mix(vec3(1.0, 0.95, 0.88), pow(texture2D(uMap, q).rgb, vec3(1.14)) * 1.3, 0.6);
  float sd = dot(n, uSun);
  float lit = smoothstep(-0.07, 0.18, sd);
  vec3 V = normalize(uCam - vP);
  float ndv = clamp(dot(n, V), 0.0, 1.0);
  float a = m * uAlpha * (0.5 + 1.6 * (1.0 - ndv));      // thicker along the line of sight at the limb
  vec3 col = alb * (uAmb + lit * (0.35 + 0.85 * max(sd, 0.0)) * 1.1);
  gl_FragColor = vec4(col, clamp(a, 0.0, 0.8) * (0.25 + 0.75 * smoothstep(-0.25, 0.1, sd)));
  #include <colorspace_fragment>
}`

export function makeJupiterBase(map, height, w) {
  const a = w.atmosphere
  return new THREE.ShaderMaterial({
    vertexShader: jupVert, fragmentShader: jupFrag,
    uniforms: {
      uMap: { value: map }, uHeight: { value: height },
      uSun: { value: new THREE.Vector3(1, 0, 0) }, uCam: { value: new THREE.Vector3() },
      uAtmo: { value: new THREE.Vector3(...a.color) }, uRim: { value: new THREE.Vector3(...a.rim) }, uAtmoK: { value: a.strength },
      uAmb: { value: w.ambient }, uBump: { value: 2.4 }, uHA: { value: JUP_HEIGHT_ARC }, uTime: { value: 0 }, uDetail: { value: 0 },
    },
  })
}

// radius offset, rotation rate (arbitrary, scaled by 1e-4 rev/s), height threshold, opacity
const SHELLS = [
  { r: 1.0022, rate: 5.5, thr: 0.52, alpha: 0.2, seed: 0.9, scale: 2.6 },
  { r: 1.0052, rate: 9.0, thr: 0.6, alpha: 0.15, seed: 2.3, scale: 3.4 },
  { r: 1.0095, rate: 13.0, thr: 0.68, alpha: 0.11, seed: 4.1, scale: 4.3 },
]

export function makeJupiterShells(map, height, w) {
  return SHELLS.map((s, i) => {
    const mat = new THREE.ShaderMaterial({
      vertexShader: jupVert, fragmentShader: shellFrag, transparent: true, depthWrite: false, side: THREE.FrontSide,
      uniforms: {
        uMap: { value: map }, uHeight: { value: height }, uSun: { value: new THREE.Vector3(1, 0, 0) }, uCam: { value: new THREE.Vector3() },
        uAmb: { value: w.ambient }, uTime: { value: 0 }, uRate: { value: s.rate }, uShear: { value: 1 }, uThr: { value: s.thr }, uAlpha: { value: s.alpha }, uSeed: { value: s.seed }, uScale: { value: s.scale },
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
