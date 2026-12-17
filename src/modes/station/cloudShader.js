import { skyGlsl } from './skyShader.js'

const PLANET_R = 69911.0

export const quadVert = /* glsl */ `
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`

// The Station cloud field. Everything is in km. World axes: x east, y up, z north, the camera at the origin,
// altitude uCamAlt above the 1-bar level. h(p) = altitude above 1 bar, with the planet's curvature (R = 69,911 km).
//
// Layers, in true altitude order:
//   +35 km  thin tan/pink haze  (a scattering term in the sky and in the aerial perspective)
//   +30 km  cirrus-like ice wisps, a single sheet
//   +7 .. +55 km  ammonia-ice cumulus deck: flat-ish bases, rounded cauliflower tops, rare pop-up towers (anvils on the tallest)
//   -14 km  the darker deck far below, an opaque surface seen through gaps, shadowed by everything above
export const cloudGlsl = /* glsl */ `
precision highp float;
precision highp sampler2D;
precision highp sampler3D;
uniform sampler3D uShapeTex;    // 128^3 baked noise (Drift's generator)
uniform sampler3D uDetailTex;   // 32^3
uniform sampler3D uWeatherTex;  // 128x128x16, z = time
uniform sampler2D uBlue;
const float R = ${PLANET_R.toFixed(1)};
const float WPERIOD = 256.0;
const float SPERIOD = 16.0;
const float DPERIOD = 4.8;
const float HB = 7.0;            // nominal cloud base
const float HTOP = 58.0;         // above this: no cloud
const float HDECK = -14.0;       // the dark lower deck
const float SIG = 1.7;           // extinction per km at density 1

uniform float uCamAlt;
uniform float uT;                // cloud time, seconds (already time-scaled)
uniform float uU0;               // mean cloud-level wind relative to the camera, km/s
uniform float uKv;               // vertical wind shear, km/s per km
uniform float uStrain;           // accumulated horizontal shear strain (dimensionless), x offset per km north
uniform float uBelt;             // belt/zone bias: positive = more broken cloud to the north
uniform float uSunI;             // sun intensity factor (eclipse = 0)
uniform float uFrame;
uniform vec2 uJit;
uniform float uSteps;
uniform float uLightSteps;
uniform vec3 uFlash[6];          // storm flashes: world position (km)
uniform vec4 uFlashI[6];         // rgb colour * intensity, radius km
uniform vec3 uMoonL;             // moonlight direction (world)
uniform vec3 uMoonLC;            // moonlight radiance colour (0 if none)
uniform float uDeepGlow;         // faint glow of the hot deep, 0..1

// altitude of a world point above the 1-bar level (curved planet)
float altOf(vec3 p) { return uCamAlt + p.y + (p.x * p.x + p.z * p.z) / (2.0 * (R + uCamAlt)); }

vec2 advect(vec3 p, float h) {
  float u = (uU0 + uKv * (h - uCamAlt)) * uT;
  return p.xz - vec2(u + uStrain * p.z, 0.0);
}

vec4 weatherAt(vec2 xz) { return texture(uWeatherTex, vec3(xz / WPERIOD, uT * 0.00006)); }

// column description from the weather map
struct Col { float cover; float tall; float top; float base; vec4 W; };
Col columnAt(vec2 xz, float zNorth, float r) {
  Col c;
  vec4 W = weatherAt(xz);
  c.W = W;
  float bias = uBelt * clamp(zNorth / 700.0, -1.0, 1.0);
  float m = W.r * (0.62 + 0.76 * W.b) + bias * 0.14;
  c.cover = smoothstep(0.47, 0.70, m);
  c.tall = smoothstep(0.56, 0.80, W.g) * smoothstep(0.45, 0.75, c.cover) * smoothstep(45.0, 110.0, r);
  float flat1 = 3.0 + 3.5 * c.cover + 3.0 * W.a;
  c.base = HB + 1.4 * W.a;
  c.top = c.base + flat1 + 40.0 * pow(c.tall, 1.15);
  return c;
}

// cloud density at p. lod: 0 near .. higher far. full = true adds the fine erosion.
float cloudDensity(vec3 p, float lodBias, bool full, out float hn) {
  hn = 0.0;
  float h = altOf(p);
  if (h < HB - 1.5 || h > HTOP) return 0.0;
  vec2 xz = advect(p, h);
  Col c = columnAt(xz, p.z, length(p.xz));
  if (c.cover < 0.02) return 0.0;
  hn = (h - c.base) / max(c.top - c.base, 0.5);
  if (hn < -0.05 || hn > 1.04) return 0.0;
  vec3 q = vec3(xz.x, h * 1.0, xz.y);
  float lodS = clamp(lodBias, 0.0, 6.0);
  vec4 S = textureLod(uShapeTex, q / (SPERIOD * 1.05) + vec3(0.13, 0.0, 0.31), lodS);
  float body = mix(0.46 * S.g + 0.34 * S.b + 0.20 * S.a, S.r, 0.28);
  // vertical profile: flat-ish base, bulging body, rounded top; towers taper upward
  float prof = smoothstep(0.0, 0.07, hn) * (1.0 - smoothstep(0.62, 1.0, hn));
  float thr = mix(0.62, 0.34, c.cover) + 0.34 * hn * hn * (0.30 + c.tall * 1.4);
  float soft = 0.11 + 0.055 * clamp(lodS - 1.5, 0.0, 4.0);
  float dn = smoothstep(thr - 0.5 * (soft - 0.11), thr + soft, body * (0.66 + 0.34 * prof)) * prof;
  // anvil: the tallest columns spread out under their tops
  float anv = c.tall * smoothstep(0.80, 0.92, hn) * (1.0 - smoothstep(0.96, 1.04, hn));
  dn = max(dn, anv * smoothstep(0.30, 0.55, S.r * 0.6 + S.g * 0.4) * 0.8);
  if (full && dn > 0.004 && dn < 0.98) {
    vec3 D = textureLod(uDetailTex, q / DPERIOD + vec3(0.6, 0.2, 0.1), clamp(lodBias - 1.5, 0.0, 4.0)).rgb;
    float e = (1.0 - (0.62 * D.r + 0.28 * D.g + 0.10 * D.b)) * 0.46 * (1.0 - smoothstep(3.0, 6.0, lodBias));
    dn = clamp((dn - e) / (1.0 - e), 0.0, 1.0);
  }
  // keep the camera's own neighbourhood clear
  float rr = length(p);
  dn *= smoothstep(3.0, 11.0, rr);
  return clamp(dn, 0.0, 1.0);
}

// optical depth from p toward the Sun, six samples out to ~45 km (cheap lod, no fine erosion)
float lightOD(vec3 p, vec3 L, float jit) {
  float od = 0.0, prev = 0.0;
  float ds[6] = float[6](0.7, 1.8, 3.8, 7.5, 15.0, 30.0);
  for (int k = 0; k < 6; k++) {
    if (k >= int(uLightSteps)) break;
    float d = ds[k] * (0.8 + 0.4 * jit);
    float hh;
    float lod = 1.0 + float(k) * 0.9;
    od += cloudDensity(p + L * d, lod, false, hh) * (d - prev);
    prev = d;
  }
  return od * SIG;
}

float hg(float c, float g) { float g2 = g * g; return (1.0 - g2) / (4.0 * PI * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }
float cloudPhase(float c, float k) { return mix(hg(c, 0.62 * k), hg(c, -0.28 * k), 0.30); }

// distance along a ray to altitude hT (curved planet), smallest positive root; -1 if none
float tToAlt(vec3 rd, float hT) {
  float a = (1.0 - rd.y * rd.y) / (2.0 * (R + uCamAlt));
  float b = rd.y;
  float c = uCamAlt - hT;
  float disc = b * b - 4.0 * a * c;
  if (disc < 0.0) return -1.0;
  float s = sqrt(disc);
  float t1 = (-b - s) / (2.0 * a), t2 = (-b + s) / (2.0 * a);
  float t = 1e9;
  if (t1 > 0.0) t = min(t, t1);
  if (t2 > 0.0) t = min(t, t2);
  return t < 1e8 ? t : -1.0;
}
`

export const sceneFrag = /* glsl */ `
in vec2 vUv;
layout(location = 0) out vec4 outCol;
layout(location = 1) out vec4 outAux;
uniform vec3 uCamF, uCamR, uCamU;
uniform vec2 uTan;
uniform float uPix;
uniform float uSoftHz;
${skyGlsl}
${cloudGlsl}

float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

// light scattering in the air along a ray of length t at the camera's altitude (Rayleigh + thin tan haze)
vec3 airBeta(float hMid) {
  float rho = exp(-(hMid - uCamAlt) / 27.0);
  return TAU / 27.0 * rho * 0.8 + vec3(0.0006, 0.0008, 0.0012) * exp(-(hMid - 20.0) / 14.0);
}
vec3 aerial(vec3 L, float t, vec3 rd, vec3 inscatter) {
  float hMid = max(altOf(rd * t * 0.5), -10.0);
  vec3 tr = exp(-airBeta(hMid) * t);
  return L * tr + inscatter * (1.0 - tr);
}

void main() {
  vec2 ndc = (vUv * 2.0 - 1.0) + uJit;
  vec3 rd = normalize(uCamF + ndc.x * uTan.x * uCamR + ndc.y * uTan.y * uCamU);
  float pixAng = uPix;
  float jit = fract(texelFetch(uBlue, ivec2(gl_FragCoord.xy) & 63, 0).r + 0.61803398 * uFrame);
  float jit2 = fract(jit * 7.31 + 0.37);

  // ---------- sky and the background behind the clouds
  vec3 skyL = skyRadiance(rd);
  float opq;
  vec3 dc = discs(rd, opq);
  vec3 bg = mix(skyL * uSunI + dc, dc, opq);       // the sky dims in an eclipse; the discs stay
  if (uSoftHz > 0.5) { // art grade for the puff view: a gold glow round a low Sun, the sky darkening overhead
    float ang = acos(clamp(dot(rd, uSunDir), -1.0, 1.0));
    float low = 1.0 - smoothstep(0.1, 0.5, uSunDir.y);
    bg += vec3(1.0, 0.62, 0.22) * 0.10 * low * exp(-ang * ang / 0.12) * uSunI;
    bg += vec3(0.9, 0.55, 0.25) * 0.025 * low * exp(-ang * ang / 0.8);
    bg *= mix(1.0, 0.5, smoothstep(0.05, 0.6, rd.y));
  }
  vec3 inH = skyRadiance(normalize(vec3(rd.x, 0.012, rd.z)));  // horizon colour for the aerial perspective
  float skyOpen = 1.0;

  // ---------- march the cumulus slab
  vec3 acc = vec3(0.0);
  float T = 1.0;
  float tSumW = 0.0, tSumA = 0.0;
  vec3 L = uSunDir;
  float tTop = tToAlt(rd, HTOP);
  float tBot = tToAlt(rd, HB - 1.5);
  float tEnd = 1500.0;
  if (tTop > 0.0) tEnd = min(tEnd, tTop);
  if (tBot > 0.0) tEnd = min(tEnd, tBot);
  float tDeck = tToAlt(rd, HDECK);
  float cosS = dot(rd, L);
  float sunUp = max(L.y, 0.0);
  vec3 sunTr = sunTrans() * uSunI;
  vec3 ambTopAll = (vec3(0.46, 0.55, 0.80) * 0.070 * sqrt(sunUp) + skyRadiance(normalize(vec3(rd.x, 0.45, rd.z))) * 0.5 + vec3(0.012, 0.013, 0.02) * smoothstep(-0.35, 0.0, L.y)) * (0.08 + 0.92 * uSunI);
  int nSteps = int(uSteps);
  float t = (0.35 + 0.35 * jit) * 1.0;
  for (int i = 0; i < 120; i++) {
    if (i >= nSteps || t > tEnd || T < 0.02) break;
    vec3 p = rd * t;
    float fp = t * pixAng;
    float lod = clamp(log2(max(fp, 0.01) / 0.14), 0.0, 6.0);
    float hn;
    float d = cloudDensity(p, lod, t < 120.0, hn);
    float dt = 0.40 + 0.060 * t;
    if (d > 0.005) {
      float od = d * SIG * dt;
      vec3 sunLight = vec3(0.0);
      if (sunUp > 0.0 || L.y > -0.12) {
        float lod2 = lightOD(p, L, jit2);
        float litD = 0.0, aN = 1.0, bN = 1.0, cN = 1.0;
        for (int n = 0; n < 3; n++) { litD += aN * exp(-lod2 * bN) * cloudPhase(cosS, cN); aN *= 0.5; bN *= 0.45; cN *= 0.5; }
        float twil = smoothstep(-0.12, 0.02, L.y);
        sunLight = sunTr * litD * twil * 6.5;
      }
      // ambient: sky light from above, warm bounce from the dark deck, occluded in creases and near the base
      float hh2;
      float up = cloudDensity(p + vec3(0.0, 2.2, 0.0), lod + 1.0, false, hh2);
      float skyVis = exp(-up * SIG * 1.3);
      float ao = mix(0.30, 1.0, smoothstep(0.0, 0.5, hn)) * skyVis;
      vec3 ambTop = ambTopAll;
      vec3 ambBot = vec3(0.60, 0.40, 0.27) * (0.020 * sunUp * uSunI + 0.0015) * (0.5 + uDeepGlow);
      vec3 amb = mix(ambBot, ambTop, smoothstep(0.0, 0.9, hn)) * ao;
      // powder: thin edges scatter less, except looking at the Sun (silver lining)
      float powder = 1.0 - exp(-d * 3.0);
      float fwd = smoothstep(0.4, 0.95, cosS);
      float pw = mix(1.0, mix(0.5, 1.0, powder), 1.0 - fwd);
      vec3 Ls = vec3(0.97, 0.94, 0.90) * (amb + sunLight * pw);
      // moonlight and storm flashes
      if (uMoonLC.x + uMoonLC.y + uMoonLC.z > 0.0) Ls += vec3(0.95, 0.96, 1.0) * uMoonLC * (0.35 + 0.65 * hn) * (0.4 + 0.6 * skyVis);
      for (int f = 0; f < 6; f++) {
        if (uFlashI[f].w <= 0.0) continue;
        vec3 dv = uFlash[f] - p;
        float r2 = dot(dv, dv) / (uFlashI[f].w * uFlashI[f].w);
        Ls += uFlashI[f].rgb * (1.0 / (1.0 + r2 * r2)) * (0.45 + 0.55 * skyVis);
      }
      float a = 1.0 - exp(-od);
      acc += T * a * Ls;
      tSumW += T * a * t; tSumA += T * a;
      T *= exp(-od);
    }
    t += dt * (0.85 + 0.3 * jit);
  }
  float tCloud = tSumA > 1e-4 ? tSumW / tSumA : 0.0;
  vec3 cloudCol = acc;
  if (tSumA > 1e-4) {
    float tc = tCloud;
    vec3 tr = exp(-airBeta(max(altOf(rd * tc * 0.5), -10.0)) * tc);
    cloudCol = acc * tr + inH * 0.75 * (1.0 - tr) * (1.0 - T);
  }

  // ---------- what lies beyond the cloud slab: the dark deck, or the sky
  vec3 beyond = bg;
  float open = 1.0 - 0.0;
  if (tDeck > 0.0 && tBot > 0.0 && tDeck < 1.8e3 && T > 0.015) {
    vec3 pd = rd * tDeck;
    vec2 dxz = pd.xz - vec2((uU0 * 0.6) * uT + uStrain * pd.z, 0.0);
    vec4 W = weatherAt(dxz * 0.8 + 31.0);
    float tex = 0.55 + 0.9 * (W.r - 0.5) + 0.5 * (W.w - 0.5);
    vec3 alb = mix(vec3(0.26, 0.19, 0.15), vec3(0.50, 0.40, 0.33), clamp(tex, 0.0, 1.0)) * (0.7 + 0.6 * W.a);
    float od = lightOD(pd + vec3(0.0, 14.0, 0.0) - vec3(0.0, 0.0, 0.0) * 0.0, L, jit2); // the Sun's ray up through the clouds above the deck
    float sh = exp(-od * 1.7);
    vec3 skyAmb = (skyRadiance(vec3(0.0, 1.0, 0.0)) + skyRadiance(normalize(vec3(L.x, 0.5, L.z)))) * 0.5;
    vec3 Ld = alb * (sunTr * max(L.y, 0.0) / PI * sh * 2.0 + skyAmb * 0.55 + vec3(0.004, 0.0035, 0.003) * (0.4 + uDeepGlow));
    for (int f = 0; f < 6; f++) { if (uFlashI[f].w <= 0.0) continue; vec3 dv = uFlash[f] - pd; float r2 = dot(dv, dv) / (uFlashI[f].w * uFlashI[f].w * 4.0); Ld += alb * uFlashI[f].rgb * (1.0 / (1.0 + r2 * r2)) * 0.5; }
    beyond = aerial(Ld, tDeck, rd, inH * 0.75);
    open = 0.0;
  } else if (tBot > 0.0 && tBot < tTop + 1.0 && rd.y < 0.0) {
    beyond = aerial(vec3(0.0), tBot, rd, inH); open = 0.0; // fell off the end of the march: haze
  } else if (rd.y < 0.02 && tEnd >= 1500.0) {
    beyond = mix(bg, inH, 0.0);
  }
  vec3 col = cloudCol + T * beyond;
  if (uSoftHz > 0.5) { float hb = exp(-pow((rd.y + 0.026) / 0.020, 2.0)); col = mix(col, inH * 0.85, hb * 0.55); }
  open = open * T;
  outCol = vec4(min(col, vec3(60000.0)), open);
  outAux = vec4(tSumA > 0.05 ? tCloud : (tDeck > 0.0 && T > 0.3 ? tDeck : 0.0), tSumA, 0.0, 1.0);
}
`

// Temporal accumulation: history is reprojected by the camera's small rotation and by the cloud advection only.
export const accumFrag = /* glsl */ `
precision highp float;
in vec2 vUv;
layout(location = 0) out vec4 outCol;
layout(location = 1) out vec4 outAux;
uniform sampler2D uCur, uCurA, uHist, uHistA;
uniform vec2 uTexel;
uniform vec3 uCamF, uCamR, uCamU, uPF, uPR, uPU;
uniform vec2 uTan, uPTan;
uniform float uCamAlt, uU0, uKv, uDT, uDStrain;  // cloud flow between frames
uniform float uBlend;
uniform float uReset;

vec4 histCR(sampler2D tex, vec2 uv) {
  vec2 sz = 1.0 / uTexel;
  vec2 pos = uv * sz;
  vec2 c = floor(pos - 0.5) + 0.5;
  vec2 f = pos - c;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 w3 = f * f * (-0.5 + 0.5 * f);
  vec2 s12 = w1 + w2;
  vec2 off12 = w2 / s12;
  vec2 u0 = (c - 1.0) * uTexel, u3 = (c + 2.0) * uTexel, u12 = (c + off12) * uTexel;
  vec4 r = texture(tex, vec2(u0.x, u12.y)) * w0.x * s12.y + texture(tex, vec2(u12.x, u0.y)) * s12.x * w0.y
    + texture(tex, u12) * s12.x * s12.y
    + texture(tex, vec2(u3.x, u12.y)) * w3.x * s12.y + texture(tex, vec2(u12.x, u3.y)) * s12.x * w3.y;
  float wsum = w0.x * s12.y + s12.x * w0.y + s12.x * s12.y + w3.x * s12.y + s12.x * w3.y;
  return max(r / wsum, 0.0);
}

void main() {
  vec4 cur = texture(uCur, vUv);
  vec4 curA = texture(uCurA, vUv);
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 rd = normalize(uCamF + ndc.x * uTan.x * uCamR + ndc.y * uTan.y * uCamU);
  float depth = curA.r;
  vec3 P = rd * (depth > 0.0 ? depth : 1.0);
  // cloud motion since the previous frame: the clouds moved by uFlow (+ shear with northing), so they WERE at P - flow
  float hP = uCamAlt + P.y + (P.x * P.x + P.z * P.z) / (2.0 * 69911.0);
  float fx = (uU0 + uKv * (hP - uCamAlt)) * uDT + uDStrain * P.z;
  vec3 Pp = depth > 0.0 ? P - vec3(fx, 0.0, 0.0) : P;
  vec3 dp = normalize(Pp);
  float zf = dot(dp, uPF);
  vec2 uvp = vec2(dot(dp, uPR) / (zf * uPTan.x), dot(dp, uPU) / (zf * uPTan.y)) * 0.5 + 0.5;
  bool ok = zf > 0.05 && uvp.x > 0.002 && uvp.x < 0.998 && uvp.y > 0.002 && uvp.y < 0.998;
  vec4 h = ok ? histCR(uHist, uvp) : cur;
  vec4 hA = ok ? texture(uHistA, uvp) : curA;
  // neighbourhood clamp
  vec4 m1 = cur, m2 = cur * cur;
  vec4 n0 = texture(uCur, vUv + vec2(uTexel.x, 0.0)), n1 = texture(uCur, vUv - vec2(uTexel.x, 0.0)), n2 = texture(uCur, vUv + vec2(0.0, uTexel.y)), n3 = texture(uCur, vUv - vec2(0.0, uTexel.y));
  vec4 n4 = texture(uCur, vUv + uTexel), n5 = texture(uCur, vUv - uTexel), n6 = texture(uCur, vUv + vec2(uTexel.x, -uTexel.y)), n7 = texture(uCur, vUv + vec2(-uTexel.x, uTexel.y));
  m1 += n0 + n1 + n2 + n3 + n4 + n5 + n6 + n7; m2 += n0 * n0 + n1 * n1 + n2 * n2 + n3 * n3 + n4 * n4 + n5 * n5 + n6 * n6 + n7 * n7;
  m1 /= 9.0; m2 /= 9.0;
  vec4 sd = sqrt(max(m2 - m1 * m1, 0.0));
  vec4 lo = m1 - sd * 2.2 - 0.004, hi = m1 + sd * 2.2 + 0.004;
  vec4 hc = clamp(h, lo, hi);
  float a = (uReset > 0.5 || !ok) ? 1.0 : uBlend;
  outCol = mix(hc, cur, a);
  outAux = mix(hA, curA, a);
}
`
