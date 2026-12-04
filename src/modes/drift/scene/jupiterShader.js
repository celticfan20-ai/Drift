// Fullscreen "2.5D" atmosphere: the view ray is intersected with a stack of
// horizontal cloud layers, each shaded with noise, lit by a moving sun and by
// lightning, and fogged by distance. Cheap enough for phones, and every layer
// moves at its own speed, which is what gives the parallax depth.

export const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

export const fragmentShader = /* glsl */ `
precision highp float;

uniform vec2 uRes;
uniform float uTime;
uniform float uYaw;
uniform float uPitch;
uniform float uFov;
uniform float uCamAlt;
uniform vec3 uSunDir;
uniform float uFlash;
uniform vec2 uFlashPos;
uniform float uInCloud;
uniform float uGrain;

varying vec2 vUv;

#define NL 7
const float RAD = 70000.0; // Jupiter's radius in km, for the gentle curvature
// 0 high haze, 1-2 ammonia wisps, 3 puffy cloud tops, 4 banded deck,
// 5 ammonium hydrosulfide, 6 water clouds
const float LALT[7] = float[7](42.0, 22.0, 12.0, 4.2, 2.0, -20.0, -50.0);
const float LSPD[7] = float[7](0.25, 1.3, 0.9, 0.55, 0.42, 0.28, 0.16);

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

vec3 skyColor(vec3 rd) {
  float d = dayFactor();
  float h = max(rd.y, 0.0);
  vec3 zenith = mix(vec3(0.004, 0.006, 0.016), vec3(0.008, 0.03, 0.22), d);
  vec3 mid = mix(vec3(0.01, 0.012, 0.03), vec3(0.05, 0.11, 0.34), d * sunReach(uCamAlt + 8.0));
  vec3 horizon = hazeColor(uCamAlt);
  vec3 sky = mix(horizon, mid, smoothstep(0.0, 0.14, h));
  sky = mix(sky, zenith, smoothstep(0.04, 0.4, h));
  float sd = max(dot(rd, uSunDir), 0.0);
  float glowDay = smoothstep(-0.2, 0.05, uSunDir.y);
  sky += sunColor() * (pow(sd, 6.0) * 0.1 + pow(sd, 60.0) * 0.4) * glowDay;
  sky += sunColor() * pow(sd, 9000.0) * 14.0 * step(-0.02, uSunDir.y);
  // stars, visible as the light goes
  float night = 1.0 - smoothstep(-0.15, 0.25, uSunDir.y) * 0.85;
  vec3 g = rd * 380.0;
  vec3 c = floor(g);
  vec3 f = fract(g) - 0.5;
  float hs = hash(c);
  float star = hs > 0.9965 ? smoothstep(0.16, 0.0, length(f)) * (hs - 0.9965) * 300.0 : 0.0;
  float twinkle = 0.75 + 0.25 * sin(uTime * (1.0 + hs * 3.0) + hs * 40.0);
  sky += vec3(0.85, 0.9, 1.0) * star * twinkle * night * smoothstep(0.02, 0.25, rd.y) * sunReach(uCamAlt);
  return sky;
}

// Jupiter's belt/zone profile: several sines of different period, so the
// stripes come out in uneven widths rather than a regular ripple.
// Jupiter's real belt/zone layout (planetographic degrees, south -> north). The edges are
// where the east-west jets sit, so belts and zones are NOT evenly spaced: the Equatorial
// Zone is broad and bright, the equatorial belts either side are wide and dark, the
// temperate belts are thinner. Starts in a belt, flips at every edge.
const float BE[10] = float[10](-38.0, -33.0, -28.0, -20.0, -7.0, 7.0, 17.0, 24.0, 31.0, 38.0);
float zoneVal(float L) {
  float v = -1.0, sg = 2.0;
  for (int i = 0; i < 10; i++) { v += sg * smoothstep(BE[i] - 0.9, BE[i] + 0.9, L); sg = -sg; }
  return v;
}
float edgeDist(float L) {
  float d = 99.0;
  for (int i = 0; i < 10; i++) d = min(d, abs(L - BE[i]));
  return d;
}
// zonal wind at a latitude (relative drift speed): strongest at the jets on belt edges
float zonalWind(float L) { return sin(L * 0.43 + 0.4) + 0.5 * sin(L * 0.93 + 1.3); }
float bandProfile(float a) {
  return 0.55 * sin(a) + 0.3 * sin(a * 2.3 + 1.7) + 0.2 * sin(a * 4.9 + 4.1);
}

// Returns coverage (alpha) and fills base color + a relief term.
vec3 gEmit; // light a layer gives off itself (glowing rifts in the deep clouds)
float gFpx; // pixel footprint across the view direction, km
float layerSample(int id, vec2 p, float fp, out vec3 base, out float relief) {
  float t = uTime;
  relief = 0.0;
  vec2 sh = normalize(uSunDir.xz + 1e-4);
  if (id == 0) { // high haze veil
    float n = fbm(vec3(p * 0.0025, t * 0.004), octFor(0.0025, fp));
    base = vec3(0.86, 0.74, 0.58);
    return smoothstep(0.38, 0.8, n) * 0.3;
  }
  if (id == 1 || id == 2) { // ammonia wisps, drawn out along the wind
    float sc = id == 1 ? 0.022 : 0.035;
    vec2 q = p * vec2(sc * 0.5, sc);
    float mask = fbm(vec3(p * 0.006, 7.0 + float(id) * 3.0 + t * 0.003), octFor(0.006, fp));
    float o = octFor(sc, fp);
    float n = fbm(vec3(q, t * 0.012), o);
    float n2 = fbm(vec3(q + sh * 0.5, t * 0.012), max(o - 1.0, 0.5));
    relief = clamp((n - n2) * 5.0, -1.0, 1.0);
    float cov = n * (0.5 + 0.85 * mask);
    base = id == 1 ? vec3(1.0, 0.97, 0.92) : vec3(0.98, 0.93, 0.84);
    return smoothstep(0.48, 0.64, cov) * 0.95;
  }
  if (id == 3) { // puffy sunlit cloud tops, only when you are close to the deck
    float near = smoothstep(32.0, 9.0, abs(uCamAlt - 4.2));
    if (near < 0.01) { base = vec3(1.0); return 0.0; }
    vec2 q = p * 0.3;
    float o = octFor(0.3, fp);
    float b1 = 1.0 - abs(2.0 * fbm(vec3(q, 11.0 + t * 0.006), o) - 1.0); // billowy tops
    float b2 = 1.0 - abs(2.0 * fbm(vec3(q + sh * 0.3, 11.0 + t * 0.006), max(o - 1.0, 0.5)) - 1.0);
    float mask = fbm(vec3(p * 0.02, 21.0), octFor(0.02, fp));
    float cov = (0.35 + 0.9 * b1) * (0.4 + 1.0 * mask);
    relief = clamp((b1 - b2) * 9.0, -1.0, 1.0);
    base = mix(vec3(0.92, 0.85, 0.74), vec3(1.0, 0.99, 0.95), b1);
    return smoothstep(0.52, 0.78, cov) * near;
  }
  if (id == 4) { // the banded ammonia deck
    // Bands run along x (toward the horizon when you face +x). Domain
    // warping makes them wavy; a stronger warp at band edges makes festoons
    // and swirls.
    float o1 = octFor(0.012, fp);
    vec2 w1 = vec2(fbm(vec3(p * vec2(0.004, 0.012) + vec2(3.1, 0.7), t * 0.003), o1),
                   fbm(vec3(p * vec2(0.004, 0.012) + vec2(7.7, 2.3), t * 0.003), o1)) - 0.5;
    float L0 = p.y * 0.15 + 1.5 + w1.y * 9.0; // latitude in degrees, wandering
    float ed0 = edgeDist(L0);
    float edge = 1.0 - smoothstep(0.0, 3.0, ed0); // near a jet / belt edge
    float o2 = octFor(0.05, fp);
    vec2 w2 = vec2(fbm(vec3(p * vec2(0.006, 0.022) + vec2(1.3, 8.1), t * 0.006), o2),
                   fbm(vec3(p * vec2(0.006, 0.022) + vec2(4.9, 5.2), t * 0.006), o2)) - 0.5;
    // Kelvin-Helmholtz style ragged edges: small irregular waves ride along each jet
    float kh = fbm(vec3(p.x * 0.11, L0 * 0.5, 9.0 + t * 0.01), min(o2, 3.0)) - 0.5;
    // festoons: dark blue-grey plumes slanting off the NEB's southern edge into the zone
    float fest = 0.0;
    float fx = p.x * 0.028 + fbm(vec3(p.x * 0.01, 4.0, 1.0), 2.0) * 2.5 - L0 * 0.12;
    float saw = fract(fx);
    fest = smoothstep(0.0, 0.85, saw) * (1.0 - smoothstep(0.85, 1.0, saw)); // long ramp, abrupt end
    float festZone = (1.0 - smoothstep(0.0, 4.5, abs(L0 - 5.5))) * smoothstep(0.35, 0.65, fbm(vec3(p.x * 0.006, 2.0, 5.0), 2.0));
    float L = L0 + edge * (w2.y * 5.0 + kh * 2.6) - festZone * fest * 3.4;
    // far away the fine structure is sub-pixel: fall back to the broad bands
    float fine = smoothstep(0.9, 0.25, gFpx * 0.2 * 6.28);
    float band = mix(zoneVal(L0), zoneVal(L), fine);
    // sheared streaks: each latitude slides along at its own wind speed
    float shear = zonalWind(L) * uTime * 0.05;
    float zone = smoothstep(-0.25, 0.25, band);
    // streaks along the wind, plus fine swirl texture
    vec2 q = vec2(p.x + shear + edge * w2.x * 40.0 + kh * 14.0, p.y) * vec2(0.09, 0.13);
    float o = octFor(0.16, fp);
    float streak = fbm(vec3(q, t * 0.006), o);
    float streak2 = fbm(vec3(q + vec2(sh.x, sh.y * 0.2) * 0.45, t * 0.006), max(o - 1.0, 0.5));
    float puff = fbm(vec3(p * 0.04, 3.0 + t * 0.01), octFor(0.04, fp));
    // crisp, roundish cloud tops: resolved wherever a pixel is small enough, at any height
    float near = smoothstep(32.0, 7.0, abs(uCamAlt - 2.0));
    float lo = octFor(0.5, fp);
    float lump = fbm(vec3(p * 0.5, 5.0 + t * 0.01), lo);
    float lump2 = fbm(vec3(p * 0.5 + sh * 0.35, 5.0 + t * 0.01), max(lo - 1.0, 0.5));
    float crisp = smoothstep(1.2, 0.25, fp * 0.5); // 1 when features are several pixels wide
    relief = clamp((streak - streak2) * 2.0 + (puff - 0.5) * 0.6 + (lump - lump2) * 3.2 * mix(crisp, 1.0, near), -1.0, 1.0);
    vec3 cream = vec3(1.0, 0.93, 0.8);
    vec3 ochre = vec3(0.86, 0.56, 0.32);
    vec3 rust = vec3(0.55, 0.24, 0.12);
    vec3 beltCol = mix(rust, ochre, smoothstep(0.3, 0.75, streak) * 0.8);
    beltCol = mix(beltCol, vec3(0.38, 0.17, 0.09), edge * smoothstep(0.55, 0.9, puff) * 0.7); // dark barges
    vec3 zoneCol = mix(vec3(0.95, 0.82, 0.66), cream, smoothstep(0.3, 0.7, streak) * 0.7);
    // per-band character: dark broad equatorial belts, thinner pale temperate belts
    beltCol *= mix(1.0, 0.72, smoothstep(0.0, 1.0, 1.0 - abs(abs(L) - 12.5) / 5.5)); // NEB / SEB darkest
    beltCol = mix(beltCol, vec3(0.5, 0.38, 0.36), festZone * fest * 0.55); // blue-grey festoons
    zoneCol = mix(zoneCol, vec3(0.97, 0.85, 0.62), (1.0 - smoothstep(4.0, 8.0, abs(L))) * 0.5); // ochre-tinted Equatorial Zone
    base = mix(beltCol, zoneCol, zone);
    // ovals: dark barges in the NEB, a white oval in the southern temperate zone; sparse, irregular
    {
      float cw = 150.0;
      float cid = floor(p.x / cw + 0.5);
      float h1 = hash(vec3(cid, 1.7, 3.3)), h2 = hash(vec3(cid, 5.1, 2.2)), h3 = hash(vec3(cid, 8.8, 1.1));
      vec2 oc = vec2((p.x / cw + 0.5 - cid - 0.5 - (h2 - 0.5) * 0.5) * cw, 0.0);
      // barge: elongated, dark, in the NEB (latitude ~13)
      float bl = 13.2 + (h3 - 0.5) * 2.0;
      vec2 bq = vec2(oc.x / (10.0 + h1 * 14.0), (L - bl) / 0.95);
      float barge = h1 > 0.35 ? smoothstep(1.0, 0.45, length(bq)) : 0.0;
      base = mix(base, vec3(0.3, 0.13, 0.08), barge * 0.85);
      base = mix(base, vec3(0.9, 0.78, 0.64), smoothstep(0.1, 0.0, abs(length(bq) - 1.12)) * 0.5 * float(h1 > 0.35)); // pale rim
      // white oval, anticyclone in the zone at ~-31..-24
      float wl = -24.0 - h3 * 2.0;
      vec2 wq = vec2((oc.x - 20.0) / (5.5 + h2 * 3.0), (L - wl) / 1.6);
      float wo = h2 > 0.6 ? smoothstep(1.0, 0.55, length(wq)) : 0.0;
      base = mix(base, vec3(1.0, 0.98, 0.94), wo * 0.9);
    }
    base *= 0.9 + 0.25 * (puff - 0.3) + 0.12 * (lump - 0.5) * crisp;
    if (uCamAlt < 2.0) base = mix(vec3(0.62, 0.42, 0.3), base, 0.4); // seen from below: dull, evenly lit underside
    // Great Red Spot, beyond the southern horizon (drifts with the deck)
    vec2 g = (p - vec2(0.0, -8800.0)) / vec2(8000.0, 5400.0);
    float gr = length(g);
    if (gr < 1.25) {
      float ang = atan(g.y, g.x) + gr * 5.0 - t * 0.004;
      float swirl = fbm(vec3(cos(ang) * 3.0 * gr, sin(ang) * 3.0 * gr, 2.0), 3.0);
      float inside = smoothstep(1.05, 0.55, gr);
      vec3 red = mix(vec3(0.72, 0.28, 0.16), vec3(0.85, 0.48, 0.3), swirl);
      base = mix(base, red, inside * 0.92);
      base = mix(base, vec3(0.97, 0.9, 0.8), smoothstep(0.08, 0.0, abs(gr - 1.08)) * 0.5);
    }
    float a = mix(0.96, 0.99, zone);
    return clamp(a, 0.0, 1.0);
  }
  if (id == 5) { // ammonium hydrosulfide: tan, streaky, with darker gaps
    vec2 s = vec2(0.006, 0.03);
    float n = fbm(vec3(p * s, t * 0.008), octFor(0.03, fp));
    float n2 = fbm(vec3(p * s + sh * 0.5, t * 0.008), max(octFor(0.03, fp) - 1.0, 0.5));
    relief = clamp((n - n2) * 4.0, -1.0, 1.0);
    base = mix(vec3(0.42, 0.24, 0.13), vec3(0.78, 0.55, 0.34), smoothstep(0.2, 0.8, n));
    return 0.62 + 0.36 * smoothstep(0.25, 0.7, n);
  }
  // water clouds: towering, dark, ridged billows with glowing rifts between them
  float o = octFor(0.07, fp);
  float n = fbm(vec3(p * 0.07, t * 0.012), o);
  float n2 = fbm(vec3(p * 0.07 + sh * 0.5, t * 0.012), max(o - 1.0, 0.5));
  float big = fbm(vec3(p * 0.012, 40.0 + t * 0.004), octFor(0.012, fp));
  float tower = smoothstep(0.35, 0.75, big);
  float ridge = 1.0 - abs(2.0 * fbm(vec3(p * 0.18, 9.0), octFor(0.18, fp)) - 1.0);
  float billow = 1.0 - abs(2.0 * fbm(vec3(p * 0.3 + 3.0, t * 0.01), octFor(0.3, fp)) - 1.0);
  relief = clamp((n - n2) * 7.0 + (ridge - 0.5) * 1.2 * tower + (billow - 0.5) * 0.8, -1.0, 1.0);
  float body = smoothstep(0.3, 0.8, n * (0.55 + 0.7 * tower) + 0.25 * billow);
  base = mix(vec3(0.07, 0.05, 0.045), vec3(0.78, 0.62, 0.5), body);
  base *= 0.45 + 0.9 * tower;
  float rift = smoothstep(0.5, 0.28, n) * (1.0 - tower * 0.6);
  gEmit = vec3(0.3, 0.125, 0.04) * rift * smoothstep(-5.0, -40.0, uCamAlt);
  return 1.0;
}


vec3 lightning(vec2 hit, float alt) {
  if (uFlash <= 0.001) return vec3(0.0);
  float depth = max(alt + 50.0, 0.0);
  float d = length(hit - uFlashPos);
  float g = uFlash * exp(-d / (14.0 + depth * 0.9)) * exp(-depth / 55.0);
  return vec3(0.75, 0.82, 1.0) * g * 3.5;
}

// ---- thick cumulus slab ---------------------------------------------------
// Layer 3 is no longer a flat sheet: it is a slab 6 km thick that the view ray
// marches through in a few steps. That gives real parallax as you move, domed
// tops, cloud-on-cloud self shadowing, and shadows cast down onto the deck.
const float SLAB_Y0 = 2.6;
const float SLAB_Y1 = 9.0;

// How tall the cumulus is at a spot (0 = clear, 1 = reaches the slab top).
float slabCover(vec2 xz, float fp) {
  float base = fbm(vec3(xz * 0.045, 11.0 + uTime * 0.004), min(octFor(0.045, fp), 3.0));
  float mask = fbm(vec3(xz * 0.011, 21.0), min(octFor(0.011, fp), 2.0));
  return smoothstep(0.4, 0.78, base * (0.55 + 0.9 * mask));
}

float slabDensity(vec3 p, float cov, float fp) {
  float h = clamp((p.y - SLAB_Y0) / (SLAB_Y1 - SLAB_Y0), 0.0, 1.0);
  float det = fbm(vec3(p.xz * 0.32, h * 2.2 + 5.0 + uTime * 0.01), min(octFor(0.32, fp), 3.0));
  // domes: tall where coverage is high, eroded by billowy detail, flat-bottomed
  float d = (cov - h * 0.95) * 2.6 + (det - 0.5) * 1.5;
  return clamp(d, 0.0, 1.0) * smoothstep(0.0, 0.06, h + 0.06);
}

// Returns premultiplied colour in rgb, alpha in a.
vec4 shadeSlab(vec3 ro, vec3 rd, float pixAng) {
  if (abs(rd.y) < 0.012) return vec4(0.0);
  float tA = (SLAB_Y0 - ro.y) / rd.y;
  float tB = (SLAB_Y1 - ro.y) / rd.y;
  float t0 = max(min(tA, tB), 0.0);
  float t1 = max(tA, tB);
  if (t1 <= t0) return vec4(0.0);
  float tmax = 150.0;
  if (t0 > tmax) return vec4(0.0);
  t1 = min(t1, t0 + 26.0);
  float fp = max(t0, 0.5) * pixAng;
  // early out when the ray crosses clear sky
  vec3 pm = ro + rd * (0.5 * (t0 + t1));
  if (slabCover(pm.xz + vec2(uTime * LSPD[3], 0.0), fp) < 0.03 &&
      slabCover((ro + rd * t0).xz + vec2(uTime * LSPD[3], 0.0), fp) < 0.03) return vec4(0.0);

  const int N = 8;
  float dt = (t1 - t0) / float(N);
  float jit = 0.15 + 0.7 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 acc = vec3(0.0);
  float T = 1.0;
  float day = dayFactor();
  vec3 sc = sunColor();
  float reach = sunReach(SLAB_Y1);
  for (int i = 0; i < N; i++) {
    float t = t0 + dt * (float(i) + jit);
    vec3 p = ro + rd * t;
    vec2 xz = p.xz + vec2(uTime * LSPD[3], 0.0);
    float cov = slabCover(xz, fp + t * pixAng * 0.0);
    if (cov < 0.02) continue;
    vec3 pp = vec3(xz.x, p.y, xz.y);
    float d = slabDensity(pp, cov, max(t * pixAng, 0.01));
    if (d < 0.01) continue;
    // one tap toward the Sun: how much cloud lies between this point and the light
    vec3 sp = pp + uSunDir * 1.3;
    sp.y = min(sp.y, SLAB_Y1 + 0.5);
    float dl = slabDensity(sp, slabCover(sp.xz, fp), max(t * pixAng, 0.01));
    float lit = exp(-dl * 2.2);
    float h = clamp((p.y - SLAB_Y0) / (SLAB_Y1 - SLAB_Y0), 0.0, 1.0);
    // sunlit tops and rims, blue-grey shaded cores and flat dark bellies
    vec3 amb = mix(vec3(0.42, 0.37, 0.36), vec3(0.62, 0.6, 0.66), h) * (0.35 + 0.65 * day);
    vec3 sun = sc * lit * reach * day * (0.55 + 0.7 * h);
    vec3 col = vec3(0.96, 0.92, 0.86) * (amb * 0.55 + sun) + hazeColor(p.y) * 0.1;
    col += lightning(pp.xz - vec2(uTime * LSPD[3], 0.0), p.y) * 0.5;
    float a = 1.0 - exp(-d * min(dt, 2.2) * 0.85);
    acc += T * a * col;
    T *= 1.0 - a;
    if (T < 0.03) break;
  }
  float alpha = 1.0 - T;
  // distance fade (also hides where the curved planet would pull the slab away)
  float f = smoothstep(150.0, 55.0, t0);
  // aerial perspective
  float fogDist = mix(200.0, 1500.0, smoothstep(-50.0, 35.0, uCamAlt));
  float fog = 1.0 - exp(-t0 / fogDist);
  acc = mix(acc, hazeColor(mix(uCamAlt, SLAB_Y0, 0.5)) * alpha, fog);
  return vec4(acc * f, alpha * f);
}


vec3 shadeHit(int id, float alt, vec3 ro, vec3 rd, float t, float fp, bool fromAbove, out float alpha) {
  vec3 hit = ro + rd * t;
  vec2 p = hit.xz + vec2(uTime * LSPD[id], 0.0);
  vec3 base;
  float relief;
  gFpx = fp * max(abs(rd.y), 0.04);
  gEmit = vec3(0.0);
  alpha = layerSample(id, p, fp, base, relief);
  float d = dayFactor();
  vec3 sc = sunColor();
  float reach = sunReach(alt + (fromAbove ? 0.0 : -6.0));
  float lowSun = 1.0 - clamp(uSunDir.y * 2.5, 0.0, 1.0);
  float shade = clamp(0.62 + relief * (0.5 + 0.4 * lowSun), 0.06, 1.6);
  vec3 light;
  if (fromAbove) {
    light = sc * d * reach * shade * (0.5 + 0.5 * clamp(uSunDir.y * 3.0 + 0.2, 0.0, 1.0)) * 0.85;
    light += hazeColor(alt) * 0.15;
    light += deepGlow(alt) * clamp(0.7 + 0.9 * relief, 0.1, 1.6) * 0.8;
  } else {
    light = sc * d * reach * (0.2 + 0.14 * relief) + hazeColor(alt) * 0.3;
    light += deepGlow(uCamAlt) * clamp(0.7 + 0.6 * relief, 0.2, 1.4) * 0.8;
  }
  if (id == 4 && fromAbove) { // shadows of the cumulus slab fall on the deck, away from the Sun
    float k = min((4.2 - alt) / max(uSunDir.y, 0.12), 14.0);
    float cv = slabCover(hit.xz + vec2(uTime * LSPD[3], 0.0) + normalize(uSunDir.xz + 1e-4) * k, fp);
    light *= 1.0 - 0.62 * cv * d;
  }
  light += vec3(0.02, 0.022, 0.04); // starlight / airglow floor
  vec3 c = base * light + gEmit;
  c += lightning(p - vec2(uTime * LSPD[id], 0.0), alt) * (fromAbove ? 1.0 : 0.5);
  // aerial perspective
  float fogDist = mix(200.0, 1500.0, smoothstep(-50.0, 35.0, uCamAlt));
  float fog = 1.0 - exp(-t / fogDist);
  vec3 fc = hazeColor(mix(uCamAlt, alt, 0.5));
  c = mix(c, fc, fog);
  return c;
}

// First crossing of a layer by the view ray, with the planet curving away
// (the layer drops by t^2 / 2R). Returns -1 when the ray never meets it.
float layerT(float dh, float y) {
  if (dh < 0.0) {
    if (y >= 0.0) return -1.0;
    float s = -y;
    float disc = max(s * s - 2.0 * -dh / RAD, 0.0); // clamp: rays past the limb still reach it, far away
    return 2.0 * -dh / (s + sqrt(disc) + 1e-5);
  }
  if (y <= 0.0) return -1.0;
  return 2.0 * dh / (y + sqrt(y * y + 2.0 * dh / RAD));
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec2 uv = vUv * 2.0 - 1.0;
  uv.x *= uRes.x / uRes.y;
  float th = tan(uFov * 0.5);
  vec3 fw = vec3(cos(uPitch) * cos(uYaw), sin(uPitch), cos(uPitch) * sin(uYaw));
  vec3 rt = normalize(cross(fw, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(rt, fw);
  vec3 rd = normalize(fw + uv.x * th * rt + uv.y * th * up);
  vec3 ro = vec3(0.0, uCamAlt, 0.0);
  float pix = 2.0 * th / uRes.y;

  vec3 col = vec3(0.0);
  float T = 1.0;
  if (rd.y < 0.0) {
    for (int i = 0; i < NL; i++) {
      if (i == 3) { // thick cumulus slab
        vec4 sl = shadeSlab(ro, rd, pix);
        col += T * sl.rgb;
        T *= 1.0 - sl.a;
        continue;
      }
      float alt = LALT[i];
      if (alt >= uCamAlt) continue;
      float t = layerT(alt - uCamAlt, rd.y);
      if (t < 0.0 || t > 9000.0) break;
      float fp = t * pix / max(-rd.y, 0.04);
      float a;
      vec3 c = shadeHit(i, alt, ro, rd, t, fp, true, a);
      col += T * a * c;
      T *= 1.0 - a;
      if (T < 0.01) break;
    }
    vec3 abyss = mix(vec3(0.03, 0.018, 0.012), hazeColor(uCamAlt), 0.5);
    col += T * abyss;
  } else {
    for (int j = NL - 1; j >= 0; j--) {
      if (j == 3) {
        vec4 sl = shadeSlab(ro, rd, pix);
        col += T * sl.rgb;
        T *= 1.0 - sl.a;
        continue;
      }
      float alt = LALT[j];
      if (alt <= uCamAlt) continue;
      float t = layerT(alt - uCamAlt, rd.y);
      if (t < 0.0 || t > 9000.0) continue;
      float fp = t * pix / max(rd.y, 0.04);
      float a;
      vec3 c = shadeHit(j, alt, ro, rd, t, fp, false, a);
      col += T * a * c;
      T *= 1.0 - a;
      if (T < 0.01) break;
    }
    col += T * skyColor(rd);
  }

  // inside a cloud while passing through a layer
  vec3 cf = hazeColor(uCamAlt) * 1.15 + vec3(0.02);
  col = mix(col, cf, uInCloud * 0.85);

  // Low sun: a wide warm bloom and soft crepuscular rays fanning from the sun
  float low = smoothstep(0.22, 0.0, uSunDir.y) * smoothstep(-0.25, 0.0, uSunDir.y);
  float sd = max(dot(rd, uSunDir), 0.0);
  vec3 sa = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0)));
  vec3 sb = cross(uSunDir, sa);
  float ang = atan(dot(rd, sb), dot(rd, sa));
  float rays = fbm(vec3(cos(ang) * 2.6, sin(ang) * 2.6, uTime * 0.015), 3.0);
  rays = pow(smoothstep(0.3, 0.85, rays), 1.4);
  float reachSun = sunReach(uCamAlt);
  col += sunColor() * low * reachSun * (pow(sd, 10.0) * 0.45 + pow(sd, 3.0) * 0.05 + rays * pow(sd, 3.5) * 0.2);
  col += sunColor() * low * reachSun * exp(-abs(rd.y) * 9.0) * pow(sd, 1.5) * 0.22; // glow hugging the horizon

  // lightning lights the air around you a little, and the cloud in its direction
  float deepF = 1.0 - smoothstep(-50.0, 20.0, uCamAlt) * 0.7;
  col += vec3(0.6, 0.68, 0.85) * uFlash * 0.035 * deepF;
  vec3 sdir = normalize(vec3(uFlashPos.x, -50.0 - uCamAlt, uFlashPos.y));
  col += vec3(0.62, 0.7, 0.95) * uFlash * pow(max(dot(rd, sdir), 0.0), 10.0) * 0.28 * deepF;

  col = aces(col * 1.15);
  col = pow(col, vec3(1.0 / 2.2));
  // a touch of contrast and colour
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(lum), col, 1.18);
  col = clamp((col - 0.5) * 1.06 + 0.5, 0.0, 1.0);
  // vignette + film grain (also kills banding in dark gradients)
  float v = smoothstep(1.6, 0.35, length(vUv * 2.0 - 1.0));
  col *= mix(0.72, 1.0, v);
  float gr = hash(vec3(gl_FragCoord.xy, fract(uTime) * 100.0)) - 0.5;
  col += gr * uGrain;
  gl_FragColor = vec4(col, 1.0);
}
`
