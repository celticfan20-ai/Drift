import { skyGlsl } from './skyShader.js'

// Lit-puff clouds: each puff is a camera-facing quad holding a lumpy sphere that is shaded analytically
// (dual-lobe Henyey-Greenstein, wrap diffuse, silver-lining rim, ambient from sky above and the dark deck below,
// per-puff aerial perspective, storm flashes and moonlight). No marching, no temporal accumulation, no grain.
// Units are the same as the raymarch path: Sun irradiance = 1, km, world x east / y up / z north.

export const puffVert = /* glsl */ `
precision highp float;
${skyGlsl}
in vec3 aCenter;   // view-frame position (km): x right of the view axis, y up from camera, z ahead (kind 3: sun-plane offsets + distance)
in vec4 aSize;     // radius, height within its tower 0..1, seed, kind
in vec4 aShape;    // stretch x, stretch y, angle, density
uniform vec3 uCamF, uCamR, uCamU;
uniform vec2 uTan;
uniform float uCamAlt, uT, uHead;     // uHead: field heading in radians
uniform float uVeil;                  // visibility of the sun veil 0..1
uniform float uAmbK;                  // ambient sky light scale
uniform vec3 uFlash[6];
uniform vec4 uFlashI[6];
uniform vec3 uMoonL, uMoonLC;
uniform float uSunI, uDeepGlow, uPuffK, uDark;
out vec4 v0; out vec4 v1; out vec4 v2; out vec4 v3; out vec4 v4; out vec4 v5; out vec4 v6; out vec4 v7; out vec4 v8; out vec4 v9;

vec3 airBeta(float h) {
  float rho = exp(-(h - uCamAlt) / 27.0);
  return TAU / 27.0 * rho * 0.8 + vec3(0.0006, 0.0008, 0.0012) * exp(-(h - 20.0) / 14.0);
}

void main() {
  float rad = aSize.x, hn = aSize.y, seed = aSize.z, kind = aSize.w;
  vec3 fwdH = vec3(sin(uHead), 0.0, cos(uHead)), rgtH = vec3(cos(uHead), 0.0, -sin(uHead));
  vec3 c;
  float fade = 1.0;
  if (kind > 2.5 && kind < 3.5) {
    // veil: lives in the plane across the Sun's direction, so it follows the low Sun wherever the Sun is
    vec3 sd = normalize(uSunDir);
    vec3 sr = normalize(cross(vec3(0.0, 1.0, 0.0), sd) + vec3(1e-4, 0.0, 0.0));
    vec3 su = cross(sd, sr);
    c = sd * aCenter.z + sr * aCenter.x + su * aCenter.y;
    fade = uVeil;
  } else {
    vec3 p = rgtH * aCenter.x + fwdH * aCenter.z + vec3(0.0, aCenter.y, 0.0);
    // slow, calm drift: layers slide against each other (stylised, see docs), never leaving the composition
    float h = uCamAlt + aCenter.y;
    float dist0 = length(p.xz);
    float amp = (kind > 1.5 ? 0.10 : 0.04) * dist0 + 1.2;
    float ph = h * 0.21 + (kind > 1.5 ? 1.7 : 0.0);
    float e = amp * sin(uT * 0.0055 + ph);
    p += normalize(vec3(rgtH.x, 0.0, rgtH.z)) * e;
    c = p;
  }
  float t = length(c);
  vec3 vd = c / t;
  float z = dot(c, uCamF);
  if (z < rad * 0.5 || uSunDir.y < -2.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }

  // billboard in the camera plane, stretched and rotated for streaks, squashed for the deck by the viewing angle
  float sx = aShape.x, sy = aShape.y, ang = aShape.z;
  if (kind < 0.5 || kind > 3.5) { float ev = abs(c.y) / max(length(c.xz), 1.0); sy = clamp(0.24 + 1.0 * ev, 0.2, 0.8) * (kind > 3.5 ? 0.7 : 1.0); }
  vec2 q = position.xy; // -1..1
  float ca = cos(ang), sa = sin(ang);
  vec2 qs = vec2(q.x * sx, q.y * sy);
  vec2 off = vec2(ca * qs.x - sa * qs.y, sa * qs.x + ca * qs.y) * rad * 1.28;
  vec3 pw = c + uCamR * off.x + uCamU * off.y;
  float zz = dot(pw, uCamF);
  vec2 ndc = vec2(dot(pw, uCamR) / (zz * uTan.x), dot(pw, uCamU) / (zz * uTan.y));
  gl_Position = vec4(ndc, 0.5, 1.0);

  // lighting vectors in the puff's screen frame (x right, y up, z toward the viewer)
  vec3 L = uSunDir;
  vec3 vR = normalize(cross(vec3(0.0, 1.0, 0.0), -vd) + vec3(1e-5, 0.0, 0.0));
  vec3 vU = cross(-vd, vR);
  vec3 Ll = vec3(dot(L, -vR), dot(L, vU), dot(L, -vd));
  Ll.xy = vec2(ca * Ll.x + sa * Ll.y, -sa * Ll.x + ca * Ll.y); // into the puff's own rotated frame
  float cosS = dot(vd, L);

  float hAlt = uCamAlt + c.y;
  vec3 tr = exp(-airBeta(max(hAlt, -10.0)) * t);
  vec3 inH = skyRadiance(normalize(vec3(vd.x, 0.012, vd.z)));
  vec3 haze = inH * 0.75 * (1.0 - tr);
  float sunUp = max(L.y, 0.0);
  float twil = smoothstep(-0.12, 0.02, L.y);
  vec3 sunL = sunTrans() * uSunI * twil * 17.0 * uPuffK;
  vec3 ambT = (vec3(0.46, 0.55, 0.80) * 0.070 * sqrt(sunUp) + skyRadiance(normalize(vec3(vd.x, 0.45, vd.z))) * 0.5 + vec3(0.012, 0.013, 0.02) * smoothstep(-0.35, 0.0, L.y)) * (0.08 + 0.92 * uSunI) * uAmbK;
  ambT = ambT * vec3(1.0, 0.86, 0.66) * 1.2 + vec3(0.30, 0.40, 0.66) * 0.030 * smoothstep(-0.3, 0.1, L.y) * (0.2 + 0.8 * uSunI);
  vec3 ambB = vec3(0.60, 0.40, 0.27) * (0.020 * sunUp * uSunI + 0.0015) * (0.5 + uDeepGlow) * uAmbK;
  vec3 fl = vec3(0.0);
  for (int f = 0; f < 6; f++) {
    if (uFlashI[f].w <= 0.0) continue;
    vec3 dv = uFlash[f] - c; float r2 = dot(dv, dv) / (uFlashI[f].w * uFlashI[f].w);
    fl += uFlashI[f].rgb * (1.0 / (1.0 + r2 * r2));
  }
  vec3 mo = vec3(0.95, 0.96, 1.0) * uMoonLC;

  // upper-sky streaks darken with height in the sky, the way the real sky does
  float darken = (kind > 1.5 && kind < 2.5) ? mix(1.0, 0.45, smoothstep(0.08, 0.55, vd.y)) : 1.0;

  v0 = vec4(q, seed, kind);
  v1 = vec4(hn, aShape.w, fade, cosS);
  v2 = vec4(Ll, darken);
  v3 = vec4(sunL, rad);
  v4 = vec4(ambT, 0.0);
  v5 = vec4(ambB, 0.0);
  v6 = vec4(tr, 0.0);
  v7 = vec4(haze, 0.0);
  v8 = vec4(fl, 0.0);
  v9 = vec4(mo, vd.y);
}`

export const puffFrag = /* glsl */ `
precision highp float;
in vec4 v0; in vec4 v1; in vec4 v2; in vec4 v3; in vec4 v4; in vec4 v5; in vec4 v6; in vec4 v7; in vec4 v8; in vec4 v9;
layout(location = 0) out vec4 outCol;
layout(location = 1) out vec4 outAux;
uniform float uT;
uniform sampler2D uAtlas;
const float PI = 3.14159265;

float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec2 h22(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
// rounded domes joined by creases: cauliflower
float lumps(vec2 p) {
  vec2 i = floor(p), f = fract(p); float h = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)); vec2 o = h22(i + g); vec2 d = g + o * 0.85 + 0.05 - f;
    float v = max(1.0 - dot(d, d) / (0.55 + 0.45 * o.x), 0.0); h = max(h, v * v);
  }
  return h;
}
float puffH(vec2 q, vec2 sd) {
  float r2 = dot(q, q);
  float L = 0.62 * lumps(q * 1.5 + sd) + 0.38 * lumps(q * 3.1 + sd * 1.7);
  return sqrt(max(1.0 - r2, 0.0)) * (0.40 + 0.85 * L);
}
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.1; a *= 0.5; } return s; }
float hg(float c, float g) { float g2 = g * g; return (1.0 - g2) / (4.0 * PI * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }

void main() {
  vec2 q = v0.xy; float seed = v0.z, kind = v0.w;
  float hn = v1.x, dens = v1.y, fade = v1.z, cosS = v1.w;
  vec3 Ll = v2.xyz; float darken = v2.w;
  vec3 sunL = v3.rgb, ambT = v4.rgb, ambB = v5.rgb, tr = v6.rgb, haze = v7.rgb, fl = v8.rgb, mo = v9.rgb;
  bool streak = kind > 1.5 && kind < 2.5;
  float r0 = length(q);
  float a, n0 = 0.5; vec3 N; float aoT = 1.0;
  if (streak) {
    if (r0 > 1.0) discard;
    vec2 sd = vec2(seed * 91.7, seed * 53.1) + vec2(uT * 0.0012, 0.0);
    vec2 sp = q * 1.6 + sd; n0 = fbm(sp);
    a = (1.0 - smoothstep(0.55, 0.98, r0 + (n0 - 0.5) * 0.55)) * 0.34 * (1.0 - abs(q.y)) * dens * fade;
    N = normalize(vec3(q.x * 0.5, q.y * 0.9 + 0.3, 1.0));
  } else {
    // a baked cauliflower impostor: opacity, normal and occlusion
    float flip = fract(seed * 7.31) > 0.5 ? -1.0 : 1.0;
    float tsel = floor(fract(seed * 13.7) * 16.0);
    vec2 tc = vec2(mod(tsel, 4.0), floor(tsel / 4.0));
    vec2 uvq = vec2(q.x * flip, q.y) * 0.5 + 0.5;
    vec4 T = texture(uAtlas, (tc + uvq * 0.94 + 0.03) / 4.0);
    a = T.r * dens * fade;
    vec2 nxy = (T.gb - 0.5) * 2.0; nxy.x *= flip;
    N = vec3(nxy, sqrt(max(1.0 - dot(nxy, nxy), 0.02)));
    n0 = T.r; aoT = T.a;
  }
  if (a < 0.004) discard;
  // a deck puff is a dome seen from above at a grazing angle: its visible surface faces up more than it faces us
  N = normalize(N + vec3(0.0, (kind < 0.5 || kind > 3.5) ? 0.85 : (kind > 0.5 && kind < 1.5 ? 0.30 : 0.0), 0.0));
  // multiple scattering wraps light round a cloud: treat the light as arriving more from the side than it really does
  float ndl = dot(N, normalize(vec3(Ll.xy + vec2(0.0, 0.30), Ll.z * 0.45)));
  float wrap = clamp((ndl + 0.12) / 1.12, 0.0, 1.0);
  float cs = cosS;
  float ph = 0.0, aa = 1.0, cc = 1.0;
  for (int i = 0; i < 3; i++) { ph += aa * (mix(hg(cs, 0.62 * cc), hg(cs, -0.28 * cc), 0.30)); aa *= 0.5; cc *= 0.5; }
  float thick = clamp(n0 * 1.4, 0.0, 1.0);
  float shade = pow(wrap, 2.5);
  float fwd = smoothstep(0.986, 0.9996, cs); // only cloud edges within ~10 deg of the Sun carry a silver lining
  float rim = smoothstep(0.35, 0.95, r0);
  float lit = shade * (0.30 + 0.70 * ph / 1.2) * (0.55 + 0.45 * smoothstep(-0.2, 0.6, hn));
  float edgeThin = 1.0 - smoothstep(0.15, 0.7, n0);      // thin cloud at the edge of a lump: light shines through it
  float silver = fwd * (0.05 + 0.45 * pow(edgeThin, 1.6)) * (kind > 2.5 && kind < 3.5 ? 0.08 : 1.0) * (streak ? 0.0 : 1.0);
  float sunSide = (streak || (kind > 2.5 && kind < 3.5)) ? 0.0 : edgeThin * smoothstep(0.2, 0.9, ndl) * 0.12;   // rim light on sun-facing edges
  vec3 albedo = vec3(0.97, 0.95, 0.92);
  vec3 col = albedo * sunL * (lit + silver + sunSide);
  float ao = mix(0.30, 1.0, smoothstep(0.0, 0.55, hn)) * mix(0.35, 1.0, aoT);
  if (kind < 0.5 || kind > 3.5) ao = mix(0.45, 1.0, smoothstep(-0.3, 0.8, N.y)) * mix(0.4, 1.0, aoT);
  col += albedo * mix(ambB, ambT, clamp(N.y * 0.5 + 0.5, 0.0, 1.0)) * ao;
  col += mo * (0.35 + 0.65 * clamp(Ll.y + 0.5, 0.0, 1.0)) * ao;
  col += fl * (0.30 + 0.70 * (1.0 - thick * 0.6)) * (0.5 + 0.5 * ao);
  col *= darken;
  col = col * tr + haze;
  float aOut = clamp(a, 0.0, 1.0);
  outCol = vec4(min(col, vec3(60000.0)) * aOut, aOut);
  outAux = vec4(0.0);
}`
