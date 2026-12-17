import { skyGlsl } from './skyShader.js'

const PLANET_R = 69911.0

export const quadVert = /* glsl */ `
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`

// Pass A: everything in the scene, per pixel: sky, discs, stars, and (when enabled) the cloud decks below and around.
export const sceneFrag = /* glsl */ `
precision highp float;
precision highp sampler2D;
precision highp sampler3D;
in vec2 vUv;
layout(location = 0) out vec4 outCol;
uniform vec3 uCamF, uCamR, uCamU;  // camera basis, world
uniform vec2 uTan;                 // tan(half fov) x, y
uniform float uCamAlt;             // km above 1 bar
uniform float uTime;
uniform vec2 uJit;
${skyGlsl}
const float R = ${PLANET_R.toFixed(1)};

float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }

void main() {
  vec2 ndc = (vUv * 2.0 - 1.0) + uJit;
  vec3 rd = normalize(uCamF + ndc.x * uTan.x * uCamR + ndc.y * uTan.y * uCamU);
  vec3 ro = vec3(0.0);
  vec3 C = vec3(0.0, -(R + uCamAlt), 0.0);
  // ground (cloud deck) as a sphere at altitude hd
  float hd = 14.0;
  float Rd = R + hd;
  vec3 oc = ro - C;
  float b = dot(oc, rd), c = dot(oc, oc) - Rd * Rd;
  float disc = b * b - c;
  float tHit = disc > 0.0 ? -b - sqrt(disc) : -1.0;
  float dummy;
  vec3 sky = skyRadiance(rd);
  float opq;
  vec3 dc = discs(rd, opq);
  vec3 col = mix(sky + dc, dc, opq);
  if (tHit > 0.0) {
    vec3 p = ro + rd * tHit;
    vec2 xz = p.xz;
    float n = fbm(xz * 0.05 + vec2(uTime * 0.01, 0.0));
    float lit = max(uSunDir.y, 0.0);
    vec3 albedo = mix(vec3(0.85, 0.72, 0.58), vec3(0.95, 0.9, 0.84), n);
    vec3 deck = albedo * (lit / PI * 0.9 + 0.02) * (0.6 + 0.8 * n);
    float aer = 1.0 - exp(-tHit / 500.0);
    deck = mix(deck, skyRadiance(vec3(rd.x, 0.02, rd.z) / length(vec3(rd.x, 0.02, rd.z))) * 0.9, aer * 0.7);
    col = deck;
  }
  float open = tHit > 0.0 ? 0.0 : 1.0;
  outCol = vec4(min(col, vec3(60000.0)), open * (1.0 - opq));
}
`

// Pass C: exposure, tone map, a little glare, dither
export const presentFrag = /* glsl */ `
precision highp float;
in vec2 vUv;
layout(location = 0) out vec4 outCol;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uExposure;
uniform vec2 uSunScr;     // sun position in uv
uniform float uSunGlow;   // glare strength
uniform float uNightK;    // 0 normal .. 1 red light
uniform float uDim;
uniform float uGrain;
uniform float uAspect;
uniform float uSeed;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float h21(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p + 19.19); return fract(p.x * p.y); }
void main() {
  vec3 c = texture(uTex, vUv).rgb;
  // mild sharpen (the upscale is bilinear)
  vec3 n = texture(uTex, vUv + vec2(uTexel.x, 0.0)).rgb + texture(uTex, vUv - vec2(uTexel.x, 0.0)).rgb + texture(uTex, vUv + vec2(0.0, uTexel.y)).rgb + texture(uTex, vUv - vec2(0.0, uTexel.y)).rgb;
  c = max(c + (c - n * 0.25) * 0.35, 0.0);
  vec2 d = (vUv - uSunScr) * vec2(uAspect, 1.0);
  float r = length(d);
  c += vec3(1.0, 0.82, 0.6) * uSunGlow * (0.0035 / (r * r + 0.0016) + 0.0006 / (r + 0.03));
  c *= uExposure;
  c = aces(c);
  c = pow(c, vec3(1.0 / 2.2));
  c += (h21(vUv * 900.0 + uSeed) - 0.5) * uGrain;
  c *= 1.0 - uDim;
  if (uNightK > 0.0) { float l = dot(c, vec3(0.3, 0.55, 0.15)); c = mix(c, vec3(l * 1.25, l * 0.18, l * 0.06), uNightK); }
  outCol = vec4(c, 1.0);
}
`
