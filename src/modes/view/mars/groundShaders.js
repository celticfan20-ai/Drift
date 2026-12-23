// Shaders for the 3D Mars ground (MarsGround.js). They share the sky table, tone curve and finish() with skyShaders.js,
// so haze on a far hill is exactly the colour of the sky behind it. World axes: x east, y up, z north (metres);
// three.js looks at it with x mirrored, which the vertex shaders do last.
import { skyCommon } from '../skyShaders.js'

export const quadVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`

// ---- tiling detail textures, drawn once at start-up: RG normal, B height, A tone ----
/** field(): height and tone of one tile. `extra` adds kinds for other worlds, before the Mars rock face. */
export const makeTileFrag = (extra = '', funcs = '') => /* glsl */ `
precision highp float; precision highp int;
varying vec2 vUv;
uniform int uKind;
uvec2 pcg(uvec2 v){ v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; return v; }
vec2 h2(vec2 c, float P, float s){ c = mod(c, P); return vec2(pcg(uvec2(ivec2(c + s * 131.0)))) / 4294967295.0; }
float vn(vec2 p, float P, float s){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.0-15.0)+10.0);
  return mix(mix(h2(i,P,s).x, h2(i+vec2(1,0),P,s).x, f.x), mix(h2(i+vec2(0,1),P,s).x, h2(i+vec2(1,1),P,s).x, f.x), f.y); }
float fb(vec2 u, float F, float s, int n){ float a = 0.5, r = 0.0; for (int i = 0; i < n; i++) { r += a * vn(u * F, F, s + float(i)); F *= 2.0; a *= 0.5; } return r; }
// stones: at most one per cell, irregular outline, domed. x = height, y = tone
vec2 stones(vec2 u, float F, float s, float keep, float size){
  vec2 p = u * F, i = floor(p); vec2 best = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = i + vec2(float(x), float(y)), a = h2(c, F, s), b = h2(c, F, s + 1.0);
    if (b.x > keep) continue;
    vec2 d = p - c - 0.2 - 0.6 * a;
    float an = b.y * 6.283, sq = 0.65 + 0.35 * a.y;
    d = mat2(cos(an), -sin(an), sin(an), cos(an)) * d; d.y /= sq;
    float r = size * (0.35 + 0.65 * a.x * a.x), t = atan(d.y, d.x);
    float k = length(d) * (1.0 + 0.06 * sin(t * 3.0 + b.y * 20.0) + 0.035 * sin(t * 5.0 + a.x * 30.0)) / r;
    float h = k < 1.0 ? r * pow(1.0 - k * k * k, 0.55) : 0.0;
    if (h > best.x) best = vec2(h, 0.25 + 0.75 * a.y);
  }
  return vec2(best.x / F, best.y);
}
${funcs}
vec2 field(vec2 u){
${extra}
  if (uKind == 0) {             // soil: grit and small stones
    float h = (fb(u, 8.0, 1.0, 5) - 0.5) * 0.010 + (fb(u, 128.0, 9.0, 2) - 0.4) * 0.0022;
    vec2 a = stones(u, 11.0, 20.0, 0.30, 0.30), b = stones(u, 27.0, 30.0, 0.42, 0.34), c = stones(u, 64.0, 40.0, 0.60, 0.40);
    float s = max(a.x, max(b.x, c.x)); float tone = s <= 0.0 ? 0.0 : (s == a.x ? a.y : (s == b.x ? b.y : c.y));
    return vec2(h + s * 0.85, tone);
  }
  if (uKind == 1) {             // wind ripples in sand: uneven, forking crests
    float w = (fb(u, 3.0, 3.0, 3) - 0.44) * 3.4;
    float q = u.x * 15.0 + u.y * 2.0 + w, t = fract(q);
    float c = t < 0.66 ? smoothstep(0.0, 0.66, t) : 1.0 - smoothstep(0.66, 1.0, t);
    float amp = 0.45 + 0.75 * fb(u, 5.0, 14.0, 2);
    return vec2(c * 0.0085 * amp + (fb(u, 96.0, 5.0, 3) - 0.4) * 0.0028, 0.0);
  }
  if (uKind == 3) {             // grit: packed sand grains with a few crumbs, for the ground right in front of you
    float g = fb(u, 24.0, 110.0, 4) * 0.55 + vn(u * 128.0, 128.0, 120.0) * 0.45;
    vec2 a = stones(u, 14.0, 130.0, 0.35, 0.34), b = stones(u, 40.0, 140.0, 0.55, 0.42), c = stones(u, 90.0, 150.0, 0.8, 0.45);
    float s = max(a.x, max(b.x, c.x));
    return vec2(g * 0.010 + s * 0.8, s <= 0.0 ? 0.35 + 0.3 * g : (s == a.x ? a.y : s == b.x ? b.y : c.y));
  }
  // rock face: pits, grain and hairline cracks
  float r = 1.0 - abs(2.0 * fb(u, 5.0, 50.0, 5) - 0.95);
  float crack = smoothstep(0.035, 0.0, abs(fb(u, 4.0, 60.0, 4) - 0.47)) * 0.5;
  float pits = smoothstep(0.60, 0.78, vn(u * 40.0, 40.0, 70.0)) * 0.5;
  return vec2(r * 0.018 + fb(u, 48.0, 80.0, 3) * 0.008 - crack * 0.012 - pits * 0.006, 0.5 + 0.5 * (fb(u, 6.0, 90.0, 4) - 0.45) - crack * 0.4);
}
void main(){
  float e = 1.0 / 1024.0; vec2 c = field(vUv);
  float dx = field(vUv + vec2(e, 0.0)).x - field(vUv - vec2(e, 0.0)).x, dy = field(vUv + vec2(0.0, e)).x - field(vUv - vec2(0.0, e)).x;
  vec2 g = -vec2(dx, dy) / (2.0 * e);
  vec3 n = normalize(vec3(g, 1.0));
  gl_FragColor = vec4(n.xy * 0.5 + 0.5, clamp(c.x * 22.0 + 0.15, 0.0, 1.0), c.y);
}`
export const tileFrag = makeTileFrag()

// soft dark patches where rocks sit, seen from above
export const contactVert = /* glsl */ `attribute vec4 iPos; varying vec2 vQ; varying float vK; uniform float uR;
void main(){ vQ = position.xy; float s = iPos.w; vK = 0.62; gl_Position = vec4((iPos.xz + position.xy * s * 2.1) / uR, 0.0, 1.0); }`
export const contactFrag = /* glsl */ `precision highp float; varying vec2 vQ; varying float vK;
void main(){ float d = length(vQ) * 2.1; float a = d < 0.9 ? 1.0 : exp(-(d - 0.9) * 3.4) * smoothstep(2.1, 1.7, d); gl_FragColor = vec4(vec3(1.0 - vK * a), 1.0); }`

export const light = /* glsl */ `
uniform vec3 uFace, uGroundAmbient;   // sunlight on a surface square to it; light from the whole sky
uniform float uBeta, uNight, uNightK, uDust, uLow, uSoftShadow, uOpp;
uniform vec3 uNightDir, uNightTint;    // where the little light there is at night comes from, and its colour
uniform mediump sampler2DShadow uSh0, uSh1; uniform mat4 uL0, uL1; uniform float uShOn;
float pcf(mediump sampler2DShadow m, vec3 q, float r){
  float s = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += texture(m, vec3(q.xy + vec2(float(x), float(y)) * r, q.z));
  return s / 9.0;
}
float shadow(vec3 p, vec3 n){
  if (uShOn < 0.5) return 1.0;
  vec3 q = (uL0 * vec4(p + n * 0.012, 1.0)).xyz * 0.5 + 0.5;
  vec2 e0 = abs(q.xy - 0.5);
  float far = 1.0, near = 1.0, k = smoothstep(0.42, 0.49, max(e0.x, e0.y));
  if (k > 0.0) { vec3 f = (uL1 * vec4(p + n * 0.05, 1.0)).xyz * 0.5 + 0.5; vec2 e = abs(f.xy - 0.5); far = max(e.x, e.y) < 0.495 ? pcf(uSh1, f, 0.0005 * uSoftShadow) : 1.0; }
  if (k < 1.0) near = pcf(uSh0, q, 0.00055 * uSoftShadow);
  return mix(near, far, k);
}
vec3 lightOn(vec3 alb, vec3 n, float sh, float ao){
  // rough, dusty surfaces stay bright at a slant (a little flatter than Lambert)
  float nl = max(dot(n, uSun), 0.0);
  vec3 sunH = normalize(vec3(uSun.x, 0.0, uSun.z) + vec3(0.0, 1e-4, 0.0));
  float sky = (0.62 + 0.38 * n.y) * (1.0 + 0.35 * dot(n, sunH));
  vec3 day = alb / PI * (uFace * mix(nl, pow(nl, 0.8), 0.5) * sh + uGroundAmbient * sky * ao);
  // night, exposure-adapted: what your eyes would build up from starlight alone, lifted so shapes read
  float soft = 0.42 + 0.58 * clamp(dot(n, uNightDir), 0.0, 1.0);
  float Y = dot(alb, vec3(0.3, 0.59, 0.11));
  vec3 night = (mix(vec3(Y), alb, 0.55) * uNightTint) * soft * (0.35 + 0.65 * ao) * uNightK;
  return day + night * uNight;
}
// km: distance; y: height above the plain, metres. Dust hangs thickest near the ground, so the foot of a far hill fades before its crest.
vec3 haze(vec3 col, vec3 dir, float km, float y){
  // airless ground throws light back the way it came, so it brightens round your own shadow
  if (uOpp > 0.0) col *= 1.0 + uOpp * exp(-acos(clamp(-dot(dir, uSun), -1.0, 1.0)) * 5.0);
  vec3 f = skyAtDir(normalize(vec3(dir.x, max(dir.y, 0.006), dir.z)));
  // banks of dust or haze wander past: broad ones slowly, thin ones inside them a little faster
  vec2 w = normalize(dir.xz + 1e-5);
  float bank = vnoise(w * 2.6 + vec2(-uTime * 0.10, uTime * 0.03)) * 0.65 + vnoise(w * 8.0 + vec2(-uTime * 0.30, dir.y * 26.0 + uTime * 0.05)) * 0.35;
  float drift = 1.0 + 1.15 * min(uDust, 1.4) * (bank - 0.44);
  float q = max(y, 0.0) / 160.0, low = q > 0.01 ? (1.0 - exp(-q)) / q : 1.0;
  return mix(col, f, 1.0 - exp(-uBeta * km * drift * (1.0 + uLow * low)));
}
`
export const tileN = /* glsl */ `vec2 tn(vec4 t){ return t.xy * 2.0 - 1.0; }`

export const groundVert = /* glsl */ `
attribute vec3 nor; attribute vec2 mask;
uniform float uEye; uniform mat4 uLight; uniform float uDepthPass;
varying vec3 vP, vN; varying vec2 vM;
void main(){
  vP = position; vN = nor; vM = mask;
  if (uDepthPass > 0.5) gl_Position = uLight * vec4(position, 1.0);
  else gl_Position = projectionMatrix * viewMatrix * vec4(-position.x, position.y - uEye, position.z, 1.0);
}`
export const groundFrag = /* glsl */ `${skyCommon}${light}${tileN}
varying vec3 vP, vN; varying vec2 vM;
uniform sampler2D uSoil, uRipple, uRockT, uContact, uGrit;
uniform vec3 uSand, uDark, uRockC, uSlab; uniform float uEye, uContactR, uRippleK, uStrata, uHue;
void main(){
  vec2 p = vP.xz; float d = length(vP - vec3(0.0, uEye, 0.0));
  vec3 rd = (vP - vec3(0.0, uEye, 0.0)) / d;
  // two turned copies of the stony tile, swapped by a slow noise, so no repeat shows
  vec2 q = mat2(0.7986, 0.6018, -0.6018, 0.7986) * p + 3.7;
  float w = smoothstep(0.38, 0.62, vnoise(p * 0.55) * 0.7 + vnoise(p * 2.3) * 0.3);
  vec4 A = texture2D(uSoil, p / 2.1), B = texture2D(uSoil, q / 2.7);
  vec2 na = tn(A), nb = tn(B); nb = vec2(0.7986 * nb.x + 0.6018 * nb.y, -0.6018 * nb.x + 0.7986 * nb.y);
  vec2 g = mix(na, nb, w); float hgt = mix(A.b, B.b, w), tone = mix(A.a, B.a, w);
  vec4 F = texture2D(uSoil, q.yx / 0.47);              // fine grit right at your feet
  g += tn(F) * 0.55; float fine = F.b;
  // two finer layers fade in as the ground comes close: a turned copy each, so they never line up with the stones
  float k1 = smoothstep(11.0, 3.0, d), k2 = smoothstep(4.5, 1.8, d); float grain = 0.5;
  if (k1 > 0.0) {
    vec4 G1 = texture2D(uGrit, q / 0.62), G2 = texture2D(uGrit, p.yx / 0.19 + 0.4);
    g += tn(G1) * 0.75 * k1 + tn(G2) * 0.55 * k2;
    grain = mix(0.5, mix(G1.a, G2.a, 0.45 * k2), k1);
  }
  vec4 R = texture2D(uRipple, (mat2(0.82, 0.57, -0.57, 0.82) * p) / 2.2);
  vec2 nr = tn(R); nr = vec2(0.82 * nr.x - 0.57 * nr.y, 0.57 * nr.x + 0.82 * nr.y);
  float sand = smoothstep(0.15, 0.75, vM.x + (hgt - 0.3) * -0.5);
  vec2 sg = nr * uRippleK * 1.6 + tn(texture2D(uRipple, q / 0.6)).yx * 0.25;
  g = mix(g, sg, sand);
  tone = mix(tone, 0.0, sand);
  // exposed bedrock between the soil
  float bed = smoothstep(0.55, 0.9, vM.y + (vnoise(p * 1.9) - 0.5) * 0.9 + (vnoise(p * 7.0) - 0.5) * 0.35) * (1.0 - sand);
  float steep = smoothstep(0.93, 0.80, vN.y) * uStrata;
  bed = max(bed * (0.35 + 0.65 * uStrata), steep);
  vec4 K = texture2D(uRockT, p / 1.6);
  g = mix(g, tn(K) * 1.1, bed * 0.85);
  vec3 n = normalize(vN + vec3(g.x, 0.0, g.y) * mix(1.0, 0.75, sand));

  float big = vnoise(p * 0.045 + 7.0) * 0.6 + vnoise(p * 0.16) * 0.4, mid = vnoise(p * 0.8 + 3.0);
  vec3 alb = mix(uDark, uSand, smoothstep(0.22, 0.70, big + (mid - 0.5) * 0.25));
  alb *= (0.80 + 0.34 * hgt + 0.20 * (fine - 0.3)) * (0.72 + 0.56 * grain);
  vec3 peb = uRockC * (0.55 + 0.9 * tone) * mix(vec3(1.0), mix(vec3(1.22, 0.92, 0.80), vec3(0.88, 0.98, 1.10), step(0.5, fract(tone * 7.3))), uHue);
  alb = mix(alb, peb, smoothstep(0.12, 0.3, tone) * 0.75);
  alb = mix(alb, mix(uSand, uDark, 0.25 + 0.5 * big) * (0.90 + 0.35 * R.b), sand * 0.8);
  vec3 bedC = uSlab * (0.62 + 0.62 * K.a) * (1.0 - 0.35 * steep * step(0.5, fract(vP.y * 23.0 + vnoise(p * 0.7) * 1.5)));
  alb = mix(alb, bedC, bed);
  // where the tile has shrunk below a pixel, keep the speckle of stones as tone
  float farK = smoothstep(14.0, 60.0, d);
  alb *= 1.0 - 0.32 * farK * smoothstep(0.55, 0.85, vnoise(vec2(atan(p.x, p.y) * 260.0, log(d) * 42.0)));

  vec2 cu = p / uContactR; float ao = 1.0;
  if (max(abs(cu.x), abs(cu.y)) < 0.98) ao = texture2D(uContact, cu * 0.5 + 0.5).r;
  ao *= 0.72 + 0.28 * smoothstep(0.05, 0.4, mix(hgt, 0.4, sand));
  vec3 c = lightOn(alb, n, shadow(vP, vN), ao);
  // thin veils of dust sliding low over the ground when the wind is up
  float wind = clamp((uDust - 0.45) * 0.9, 0.0, 0.6);
  if (wind > 0.0) {
    vec2 s = vec2(p.x + 0.35 * p.y, p.y - 0.35 * p.x);
    float v = vnoise(vec2(s.x * 0.10 - uTime * 0.40, s.y * 1.3 + vnoise(s * 0.2 - uTime * 0.05) * 2.0)) * 0.6 + vnoise(vec2(s.x * 0.5 - uTime * 1.3, s.y * 2.2)) * 0.4;
    c = mix(c, skyAtDir(normalize(vec3(rd.x, 0.02, rd.z))) * 0.85, smoothstep(0.50, 0.80, v) * wind * smoothstep(3.0, 14.0, d) * 0.48 * (1.0 - 0.5 * uNight));
  }
  gl_FragColor = vec4(finish(haze(c, rd, d * 0.001, 0.0)), 1.0);
}`

export const rockVert = /* glsl */ `
attribute vec3 nor; attribute vec4 iPos, iRot, iVar, iVar2;   // iPos: x, y, z, radius; iRot: quaternion; iVar: squash, base height, tone, dust; iVar2: width, depth, hue, pits
uniform float uEye; uniform mat4 uLight; uniform float uDepthPass;
varying vec3 vP, vN, vO, vV; varying vec4 vK;
vec3 rot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  vec3 sc = vec3(iVar2.x, iVar.x, iVar2.y) * iPos.w;
  vO = position * sc; vP = rot(iRot, vO) + iPos.xyz; vN = normalize(rot(iRot, nor / sc));
  vV = vec3(vP.y - iVar.y, iPos.w, iVar.x); vK = vec4(iVar.zw, iVar2.zw);
  vO += iVar.z * 7.0;
  if (uDepthPass > 0.5) gl_Position = uLight * vec4(vP, 1.0);
  else gl_Position = projectionMatrix * viewMatrix * vec4(-vP.x, vP.y - uEye, vP.z, 1.0);
}`
export const rockFrag = /* glsl */ `${skyCommon}${light}${tileN}
varying vec3 vP, vN, vO, vV; varying vec4 vK;                // vK: tone, dust, hue, pits
uniform sampler2D uRockT, uGrit;
uniform vec3 uSand, uDark, uRockC, uSlab; uniform float uEye, uStrata, uKind, uHue, uRough;   // uKind: 0 rock, 1 layered, 2 slab
void main(){
  vec3 e = vP - vec3(0.0, uEye, 0.0); float d = length(e);
  vec3 n = normalize(vN), w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
  float s = 0.9;
  vec4 X = texture2D(uRockT, vO.zy / s), Y = texture2D(uRockT, vO.xz / s), Z = texture2D(uRockT, vO.xy / s);
  vec2 x = tn(X), y = tn(Y), z = tn(Z);
  vec3 g = vec3(0.0, x.y, x.x) * w.x + vec3(y.x, 0.0, y.y) * w.y + vec3(z.x, z.y, 0.0) * w.z;
  vec4 X2 = texture2D(uRockT, vO.zy / 0.21), Y2 = texture2D(uRockT, vO.xz / 0.21);
  g += 0.5 * (vec3(0.0, tn(X2).y, tn(X2).x) * (1.0 - w.y) + vec3(tn(Y2).x, 0.0, tn(Y2).y) * w.y);
  float tx = X.a * w.x + Y.a * w.y + Z.a * w.z, hh = X.b * w.x + Y.b * w.y + Z.b * w.z;
  // grain you only see close up
  float kn = smoothstep(9.0, 2.5, d), gr = 0.5;
  if (kn > 0.0) { vec4 Q = texture2D(uGrit, (w.y > 0.5 ? vO.xz : w.x > w.z ? vO.zy : vO.xy) / 0.11); g += 0.45 * kn * (w.y > 0.5 ? vec3(tn(Q).x, 0.0, tn(Q).y) : w.x > w.z ? vec3(0.0, tn(Q).y, tn(Q).x) : vec3(tn(Q).x, tn(Q).y, 0.0)); gr = mix(0.5, Q.a, kn * 0.6); }
  // some rocks are full of holes, as gas-bubbled lava and wind-eaten stone are
  float hole = vK.w * smoothstep(0.58, 0.72, vnoise(vO.xy * 34.0 + vO.z * 21.0)) * smoothstep(26.0, 7.0, d / max(vV.y * 3.0, 0.3));
  vec3 N = normalize(n + g * 0.9 * uRough);
  vec3 alb = mix(uRockC * 0.45, uRockC * 1.25, vK.x);
  if (uKind > 1.5) alb = uSlab * mix(0.72, 1.12, vK.x);
  else if (uKind > 0.5) {
    float b = vnoise(vec2((vV.x + vK.x * 3.0) * 46.0 / (0.6 + vV.y * 2.0), 1.0));
    alb = mix(uRockC, uSlab, 0.35 + 0.4 * vK.x) * (0.68 + 0.62 * b);
  }
  alb *= mix(1.0, 0.55 + 0.95 * tx, min(uRough, 1.0)) * (0.75 + 0.5 * gr) * (1.0 - 0.62 * hole);
  // mixed origins: iron-red, neutral and cooler, greyer stones lie side by side
  alb *= mix(vec3(1.0), vK.z < 0.33 ? vec3(1.14, 0.94, 0.84) : vK.z < 0.72 ? vec3(1.0) : vec3(0.86, 0.95, 1.05), uHue * (uKind > 1.5 ? 0.35 : 1.0));
  // dust settles on level tops, sand banks up around the foot
  float top = smoothstep(0.55, 0.95, n.y) * (0.25 + 0.6 * vK.y) * smoothstep(0.35, 0.6, tx + 0.25 * vK.y);
  float foot = 1.0 - smoothstep(0.0, 0.30, vV.x / max(vV.y * vV.z, 0.008) + (hh - 0.4) * 0.5);
  alb = mix(alb, uSand * 0.95, clamp(max(top * (uKind > 1.5 ? 0.55 : 1.0), foot * 0.7), 0.0, 1.0));
  float ao = mix(0.42, 1.0, smoothstep(0.0, 0.7, vV.x / max(vV.y * vV.z, 0.008))) * (0.7 + 0.3 * smoothstep(0.1, 0.5, hh));
  vec3 c = lightOn(alb, N, shadow(vP + uSun * 0.012 * (1.0 + vV.y), n), ao);
  gl_FragColor = vec4(finish(haze(c, e / d, d * 0.001, 0.0)), 1.0);
}`

export const depthFrag = /* glsl */ `precision highp float; void main(){ gl_FragColor = vec4(1.0); }`

export const hillVert = /* glsl */ `
attribute vec3 nor; attribute vec2 hv;          // hv: height up the slope 0..1, distance in km
varying vec3 vP, vN; varying vec2 vH;
void main(){ vP = position; vN = nor; vH = hv; vec3 d = normalize(position); gl_Position = projectionMatrix * viewMatrix * vec4(-d.x * 100.0, d.y * 100.0, d.z * 100.0, 1.0); }`
export const hillFrag = /* glsl */ `${skyCommon}${light}${tileN}
varying vec3 vP, vN; varying vec2 vH;
uniform sampler2D uRockT; uniform vec3 uTint; uniform float uStrata, uMount, uFine;   // uFine: finer pattern up low hills, which are seen almost edge on
void main(){
  vec3 rd = normalize(vP); float az = atan(rd.x, rd.z), el = degrees(asin(rd.y));
  float wob = vnoise(vec2(az * 2.3 + 40.0, 1.0)) * 2.0;     // slides the pattern along the ridge, so the same crack does not come round again
  vec4 T = texture2D(uRockT, vec2(az * 3.7 + 0.25 * vnoise(vec2(az * 11.0, el * 0.6)), el * 0.13 * uFine + wob)), T2 = texture2D(uRockT, vec2(az * 14.3 + 0.3, el * 0.4 * uFine - wob * 1.7));
  vec3 rt = normalize(vec3(rd.z, 0.0, -rd.x));
  vec2 g = tn(T) + 0.7 * tn(T2);
  vec3 n = normalize(normalize(vN) + (rt * g.x + vec3(0.0, 1.0, 0.0) * g.y) * 0.55 + vec3(0.0, 0.14 * (uFine - 1.0), 0.0));
  // rock layers: bands that follow the height, broken up along the slope
  float y = el * 2.6 + (vnoise(vec2(az * 9.0, el * 0.7)) - 0.5) * 1.1;
  float band = vnoise(vec2(y * 2.0, 3.0)) * 0.6 + vnoise(vec2(y * 6.3, 8.0)) * 0.4;
  vec3 alb = uTint * (0.80 + 0.4 * T.a) * mix(1.0, 0.62 + 0.76 * band, uStrata * mix(1.0, 0.25, smoothstep(2.0, 6.0, el)));
  if (uMount > 0.5) {                            // Mount Sharp: dark dunes at the foot, greyer clays, then paler, smoother dust above
    alb = mix(alb, alb * vec3(1.28, 1.22, 1.12), smoothstep(3.2, 5.0, el));
    alb *= mix(0.42, 1.0, smoothstep(0.35, 0.95, el + (vnoise(vec2(az * 24.0, 1.0)) - 0.5) * 0.5));
  }
  vec3 c = lightOn(alb, n, 1.0, 0.8 + 0.2 * T.b);
  gl_FragColor = vec4(finish(haze(c, rd, vH.y, sin(max(el, 0.0) / 57.3) * vH.y * 1000.0)), 1.0);
}`

// NASA's photo as a full-circle view: daylight, never relit. Above the strip its own sky colour carries on; below it, the dark rover deck.
export const photoFrag = /* glsl */ `${skyCommon}
uniform sampler2D uPhoto, uEdge; uniform float uCenterAz, uPxDeg, uHorizonRow; uniform vec2 uPhotoSize;
vec3 smp(vec2 px){ // bicubic (Catmull-Rom) in 9 taps, so an enlarged pixel does not look soft or blocky
  vec2 c = floor(px - 0.5) + 0.5, f = px - c;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2, o = w2 / w12; vec2 t0 = (c - 1.0) / uPhotoSize, t3 = (c + 2.0) / uPhotoSize, t12 = (c + o) / uPhotoSize;
  #define S(a, b) textureLod(uPhoto, vec2(a, b), 0.0).rgb
  vec3 r = S(t0.x, t0.y) * w0.x * w0.y + S(t12.x, t0.y) * w12.x * w0.y + S(t3.x, t0.y) * w3.x * w0.y
         + S(t0.x, t12.y) * w0.x * w12.y + S(t12.x, t12.y) * w12.x * w12.y + S(t3.x, t12.y) * w3.x * w12.y
         + S(t0.x, t3.y) * w0.x * w3.y + S(t12.x, t3.y) * w12.x * w3.y + S(t3.x, t3.y) * w3.x * w3.y;
  return clamp(r, 0.0, 1.0);
}
void main(){
  vec3 rd = viewDir();
  float el = degrees(asin(clamp(rd.y, -1.0, 1.0))), az = degrees(atan(rd.x, rd.z));
  float u = fract((az - uCenterAz + 180.0) / 360.0), row = uHorizonRow - el * uPxDeg;
  vec3 c = smp(vec2(u * uPhotoSize.x, clamp(row, 11.0, uPhotoSize.y - 8.0)));
  // above: the sky colour at the top of the strip, evening out and dimming slowly toward straight up
  float up = clamp((el - 6.0) / 84.0, 0.0, 1.0);
  vec3 sky = mix(textureLod(uEdge, vec2(u, 0.125), 0.0).rgb, texelFetch(uEdge, ivec2(0, 2), 0).rgb, smoothstep(0.0, 0.75, up)) * (1.0 - 0.22 * up);
  c = mix(c, sky, smoothstep(22.0, 12.5, row));
  // below: a plain dark fill in the strip's own colour
  vec3 deck = mix(textureLod(uEdge, vec2(u, 0.375), 0.0).rgb, texelFetch(uEdge, ivec2(0, 3), 0).rgb, smoothstep(-79.0, -88.0, el));
  c = mix(c, deck, smoothstep(545.0, 625.0, row));
  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(c * uReveal, 1.0);
}`
