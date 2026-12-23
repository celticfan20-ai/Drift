// The Station's sky, all the way round. Sky, light and cloud colours are the Accurate ones (accurate.js, skycolor.js); the
// clouds' shapes and how light reaches into them come from the baked panoramas (skyPanorama.js), relit here from the
// real Sun. All mixing is in linear light. World axes: x east, y up, z north.
import { LAYERS } from './skyPanorama.js'
import { flowGLSL } from './flow.js'
const f = (x) => Number(x).toFixed(3)

export const quadVert = /* glsl */ `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`

// where a direction falls on a layer; the layers turn slowly, which is the clouds' drift
const pano = /* glsl */ `
const float PI = 3.14159265;
uniform vec2 uTurn;                      // how far each layer has drifted, radians: deck, towers
vec2 deckUV(vec3 d) { return vec2(fract((atan(d.x, d.z) - uTurn.x) / (2.0 * PI)), (degrees(asin(clamp(d.y, -1.0, 1.0))) - (${f(LAYERS.deck.e0)})) / ${f(LAYERS.deck.e1 - LAYERS.deck.e0)}); }
vec2 deckUV2(vec2 p) { return vec2(fract((p.x - uTurn.x) / (2.0 * PI)), clamp((degrees(p.y) - (${f(LAYERS.deck.e0)})) / ${f(LAYERS.deck.e1 - LAYERS.deck.e0)}, 0.002, 0.999)); }
vec2 towerUV2(vec2 p) { return vec2(fract((p.x - uTurn.y) / (2.0 * PI)), clamp((degrees(p.y) - (${f(LAYERS.towers.e0)})) / ${f(LAYERS.towers.e1 - LAYERS.towers.e0)}, 0.001, 0.999)); }
vec2 towerUV(vec3 d) { return vec2(fract((atan(d.x, d.z) - uTurn.y) / (2.0 * PI)), (degrees(asin(clamp(d.y, -1.0, 1.0))) - (${f(LAYERS.towers.e0)})) / ${f(LAYERS.towers.e1 - LAYERS.towers.e0)}); }
`
export const skyFrag = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outCol;
uniform sampler2D uSky, uM0, uM1, uM2, uDa, uDb, uTa, uTb, uDh, uTh;
uniform vec3 uCamF, uCamR, uCamU; uniform vec2 uTan;
uniform vec3 uSunDir; uniform float uSunR, uSunK, uPx, uT, uNight, uDim, uSeed, uReveal, uHd;
uniform vec3 uDirect, uAmbient, uDisc;
uniform vec3 uBrown, uOchre, uTan_, uCream, uWhite;
uniform vec4 uMoonP[4];                  // direction, angular radius (0 = not shown)
uniform vec3 uMoonS[4];                  // direction of the Sun as seen from that moon, world axes
${pano}
${flowGLSL}
float h21(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p + 19.19); return fract(p.x * p.y); }
float luma(vec3 c) { return dot(c, vec3(0.3, 0.55, 0.15)); }
vec3 tone(vec3 c) { float m = max(c.r, max(c.g, c.b)); if (m <= 0.8) return c; return c * ((0.8 + 0.2 * (1.0 - exp(-(m - 0.8) / 0.2))) / m); }
vec3 encode(vec3 c) { return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
// table layout matches skycolor.js: rows = elevation, columns = azimuth from the Sun, both dense near 0
vec3 skyAt(vec3 d) {
  float el = degrees(asin(clamp(d.y, 0.0, 1.0)));
  float az = degrees(abs(mod(atan(d.x, d.z) - atan(uSunDir.x, uSunDir.z) + PI, 2.0 * PI) - PI));
  return texture(uSky, vec2((sqrt(az / 180.0) * 31.0 + 0.5) / 32.0, (sqrt(el / 90.0) * 47.0 + 0.5) / 48.0)).rgb;
}
// share of the Sun's light reaching a point, blended from the five baked directions (the layer has turned by a)
float reach(vec4 A, float up, vec3 s, float a) {
  float c = cos(a), n = sin(a); vec3 l = vec3(c * s.x - n * s.z, max(s.y, 0.0), n * s.x + c * s.z);
  vec3 w = l * l; w /= max(w.x + w.y + w.z, 1e-3);
  return w.x * (l.x > 0.0 ? A.x : A.z) + w.z * (l.z > 0.0 ? A.y : A.w) + w.y * up;
}
// colour and light of one cloud layer
vec3 cloud(vec4 A, vec4 B, float hd, vec3 d, float turn, vec3 fog, float mu) {
  float km = exp2(B.a * 10.0), h = km * d.y + km * km / 142000.0;           // height above the camera, km
  float lit = reach(A, B.r, uSunDir, turn), open = B.g;
  lit = clamp(lit * (1.0 + hd), 0.0, 1.0);
  float az = atan(d.x, d.z) - turn;
  vec2 g = vec2(cos(az), sin(az)) * km;                                     // where on the map this cloud stands
  float band = (vn(vec2(g.x * 0.006, g.y * 0.022) + 9.0) * 0.65 + vn(vec2(g.x * 0.015, g.y * 0.05) + 31.0) * 0.35 - 0.5) * 0.95 + 0.50 + h * 0.022 + 0.10;     // belts run east-west; low cloud is browner
  vec3 alb = mix(uBrown, uOchre, smoothstep(0.24, 0.38, band));
  alb = mix(alb, uTan_, smoothstep(0.38, 0.50, band));
  alb = mix(alb, uCream, smoothstep(0.50, 0.64, band));
  alb = mix(alb, uWhite, smoothstep(0.0, 14.0, h));
  float s = smoothstep(0.03, 0.80, lit);
  // thin edges toward the Sun glow: light scattered forward through them
  float rim = pow(max(mu, 0.0), 10.0) * (1.0 - B.b * B.b * 0.72) * 1.5 + pow(max(mu, 0.0), 40.0) * 0.4;
  vec3 c = alb * (uDirect * (s * 1.12 + rim * (0.25 + 0.75 * lit)) + uAmbient * (0.30 + 1.05 * open));
  // night, exposure-adapted: the same shapes from above, in cool blue-grey
  float nl = 0.35 * B.r + 0.45 * A.w + 0.2 * open; nl *= 1.0 + hd;
  vec3 n = vec3(0.62, 0.74, 0.95) * (0.013 + 0.235 * pow(nl, 1.5)) * (0.7 + 0.6 * luma(alb));
  c = mix(c, n, uNight);
  // air and ice haze between you and the cloud. It hangs lowest, so a tower's foot melts into it while its top stays clear,
  // and it takes the contrast out of shadows before it hides the bright sides
  float low = exp(-max(h + 4.0, 0.0) / 14.0);
  float haze = 1.0 - exp(-max(km - 38.0, 0.0) / mix(280.0, 135.0, low));
  float far = 1.0 - exp(-max(km - 45.0, 0.0) / 110.0);
  c *= 1.0 - vec3(0.19, 0.245, 0.24) * (1.0 - s) * (1.0 - far);
  c = mix(c, fog * 0.55 + c * 0.5, far * (1.0 - s) * 0.5 * (1.0 - uNight * 0.5));
  return mix(c, fog, haze * 0.92) + flashGlow(d, open, hd) * (0.35 + 0.65 * alb) * (1.0 - 0.5 * haze);
}
void main() {
  vec2 q = (vUv * 2.0 - 1.0) * uTan;
  vec3 d = normalize(uCamF + q.x * uCamR + q.y * uCamU);
  float ang = acos(clamp(dot(d, uSunDir), -1.0, 1.0)), mu = dot(d, uSunDir);
  vec3 nSky = vec3(0.0075, 0.0105, 0.0175) * mix(1.35, 0.8, smoothstep(0.0, 0.6, d.y));
  vec3 sky = mix(skyAt(d), nSky, uNight);
  vec3 fog = mix(skyAt(normalize(vec3(d.x, 0.03, d.z))), nSky * 1.7, uNight);

  // high, thin ice haze: long faint streaks, sheared east-west, that catch the light
  if (d.y > 0.0) {
    vec2 p = d.xz / (d.y + 0.10) * vec2(0.55, 2.0) + vec2(uT * 0.034, 0.0);
    float v = smoothstep(0.46, 0.82, fbm(p + 0.7 * fbm(p * 0.7 + vec2(3.0 - uT * 0.009, 3.0 + uT * 0.006)))) * smoothstep(0.02, 0.16, d.y) * 0.34;
    vec3 white = luma(uDirect) * vec3(0.88, 0.98, 1.10);
    vec3 ice = mix(white, uDirect, clamp(1.0 - uDirect.b / max(uDirect.r, 1e-4), 0.0, 1.0) * 0.9) * (0.42 + 0.9 * pow(max(mu, 0.0), 6.0)) + uAmbient * 0.5;   // ice is white: it only takes the Sun's colour when the Sun is low
    sky = mix(sky, mix(ice, nSky * 2.6, uNight), v);
  }

  // the Sun: true size, with the glare a bright point makes in an eye or a lens
  float disc = smoothstep(uSunR + uPx, max(0.0, uSunR - uPx), ang);
  float glare = 1.10 * exp(-ang * ang / 0.00005) + 0.30 * exp(-ang * ang / 0.0009) + 0.07 * exp(-ang * ang / 0.015);
  vec3 sun = mix(uDisc, vec3(1.0), 0.35 * disc) * uSunK;
  sky *= 1.0 - 0.22 * exp(-ang * ang / 0.25) * uSunK * (1.0 - uNight);          // hold the glow back a little so the Sun stands out in it
  sky += sun * disc * 8.0;

  // moons: textured spheres in their true places, near side toward us, lit by the real Sun
  for (int i = 0; i < 4; i++) {
    float R = uMoonP[i].w; if (R <= 0.0) continue;
    vec3 m = uMoonP[i].xyz; if (dot(m, d) < cos(R * 1.2)) continue;
    vec3 rx = normalize(cross(vec3(0.0, 1.0, 0.0), m)), ry = cross(m, rx);
    vec2 o = vec2(dot(d, rx), dot(d, ry)) / sin(R); float r = length(o), aa = uPx / R;
    vec3 n = vec3(o, sqrt(max(0.0, 1.0 - r * r)));
    vec2 tuv = vec2(atan(n.x, n.z) / (2.0 * PI) + 0.5, 0.5 - asin(clamp(n.y, -1.0, 1.0)) / PI);
    vec3 tx = i == 0 ? textureLod(uM0, tuv, 0.0).rgb : i == 1 ? textureLod(uM1, tuv, 0.0).rgb : i == 2 ? textureLod(uM2, tuv, 0.0).rgb : vec3(0.36, 0.33, 0.30) * (0.8 + 0.4 * fbm(tuv * vec2(24.0, 12.0)));
    vec3 l = vec3(dot(uMoonS[i], rx), dot(uMoonS[i], ry), -dot(uMoonS[i], m));
    float c0 = max(0.0, dot(n, l)), lit = smoothstep(0.0, 0.06, c0) * 2.0 * c0 / (c0 + max(n.z, 0.05));
    vec3 face = pow(tx, vec3(2.2)) * (lit * mix(0.95, 1.25, uNight) + mix(0.012, 0.055, uNight)) + nSky * uNight;
    float a = smoothstep(1.0 + aa, 1.0 - aa, r);
    sky = mix(sky + face * a * 0.55, mix(sky, face, a), uNight);   // by day the sky is in front of a moon, so it can only add light
  }

  // ---- clouds ----
  vec3 c = sky; float cover = 0.0;
  // the clouds are alive: the layers drift at different speeds, and within each the air climbs and turns over (flow.js)
  float ba = atan(d.x, d.z), be = asin(clamp(d.y, -1.0, 1.0));
  vec3 tc = vec3(0.0); float tk = 0.0;                                          // the towers come first: where they hide the deck, the deck is not worked out at all
  if (degrees(be) > ${f(LAYERS.towers.e0)} && degrees(be) < ${f(LAYERS.towers.e1)}) {
    Flow F = flowAt(vec2(ba - uTurn.y, be), uT * 1.15, 0.034, 0.060, 0.008);
    F.a.x += uTurn.y; F.b.x += uTurn.y;
    vec2 u = towerUV2(F.a), v = towerUV2(F.b);
    vec4 Bu = textureLod(uTb, u, 0.0), Bv = textureLod(uTb, v, 0.0), B = mix(Bu, Bv, F.w);
    vec2 H = uHd > 0.5 ? mix(textureLod(uTh, u, 0.0).rg, textureLod(uTh, v, 0.0).rg, F.w) : vec2(0.502, B.b);
    // soft edges: the outline is blurred a little, more for far clouds, and rising wisps fray and reshape it
    float km = exp2(B.a * 10.0), w = mix(0.0011, 0.0026, smoothstep(30.0, 160.0, km));
    vec2 wx = vec2(w, w * 3.0), wy = vec2(w, -w * 3.0);
    float am = (H.g * 2.0 + mix(textureLod(uTb, u + wx, 0.0).b + textureLod(uTb, u - wx, 0.0).b, textureLod(uTb, v + wy, 0.0).b + textureLod(uTb, v - wy, 0.0).b, F.w)) / 4.0;
    float ta = ba - uTurn.y, fray = (n4(vec2(ta * FK * 2.0, be * 20.0 - uT * 0.16)).x - 0.5) * 0.50 + (n4(vec2(ta * FK * 5.0, be * 52.0 - uT * 0.42) + 3.0).y - 0.5) * 0.34 + (n4(vec2(ta * FK * 11.0, be * 112.0 - uT * 0.8)).z - 0.5) * 0.18;
    float a = smoothstep(0.12, 0.92, am + fray * 4.0 * am * (1.0 - am)) * smoothstep(${f(LAYERS.towers.e0)}, ${f(LAYERS.towers.e0 + 4)}, degrees(be));
    if (a > 0.002) { vec4 A = mix(textureLod(uTa, u, 0.0), textureLod(uTa, v, 0.0), F.w); tc = cloud(A, B, H.r - 0.502, d, uTurn.y, fog, mu); tk = a; }
  }
  if (tk < 0.997 && degrees(be) < ${f(LAYERS.deck.e1)}) {
    float near = smoothstep(-0.12, -0.75, be);                                  // cloud close below slides past faster than cloud on the horizon
    Flow F = flowAt(vec2(ba - uTurn.x, be), uT, 0.012, 0.040 + 0.03 * near, 0.014 + 0.05 * near);
    F.a.x += uTurn.x; F.b.x += uTurn.x;
    vec2 u = deckUV2(F.a), v = deckUV2(F.b);
    vec4 A = mix(textureLod(uDa, u, 0.0), textureLod(uDa, v, 0.0), F.w), B = mix(textureLod(uDb, u, 0.0), textureLod(uDb, v, 0.0), F.w);
    float hd = uHd > 0.5 ? mix(textureLod(uDh, u, 0.0).r, textureLod(uDh, v, 0.0).r, F.w) - 0.502 : 0.0;
    if (d.y < -0.12) {                                                          // fine billows on the nearest cloud, straight below
      vec2 m = d.xz / -d.y * 9.0 - vec2(uT * 0.09, 0.0);
      hd += ((fbm(m + uT * 0.012) - 0.47) * 0.55 + (fbm(m * 3.1 + 17.0 - uT * 0.02) - 0.47) * 0.35) * smoothstep(0.12, 0.45, -d.y);
    }
    float a = smoothstep(0.04, 0.96, B.b) * smoothstep(${f(LAYERS.deck.e1)}, ${f(LAYERS.deck.e1 - 2.2)}, degrees(be));
    c = mix(c, cloud(A, B, hd, d, uTurn.x, fog, mu), a); cover = a;
  }
  c = mix(c, tc, tk); cover = max(cover, tk);
  float ws = wisps(ba, be, uT) * 0.40;                                          // torn mist streaming by, nearest of all
  if (ws > 0.002) { c = mix(c, mix(fog, uCream * (uDirect * (0.40 + 0.20 * pow(max(mu, 0.0), 6.0)) + uAmbient), 0.80 * (1.0 - uNight)) * mix(1.0, 1.9, uNight) + flashGlow(d, 0.8, 0.0) * 0.5, ws); cover = max(cover, ws); }
  c += sun * (glare * (1.0 - cover) + 0.05 * exp(-ang * ang / 0.03) * cover);
  c = tone(c);
  c = mix(c, mix(uDisc, vec3(1.0), 0.72), min(1.0, disc + 0.95 * exp(-ang * ang / 0.00014) + 0.38 * exp(-ang * ang / 0.0022)) * uSunK * (1.0 - cover));
  vec3 o = encode(c * (1.0 - uDim) * uReveal);
  o += (h21(vUv * 913.0 + uSeed) + h21(vUv * 571.0 - uSeed) - 1.0) / 255.0;   // tiny dither against banding
  outCol = vec4(o, 1.0);
}`

// stars: real positions; a cloud in front hides them
export const starVert = /* glsl */ `
in vec3 aDir; in float aMag; in vec3 aCol;
uniform mat3 uEqj2World; uniform vec3 uCamF, uCamR, uCamU; uniform vec2 uTan; uniform float uDpr, uK;
uniform sampler2D uDb, uTb; ${pano}
out vec3 vCol;
void main() {
  vec3 d = normalize(uEqj2World * aDir);
  float z = dot(d, uCamF);
  gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec3(0.0);
  if (z < 0.05 || d.y < 0.0) return;
  float open = smoothstep(0.0, 0.12, d.y);
  vec2 u = deckUV(d); if (u.y < 0.998) open *= 1.0 - textureLod(uDb, u, 0.0).b;
  u = towerUV(d); if (u.y < 0.998) open *= 1.0 - textureLod(uTb, u, 0.0).b;
  gl_Position = vec4(dot(d, uCamR) / (z * uTan.x), dot(d, uCamU) / (z * uTan.y), 0.0, 1.0);
  float b = pow(10.0, -0.4 * (aMag - 1.0));
  gl_PointSize = (1.7 + 2.0 * clamp(b, 0.0, 1.0)) * uDpr;
  vCol = aCol * (0.25 + 0.75 * clamp(b * 3.0, 0.0, 1.0)) * uK * open;
}`
export const starFrag = /* glsl */ `
precision highp float; in vec3 vCol; out vec4 outCol;
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; outCol = vec4(vCol * exp(-dot(q, q) * 3.0), 1.0); }`
