// Jupiter close-up cloud tops with real depth: a thin volume slab raymarched above the cloud deck.
//
// Below ~4,000 km the globe fades this in over the Cassini-map deck. The slab is about 56 km thick (scene units,
// 1 = Jupiter's radius) and sits on the deck. Density = band coverage (read from the map's brightness: bright zones
// get more and taller puffs, dark belts fewer) x a rounded-lobe height profile from the baked 3D Perlin-Worley
// volume (same generator as the live Drift clouds, imported from there, not copied) x edge erosion from the small
// detail volume. Noise is isotropic; a gentle differential wind scrolls the lookups east-west by latitude.
// The ray is marched at most N steps, with blue-noise jitter, and each lit sample takes 2-3 taps toward the Sun,
// so puffs shadow each other. Where the ray reaches the deck, a few taps toward the Sun darken the deck itself, so
// shadows are long near the terminator. Rendered at reduced resolution into a target and composited
// (premultiplied) into the globe scene just above the base, below the old shells and the limb haze.
// Everything is invented: only the band brightness comes from data.
import * as THREE from 'three'
import { makeNoiseTextures, makeBlueNoise } from '../drift/scene/noiseTex.js'
import { liveGlsl } from './jupiterLive.js'

export const FLUFF_R0 = 1.0003            // slab bottom, in radii
export const FLUFF_T = 0.0011             // slab thickness (about 77 km)
export const FLUFF_TILE = 0.0046          // the shape volume repeats every ~320 km (big lobes ~80 km)
// altitude (in radii) at which the slab starts / is fully in (about 4,000 and 2,500 km)
export const FLUFF_FAR = 0.0572, FLUFF_NEAR = 0.0358
export const fluffFade = (alt) => 1 - Math.min(1, Math.max(0, (alt - FLUFF_NEAR) / (FLUFF_FAR - FLUFF_NEAR)))

const vert = /* glsl */ `
out vec3 vP;
void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`

const frag = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler3D;
in vec3 vP;
layout(location = 0) out vec4 gOut;
uniform sampler2D uMap, uBlue;
uniform sampler3D uShape, uDetail;
uniform vec3 uCam, uSun;
uniform float uTime, uFade, uPixAng, uSteps, uTaps, uSigma, uFrame;
${liveGlsl}
vec2 gRot = vec2(1.0, 0.0);   // cos/sin of this latitude's differential-rotation slide
const float R0 = ${FLUFF_R0.toFixed(5)};
const float TH = ${FLUFF_T.toFixed(5)};
const float R1 = R0 + TH;
const float INV_S = ${(1 / FLUFF_TILE).toFixed(3)};
const float PI = 3.14159265;

float jet(float lat) { return 0.55 + 0.45 * cos(lat * 7.0) * (0.6 + 0.4 * cos(lat * 2.0)); }
float hg(float c, float g) { float g2 = g * g; return (1.0 - g2) / (4.0 * PI * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }

vec3 rotP(vec3 p) { return vec3(p.x * gRot.x - p.z * gRot.y, p.y, p.z * gRot.x + p.x * gRot.y); }
float gLod;   // mip level for the shape volume at this pixel (set per pixel)
float gCov;   // band coverage at this pixel (0..1)

// density at a point, 0..1. full = with edge erosion, else cheap (light taps)
float dens(vec3 p, float hf, vec3 wind, bool full) {
  vec3 q = rotP(p) * INV_S - wind;
  vec4 sh = textureLod(uShape, q, gLod);
  // rounded cumulus lobes: Worley lobes carry the shape, Perlin-Worley the soft body
  float puffs = sh.g * 0.46 + sh.b * 0.28 + sh.a * 0.12 + sh.r * 0.14;
  float lo = 0.50 - 0.28 * gCov, hi = lo + 0.30;
  float top = min(smoothstep(lo, hi, puffs) * (0.38 + 0.62 * gCov) * (0.62 + 0.75 * sh.r), 1.0);   // dome height as a fraction of the slab
  float prof = (1.0 - smoothstep(top * 0.62, top + 0.001, hf)) * smoothstep(0.0, 0.07, hf);
  if (top < 0.02) return 0.0;
  if (full) {
    vec3 dt = textureLod(uDetail, q * 4.5, max(gLod - 2.0, 0.0)).rgb;
    float er = dt.r * 0.5 + dt.g * 0.32 + dt.b * 0.18;
    float k = 0.5 * (1.0 - er);
    prof = clamp((prof - k) / (1.0 - k), 0.0, 1.0);
  }
  return prof;
}

void main() {
  vec3 d = normalize(vP - uCam);
  float b = dot(uCam, d);
  float cc = dot(uCam, uCam);
  float disc1 = b * b - (cc - R1 * R1);
  if (disc1 <= 0.0) discard;
  float t0 = max(-b - sqrt(disc1), 0.0);
  float t1 = -b + sqrt(disc1);
  float disc0 = b * b - (cc - R0 * R0);
  bool deck = false;
  if (disc0 > 0.0) { float tb = -b - sqrt(disc0); if (tb > t0) { t1 = tb; deck = true; } }
  float alt = max(sqrt(cc) - 1.0, 1e-4);
  float seg = t1 - t0;
  // as many steps as the slab needs (about 7 looking straight down), up to uSteps at grazing angles
  float N = clamp(ceil(seg / (TH * 0.15)), 7.0, uSteps);
  float dt = min(seg / N, TH * 1.1);
  vec2 bn = texture(uBlue, gl_FragCoord.xy / 64.0).rr;
  float jit = bn.x;

  // coverage from the map's brightness at the middle of the segment
  vec3 pm = uCam + d * (t0 + min(seg, dt * N) * 0.5);
  vec3 nm = normalize(pm);
  float latDeg = (PI * 0.5 - acos(clamp(nm.y, -1.0, 1.0))) * 57.29578;
  float shRev = bandShiftRev(latDeg);                 // the same slide the base map gets (live rotation / band shear)
  gRot = vec2(cos(shRev * 2.0 * PI), sin(shRev * 2.0 * PI));
  vec2 uv = vec2(atan(-nm.z, nm.x) / (2.0 * PI) + 0.5 - shRev, acos(clamp(nm.y, -1.0, 1.0)) / PI);
  vec3 alb = textureLod(uMap, uv, 3.0).rgb;
  float lum = dot(alb, vec3(0.299, 0.587, 0.114));
  float bright = smoothstep(0.15, 0.75, lum);
  // large patches: clusters and clearings a few hundred km across (low-frequency Perlin-Worley, mip-filtered)
  float cluster = textureLod(uShape, rotP(pm) * INV_S * 0.27 + vec3(0.37, 0.11, 0.53), 1.0).r;
  gCov = clamp(bright * 0.78 + 0.08 + (cluster - 0.5) * 1.15, 0.06, 1.0);
  float lat = asin(clamp(nm.y, -1.0, 1.0));
  vec3 east = normalize(vec3(nm.z, 0.0, -nm.x) + vec3(1e-5, 0.0, 0.0));
  vec3 wind = east * (uTime * 0.0001 * jet(lat) * INV_S);
  // tilt the lighting palette with the band: bright zones are cream, belts are tan-brown
  vec3 tint = mix(vec3(1.0), alb / max(lum, 0.2), 0.30);
  vec3 topCol = mix(vec3(1.0, 0.96, 0.88), alb * 1.5 + 0.1, 0.16 + (1.0 - bright) * 0.4);   // belts: tan-brown tops, zones: cream
  vec3 creaseCol = alb * vec3(0.46, 0.30, 0.22) + vec3(0.015, 0.008, 0.005);

  float sd = dot(nm, uSun);
  float lit = smoothstep(-0.07, 0.18, sd);
  float sunUp = max(sd, 0.0);
  float cosT = dot(d, uSun);
  float phase = 0.55 * hg(cosT, 0.62) + 0.45 * hg(cosT, -0.18);
  phase = clamp(phase * 2.2, 0.35, 3.2);

  // footprint -> mip level of the shape volume (128 texels per tile)
  float footTiles = (t0 + seg * 0.5) * uPixAng * INV_S;
  gLod = clamp(log2(max(footTiles * 128.0, 1.0)), 0.0, 5.0);

  vec3 acc = vec3(0.0);
  float tr = 1.0;
  float t = t0 + dt * jit;
  float sig = uSigma / TH;
  for (int i = 0; i < 40; i++) {
    if (float(i) >= N || t > t1) break;
    vec3 p = uCam + d * t;
    float r = length(p);
    float hf = (r - R0) / TH;
    if (hf < 0.0 || hf > 1.0) { t += dt; continue; }
    float rho = dens(p, hf, wind, true);
    if (rho > 0.015) {
      // light: taps toward the Sun through the slab
      vec3 pn = p / r;
      float su = max(dot(pn, uSun), 0.06);
      float dl = min((R1 - r) / su, TH * 8.0) + TH * 0.45;
      float od = 0.0;
      for (int k = 0; k < 3; k++) {
        if (float(k) >= uTaps) break;
        float s = dl * (0.2 + 0.4 * float(k) + 0.0);
        vec3 pl = p + uSun * s;
        float hl = (length(pl) - R0) / TH;
        if (hl > 1.0) break;
        od += dens(pl, max(hl, 0.0), wind, false) * (dl / max(uTaps, 1.0));
      }
      float sunT = exp(-od * sig * 1.7);
      float powder = 1.0 - exp(-rho * 4.0);
      float sunTerm = sunT * (0.30 + 0.70 * powder) * phase;
      // ambient: dark creases low in the slab, warm bounce from the deck below, sky light on top
      float amb = mix(0.08, 0.44, smoothstep(0.0, 0.9, hf));
      vec3 colS = mix(creaseCol, topCol, smoothstep(0.05, 0.75, hf * 0.8 + sunT * 0.45));
      vec3 c = colS * (amb * (0.45 + 0.55 * lit) + lit * sunTerm * 1.7) * tint;
      c += vec3(0.95, 0.5, 0.25) * 0.05 * (1.0 - hf) * lit;
      float a = 1.0 - exp(-rho * sig * dt);
      acc += tr * a * c;
      tr *= 1.0 - a;
      if (tr < 0.03) break;
    }
    t += dt;
  }

  // shadows of the puffs on the deck below: taps toward the Sun from the deck point
  float shadowA = 0.0;
  if (deck && tr > 0.05 && lit > 0.01) {
    vec3 pd = uCam + d * t1;
    vec3 pdn = pd / length(pd);
    float su = max(dot(pdn, uSun), 0.05);
    float dl = min(TH / su, TH * 10.0);
    float od = 0.0;
    for (int k = 0; k < 6; k++) {
      if (float(k) >= uTaps * 2.0) break;
      float s = dl * (0.1 + 0.9 * (float(k) + jit) / (uTaps * 2.0));
      vec3 pl = pd + uSun * s;
      float hl = (length(pl) - R0) / TH;
      if (hl > 1.0) break;
      od += dens(pl, max(hl, 0.0), wind, false) * (dl / (uTaps * 2.0));
    }
    shadowA = (1.0 - exp(-od * sig * 0.9)) * 0.78 * lit;
  }
  acc *= 1.0 - moonShadow(nm);                       // the Galilean moons' shadows fall on the cloud tops too
  float aOut = 1.0 - tr * (1.0 - shadowA);
  // distance fade toward the horizon, and the zoom fade-in
  float far = 1.0 - smoothstep(3.5, 12.0, t0 / alt);
  float k = uFade * far;
  gOut = vec4(sqrt(max(acc * k, 0.0)), aOut * k);   // rgb is premultiplied, stored as sqrt for 8-bit precision
}
`

const compVert = /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`
const compFrag = /* glsl */ `
precision highp float;
uniform sampler2D uTex; uniform vec2 uView, uTexel;
void main() {
  // bilinear plus four half-texel taps: smooths the blue-noise grain of the half-resolution march
  vec2 uv = gl_FragCoord.xy / uView;
  vec4 s = texture2D(uTex, uv) * 0.4
    + (texture2D(uTex, uv + uTexel * vec2(0.6, 0.6)) + texture2D(uTex, uv + uTexel * vec2(-0.6, 0.6))
     + texture2D(uTex, uv + uTexel * vec2(0.6, -0.6)) + texture2D(uTex, uv + uTexel * vec2(-0.6, -0.6))) * 0.15;
  vec3 lin = s.rgb * s.rgb;                       // back to premultiplied linear
  vec3 c = lin / max(s.a, 1e-3);
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));    // the globe shaders output sRGB-ish values; blend in the same space
  gl_FragColor = vec4(c * s.a, s.a);
}`

export const FLUFF_TIERS = {
  // density: render-target pixels per CSS pixel (the main buffer can be 3x; this stays put); steps: max view-ray steps;
  // taps: Sun taps per lit sample (the deck shadow takes twice as many)
  high: { density: 1.6, steps: 22, taps: 3 },
  normal: { density: 1.15, steps: 16, taps: 2 },
  saver: { density: 0.8, steps: 10, taps: 1 },
}

export class JupiterFluff {
  constructor(renderer, { map, tier = 'normal', shared } = {}) {
    this.renderer = renderer
    this.tier = tier
    this.noise = makeNoiseTextures(renderer)
    this.blue = makeBlueNoise(THREE)
    this.scene = new THREE.Scene()
    this.rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: frag, side: THREE.FrontSide, depthTest: false, depthWrite: false,
      uniforms: {
        uMap: { value: map || null }, uBlue: { value: this.blue }, uShape: { value: this.noise.shape }, uDetail: { value: this.noise.detail },
        uCam: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(1, 0, 0) },
        uTime: { value: 0 }, uFade: { value: 0 }, uPixAng: { value: 0.001 }, uSteps: { value: 20 }, uTaps: { value: 3 }, uSigma: { value: 5.5 }, uFrame: { value: 0 },
      },
    })
    // live Jupiter: share the base material's rotation / shadow uniforms so the slab slides with the map
    if (shared) for (const k of ['uBandSh', 'uBand', 'uShd', 'uShdK', 'uFl', 'uFlN']) if (shared[k]) this.mat.uniforms[k] = shared[k]
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(FLUFF_R0 + FLUFF_T, 128, 64), this.mat)
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)
    // composite: one fullscreen triangle in the globe scene, between the base (order 0) and the old shells (20+)
    this.comp = new THREE.Mesh(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)),
      new THREE.ShaderMaterial({
        vertexShader: compVert, fragmentShader: compFrag, transparent: true, depthTest: false, depthWrite: false,
        blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
        uniforms: { uTex: { value: this.rt.texture }, uView: { value: new THREE.Vector2(1, 1) }, uTexel: { value: new THREE.Vector2(1, 1) } },
      }),
    )
    this.comp.renderOrder = 10
    this.comp.frustumCulled = false
    this.comp.visible = false
    this.size = [0, 0]
  }

  setMap(tex) { this.mat.uniforms.uMap.value = tex }
  setTier(t) { this.tier = FLUFF_TIERS[t] ? t : 'normal' }

  /** Draw the slab into the low-res target. bufW/bufH = the main drawing buffer in device pixels. */
  render(camera, sun, time, fade, bufW, bufH, pixAngRad, dpr = 1) {
    const T = FLUFF_TIERS[this.tier]
    const rtScale = Math.min(0.8, T.density / dpr)
    const w = Math.max(2, Math.round(bufW * rtScale)), h = Math.max(2, Math.round(bufH * rtScale))
    if (w !== this.size[0] || h !== this.size[1]) { this.rt.setSize(w, h); this.size = [w, h] }
    const u = this.mat.uniforms
    u.uCam.value.copy(camera.position); u.uSun.value.copy(sun)
    u.uTime.value = time; u.uFade.value = fade; u.uSteps.value = T.steps; u.uTaps.value = T.taps
    u.uPixAng.value = pixAngRad / rtScale
    this.comp.material.uniforms.uView.value.set(bufW, bufH)
    this.comp.material.uniforms.uTexel.value.set(1 / w, 1 / h)
    const r = this.renderer
    const prev = r.getRenderTarget(), ac = r.autoClear
    const pc = r.getClearColor(new THREE.Color()), pa = r.getClearAlpha()
    r.setRenderTarget(this.rt); r.setClearColor(0x000000, 0); r.autoClear = true
    r.render(this.scene, camera)
    r.setRenderTarget(prev); r.setClearColor(pc, pa); r.autoClear = ac
    this.comp.visible = true
  }
  hide() { this.comp.visible = false }

  dispose() {
    this.noise.dispose(); this.blue.dispose(); this.rt.dispose()
    this.mat.dispose(); this.mesh.geometry.dispose(); this.comp.geometry.dispose(); this.comp.material.dispose()
  }
}
