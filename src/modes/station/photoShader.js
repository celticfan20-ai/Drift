// The Station "photo" look: one painted panorama, brought to life in a single full-screen pass.
//  - the sky and clouds stream along the painting's own streaks (two-phase flow warp, so nothing stretches for ever)
//  - the towers and the deck only billow a little (noise warp), the far layers slide against the near ones (parallax)
//  - a light sharpen and a fine cloud grain keep it crisp when a phone shows only a slice of the painting
//  - the time of day recolours the whole picture (grade.js, from the real Sun elevation); Sun and moons are drawn here
//  - lightning lights the deck from within
// Textures: uPhoto (painting), uAux (R depth, G cloud motion, B tower mask).
export const photoFrag = /* glsl */ `
precision highp float;
in vec2 vUv;
layout(location = 0) out vec4 outCol;
uniform sampler2D uPhoto, uAux;
uniform vec2 uTexel;         // one painting pixel in uv
uniform float uGrainD;       // fine cloud grain strength (0 = off)
uniform float uSharp;
uniform vec3 uShadow, uTop, uHor, uLight, uRim, uSunCol;
uniform float uRimK;
uniform vec4 uMoonP[3];      // x, y in painting uv, radius (painting heights), lit fraction
uniform vec4 uMoonCol[3];    // rgb, visibility
uniform float uT;            // seconds of cloud time
uniform float uAspect;       // canvas width / height
uniform float uImgAspect;    // painting width / height
uniform vec2 uCenter;        // visible window centre in painting uv (x)
uniform float uVw;           // visible width as a fraction of the painting (1 = the whole picture)
uniform float uImgH;         // painting height as a fraction of the screen height (<1 leaves room above and below)
uniform float uSway;         // camera sway, -1..1
uniform float uFlash;        // storm flash level 0..1.5
uniform vec2 uFlashAt;       // where the flash happens in painting uv
uniform float uNight;        // 0 .. 1 how much it is night
uniform float uDim;
uniform float uGrain, uSeed;
uniform vec2 uSun;           // the Sun in painting uv (height follows the real elevation)
uniform float uMotion;       // 0 still .. 1 full
uniform float uSunK;         // how much Sun there is (0 below the horizon or eclipsed)

float h21(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p + 19.19); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 5.3; a *= 0.5; } return s; }

float luma(vec3 c) { return dot(c, vec3(0.3, 0.55, 0.15)); }

// Re-tone the painting for the time of day: its own light and shade stay, the colours come from the palette.
vec3 grade(vec3 c, float v) {
  float l = pow(clamp(luma(c), 0.0, 1.0), mix(1.0, 0.82, uNight));   // night lifts the cloud tops
  vec3 sky = mix(uHor, uTop, smoothstep(0.70, 0.12, v));
  vec3 tone = mix(uShadow, sky, smoothstep(0.08, 0.50, l));
  tone = mix(tone, uLight, smoothstep(0.50, 0.88, l));
  return mix(tone, c * (tone / max(luma(tone), 0.02)) , 0.12 * (1.0 - uNight));
}

void main() {
  float vw = uVw;
  float cx = clamp(uCenter.x, vw * 0.5, 1.0 - vw * 0.5);
  float sy = 1.0 - vUv.y;                                // screen y from the top
  vec2 uv0 = vec2(cx + (vUv.x - 0.5) * vw, 0.5 + (sy - 0.5) / uImgH);
  // beyond the painting's top and bottom edge (whole-picture view): the edge colour, blurred and fading into the dark
  float beyond = max(max(0.012 - uv0.y, uv0.y - 0.978), 0.0) * uImgH;   // in screen heights
  float edgeY = clamp(uv0.y, 0.012, 0.978); // the painting's last rows carry a green border: never show them
  if (beyond > 0.0) {
    // extend the sky: the painting mirrored across its edge, smeared wide so it reads as soft cloud, fading to dark far out
    float fade = exp(-beyond * 2.6);
    float ym = clamp(uv0.y < 0.5 ? 0.012 + (0.012 - uv0.y) : 0.978 - (uv0.y - 0.978), 0.012, 0.978);
    vec3 e = vec3(0.0);
    for (int i = -6; i <= 6; i++) e += texture(uPhoto, vec2(uv0.x + float(i) * 0.05 * uVw, ym + float(i) * 0.004)).rgb;
    e /= 13.0;
    vec3 col = mix(uShadow * 0.8, grade(e, clamp(uv0.y, 0.0, 1.0)), fade * 0.9);
    float g = (h21(vUv * 900.0 + uSeed) - 0.5) * uGrain;
    col = col * (1.0 - uDim) + g;
    outCol = vec4(col, 1.0);
    return;
  }
  uv0.y = edgeY;
  vec4 ax = texture(uAux, uv0);
  float depth = ax.r, mot = ax.g * uMotion, tow = ax.b;
  // parallax: near layers move more than far ones as the camera sways
  uv0.x += (depth - 0.45) * uSway * 0.012;
  uv0.y += (depth - 0.45) * uSway * 0.004;

  // streaming: the painting's streaks fan out from a point low in the middle, the sky slides along them
  vec2 V = vec2(0.66, 0.63);
  vec2 dv = (uv0 - V) * vec2(uImgAspect, 1.0);
  float dl = length(dv) + 1e-3;
  vec2 dir = dv / dl / vec2(uImgAspect, 1.0);
  float spd = 0.045 * (0.35 + min(dl, 1.6));
  float ph = uT * 0.045;
  float p0 = fract(ph), p1 = fract(ph + 0.5);
  // short cross-fade between the two flow phases: a long one shows the picture twice and looks soft
  float w = smoothstep(0.25, 0.75, abs(2.0 * p0 - 1.0));
  vec2 off0 = dir * p0 * spd * mot, off1 = dir * p1 * spd * mot;
  // billowing: slow churn of the tower skin and the deck, plus a faint boil everywhere
  vec2 nq = uv0 * vec2(uImgAspect, 1.0) * 14.0;
  vec2 boil = (vec2(fbm(nq + uT * 0.05), fbm(nq + 17.0 - uT * 0.04)) - 0.5) * (0.0035 * (0.3 + tow) + 0.0012 * mot);
  vec2 p = uv0 + boil - (w > 0.5 ? off1 : off0);   // the stronger phase carries the fine detail
  vec3 c = mix(texture(uPhoto, uv0 - off0 + boil).rgb, texture(uPhoto, uv0 - off1 + boil).rgb, w);

  // light sharpen
  vec3 soft = 0.25 * (texture(uPhoto, p + vec2(uTexel.x, 0.0)).rgb + texture(uPhoto, p - vec2(uTexel.x, 0.0)).rgb
                    + texture(uPhoto, p + vec2(0.0, uTexel.y)).rgb + texture(uPhoto, p - vec2(0.0, uTexel.y)).rgb);
  vec3 det = texture(uPhoto, p).rgb - soft;
  c = clamp(c + clamp(det * uSharp, -0.09, 0.09), 0.0, 1.0);
  float cloud = clamp(max(tow, smoothstep(0.68, 0.84, uv0.y)), 0.0, 1.0);
  // fine grain in the cloud bodies, stuck to the painting so it travels with it
  if (uGrainD > 0.0) c *= 1.0 + (vn(p * vec2(uImgAspect, 1.0) * 620.0) - 0.5) * uGrainD * (0.35 + 0.65 * cloud);
  float lum = luma(c);
  vec3 lit0 = c;

  // rim light: cloud pixels that are brighter than the ones further from the Sun are edges facing it
  vec2 ts = (uSun - uv0) * vec2(uImgAspect, 1.0);
  float rs = length(ts);
  vec2 sd = ts / max(rs, 1e-3);
  float e1 = lum - luma(texture(uPhoto, p - sd * uTexel * 5.0).rgb);
  float e2 = lum - luma(texture(uPhoto, p - sd * uTexel * 16.0).rgb);
  float rim = smoothstep(0.02, 0.22, max(e1, e2 * 0.8));

  // the painting's own glow would read as a second Sun at night
  float glow = exp(-dot((uv0 - vec2(0.67, 0.36)) * vec2(uImgAspect, 1.0), (uv0 - vec2(0.67, 0.36)) * vec2(uImgAspect, 1.0)) / 0.09);
  c = grade(c * (1.0 - 0.45 * uNight * glow), uv0.y);
  c += uRim * rim * uRimK * (0.14 + 0.24 * cloud) * (0.55 + 0.45 * exp(-rs * rs / 0.5));
  c += uNight * cloud * vec3(0.055, 0.060, 0.125) * smoothstep(0.06, 0.45, lum);   // tower tops keep their shape

  // light slides in the clouds; warm band along the horizon below the Sun
  float drift = vn(uv0 * vec2(uImgAspect, 1.0) * 5.0 + vec2(uT * 0.03, 0.0));
  c *= 1.0 + (drift - 0.5) * 0.10 * mot * smoothstep(0.5, 0.0, rs);
  float band = exp(-pow((uv0.y - 0.73) / 0.07, 2.0)) * exp(-pow((uv0.x - uSun.x) / 0.22, 2.0));
  c += uHor * band * 0.30 * uSunK * (1.0 - cloud) * smoothstep(0.45, 0.7, uSun.y);

  // the Sun: a soft disc with a faint bloom, thinned where it sits behind darker cloud
  float breathe = 0.93 + 0.07 * sin(uT * 0.37);
  float veil = mix(0.55, 1.0, smoothstep(0.18, 0.62, luma(lit0))) * (1.0 - tow * 0.85);
  float disc = smoothstep(0.024, 0.009, rs) * veil;
  float bloom = (0.45 * exp(-rs * rs / 0.0016) + 0.20 * exp(-rs * rs / 0.016) + 0.07 * exp(-rs * rs / 0.12)) * breathe;
  vec3 sun = clamp((uSunCol * bloom + mix(uSunCol, vec3(1.0), 0.55) * disc) * uSunK, 0.0, 1.0);
  // high in a bright sky: deepen the gold just around it so the disc stands out (a wide, even falloff, no ring)
  c *= 1.0 - 0.16 * uSunK * smoothstep(0.55, 0.30, uSun.y) * exp(-rs * rs / 0.03) * (1.0 - disc);
  c = 1.0 - (1.0 - clamp(c, 0.0, 1.0)) * (1.0 - sun);

  // moons: lit spheres with their real phase, the lit side turned toward the Sun
  for (int i = 0; i < 3; i++) {
    float vis = uMoonCol[i].a * (1.0 - tow);
    if (vis <= 0.0) continue;
    vec2 q = (uv0 - uMoonP[i].xy) * vec2(uImgAspect, 1.0) / uMoonP[i].z;
    float d = length(q);
    c += uMoonCol[i].rgb * vis * uNight * 0.16 * exp(-d * d / 9.0);
    if (d > 1.15) continue;
    float ca = clamp(2.0 * uMoonP[i].w - 1.0, -1.0, 1.0);
    vec3 n = vec3(q, sqrt(max(0.0, 1.0 - d * d)));
    vec3 ldir = vec3((uSun.x >= uMoonP[i].x ? 1.0 : -1.0) * sqrt(1.0 - ca * ca), 0.0, ca);
    float lit = smoothstep(-0.08, 0.22, dot(n, ldir));
    float mottle = 0.86 + 0.28 * vn(q * 3.0 + float(i) * 7.0);
    // the unlit side is the sky by day, a faint dark disc at night
    vec3 face = mix(mix(c, uTop, 0.75 * uNight), uMoonCol[i].rgb * mottle, lit);
    // by day a moon is a pale shape added to the sky, never a dark one
    face = mix(1.0 - (1.0 - c) * (1.0 - uMoonCol[i].rgb * mottle * lit * 0.8), face, uNight);
    c = mix(c, face, smoothstep(1.12, 0.92, d) * vis);
  }

  // lightning: light from within the cloud (the painting's own structure shows), and a soft glow around it
  float fl = uFlash;
  if (fl > 0.0) {
    vec2 df = (uv0 - uFlashAt) * vec2(uImgAspect, 1.0);
    float r2 = dot(df, df);
    float body = smoothstep(0.08, 0.55, lum);
    vec3 fc = vec3(0.62, 0.64, 1.0);
    c += fc * fl * exp(-r2 / 0.05) * (0.12 + 0.75 * body) * (0.5 + 0.5 * cloud);
    c += fc * fl * 0.10 * exp(-r2 / 0.4);
  }
  c *= 1.0 - uDim;
  c += (h21(vUv * 900.0 + uSeed) - 0.5) * uGrain;
  outCol = vec4(c, 1.0);
}
`
