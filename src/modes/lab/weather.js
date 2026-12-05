// A custom procedural weather texture for takram's clouds. Channels (one per CloudLayer):
//   r  low, broad cumulus field with clear gaps
//   g  scattered convective towers, clustered into groups with open air between groups
//   b  thin high wisps, stretched along the wind
// All noise is periodic so the texture tiles (the library tiles it on a cube-sphere).
import { ProceduralTextureBase } from '@takram/three-clouds'

const fragmentShader = /* glsl */ `
precision highp float;
precision highp int;
in vec2 vUv;
layout(location = 0) out vec4 outputColor;

float h(vec2 p, vec2 period) {
  p = mod(p, period);
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
// periodic value noise: lattice wraps at 'period' cells
float vn(vec2 x, vec2 period) {
  vec2 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i, period), h(i + vec2(1, 0), period), f.x),
             mix(h(i + vec2(0, 1), period), h(i + vec2(1, 1), period), f.x), f.y);
}
float fbm(vec2 uv, vec2 freq, float seed) {
  float a = 0.5, s = 0.0, w = 0.0;
  for (int i = 0; i < 5; i++) {
    vec2 f = freq * exp2(float(i));
    s += a * vn(uv * f + seed * 13.7, f);
    w += a; a *= 0.5;
  }
  return s / w;
}
// cellular (worley) distance, periodic, for rounded tower cells
float worley(vec2 uv, float freq, float seed) {
  vec2 p = uv * freq;
  vec2 i = floor(p), f = fract(p);
  float d = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 c = mod(i + g, vec2(freq));
    vec2 o = vec2(h(c + seed, vec2(freq)), h(c.yx + seed + 7.3, vec2(freq)));
    d = min(d, length(g + o - f));
  }
  return d;
}

void main() {
  vec2 uv = vUv;
  // r: broad low cumulus: ~55 % covered, rounded edges
  float low = fbm(uv, vec2(4.0), 1.0) * 0.8 + 0.2 * (1.0 - worley(uv, 9.0, 2.0));
  float r = smoothstep(0.46, 0.66, low);

  // g: towers. Clusters (about a third of the map) hold several rounded cells, so towers group
  // and leave long clear gaps between groups.
  float cluster = smoothstep(0.56, 0.74, fbm(uv, vec2(2.0), 5.0));
  float cell = 1.0 - smoothstep(0.12, 0.46, worley(uv, 7.0, 11.0));
  float g = clamp(cluster * (0.35 + 1.1 * cell), 0.0, 1.0);
  g = smoothstep(0.32, 0.78, g);

  // b: thin high wisps along the wind
  float wi = fbm(uv, vec2(3.0, 14.0), 9.0);
  float b = smoothstep(0.52, 0.8, wi) * 0.85;

  outputColor = vec4(r, g, b, 0.0);
}
`

export class JupiterWeather extends ProceduralTextureBase {
  constructor() {
    super({ size: 512, fragmentShader })
  }
}
