// The "Accurate" colours for the painted Station. The painting gives only shapes and light-and-shade; every colour is
// computed: sky from the scattering table, cloud albedo from Cassini, light from the real Sun. See docs/COLOR_SCIENCE.md.
// All mixing is in linear light; the result is encoded to sRGB at the end.
export const accurateFrag = /* glsl */ `
precision highp float;
in vec2 vUv;
layout(location = 0) out vec4 outCol;
uniform sampler2D uPhoto, uAux, uCloud, uSky, uM0, uM1, uM2;
uniform float uT, uImgAspect, uVw, uImgH, uSway, uFlash, uNight, uDim, uSeed, uSharp, uMotion, uSunK, uPx, uSunR;
uniform vec2 uCenter, uFlashAt, uSun, uTexel;
uniform vec3 uDirect, uAmbient, uDisc;
uniform vec3 uBrown, uOchre, uTan_, uCream, uWhite;
uniform vec4 uMoonP[3];     // x, y in painting uv, radius (painting heights), visibility
uniform vec3 uMoonL[3];     // direction of the Sun as seen on that moon's disc

float h21(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p + 19.19); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 5.3; a *= 0.5; } return s; }
float luma(vec3 c) { return dot(c, vec3(0.3, 0.55, 0.15)); }

// the table's layout matches skycolor.js: rows = view elevation, columns = azimuth from the Sun, both dense near 0
vec3 skyAt(float x, float v) {
  float s = clamp((0.745 - v) / 0.6, 0.0, 1.0);
  // inverse of the Sun's placement (grade.js sunV) up to 54 degrees, then eases to the zenith so no edge shows
  s = clamp((0.745 - v) / 0.6, 0.0, 1.3);
  float el = s < 0.85 ? degrees(asin(pow(s, 1.3333))) : 90.0 - 36.4 * exp(-(s - 0.85) * 3.35);
  float az = min(180.0, abs(x - uSun.x) * uImgAspect * 64.0);
  vec2 t = vec2((sqrt(az / 180.0) * 31.0 + 0.5) / 32.0, (sqrt(el / 90.0) * 47.0 + 0.5) / 48.0);
  return texture(uSky, t).rgb;
}
vec3 tone(vec3 c) { float m = max(c.r, max(c.g, c.b)); if (m <= 0.8) return c; return c * ((0.8 + 0.2 * (1.0 - exp(-(m - 0.8) / 0.2))) / m); }
vec3 encode(vec3 c) { return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }

void main() {
  float vw = uVw;
  float cx = clamp(uCenter.x, vw * 0.5, 1.0 - vw * 0.5);
  float sy = 1.0 - vUv.y;
  vec2 uv0 = vec2(cx + (vUv.x - 0.5) * vw, 0.5 + (sy - 0.5) / uImgH);
  float beyond = max(max(0.012 - uv0.y, uv0.y - 0.978), 0.0) * uImgH;
  uv0.y = clamp(uv0.y, 0.012, 0.978);

  vec4 ax = texture(uAux, uv0);
  float depth = ax.r, mot = ax.g * uMotion, tow = ax.b;
  uv0.x += (depth - 0.45) * uSway * 0.012;
  uv0.y += (depth - 0.45) * uSway * 0.004;

  // flow and billow, exactly as in the painted look
  vec2 dv = (uv0 - vec2(0.66, 0.63)) * vec2(uImgAspect, 1.0);
  float dl = length(dv) + 1e-3;
  vec2 dir = dv / dl / vec2(uImgAspect, 1.0);
  float spd = 0.045 * (0.35 + min(dl, 1.6));
  float ph = uT * 0.045;
  float p0 = fract(ph), p1 = fract(ph + 0.5);
  float w = smoothstep(0.25, 0.75, abs(2.0 * p0 - 1.0));
  vec2 off0 = dir * p0 * spd * mot, off1 = dir * p1 * spd * mot;
  vec2 nq = uv0 * vec2(uImgAspect, 1.0) * 14.0;
  vec2 boil = (vec2(fbm(nq + uT * 0.05), fbm(nq + 17.0 - uT * 0.04)) - 0.5) * (0.0035 * (0.3 + tow) + 0.0012 * mot);
  vec2 p = uv0 + boil - (w > 0.5 ? off1 : off0);
  float l = mix(luma(texture(uPhoto, uv0 - off0 + boil).rgb), luma(texture(uPhoto, uv0 - off1 + boil).rgb), w);
  float cover = mix(texture(uCloud, uv0 - off0 + boil).r, texture(uCloud, uv0 - off1 + boil).r, w);
  float soft = 0.25 * (luma(texture(uPhoto, p + vec2(uTexel.x, 0.0)).rgb) + luma(texture(uPhoto, p - vec2(uTexel.x, 0.0)).rgb)
                     + luma(texture(uPhoto, p + vec2(0.0, uTexel.y)).rgb) + luma(texture(uPhoto, p - vec2(0.0, uTexel.y)).rgb));
  float det = clamp((luma(texture(uPhoto, p).rgb) - soft) * uSharp, -0.09, 0.09);
  l = clamp(l + det * cover, 0.0, 1.0);

  // ---- sky: smooth, computed, no grain ----
  vec3 sky = skyAt(uv0.x, uv0.y);

  // ---- clouds: albedo x (sunlight on the lit parts + blue-grey skylight) ----
  float band = fbm(vec2(uv0.x * uImgAspect * 1.1, uv0.y * 17.0));
  vec3 alb = mix(uBrown, uOchre, smoothstep(0.30, 0.40, band));
  alb = mix(alb, uTan_, smoothstep(0.40, 0.50, band));
  alb = mix(alb, uCream, smoothstep(0.52, 0.62, band));
  float bright = max(tow * smoothstep(0.25, 0.6, l), smoothstep(0.50, 0.84, l));
  alb = mix(alb, mix(uCream, uWhite, max(tow, smoothstep(0.65, 0.9, l))), bright);
  float shade = smoothstep(0.14, 0.80, l);
  alb = mix(alb, uTan_, 0.5 * (1.0 - shade));   // in shadow the belt colours read weaker: skylight dominates
  vec3 cloud = alb * (uDirect * (0.04 + 1.10 * shade * shade) + uAmbient * (0.55 + 0.65 * shade));
  // distance: far clouds near the horizon fade into the sky's own colour
  cloud = mix(cloud, skyAt(uv0.x, 0.735), 0.6 * exp(-pow((uv0.y - 0.735) / 0.05, 2.0)));
  vec3 c = mix(sky, cloud, cover);

  // ---- the Sun: true size, with the glare a bright point makes in an eye or a lens ----
  vec2 ts = (uSun - uv0) * vec2(uImgAspect, 1.0);
  float rs = length(ts);
  float veil = 1.0 - 0.25 * cover * (1.0 - smoothstep(0.25, 0.7, l));   // thin cloud in front: the Sun still punches through
  float disc = smoothstep(uSunR + uPx, max(0.0, uSunR - uPx), rs);
  float glare = 1.10 * exp(-rs * rs / 0.000040) + 0.30 * exp(-rs * rs / 0.0007) + 0.07 * exp(-rs * rs / 0.012);
  c += mix(uDisc, vec3(1.0), 0.35 * disc) * (disc * 8.0 + glare) * uSunK * veil;

  // ---- night, exposure-adapted: the same shapes lifted in cool blue-grey (never black) ----
  vec3 nSky = vec3(0.0075, 0.0105, 0.0175) * mix(1.25, 0.8, smoothstep(0.7, 0.1, uv0.y));
  vec3 nCloud = vec3(0.62, 0.74, 0.95) * (0.020 + 0.30 * pow(l, 1.6)) * (0.75 + 0.5 * luma(alb));
  c = mix(c, mix(nSky, nCloud, cover), uNight);

  // ---- moons: textured spheres, sub-Jupiter side toward us, lit by the real Sun ----
  for (int i = 0; i < 3; i++) {
    float vis = uMoonP[i].w * (1.0 - tow);
    if (vis <= 0.0) continue;
    vec2 q = (uv0 - uMoonP[i].xy) * vec2(uImgAspect, 1.0) / uMoonP[i].z;
    float d = length(q);
    float aa = uPx / uMoonP[i].z;
    if (d > 1.0 + aa) continue;
    vec3 n = vec3(q.x, -q.y, sqrt(max(0.0, 1.0 - d * d)));
    vec2 tuv = vec2(atan(n.x, n.z) / 6.2831853 + 0.5, 0.5 - asin(clamp(n.y, -1.0, 1.0)) / 3.1415927);
    vec3 tx = i == 0 ? textureLod(uM0, tuv, 0.0).rgb : i == 1 ? textureLod(uM1, tuv, 0.0).rgb : textureLod(uM2, tuv, 0.0).rgb;
    float mu = max(0.0, dot(n, uMoonL[i]));
    // airless, dusty surfaces stay bright almost to the edge (Lommel-Seeliger)
    float lit = smoothstep(0.0, 0.06, mu) * 2.0 * mu / (mu + max(n.z, 0.05));
    vec3 face = pow(tx, vec3(2.2)) * (lit * mix(0.95, 1.25, uNight) + mix(0.012, 0.055, uNight)) + nSky * uNight;   // the small constant is Jupiter-shine, lifted with the night exposure
    float a = smoothstep(1.0 + aa, 1.0 - aa, d) * vis;
    // by day the sky is in front of the moon, so it can only add light; at night it hides what is behind it
    c = mix(c + face * a * 0.55, mix(c, face, a), uNight);
  }

  // ---- lightning: white with a slight warm tint, from inside the cloud ----
  if (uFlash > 0.0) {
    vec2 df = (uv0 - uFlashAt) * vec2(uImgAspect, 1.0);
    float r2 = dot(df, df);
    c += vec3(1.0, 0.93, 0.83) * uFlash * cover * (0.30 * exp(-r2 / 0.03) * (0.15 + 1.3 * l * l) + 0.020 * exp(-r2 / 0.25));
  }

  c = tone(c);
  c = mix(c, c * 0.25, clamp(beyond * 3.0, 0.0, 1.0));   // Fit view: fade out above and below the painting
  vec3 out_ = encode(c * (1.0 - uDim));
  out_ += (h21(vUv * 913.0 + uSeed) + h21(vUv * 571.0 - uSeed) - 1.0) / 255.0;   // tiny dither against banding
  outCol = vec4(out_, 1.0);
}
`
