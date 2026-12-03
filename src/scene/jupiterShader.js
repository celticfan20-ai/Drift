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
// haze, wisps, wisps, puffy tops, banded deck, ammonium hydrosulfide, water
const float LALT[7] = float[7](42.0, 22.0, 11.0, 4.0, 2.0, -20.0, -50.0);
const float LSPD[7] = float[7](0.25, 0.95, 0.7, 0.62, 0.42, 0.28, 0.16);
const float PLANET_R = 70000.0; // km, only used to bend the horizon a little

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

// Internal heat: Jupiter radiates more than it gets from the Sun, so the deep
// air glows a dim warm brown even with no sun at all.
float heatAt(float a) { return smoothstep(10.0, -45.0, a); }

vec3 hazeColor(float a) {
  float d = dayFactor();
  vec3 dayHaze = vec3(0.74, 0.5, 0.3) * (0.42 + 0.5 * smoothstep(0.0, 0.3, uSunDir.y));
  vec3 nightHaze = vec3(0.03, 0.026, 0.036);
  vec3 c = mix(nightHaze, dayHaze, d);
  float r = sunReach(a);
  c = mix(vec3(0.16, 0.085, 0.04) * (0.5 + d), c, r);
  c += vec3(0.19, 0.085, 0.032) * heatAt(a); // deep warm glow
  return c;
}

// warm scattering toward the sun, strongest when it is low
vec3 sunScatter(vec3 rd) {
  float sd = max(dot(normalize(vec3(rd.x, 0.0, rd.z) + 1e-5), normalize(vec3(uSunDir.x, 0.0, uSunDir.z) + 1e-5)), 0.0);
  float low = smoothstep(0.35, 0.0, abs(uSunDir.y - 0.02)) * smoothstep(-0.12, -0.02, uSunDir.y);
  float dayK = dayFactor();
  return sunColor() * (pow(sd, 5.0) * 0.55 + pow(sd, 24.0) * 0.5) * low * (0.35 + 0.65 * dayK) * sunReach(uCamAlt);
}

vec3 skyColor(vec3 rd) {
  float d = dayFactor();
  float h = max(rd.y, 0.0);
  vec3 zenith = mix(vec3(0.004, 0.007, 0.02), vec3(0.03, 0.12, 0.42), d);
  vec3 mid = mix(vec3(0.01, 0.012, 0.03), vec3(0.16, 0.3, 0.6), d);
  vec3 horizon = hazeColor(uCamAlt);
  vec3 sky = mix(horizon, mid, smoothstep(0.0, 0.2, h));
  sky = mix(sky, zenith, smoothstep(0.12, 0.85, h));
  // deeper in the atmosphere the blue is eaten by the decks above
  sky = mix(hazeColor(uCamAlt) * 0.8, sky, 0.35 + 0.65 * sunReach(uCamAlt));
  float sd = max(dot(rd, uSunDir), 0.0);
  float glowDay = smoothstep(-0.2, 0.05, uSunDir.y);
  sky += sunColor() * (pow(sd, 6.0) * 0.22 + pow(sd, 60.0) * 0.4) * glowDay;
  sky += sunColor() * pow(sd, 9000.0) * 14.0 * step(-0.02, uSunDir.y);
  sky += sunScatter(rd) * (1.0 - h * 0.7);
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

// Domed cloud tops: returns height 0..1 of a puffy field and a lit/occluded term.
float puffField(vec2 p, float fp, float sc) {
  float o = octFor(sc, fp);
  float n = fbm(vec3(p * sc, uTime * 0.01), o);
  float w = fbm(vec3(p * sc * 0.45 + 5.0, 2.0), max(o - 1.0, 0.5));
  return smoothstep(0.3, 0.78, n * 0.7 + w * 0.5);
}

// Returns coverage (alpha) and fills base color + a relief term.
float layerSample(int id, vec2 p, float fp, out vec3 base, out float relief) {
  float t = uTime;
  relief = 0.0;
  if (id == 0) { // high haze veil
    float n = fbm(vec3(p * 0.0025, t * 0.004), octFor(0.0025, fp));
    base = vec3(0.9, 0.7, 0.5);
    return smoothstep(0.4, 0.85, n) * 0.22;
  }
  if (id == 1 || id == 2) { // scattered ammonia wisps, stretched along the wind
    float sc = id == 1 ? 0.03 : 0.05;
    vec2 q = p * vec2(sc * 0.4, sc);
    float mask = fbm(vec3(p * 0.0035 + float(id), 7.0 + t * 0.003), octFor(0.0035, fp));
    float o = octFor(sc, fp);
    float n = fbm(vec3(q, t * 0.012), o);
    vec2 sh = normalize(uSunDir.xz + 1e-4) * 0.9;
    float n2 = fbm(vec3(q + sh, t * 0.012), max(o - 1.0, 0.5));
    relief = clamp((n - n2) * 5.0, -1.0, 1.0);
    float cov = n * (0.45 + 0.9 * mask);
    base = id == 1 ? vec3(1.0, 0.97, 0.92) : vec3(1.0, 0.94, 0.85);
    return smoothstep(0.5, 0.64, cov) * 0.92;
  }
  if (id == 3) { // puffy sunlit cloud tops
    float cell = puffField(p, fp, 0.05);
    float cell2 = puffField(p + normalize(uSunDir.xz + 1e-4) * 0.9, fp, 0.05);
    float fine = fbm(vec3(p * 0.16, 1.0 + t * 0.01), octFor(0.16, fp));
    relief = clamp((cell - cell2) * 5.0 + (fine - 0.5) * 0.9, -1.0, 1.0);
    float cover = fbm(vec3(p * 0.006, 11.0), octFor(0.006, fp));
    base = mix(vec3(0.8, 0.66, 0.52), vec3(1.0, 0.97, 0.9), cell);
    base *= 0.72 + 0.4 * fine; // shaded hollows between domes
    return smoothstep(0.3, 0.46, cell * (0.55 + 0.75 * cover)) * 0.96;
  }
  if (id == 4) { // the banded ammonia deck
    float warpA = fbm(vec3(p * 0.0022, t * 0.002), octFor(0.0022, fp)) - 0.5;
    float warpB = fbm(vec3(p * 0.006 + 13.0, t * 0.003), octFor(0.006, fp)) - 0.5;
    // band period ~ 330 km so several belts and zones fit between you and the horizon
    float lat = p.y * 0.019 + warpA * 2.6 + warpB * 0.7;
    float edgeN = fbm(vec3(p.x * 0.012, p.y * 0.03, t * 0.004), octFor(0.03, fp)) - 0.5;
    float band0 = sin(lat);
    // festoons and swirls: wavy, billowing displacement concentrated at the band edges
    float edgeMask = exp(-band0 * band0 * 6.0);
    lat += edgeMask * (sin(p.x * 0.06 + edgeN * 9.0 + lat * 3.0) * 0.55 + edgeN * 2.4);
    float band = sin(lat);
    float zone = smoothstep(-0.12, 0.2, band);
    vec2 q = p * vec2(0.008, 0.045) + vec2(warpB * 6.0, 0.0);
    float o = octFor(0.045, fp);
    float streak = fbm(vec3(q, t * 0.006), o);
    vec2 sh = normalize(uSunDir.xz + 1e-4) * vec2(1.2, 0.4);
    float streak2 = fbm(vec3(q + sh, t * 0.006), max(o - 1.0, 0.5));
    float puff = fbm(vec3(p * 0.025, 3.0 + t * 0.01), octFor(0.025, fp));
    relief = clamp((streak - streak2) * 3.5 + (puff - 0.5) * 0.7, -1.0, 1.0);
    vec3 cream = vec3(1.0, 0.93, 0.8);
    vec3 ochre = vec3(0.78, 0.5, 0.28);
    vec3 rust = vec3(0.5, 0.22, 0.12);
    float belt = 1.0 - zone;
    vec3 beltCol = mix(rust, ochre, smoothstep(0.2, 0.8, streak));
    vec3 zoneCol = mix(vec3(0.9, 0.78, 0.6), cream, smoothstep(0.3, 0.7, puff));
    base = mix(beltCol, zoneCol, zone);
    base *= 0.75 + 0.5 * streak;
    // thin dark rim right at the belt/zone boundary
    base *= 1.0 - 0.28 * edgeMask * (1.0 - zone);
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
    float a = mix(0.7 + 0.25 * puff, 0.99, zone);
    return clamp(a, 0.0, 1.0);
  }
  if (id == 5) { // ammonium hydrosulfide
    float n = fbm(vec3(p * vec2(0.008, 0.02), t * 0.008), octFor(0.02, fp));
    float n2 = fbm(vec3(p * vec2(0.008, 0.02) + 0.6, t * 0.008), octFor(0.02, fp) - 1.0);
    relief = clamp((n - n2) * 3.0, -1.0, 1.0);
    base = mix(vec3(0.42, 0.27, 0.17), vec3(0.66, 0.46, 0.3), n);
    return 0.72 + 0.26 * n;
  }
  // water clouds: towering, darker, lit by lightning
  float n = fbm(vec3(p * 0.012, t * 0.01), octFor(0.012, fp));
  float n2 = fbm(vec3(p * 0.012 + 0.5, t * 0.01), octFor(0.012, fp) - 1.0);
  float tw = puffField(p, fp, 0.022);
  float tw2 = puffField(p + normalize(uSunDir.xz + 1e-4) * 0.6, fp, 0.022);
  relief = clamp((n - n2) * 3.0 + (tw - tw2) * 3.5, -1.0, 1.0);
  // dark towers with warm, heat-lit edges
  base = mix(vec3(0.1, 0.075, 0.065), vec3(0.5, 0.36, 0.26), n * 0.6 + tw * 0.5);
  return 1.0;
}

vec3 lightning(vec2 hit, float alt) {
  if (uFlash <= 0.001) return vec3(0.0);
  float depth = max(alt + 50.0, 0.0);
  float d = length(hit - uFlashPos);
  float g = uFlash * exp(-d / (14.0 + depth * 0.9)) * exp(-depth / 55.0);
  return vec3(0.75, 0.82, 1.0) * g * 3.5;
}

vec3 shadeHit(int id, float alt, vec3 ro, vec3 rd, float t, float fp, bool fromAbove, out float alpha) {
  vec3 hit = ro + rd * t;
  vec2 p = hit.xz + vec2(uTime * LSPD[id], 0.0);
  vec3 base;
  float relief;
  alpha = layerSample(id, p, fp, base, relief);
  float d = dayFactor();
  vec3 sc = sunColor();
  float reach = sunReach(alt + (fromAbove ? 0.0 : -6.0));
  float lowSun = 1.0 - clamp(uSunDir.y * 2.5, 0.0, 1.0);
  float shade = 0.8 + relief * (0.42 + 0.4 * lowSun);
  vec3 light;
  if (fromAbove) {
    light = sc * d * reach * shade * (0.55 + 0.6 * clamp(uSunDir.y * 3.0 + 0.2, 0.0, 1.0));
    light += hazeColor(alt) * 0.3;
  } else {
    // seen from below: lit through the cloud (translucent), dark undersides
    light = sc * d * reach * (0.3 + 0.2 * relief) + hazeColor(alt) * 0.3;
  }
  // starlight / airglow floor, plus Jupiter's internal heat glow from below
  light += vec3(0.05, 0.045, 0.06);
  float heat = heatAt(alt);
  light += vec3(0.2, 0.1, 0.045) * heat * (0.65 + 0.7 * relief * (fromAbove ? 1.0 : -0.3));
  vec3 c = base * light;
  c += lightning(p - vec2(uTime * LSPD[id], 0.0), alt) * (fromAbove ? 1.0 : 0.5);
  // aerial perspective
  float fogDist = mix(90.0, 2600.0, smoothstep(-50.0, 35.0, uCamAlt));
  float fog = 1.0 - exp(-t / fogDist);
  vec3 fc = hazeColor(mix(uCamAlt, alt, 0.5)) + sunScatter(rd) * 0.8;
  fc += lightning(hit.xz, uCamAlt) * 0.08;
  c = mix(c, fc, fog);
  return c;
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
      float alt = LALT[i];
      if (alt >= uCamAlt) continue;
      float t = (uCamAlt - alt) / -rd.y;
      if (t > 9000.0) break;
      // planet curvature: far layers sit lower by s^2 / 2R
      float s0 = min(t * length(rd.xz), 6000.0);
      t = (uCamAlt - alt + s0 * s0 / (2.0 * PLANET_R)) / -rd.y;
      if (t > 9000.0) break;
      float fp = t * pix / max(-rd.y, 0.04);
      float a;
      vec3 c = shadeHit(i, alt, ro, rd, t, fp, true, a);
      col += T * a * c;
      T *= 1.0 - a;
      if (T < 0.01) break;
    }
    vec3 abyss = mix(vec3(0.05, 0.03, 0.02), hazeColor(uCamAlt), 0.55) + vec3(0.1, 0.05, 0.02) * heatAt(uCamAlt);
    col += T * abyss;
  } else {
    for (int j = NL - 1; j >= 0; j--) {
      float alt = LALT[j];
      if (alt <= uCamAlt) continue;
      float t = (alt - uCamAlt) / max(rd.y, 1e-4);
      if (t > 9000.0) continue;
      float s0 = min(t * length(rd.xz), 6000.0);
      t = (alt - uCamAlt - s0 * s0 / (2.0 * PLANET_R)) / max(rd.y, 1e-4);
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
  // lightning lights the air around you a little
  col += vec3(0.6, 0.68, 0.85) * uFlash * 0.035 * (1.0 - smoothstep(-50.0, 20.0, uCamAlt) * 0.7);

  // soft glow + god-rays when the sun is near the horizon
  {
    float fwd = dot(uSunDir, fw);
    float low = smoothstep(0.32, 0.0, abs(uSunDir.y - 0.02)) * smoothstep(-0.1, -0.01, uSunDir.y) * sunReach(uCamAlt);
    if (fwd > 0.05 && low > 0.0) {
      vec2 sp = vec2(dot(uSunDir, rt), dot(uSunDir, up)) / (fwd * th);
      vec2 dp = uv - sp;
      float r = length(dp);
      float ang = atan(dp.y, dp.x);
      float rays = noise(vec3(ang * 5.0, 1.0, uTime * 0.03)) * 0.6 + noise(vec3(ang * 13.0, 4.0, uTime * 0.05)) * 0.4;
      rays = pow(rays, 2.0);
      float falloff = exp(-r * 1.4);
      col += sunColor() * (rays * 0.35 + 0.18) * falloff * low * clamp(fwd * 1.5, 0.0, 1.0);
    }
  }
  col = aces(col * 1.15);
  col = pow(col, vec3(1.0 / 2.2));
  // vignette + film grain (also kills banding in dark gradients)
  float v = smoothstep(1.6, 0.35, length(vUv * 2.0 - 1.0));
  col *= mix(0.72, 1.0, v);
  float gr = hash(vec3(gl_FragCoord.xy, fract(uTime) * 100.0)) - 0.5;
  col += gr * uGrain;
  gl_FragColor = vec4(col, 1.0);
}
`
