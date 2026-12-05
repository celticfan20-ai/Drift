// GLSL shared by the main (full-res) pass and the half-res volumetric cloud pass.
// Real-time sun, haze colours, noise, and the upper-atmosphere cloud FIELD (weather map,
// density) live here so both passes agree on where clouds are, and so the deck can
// receive their shadows.

export const commonGlsl = /* glsl */ `
precision highp float;
precision highp sampler2D;
precision highp sampler3D;
uniform sampler3D uShapeTex;    // 128^3: R Perlin-Worley, GBA inverted Worley (round billows)
uniform sampler3D uDetailTex;   // 32^3: inverted Worley octaves for edge erosion
uniform sampler3D uWeatherTex;  // 128x128x16: cumulus / tower / large-scale noise; z = time (wraps)
const float WPERIOD = 256.0;    // km the weather map repeats over
const float SPERIOD = 16.0;     // km one tile of the shape texture covers
const float DPERIOD = 2.4;      // km one tile of the detail texture covers

uniform float uTime;
uniform float uYaw;
uniform float uPitch;
uniform float uFov;
uniform float uCamAlt;
uniform vec3 uSunDir;
uniform float uFlash;
uniform vec2 uFlashPos;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
                 mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                 mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}

// fbm with level-of-detail: oct = how many octaves the pixel can resolve.
float fbm(vec3 p, float oct) {
  float a = 0.5, s = 0.0, w = 0.0;
  for (int i = 0; i < 6; i++) {
    float k = clamp(oct - float(i), 0.0, 1.0);
    if (k <= 0.0) break;
    s += a * k * noise(p);
    w += a * k;
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    a *= 0.5;
  }
  return w > 0.0 ? s / w : 0.5;
}

float octFor(float freq, float footprint) {
  return clamp(log2(0.5 / max(freq * footprint, 1e-6)) + 1.0, 0.5, 6.0);
}

float dayFactor() { return smoothstep(-0.1, 0.12, uSunDir.y); }

vec3 sunColor() {
  vec3 low = vec3(1.0, 0.52, 0.28);
  vec3 high = vec3(1.0, 0.9, 0.78);
  return mix(low, high, smoothstep(0.0, 0.45, uSunDir.y));
}

// How much daylight survives down to altitude a (the decks above eat it).
float sunReach(float a) { return exp(-max(0.0, 3.0 - a) / 13.0); }

// Heat from far below: a dim warm-brown glow that grows with depth.
vec3 deepGlow(float a) {
  return vec3(0.17, 0.078, 0.03) * smoothstep(-2.0, -48.0, a);
}

vec3 hazeColor(float a) {
  float d = dayFactor();
  vec3 dayHaze = vec3(0.55, 0.27, 0.11) * (0.5 + 0.5 * smoothstep(0.0, 0.3, uSunDir.y));
  vec3 nightHaze = vec3(0.018, 0.016, 0.022);
  vec3 c = mix(nightHaze, dayHaze, d);
  float r = sunReach(a);
  c = mix(vec3(0.1, 0.06, 0.035) * (0.4 + d), c, r);
  return c + deepGlow(a);
}


vec3 lightning(vec2 hit, float alt) {
  if (uFlash <= 0.001) return vec3(0.0);
  float depth = max(alt + 50.0, 0.0);
  float d = length(hit - uFlashPos);
  // Tight, blue-violet glow around the strike. It used to be a wide near-white term that clipped
  // the whole deck to a grey-white wash at the deep stations; soft-saturate so it can never clip.
  float g = uFlash * exp(-d / (12.0 + depth * 0.7)) * exp(-depth / 50.0);
  g = 1.0 - exp(-g * 3.0);
  return vec3(0.5, 0.6, 1.0) * g * 0.85;
}

// ---- upper (ammonia) cloud field ------------------------------------------
// Three kinds of cloud share one weather map:
//   low cumulus fields (tops ~8 km), TALL convective towers that cluster in some
//   regions (tops up to ~19 km), and a few big "hero" masses placed around the
//   start point so there is always something large 8-18 km from the camera.
const float CB = 2.6;      // cloud base, km above the 1-bar level
const float CTOP = 25.0;   // tallest tower top
const float CWIND = 0.08;  // km/s: the whole field drifts slowly past

// 4 nearest hero cells (24 km grid). The four cells around the origin are always present
// and pulled in toward the camera, so something big stands 8-18 km away from the start.
void heroes(vec2 pp, out float cover, out float hgt) {
  cover = 0.0;
  hgt = 0.0;
  vec2 i0 = floor(pp / 24.0 - 0.5);
  for (int k = 0; k < 4; k++) {
    vec2 id = i0 + vec2(mod(float(k), 2.0), floor(float(k) * 0.5));
    float h1 = hash(vec3(id, 7.3));
    float h2 = hash(vec3(id, 1.9));
    float h3 = hash(vec3(id, 4.4));
    float h4 = hash(vec3(id.yx, 9.1));
    bool forced = id.x >= -1.0 && id.x <= 0.0 && id.y >= -1.0 && id.y <= 0.0;
    if (h1 > 0.6 && !forced) continue;
    vec2 c = (id + 0.5) * 24.0 * (forced ? 0.9 : 1.0) + (vec2(h2, h3) - 0.5) * 8.0;
    float r = 4.5 + 3.2 * h4;
    // wobble the outline so masses are organic rather than round
    float wob = 0.72 + 0.56 * noise(vec3(pp * 0.16, 3.0 + h2 * 20.0));
    float rr = length(pp - c) / (r * wob);
    float b = smoothstep(1.0, 0.5, rr);
    cover = max(cover, b);
    hgt = max(hgt, sqrt(b) * (0.38 + 0.62 * h3)); // steep sides, flat-ish crowns
  }
}

// x: cumulus cover, y: tower height fraction (x19.5 km), z: how wide the column is
vec3 weather(vec2 pp, float oct) {
  // the weather map is baked: x,y wrap every 256 km and the third axis is time, so sliding through
  // it makes cover and towers grow and fade over minutes instead of only sliding sideways
  // (offset chosen so the start point sits in a gap between cloud masses)
  vec4 W = texture(uWeatherTex, vec3((pp + vec2(43.0, 116.0)) / WPERIOD, uTime * 0.0009));
  float cu = smoothstep(0.52, 0.84, W.r * (0.5 + 0.95 * W.b));
  float tn = W.g;
  // towers breathe: each region rises and sinks on its own phase (period about 2 minutes)
  float breathe = 0.86 + 0.14 * sin(uTime * 0.05 + tn * 14.0);
  float tw = smoothstep(0.50, 0.70, tn) * smoothstep(0.36, 0.62, W.b) * 0.8 * breathe;
  float hc, hh;
  heroes(pp, hc, hh);
  return vec3(max(cu, hc * 0.9), max(tw, hh), max(max(cu, hc), smoothstep(0.0, 0.4, max(tw, hh))));
}

// fbm values bunch up around 0.5; stretch them, then fold: rounded lumps with sharp creases
float ridge(float n) {
  n = clamp((n - 0.5) * 2.7 + 0.5, 0.0, 1.0);
  return 1.0 - abs(2.0 * n - 1.0);
}

// density 0..1 at a world point. oct: weather octaves, detOct: detail octaves.
float upperDensity(vec3 pw, float oct, float detOct, out float hn) {
  // wind shear: the wind picks up with height above the base, and towers lean downwind
  float sh = clamp((pw.y - CB) / 20.0, 0.0, 1.2);
  vec2 pp = pw.xz + vec2(uTime * CWIND * (1.0 + 0.6 * sh) + 3.2 * sh * sh, 0.0);
  vec3 w = weather(pp, oct);
  float top = CB + max(5.2 * w.x, 19.5 * w.y);
  float h = (pw.y - CB) / max(top - CB, 0.2);
  hn = h;
  if (h < 0.0 || h > 1.05) return 0.0;
  // cauliflower: ridged noise gives rounded lumps with dark creases between them; a finer
  // second octave set is only paid for by the camera's own rays (detOct > 1.5)
  vec3 q = vec3(pp.x, pw.y, pp.y);
  // shear scallops: a ripple travelling along the wind rolls the cloud edges, in the spirit of
  // the Kelvin-Helmholtz waves Juno sees where bands slide past each other
  q.z += 0.32 * sin(q.x * 1.15 + 2.5 * noise(vec3(q.xz * 0.08, 1.0)) + uTime * 0.12);
  vec4 sn = texture(uShapeTex, q / SPERIOD + vec3(0.0, uTime * 0.0017, 0.0));
  float det = ridge(0.62 * sn.r + 0.38 * sn.g);
  if (detOct > 1.5) det = 0.6 * det + 0.4 * ridge(texture(uDetailTex, q / DPERIOD + vec3(0.3, uTime * 0.02, 0.2)).g);
  // columns have rounded domes (widest low-mid, closing toward the top), eroded by the lumps
  float shapeW = w.z - h * h * 0.38 - h * 0.28;
  float d = shapeW * 1.7 + (det - 0.5) * (1.25 + 0.9 * h);
  d *= smoothstep(0.0, 0.07, h + 0.02) * (1.0 - smoothstep(0.92, 1.05, h));
  // a clearing around the camera so you float in a gap rather than inside a cloud
  float near = smoothstep(14.0, 4.0, abs(pw.y - uCamAlt));
  d *= 1.0 - near * (1.0 - smoothstep(4.0, 9.0, length(pw.xz)));
  return clamp(d, 0.0, 1.0);
}

// How much of the Sun's light the cloud field blocks before it reaches a deck point.
// Low sun stretches the shadows far away from the clouds that cast them.
float deckShadow(vec3 pw) {
  if (uSunDir.y < 0.04) return 0.0;
  float acc = 0.0;
  for (int k = 0; k < 5; k++) {
    float hy = 3.4 + float(k) * 4.6;
    float dist = min((hy - pw.y) / uSunDir.y, 70.0);
    float hn;
    acc += upperDensity(pw + uSunDir * dist, 1.6, 0.8, hn);
  }
  return 1.0 - exp(-acc * 0.75);
}

float hgPhase(float c, float g) {
  float g2 = g * g;
  return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5);
}
// dual-lobe Henyey-Greenstein: a strong forward lobe (silver linings looking toward the
// Sun) plus a weak back lobe. Mean value over the sphere is about 1/(4 pi) x 4 pi = 1.
float cloudPhase(float c) {
  return min(mix(hgPhase(c, -0.28), hgPhase(c, 0.62), 0.38), 4.5);
}
`
