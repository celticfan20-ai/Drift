// Ground, tile and sky shaders for the solid worlds, on top of the Mars ones (view/mars/groundShaders.js, view/skyShaders.js).
// STYLE picks the world at compile time: 1 regolith (Moon, Mercury), 2 Venus, 3 Titan, 4 Io, 5 Europa.
import { skyCommon, makeBgFrag } from '../view/skyShaders.js'
import { makeTileFrag, light, tileN } from '../view/mars/groundShaders.js'

export const STYLE = { moon: 1, mercury: 1, venus: 2, titan: 3, io: 4, europa: 5 }
/** Which tile kinds fill the four detail slots: soil, second pattern, rock face, grit. */
export const TILES = { moon: [4, 4, 2, 3], mercury: [4, 4, 2, 3], venus: [0, 5, 2, 3], titan: [0, 1, 2, 3], io: [6, 7, 2, 3], europa: [6, 8, 2, 3] }

export const tileFrag = makeTileFrag(/* glsl */ `
  if (uKind == 4) {            // regolith: fine powder, clods, and pits on top of pits
    float h = (fb(u, 7.0, 1.0, 6) - 0.5) * 0.020 + (fb(u, 110.0, 9.0, 3) - 0.4) * 0.0040;
    h += pits(u, 5.0, 200.0, 0.75) + pits(u, 13.0, 210.0, 0.75) + pits(u, 34.0, 220.0, 0.6);
    vec2 a = stones(u, 21.0, 230.0, 0.22, 0.24), b = stones(u, 60.0, 240.0, 0.40, 0.32);
    float s = max(a.x, b.x);
    return vec2(h + s * 0.8, s <= 0.0 ? 0.0 : (s == a.x ? a.y : b.y));
  }
  if (uKind == 5) {            // flat plates of lava, split along clean cracks, each a slightly different height and shade
    vec2 w = u + 0.022 * vec2(vn(u * 9.0, 9.0, 300.0) - 0.5, vn(u * 9.0, 9.0, 301.0) - 0.5) + 0.006 * vec2(vn(u * 40.0, 40.0, 302.0) - 0.5, vn(u * 40.0, 40.0, 303.0) - 0.5);
    vec3 A = plates(w, 5.0, 310.0), B = plates(w, 13.0, 320.0);
    float thin = step(0.62, A.y) * smoothstep(0.0, 0.05, B.x);                       // some plates have flaked into smaller ones
    float up = smoothstep(0.015, 0.055, A.x);
    float h = up * (0.008 + 0.018 * A.y + step(0.62, A.y) * 0.010 * B.y * thin) + (fb(u, 24.0, 330.0, 5) - 0.5) * 0.007 + (vn(u * 160.0, 160.0, 331.0) - 0.5) * 0.0012;
    return vec2(h, up * mix(1.0, 0.72 + 0.28 * thin, step(0.62, A.y)) * (0.42 + 0.38 * A.y + 0.35 * (fb(u, 10.0, 340.0, 4) - 0.45) + step(0.62, A.y) * 0.12 * (B.y - 0.5)));
  }
  if (uKind == 6) {            // frost and fine grains: soft crust with small pits and crumbs
    float h = (fb(u, 6.0, 400.0, 6) - 0.5) * 0.024 + (fb(u, 90.0, 410.0, 3) - 0.4) * 0.0036 + pits(u, 9.0, 420.0, 0.35);
    vec2 a = stones(u, 17.0, 430.0, 0.25, 0.26), b = stones(u, 52.0, 440.0, 0.40, 0.34);
    float s = max(a.x, b.x);
    return vec2(h + s * 0.8, s <= 0.0 ? 0.0 : (s == a.x ? a.y : b.y));
  }
  if (uKind == 7) {            // lava crust: plates with ropy folds. tone 0 along the cracks between them
    vec2 w = u + 0.05 * vec2(fb(u, 5.0, 500.0, 3) - 0.45, fb(u, 5.0, 501.0, 3) - 0.45);
    vec3 A = plates(w, 4.0, 510.0);
    float up = smoothstep(0.0, 0.07, A.x), an = A.y * 6.283;
    float rope = sin((w.x * cos(an) + w.y * sin(an)) * 190.0 + fb(u, 8.0, 520.0, 3) * 16.0) * 0.5 + 0.5;
    return vec2(up * (0.012 + 0.016 * A.y + 0.0042 * rope * smoothstep(0.05, 0.2, A.x)) + (fb(u, 40.0, 530.0, 4) - 0.5) * 0.008, up * (0.35 + 0.65 * A.y));
  }
  if (uKind == 8) {            // ice: hairline cracks that cross, and pressure ridges. tone 1 along the cracks
    float a = crackLine(u, 4.0, 600.0), b = crackLine(u.yx + 0.31, 7.0, 610.0), c = crackLine(u + 0.17, 15.0, 620.0) * 0.6;
    float k = max(a, max(b * 0.85, c));
    return vec2((fb(u, 5.0, 630.0, 6) - 0.5) * 0.022 + (fb(u, 70.0, 640.0, 3) - 0.4) * 0.003 - k * 0.010 + smoothstep(0.0, 0.3, a) * (1.0 - a) * 0.006, k);
  }`, /* glsl */ `
float pits(vec2 u, float F, float s, float keep){      // little bowls with raised rims
  vec2 p = u * F, i = floor(p); float h = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = i + vec2(float(x), float(y)), a = h2(c, F, s), b = h2(c, F, s + 1.0);
    if (b.x > keep) continue;
    float r = 0.10 + 0.34 * a.x * a.x, k = length(p - c - 0.2 - 0.6 * a) / r;
    if (k < 2.0) h += r * mix(0.25, 1.0, b.y) * (k < 1.0 ? -0.30 * (1.0 - k * k) + 0.09 * smoothstep(0.5, 1.0, k) : 0.09 * pow(max(0.0, 2.0 - k), 3.0));
  }
  return h / F * 0.8;
}
vec3 plates(vec2 u, float F, float s){                 // x: distance to the nearest crack (cells), y: plate number 0..1
  vec2 p = u * F, i = floor(p), mr = vec2(0.0), mg = vec2(0.0); float md = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = 0.1 + 0.8 * h2(i + g, F, s), r = g + o - (p - i); float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; id = h2(i + g, F, s + 1.0).x; } }
  md = 9.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 g = mg + vec2(float(x), float(y)), o = 0.1 + 0.8 * h2(i + g, F, s), r = g + o - (p - i); if (dot(mr - r, mr - r) > 1e-5) md = min(md, dot(0.5 * (mr + r), normalize(r - mr))); }
  return vec3(md, id, 0.0);
}
float crackLine(vec2 u, float F, float s){ float n = fb(u, F, s, 4); return smoothstep(0.022, 0.0, abs(n - 0.47)); }
`)

export const groundFrag = /* glsl */ `${skyCommon}${light}${tileN}
varying vec3 vP, vN; varying vec2 vM;
uniform sampler2D uSoil, uRipple, uRockT, uContact, uGrit;
uniform vec3 uSand, uDark, uRockC, uSlab; uniform float uEye, uContactR, uRippleK, uStrata, uHue;
void main(){
  vec2 p = vP.xz; vec3 ev = vP - vec3(0.0, uEye, 0.0); float d = length(ev); vec3 rd = ev / d;
  // two turned copies of the tile, swapped by a slow noise, so no repeat shows
  vec2 q = mat2(0.7986, 0.6018, -0.6018, 0.7986) * p + 3.7;
  float w = smoothstep(0.38, 0.62, vnoise(p * 0.55) * 0.7 + vnoise(p * 2.3) * 0.3);
  vec4 A = texture2D(uSoil, p / 2.3), B = texture2D(uSoil, q / 3.1);
  vec2 na = tn(A), nb = tn(B); nb = vec2(0.7986 * nb.x + 0.6018 * nb.y, -0.6018 * nb.x + 0.7986 * nb.y);
  vec2 g = mix(na, nb, w); float hgt = mix(A.b, B.b, w), tone = mix(A.a, B.a, w);
  vec4 F = texture2D(uSoil, q.yx / 0.49); g += tn(F) * 0.5;
  float k1 = smoothstep(11.0, 3.0, d), k2 = smoothstep(4.5, 1.8, d), grain = 0.5;
  if (k1 > 0.0) { vec4 G1 = texture2D(uGrit, q / 0.62), G2 = texture2D(uGrit, p.yx / 0.19 + 0.4); g += tn(G1) * 0.6 * k1 + tn(G2) * 0.5 * k2; grain = mix(0.5, mix(G1.a, G2.a, 0.45 * k2), k1); }
  float big = vnoise(p * 0.045 + 7.0) * 0.6 + vnoise(p * 0.16) * 0.4, mid = vnoise(p * 0.8 + 3.0);
  vec3 alb = mix(uDark, uSand, smoothstep(0.22, 0.70, big + (mid - 0.5) * 0.25)), glow = vec3(0.0);
  float wet = 0.0, bumpK = 1.0;
#if STYLE == 1
  bumpK = 1.7;
  alb *= 0.80 + 0.36 * hgt + 0.30 * (grain - 0.5);
  alb = mix(alb, uRockC * (0.6 + 0.7 * tone), smoothstep(0.12, 0.3, tone) * 0.55);
  alb *= 1.0 + 0.75 * vM.x;                              // young craters throw out paler dust
  // broad mottling and rays far off, where single stones no longer show
  alb *= 1.0 + 0.45 * (vnoise(p * 0.012 + 3.0) - 0.5) + 0.35 * smoothstep(12.0, 60.0, d) * (vnoise(p * 0.10) - 0.5);
#elif STYLE == 2
  vec2 wv = 0.25 * vec2(vnoise(p * 0.31) - 0.5, vnoise(p * 0.31 + 9.0) - 0.5);
  vec4 P1 = texture2D(uRipple, p / 3.6 + wv), P2 = texture2D(uRipple, q / 5.3 - wv);
  vec2 n2 = tn(P2); n2 = vec2(0.7986 * n2.x + 0.6018 * n2.y, -0.6018 * n2.x + 0.7986 * n2.y);
  float pick = smoothstep(0.44, 0.56, vnoise(p * 0.17 + 5.0));
  float pt = mix(P1.a, P2.a, pick); vec2 pn = mix(tn(P1), n2, pick);
  float bare = smoothstep(0.16, 0.34, pt) * (1.0 - smoothstep(0.35, 0.75, vM.x + (hgt - 0.35) * 0.6));
  vec4 K = texture2D(uRockT, p / 1.3);
  alb = uDark * (0.75 + 0.6 * hgt) * (0.8 + 0.4 * grain);
  alb = mix(alb, uRockC * (0.55 + 0.7 * tone), smoothstep(0.12, 0.3, tone) * 0.7);
  alb = mix(alb, uSlab * (0.42 + 0.85 * pt) * (0.72 + 0.45 * K.a) * (0.85 + 0.3 * grain), bare);
  g = mix(g, pn * 1.35 + tn(K) * 0.55 + tn(F) * 0.12, bare);
#elif STYLE == 3
  wet = smoothstep(0.25, 0.85, vM.x + (0.45 - hgt) * 0.7 + (mid - 0.5) * 0.4);
  alb *= 0.72 + 0.55 * hgt + 0.30 * (grain - 0.5);
  alb = mix(alb, uRockC * (0.65 + 0.7 * tone), smoothstep(0.12, 0.3, tone) * 0.85);   // small pebbles of water ice
  alb *= mix(1.0, 0.52, wet); bumpK = mix(0.9, 0.35, wet);
#elif STYLE == 4
  float red = smoothstep(0.50, 0.68, vnoise(p * 0.07 + 20.0) * 0.6 + vnoise(p * 0.3) * 0.4);
  alb *= 0.80 + 0.36 * hgt + 0.25 * (grain - 0.5);
  alb = mix(alb, vec3(0.40, 0.185, 0.030) * (0.8 + 0.4 * hgt), red * 0.62);             // short-chain sulfur, orange to red
  alb = mix(alb, uRockC * (0.6 + 0.8 * tone), smoothstep(0.12, 0.3, tone) * 0.6);
  float frost = smoothstep(0.35, 0.65, vM.y + (hgt - 0.4) * 0.6 + (mid - 0.5) * 0.35);
  alb = mix(alb, uSlab * (0.86 + 0.25 * hgt), frost * 0.9);                              // sulfur dioxide frost
  float lake = smoothstep(0.35, 0.65, vM.x);
  if (lake > 0.0) {
    vec4 L1 = texture2D(uRipple, p / 6.5), L2 = texture2D(uRipple, q / 2.4);
    vec3 crust = mix(vec3(0.030, 0.027, 0.024), vec3(0.090, 0.076, 0.058), L1.a * 0.7 + 0.3 * L2.a) * (0.75 + 0.5 * grain);
    crust = mix(crust, vec3(0.34, 0.26, 0.10), 0.35 * smoothstep(0.62, 0.8, vnoise(p * 0.12 + 40.0)));   // sulfur dusting the older crust
    alb = mix(alb, crust * 0.85, lake);
    g = mix(g, tn(L1) * 1.2 + tn(L2).yx * 0.5, lake);
    // fresh cracks show red-hot rock beneath, in patches, slowly breathing
    float hot = smoothstep(0.52, 0.80, vnoise(p * 0.055 + 11.0 + uTime * 0.012)) * lake;
    float cr = (1.0 - smoothstep(0.0, 0.20, L1.a)) * (0.55 + 0.45 * vnoise(p * 1.7 + uTime * 0.05));
    glow = vec3(1.0, 0.20, 0.022) * hot * cr * (0.9 + 3.2 * uNight) + vec3(0.5, 0.07, 0.006) * hot * 0.10 * uNight;
  }
#elif STYLE == 5
  vec4 I1 = texture2D(uRipple, p / 7.0), I2 = texture2D(uRipple, q / 2.6);
  float stain = clamp(vM.x + (mid - 0.5) * 0.35, 0.0, 1.0), crack = max(I1.a, I2.a * 0.6);
  float steep = smoothstep(0.90, 0.62, vN.y);
  if (steep > 0.0) {                                                                       // cliffs: patterns laid on the face, not stretched down it
    float ax = smoothstep(0.35, 0.65, abs(vN.x) / (abs(vN.x) + abs(vN.z) + 1e-4)); vec2 up = vec2(p.x, p.y);
    vec4 W1 = mix(texture2D(uSoil, vec2(up.x, vP.y) / 9.0), texture2D(uSoil, vec2(up.y, vP.y) / 9.0), ax), W2 = mix(texture2D(uRockT, vec2(up.x, vP.y) / 23.0), texture2D(uRockT, vec2(up.y, vP.y) / 23.0), ax);
    hgt = mix(hgt, W1.b * 0.5 + W2.b * 0.5, steep); g = mix(g, tn(W1) * 0.9 + tn(W2) * 1.1, steep); crack *= 1.0 - steep;
  }
  vec3 ice = uSand * (0.84 + 0.26 * hgt) * (0.92 + 0.16 * grain) * mix(vec3(0.90, 0.97, 1.05), vec3(1.04, 1.0, 0.96), big);
  vec3 brown = uDark * mix(vec3(1.25, 1.05, 0.95), vec3(0.8, 0.72, 0.66), vnoise(p * 1.4 + 4.0)) * (0.8 + 0.4 * hgt);
  alb = mix(ice, brown, smoothstep(0.22, 0.95, stain) * 0.62);
  alb = mix(alb, brown, crack * 0.55 * smoothstep(0.2, 0.6, vnoise(p * 0.09 + 30.0) + 0.25));
  alb = mix(alb, uSlab * (0.9 + 0.2 * tone), smoothstep(0.12, 0.3, tone) * 0.5 * (1.0 - stain * 0.7));
  // raft walls: fresh, faintly blue ice in rough courses
  alb = mix(alb, vec3(0.55, 0.62, 0.68) * (0.55 + 0.75 * hgt) * (0.88 + 0.24 * vnoise(vec2(vP.y * 0.35 + vnoise(p * 0.05) * 5.0, 2.0))), steep * 0.8);
  g = mix(g, tn(I1) * 0.9 + tn(I2).yx * 0.6 + tn(F) * 0.25, 0.65 * (1.0 - steep));
#endif
  vec3 n = normalize(vN + vec3(g.x, 0.0, g.y) * bumpK);
  // where the tile has shrunk below a pixel, keep the speckle as tone
  float farK = smoothstep(14.0, 60.0, d);
  alb *= 1.0 - 0.24 * farK * smoothstep(0.55, 0.85, vnoise(vec2(atan(p.x, p.y) * 260.0, log(d) * 42.0)));
  vec2 cu = p / uContactR; float ao = 1.0;
  if (max(abs(cu.x), abs(cu.y)) < 0.98) ao = texture2D(uContact, cu * 0.5 + 0.5).r;
  float cav = 0.72 + 0.28 * smoothstep(0.05, 0.4, hgt);
  vec3 c = lightOn(alb, n, shadow(vP, vN), ao * cav);
#if STYLE == 2 || STYLE == 3
  c *= mix(1.0, ao, 0.35) * (0.62 + 0.38 * smoothstep(0.5, 1.0, n.y + 0.25 * (hgt - 0.4)));   // with light from everywhere, only hollows and slopes give shape
#endif
#if STYLE == 3
  float fr = pow(1.0 - clamp(-rd.y, 0.0, 1.0), 4.0);
  c = mix(c, skyAtDir(normalize(vec3(rd.x, abs(rd.y) + 0.05, rd.z) + vec3(g.x, 0.0, g.y) * 0.25)) * 0.62, wet * (0.04 + 0.26 * fr) * ao);   // damp ground gives back a little sky
#endif
  float km = d * 0.001;
#if STYLE == 2
  km = min(km, 0.085);     // the plain stops where the low rises stand, so no bright strip shows at their feet
#elif STYLE == 3
  km = min(km, 0.125);
#endif
  gl_FragColor = vec4(finish(haze(c + glow, rd, km, 0.0)), 1.0);
}`

const decl = /* glsl */ `
uniform vec4 uDiscP[4];      // direction, angular radius (0 = none)
uniform vec3 uDiscS[4];      // the Sun's direction from that body
uniform vec3 uDiscC[4];      // its colour, exposed
uniform mat3 uDiscMap; uniform sampler2D uDiscTex; uniform float uDiscKind, uDiscShift, uDiscDark;   // the main one has a map: 1 Earth, 2 Jupiter
uniform vec4 uPlume;         // azimuth, half width (radians), height, brightness
uniform float uPx, uFierce, uDiscVeil;
float fbm2(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 5.3; a *= 0.5; } return s; }
vec3 discSkin(vec3 m){
  float lon = atan(-m.z, m.x), lat = asin(clamp(m.y, -1.0, 1.0));
  vec3 t = pow(textureLod(uDiscTex, vec2(fract(lon / (2.0 * PI) + 0.5 - uDiscShift), clamp(0.5 - lat / PI, 0.045, 0.955)), 0.0).rgb, vec3(2.2));
  if (uDiscKind < 1.5) {       // Earth: generated clouds over the real map (nobody reports the live weather to this app)
    float c = fbm2(vec2(lon * 2.2 + 1.7 * fbm2(vec2(lon, lat * 2.0) * 1.7), lat * 5.0));
    float belt = 0.10 * exp(-pow((lat - 0.1) / 0.16, 2.0)) + 0.16 * exp(-pow((abs(lat) - 0.95) / 0.30, 2.0)) - 0.07 * exp(-pow((abs(lat) - 0.42) / 0.16, 2.0));
    t = mix(t * 1.25 + vec3(0.004, 0.012, 0.030), vec3(0.78), smoothstep(0.46, 0.68, c + belt) * 0.92);
  }
  return t;
}`
const body = /* glsl */ `
  // a volcano's fountain of gas and dust: a faint umbrella, brightest along its outer shell where the grains turn back
  if (uPlume.w > 0.0) {
    float pa = mod(atan(rd.x, rd.z) - uPlume.x + PI, 2.0 * PI) - PI, px = pa / uPlume.y, py = asin(clamp(rd.y, -1.0, 1.0)) / uPlume.z;
    if (abs(px) < 1.3 && py > -0.05 && py < 1.3) {
      float th = atan(px, max(py, 0.0) + 0.02), rr = length(vec2(px, py)) * (1.0 + 0.10 * (fbm2(vec2(th * 3.0, uTime * 0.05)) - 0.45));
      float jet = fbm2(vec2(th * 11.0 + 4.0, rr * 2.2 - uTime * 0.16)), tex = 0.35 + 1.3 * jet * jet * 1.6;   // streams of grains thrown up and falling back
      float shell = exp(-pow((rr - 0.86) / 0.13, 2.0)), fill = 0.22 * smoothstep(1.0, 0.75, rr);
      float vent = exp(-rr * 4.5) * 1.1;
      sky += vec3(0.80, 0.88, 1.0) * uPlume.w * ((shell * (0.35 + 0.65 * smoothstep(0.0, 0.7, py)) + fill) * tex + vent) * smoothstep(1.28, 1.0, rr);
    }
  }
  // neighbours: true size, true phase
  for (int i = 0; i < 4; i++) {
    float R = uDiscP[i].w; if (R <= 0.0) continue;
    vec3 m = uDiscP[i].xyz; float cd = dot(rd, m); if (cd < cos(R * 1.3 + 0.01)) continue;
    vec3 rx = normalize(cross(vec3(0.0, 1.0, 0.0), m)), ry = cross(m, rx);
    float sR = sin(R); vec2 o = vec2(dot(rd, rx), dot(rd, ry)) / sR; float rr = length(o), aa = uPx / R;
    if (i == 0 && uDiscKind > 0.5) {   // the Sun straight behind: its light, bent and reddened by the air all round the edge (a little thicker than life, or it would be finer than a pixel)
      float back = smoothstep(0.955, 0.995, dot(uDiscS[0], m)); vec2 so = vec2(dot(uDiscS[0], rx), dot(uDiscS[0], ry)) / sR; float w = max(0.006, aa * 1.1), near = exp(-1.3 * length(o - so));
      sky += back * mix(vec3(1.0, 0.36, 0.12), vec3(1.0, 0.72, 0.44), smoothstep(0.25, 0.75, near)) * (0.9 * exp(-pow((rr - 1.0) / w, 2.0)) + 0.05 * exp(-max(rr - 1.0, 0.0) * 26.0) * step(1.0, rr)) * (0.25 + 2.6 * near);
    }
    float a = smoothstep(1.0 + aa, 1.0 - aa, rr); if (a <= 0.0) { if (i == 0 && uDiscKind > 0.5 && uDiscKind < 1.5) sky += vec3(0.25, 0.45, 1.0) * 0.10 * exp(-(rr - 1.0) * 22.0) * uDiscC[0]; continue; }
    float nz = sqrt(max(0.0, 1.0 - rr * rr)); vec3 n = normalize(rx * o.x + ry * o.y - m * nz);
    float c0 = dot(n, uDiscS[i]), lit = smoothstep(-0.02, 0.10, c0) * pow(max(c0, 0.0), 0.75);
    vec3 skin = i == 0 && uDiscKind > 0.5 ? discSkin(uDiscMap * n) : vec3(0.5) * (0.85 + 0.3 * vnoise(o * 5.0 + float(i) * 7.0));
    if (i == 0 && uDiscKind > 0.5 && uDiscKind < 1.5) skin = mix(skin, vec3(0.30, 0.48, 0.90), 0.55 * pow(1.0 - nz, 2.5));   // Earth's air, seen edge on
    sky = mix(sky, uDiscC[i] * skin * (lit + (i == 0 ? uDiscDark : 0.012)) + sky * uDiscVeil, a);   // bright air in front of a moon still shines
  }`
const sun = /* glsl */ `
  // no air to scatter it: a hard white disc on black. The glare is the eye's and the lens's own
  float gl = max(ang - r, 0.0);
  sky += vec3(1.0, 0.985, 0.96) * uSunColor.x * (3.0 * exp(-gl * 150.0 / uFierce) + 0.16 * exp(-gl * 26.0 / uFierce) + 0.012 * exp(-gl * 7.0 / uFierce)) * on;
  float spk = max(0.0, 1.0 - gl / (0.17 * uFierce)); vec2 sd = vec2(dot(rd, normalize(cross(vec3(0.0, 1.0, 0.0), uSun) + 1e-5)), rd.y - uSun.y);
  float an = atan(sd.y, sd.x); sky += vec3(1.0, 0.98, 0.95) * uSunColor.x * 0.05 * uFierce * spk * spk * spk * (pow(abs(cos(an * 3.0 + 0.4)), 220.0) + 0.35 * pow(abs(cos(an * 7.0 + 1.3)), 90.0)) * on;
  sky = mix(sky, vec3(24.0), disc * uSunColor.x);`
export const bgFrag = makeBgFrag(decl, body, sun)
// inside a giant planet's air: the Sun is a small bright point in a wide glow
export const gasBgFrag = makeBgFrag(decl, body, /* glsl */ `
  float gl = max(ang - r, 0.0);
  sky *= 1.0 - 0.30 * exp(-gl * 7.0) * on;                 // hold the haze back a little so the Sun stands out in it
  sky += uSunColor * (9.0 * exp(-gl * 230.0) + 1.1 * exp(-gl * 50.0) + 0.16 * exp(-gl * 12.0)) * on;
  sky = mix(sky, uSunColor * 20.0, disc);`)
