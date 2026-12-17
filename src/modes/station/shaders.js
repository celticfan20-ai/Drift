export const quadVert = /* glsl */ `
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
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
uniform float uRays;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float h21(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p + 19.19); return fract(p.x * p.y); }
void main() {
  vec3 c = texture(uTex, vUv).rgb;
  // mild sharpen (the upscale is bilinear)
  vec3 n = texture(uTex, vUv + vec2(uTexel.x, 0.0)).rgb + texture(uTex, vUv - vec2(uTexel.x, 0.0)).rgb + texture(uTex, vUv + vec2(0.0, uTexel.y)).rgb + texture(uTex, vUv - vec2(0.0, uTexel.y)).rgb;
  c = max(c + (c - n * 0.25) * 0.35, 0.0);
  vec2 d = (vUv - uSunScr) * vec2(uAspect, 1.0);
  float r = length(d);
  c += vec3(1.0, 0.82, 0.6) * uSunGlow * (0.0011 / (r * r + 0.0020) + 0.00022 / (r + 0.03));
  if (uRays > 0.0 && uSunGlow > 0.0) { // light shafts: how much open sky lies between this pixel and the Sun
    vec2 sv = uSunScr - vUv; float acc = 0.0;
    float j = h21(vUv * 733.0 + uSeed);
    for (int i = 0; i < 24; i++) acc += texture(uTex, vUv + sv * ((float(i) + j) / 24.0 * 0.95)).a;
    acc /= 24.0;
    c += vec3(1.0, 0.76, 0.5) * uRays * uSunGlow * acc * exp(-r * 2.4);
  }
  c *= uExposure;
  c = aces(c);
  c = pow(c, vec3(1.0 / 2.2));
  c += (h21(vUv * 900.0 + uSeed) - 0.5) * uGrain;
  c *= 1.0 - uDim;
  if (uNightK > 0.0) { float l = dot(c, vec3(0.3, 0.55, 0.15)); c = mix(c, vec3(l * 1.25, l * 0.18, l * 0.06), uNightK); }
  outCol = vec4(c, 1.0);
}
`
