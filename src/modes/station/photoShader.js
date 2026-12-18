// The Station "photo" look: one painted panorama, brought to life in a single full-screen pass.
//  - the sky and clouds stream along the painting's own streaks (two-phase flow warp, so nothing stretches for ever)
//  - the towers and the deck only billow a little (noise warp), the far layers slide against the near ones (parallax)
//  - the painted Sun breathes, lightning lights the deck from within, a high Sun cools the picture, night grades it down
// Textures: uPhoto (painting, bolts painted out), uAux (R depth, G cloud motion, B tower mask), uBolt (the painted bolts, added during a flash).
export const photoFrag = /* glsl */ `
precision highp float;
in vec2 vUv;
layout(location = 0) out vec4 outCol;
uniform sampler2D uPhoto, uAux, uBolt;
uniform float uT;            // seconds of cloud time
uniform float uAspect;       // canvas width / height
uniform float uImgAspect;    // painting width / height
uniform vec2 uCenter;        // visible window centre in painting uv (x)
uniform float uVw;           // visible width as a fraction of the painting (1 = the whole picture)
uniform float uImgH;         // painting height as a fraction of the screen height (<1 leaves room above and below)
uniform float uSway;         // camera sway, -1..1
uniform float uFlash;        // storm flash level 0..1.5
uniform vec2 uFlashAt;       // where the flash happens in painting uv
uniform float uNight;        // 0 .. 1 night grade
uniform float uDay;          // 0 .. 1 high Sun
uniform float uMoon;         // moonlight 0..1
uniform float uDim;
uniform float uGrain, uSeed;
uniform vec2 uSun;           // painted Sun in painting uv
uniform vec4 uBoltBox;       // x0 y0 x1 y1 of the bolt layer in painting uv
uniform float uMotion;       // 0 still .. 1 full
uniform float uSunK;         // 1 - eclipse cover

float h21(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p + 19.19); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 5.3; a *= 0.5; } return s; }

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
    vec3 dark = uv0.y < 0.5 ? vec3(0.07, 0.05, 0.04) : vec3(0.05, 0.04, 0.035);
    vec3 col = mix(dark, e, fade * 0.9);
    float g = (h21(vUv * 900.0 + uSeed) - 0.5) * uGrain;
    vec3 nn = vec3(dot(col, vec3(0.3, 0.55, 0.15))) * vec3(0.34, 0.44, 0.74) * (0.30 + 0.60 * uMoon);
    col = mix(col, nn, uNight) * (1.0 - uDim) + g;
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
  float w = abs(2.0 * p0 - 1.0);
  vec2 off0 = dir * p0 * spd * mot, off1 = dir * p1 * spd * mot;
  // billowing: slow churn of the tower skin and the deck, plus a faint boil everywhere
  vec2 nq = uv0 * vec2(uImgAspect, 1.0) * 14.0;
  vec2 boil = (vec2(fbm(nq + uT * 0.05), fbm(nq + 17.0 - uT * 0.04)) - 0.5) * (0.0035 * (0.3 + tow) + 0.0012 * mot);
  vec3 c0 = texture(uPhoto, uv0 - off0 + boil).rgb;
  vec3 c1 = texture(uPhoto, uv0 - off1 + boil).rgb;
  vec3 c = mix(c0, c1, w);
  float lum = dot(c, vec3(0.3, 0.55, 0.15));

  // the painted Sun breathes, light slides in the clouds around it
  vec2 ds = (uv0 - uSun) * vec2(uImgAspect, 1.0);
  float rs = length(ds);
  float breathe = 0.85 + 0.15 * sin(uT * 0.37) + 0.05 * sin(uT * 1.3 + 1.0);
  c += vec3(1.0, 0.72, 0.38) * (0.07 * exp(-rs * rs / 0.012) + 0.03 * exp(-rs * rs / 0.12)) * breathe * uSunK * (1.0 - uNight);
  float drift = vn(uv0 * vec2(uImgAspect, 1.0) * 5.0 + vec2(uT * 0.03, 0.0));
  c *= 1.0 + (drift - 0.5) * 0.10 * mot * smoothstep(0.5, 0.0, rs);

  // time of day: the painting is a golden hour; a high Sun cools and brightens it, night grades it cool and dark
  vec3 lit0 = c;
  c = mix(c, c * vec3(0.90, 0.98, 1.10) * 1.06, uDay * 0.65);
  vec3 nc = vec3(lum) * vec3(0.34, 0.44, 0.74) + c * vec3(0.10, 0.12, 0.20);
  nc *= 0.30 + 0.60 * uMoon;
  c = mix(c, nc, uNight);

  // lightning: light from within the deck (shows the painting's own structure), a glow in the haze, the painted bolts
  float fl = uFlash;
  if (fl > 0.0) {
    vec2 bq = (uv0 - uBoltBox.xy) / (uBoltBox.zw - uBoltBox.xy);
    vec3 bolt = (bq.x > 0.0 && bq.x < 1.0 && bq.y > 0.0 && bq.y < 1.0) ? texture(uBolt, bq).rgb : vec3(0.0);
    vec2 df = (uv0 - uFlashAt) * vec2(uImgAspect, 1.0);
    float r2 = dot(df, df);
    float inside = 0.45 + 0.55 * (1.0 - tow * 0.4);
    vec3 fc = vec3(0.60, 0.68, 1.0);
    c += lit0 * fc * fl * 1.5 * exp(-r2 / 0.10) * inside * (0.65 + 0.65 * uNight);
    c += fc * fl * 0.22 * exp(-r2 / 0.03) * (0.3 + lum);
    c += vec3(0.7, 0.75, 1.0) * fl * 0.05 * exp(-r2 / 0.8);
    c += bolt * fl * 2.2;
  }
  c *= 1.0 - uDim;
  c += (h21(vUv * 900.0 + uSeed) - 0.5) * uGrain;
  outCol = vec4(c, 1.0);
}
`
