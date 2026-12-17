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
const float DPERIOD = 4.8;      // km one tile of the detail texture covers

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
  vec3 dayHaze = vec3(0.66, 0.40, 0.20) * (0.5 + 0.5 * smoothstep(0.0, 0.3, uSunDir.y));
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
// Built from ROUND PUFFS, not extruded footprints (Nubis / Horizon Zero Dawn style, Schneider 2015):
//   * a wide field of cumulus heaps, 2-5 km tall, flat bases and domed tops, whose lobes come from
//     the baked Perlin-Worley / Worley shape volume (round billows, no straight walls);
//   * a FEW congestus towers rising out of it: each is a stem, a bulge and a circular dome (a radius
//     envelope over height), 1-2x as tall as wide, leaning downwind, the odd one spreading into an anvil;
//   * thin high wisps near 11 km.
// Everything is carved by the same isotropic 3D noise, so nothing can streak or stretch.
const float CB = 2.4;      // cloud base, km above the 1-bar level
const float CTOP = 24.0;   // tallest tower top
const float CWIND = 0.08;  // km/s: the whole field drifts slowly past

float sq(float x) { return x * x; }

// Hero towers: at most one per 44 km cell, centres jittered, so 3-5 are ever in range and they are
// 20 km or more apart. u = distance from the axis in tower radii (<1 inside), R0 radius, Ht height.
void heroTower(vec2 pp, out float u, out float R0, out float Ht, out float anv) {
  u = 9.0; R0 = 4.0; Ht = 10.0; anv = 0.0;
  vec2 i0 = floor(pp / 44.0 - 0.5);
  for (int k = 0; k < 4; k++) {
    vec2 id = i0 + vec2(mod(float(k), 2.0), floor(float(k) * 0.5));
    float h1 = hash(vec3(id, 7.3));
    if (h1 > 0.5) continue;
    float h2 = hash(vec3(id, 1.9));
    float h3 = hash(vec3(id, 4.4));
    float h4 = hash(vec3(id.yx, 9.1));
    vec2 c = (id + 0.5) * 44.0 + (vec2(h2, h3) - 0.5) * 22.0;
    float r0 = 3.4 + 2.4 * h4;
    float wob = 0.80 + 0.40 * noise(vec3(pp * 0.33, h2 * 20.0));   // lumpy, never round
    float uu = length(pp - c) / (r0 * wob);
    if (uu < u) { u = uu; R0 = r0; Ht = r0 * (2.2 + 1.0 * h3); anv = h1 < 0.13 ? 1.0 : 0.0; }
  }
}

// tower radius (as a fraction of R0) at relative height h: a narrower stem, a bulge, then a circular dome;
// with an anvil flag the top spreads into a thin flat shelf
float towerEnv(float h, float anv) {
  float stem = 0.72 + 0.28 * smoothstep(0.0, 0.35, h);
  float dome = h < 0.5 ? 1.0 : sqrt(max(0.0, 1.0 - sq((h - 0.5) / 0.5)));
  float r = stem * dome;
  float am = smoothstep(0.72, 0.84, h) * (1.0 - smoothstep(0.90, 0.98, h)) * anv;
  return mix(r, 1.9, am);
}

// density 0..1 at a world point. fp: pixel footprint in km at this point (drives texture LOD and fades
// the fine detail out); detail: 1 to pay for the edge erosion tap, 0 to skip it (light and shadow samples).
float upperDensity(vec3 pw, float fp, float detail, out float hn) {
  hn = 0.0;
  float sh = clamp((pw.y - CB) / 20.0, 0.0, 1.2);
  // wind shear: the wind picks up with height above the base, and towers lean downwind
  vec2 pp = pw.xz + vec2(uTime * CWIND * (1.0 + 0.6 * sh) + 3.2 * sh * sh, 0.0);
  // the weather map is baked: x,y wrap every 256 km and the third axis is time, so sliding through it makes
  // cover and towers grow and fade over minutes (offset chosen so the start point sits in a gap)
  vec4 W = texture(uWeatherTex, vec3((pp + vec2(43.0, 116.0)) / WPERIOD, uTime * 0.0009));
  float ceilB = smoothstep(CB - 2.0, CB - 16.0, uCamAlt);                     // below the deck the ceiling is mostly cloud
  // towers and tower clusters (computed first: each one sits on a skirt of cumulus so it grows out of the deck)
  float u, R0, Ht, anv;
  heroTower(pp, u, R0, Ht, anv);
  float tg = smoothstep(0.60, 0.80, W.g) * smoothstep(0.38, 0.6, W.b);
  float skirt = max(1.0 - smoothstep(0.9, 2.6, u), 0.8 * tg);
  float cu = clamp(smoothstep(0.42, 0.72, W.r * (0.5 + 0.95 * W.b)) + 0.55 * ceilB, 0.0, 1.0);
  cu = max(cu, 0.85 * skirt);

  // isotropic shape noise: one filtered tap, LOD from the pixel footprint, slow upward churn
  vec3 q = vec3(pp.x, pw.y, pp.y);
  float lodS = clamp(log2(max(fp, 0.01) / 0.125), 0.0, 6.0);
  vec4 S = textureLod(uShapeTex, q / SPERIOD + vec3(0.0, uTime * 0.0017, 0.0), lodS);
  float lumps = 0.62 * S.g + 0.30 * S.b + 0.08 * S.a;                          // big billows at 4 km, softer 2 km, a hint of 1 km
  float body = mix(lumps, S.r, 0.30);

  // ---- cumulus field: flat base, bulging sides, dome
  float cuH = 2.4 + 3.4 * cu;
  float hc = (pw.y - CB) / cuH;
  float dc = 0.0;
  if (hc > 0.0 && hc < 1.0 && cu > 0.04) {
    float prof = smoothstep(0.0, 0.07, hc) * (1.0 - smoothstep(0.30, 1.0, hc));
    float thr = mix(0.80, 0.22, smoothstep(0.08, 1.0, cu));
    dc = smoothstep(thr, thr + 0.3, body * (0.55 + 0.45 * prof) * prof * 1.55);
  }

  // ---- towers: rare, rounded, leaning downwind
  float u2 = 1.0 - tg;
  float Ht2 = 5.0 + 6.0 * smoothstep(0.62, 0.9, W.g);
  float dt = 0.0, hnT = 0.0;
  for (int k = 0; k < 2; k++) {
    float uu = k == 0 ? u : u2;
    float HT = k == 0 ? Ht : Ht2;
    float an = k == 0 ? anv : 0.0;
    if (k == 1 && tg <= 0.01) continue;
    float ht = (pw.y - CB) / HT;
    if (ht <= 0.0 || ht >= 1.02 || uu > 2.2) continue;
    float cov = towerEnv(ht, an) - (k == 0 ? uu : 0.62 * uu + 0.2);              // > 0 inside the envelope
    float dd = clamp((cov * 1.1 + (body - 0.5) * 1.7) * 1.5, 0.0, 1.0);
    dd *= smoothstep(0.0, 0.05, ht) * (1.0 - smoothstep(0.96, 1.02, ht)) * (0.35 + 0.65 * smoothstep(0.0, 0.3, body + 0.35 * ht));
    if (dd > dt) { dt = dd; hnT = clamp(ht, 0.0, 1.0); }
  }

  // ---- thin high wisps, stretched along the wind (they are the one thing that should streak)
  float wy = (pw.y - 11.0) / 1.5;
  float dw = 0.0;
  if (abs(wy) < 2.2) {
    vec4 Sw = textureLod(uShapeTex, vec3(pp.x * 0.11, pw.y * 0.7, pp.y * 0.35) / SPERIOD, 1.5);
    dw = smoothstep(0.64, 0.88, Sw.r) * exp(-wy * wy) * smoothstep(0.45, 0.75, W.a) * 0.38;
  }

  float d = max(dc, dt);
  hn = dt > dc ? hnT : clamp(hc, 0.0, 1.0);
  // edge erosion with rounded Worley lumps (bulges), fading out where a pixel cannot resolve them
  if (detail > 0.5 && d > 0.002 && d < 0.9) {
    float lodD = clamp(log2(max(fp, 0.01) / 0.15) + 1.0, 0.0, 4.0);
    vec3 D = textureLod(uDetailTex, q / DPERIOD + vec3(0.3, uTime * 0.02, 0.2), lodD).rgb;
    float e = (1.0 - (0.68 * D.r + 0.27 * D.g + 0.05 * D.b)) * 0.14 * smoothstep(0.9, 0.35, d) * (1.0 - smoothstep(0.02, 0.12, fp));   // gentle, true edges only, gone beyond ~40 km
    d = clamp((d - e) / (1.0 - e), 0.0, 1.0);
  }
  d = max(d, dw);
  // soft clearing around the camera so you float in a gap, not inside a cloud
  float near = smoothstep(14.0, 4.0, abs(pw.y - uCamAlt));
  d *= 1.0 - near * (1.0 - smoothstep(5.0, 17.0, length(pw.xz)));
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
    acc += upperDensity(pw + uSunDir * dist, 1.6, 0.0, hn);
  }
  return 1.0 - exp(-acc * 0.75);
}

float hgPhase(float c, float g) {
  float g2 = g * g;
  return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5);
}
// dual-lobe Henyey-Greenstein: a strong forward lobe (silver linings looking toward the Sun) plus a weak
// back lobe. k in 0..1 scales both eccentricities toward isotropic: the higher multiple-scattering
// octaves (Wrenninge 2015) are less and less directional.
float cloudPhaseK(float c, float k) {
  return min(mix(hgPhase(c, -0.28 * k), hgPhase(c, 0.68 * k), 0.42), 5.5);
}
float cloudPhase(float c) { return cloudPhaseK(c, 1.0); }
`
