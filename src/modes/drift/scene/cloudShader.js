// Half-resolution volumetric cloud pass. One fullscreen triangle-pair renders every
// pixel's ray through the cloud volume into an offscreen target (colour + alpha, and the
// depth of the first dense hit). The ray start is jittered with interleaved-gradient
// noise that changes every frame, and the result is blended with last frame's image
// after reprojecting it (camera rotation, camera height, and the clouds' own drift), so
// the few ray steps we can afford smooth out over time. The main pass then upsamples
// this target with a depth-aware filter.
//
// Two volumes share this pass: the upper (ammonia) field with cumulus, towers and hero
// masses, and, when the camera is down below -22 km, the dark water-cloud columns.

import { commonGlsl } from './shaderCommon.js'

export const cloudVertex = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

export const cloudFragment = /* glsl */ `
${commonGlsl}
in vec2 vUv;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gDepth;

uniform vec2 uCRes;
uniform float uFrame;
uniform float uWater;       // 1 when the camera is among the water clouds
uniform float uSteps;       // primary march steps
uniform float uLightSteps;  // steps toward the Sun
uniform float uReset;       // 1: ignore history
uniform float uPYaw;
uniform float uPPitch;
uniform float uPAlt;
uniform float uPTime;
uniform sampler2D uBlue;
uniform sampler2D uHistC;
uniform sampler2D uHistD;

const float WB = -60.0;   // water volume
const float WT = -29.0;
const float WWIND = 0.03;
const float SIG = 2.1;    // extinction per km at density 1
const float LK[5] = float[5](0.5, 1.1, 2.1, 3.6, 6.0);

// ---- water clouds: dark towering columns that rise from the deep ------------
// Same shape language as the upper field: round puffs carved from the baked 3D noise, domed tops,
// a bulge and a narrower stem; no extruded columns.
float waterDensity(vec3 pw, float fp, float detail, out float hn) {
  vec2 pp = pw.xz + vec2(uTime * WWIND, 0.0);
  vec4 W = texture(uWeatherTex, vec3((pp + vec2(-70.0, 31.0)) / WPERIOD, uTime * 0.0006));
  float col = smoothstep(0.48, 0.78, W.r * (0.55 + 0.9 * W.b));              // where the heaps stand
  float tallN = smoothstep(0.50, 0.86, W.g) * col;
  // most tops sit a few km BELOW the camera (-35 km); only the odd tower reaches up past it
  float top = WB + 6.0 + 9.0 * tallN + 4.0 * col;
  float h = (pw.y - WB) / max(top - WB, 0.2);
  hn = clamp(h, 0.0, 1.0);
  if (h < 0.0 || h > 1.02 || col < 0.03) return 0.0;
  vec3 q = vec3(pp.x, pw.y, pp.y);
  float lodS = clamp(log2(max(fp, 0.01) / 0.125), 0.0, 6.0);
  vec4 S = textureLod(uShapeTex, q / (SPERIOD * 1.25) + vec3(0.2, uTime * 0.0012, 0.0), lodS);
  float body = mix(0.50 * S.g + 0.32 * S.b + 0.18 * S.a, S.r, 0.3);
  float prof = smoothstep(0.0, 0.06, h) * (1.0 - smoothstep(0.40, 1.0, h));   // round bulge, domed top
  float thr = mix(0.78, 0.26, smoothstep(0.05, 1.0, col));
  float d = smoothstep(thr, thr + 0.2, body * (0.55 + 0.45 * prof) * prof * 1.6);
  if (detail > 0.5 && d > 0.002 && d < 0.96) {
    float lodD = clamp(log2(max(fp, 0.01) / 0.15), 0.0, 4.0);
    vec3 D = textureLod(uDetailTex, q / DPERIOD + vec3(0.6, uTime * 0.012, 0.1), lodD).rgb;
    float e = (1.0 - (0.68 * D.r + 0.27 * D.g + 0.05 * D.b)) * 0.34 * (1.0 - smoothstep(0.05, 0.30, fp));
    d = clamp((d - e) / (1.0 - e), 0.0, 1.0);
  }
  float near = smoothstep(12.0, 3.0, abs(pw.y - uCamAlt));
  d *= 1.0 - near * (1.0 - smoothstep(4.0, 15.0, length(pw.xz)));
  return clamp(d, 0.0, 1.0);
}

float density(vec3 p, float fp, float detail, out float hn) {
  return uWater > 0.5 ? waterDensity(p, fp, detail, hn) : upperDensity(p, fp, detail, hn);
}

vec3 basisRay(float yaw, float pitch, vec2 uv, float th, out vec3 fw, out vec3 rt, out vec3 up) {
  fw = vec3(cos(pitch) * cos(yaw), sin(pitch), cos(pitch) * sin(yaw));
  rt = normalize(cross(fw, vec3(0.0, 1.0, 0.0)));
  up = cross(rt, fw);
  return normalize(fw + uv.x * th * rt + uv.y * th * up);
}

void main() {
  float aspect = uCRes.x / uCRes.y;
  vec2 uv = vUv * 2.0 - 1.0;
  uv.x *= aspect;
  float th = tan(uFov * 0.5);
  vec3 fw, rt, up;
  vec3 rd = basisRay(uYaw, uPitch, uv, th, fw, rt, up);
  vec3 ro = vec3(0.0, uCamAlt, 0.0);
  float pix = 2.0 * th / uCRes.y;
  bool water = uWater > 0.5;

  float jit = fract(texelFetch(uBlue, ivec2(gl_FragCoord.xy) & 63, 0).r + 0.61803398 * uFrame);
  float jit2 = fract(jit * 7.31 + 0.37);

  vec3 acc = vec3(0.0);
  float T = 1.0;
  float tSum = 0.0;
  float tFirst = 1e4;
  float tStart = 0.0;
  float fade = 1.0;

  float y0 = water ? WB : CB;
  float y1 = water ? WT : CTOP;
  float ry = abs(rd.y) < 1e-4 ? 1e-4 : rd.y;
  float tA = (y0 - ro.y) / ry;
  float tB = (y1 - ro.y) / ry;
  float t0 = max(min(tA, tB), 0.0);
  float t1 = max(tA, tB);
  float lenMax = water ? 75.0 : 120.0;
  if (t1 > t0 && t0 < 230.0) {
    t1 = min(t1, t0 + lenMax);
    tStart = t0;
    fade = smoothstep(210.0, 80.0, t0);   // far deck dissolves into the haze long before the march gives up
    float day = dayFactor();
    vec3 sc = sunColor();
    int nSteps = int(uSteps);
    if (uCamAlt > 30.0) nSteps = min(nSteps, 26); // from high above the tops are seen at a distance: fewer steps hold up
    int nLight = int(uLightSteps);
    // Two-rate march: big strides through clear air (stride grows with distance), fine strides
    // (~0.4 km up close) for as long as we are inside or just past cloud, so surfaces and
    // lumps are resolved where it matters and the budget isn't spent on empty sky.
    float t = t0 + jit * (0.5 + 0.17 * t0);
    int fineLeft = 0;
    for (int i = 0; i < 44; i++) {
      if (i >= nSteps || t > t1) break;
      // coarse stride grows with distance but is capped by a vertical resolution of ~0.8 km, so a slanted ray
      // cannot step clean over a 2-5 km cumulus layer (the ceiling seen from below, the tops seen from above)
      float coarse = min(0.5 + 0.17 * t, 0.5 + 0.8 / max(abs(rd.y), 0.05));
      float dtt = fineLeft > 0 ? 0.35 + 0.014 * t : coarse;
      vec3 p = ro + rd * t;
      float fp = t * pix;
      float hn;
      float d = density(p, fp, 1.0, hn);
      if (d < 0.012) {
        if (fineLeft > 0) fineLeft--;
        t += dtt;
        continue;
      }
      fineLeft = t > 25.0 ? 2 : 4; // far surfaces need fewer fine strides
      dtt = 0.35 + 0.014 * t;

      vec3 col;
      if (!water) {
        // --- sunlight: march toward the Sun, Beer-Lambert with a multiple-scatter floor
        float reach = sunReach(p.y);
        float sunTerm = day * reach;
        float litD = 0.0;
        if (sunTerm > 0.02) {
          float od = 0.0;
          float prev = 0.0;
          int nl = t > 28.0 ? min(nLight, 3) : nLight; // distant cloud: coarser light march
          for (int k = 0; k < 5; k++) {
            if (k >= nl) break;
            float lk = LK[k] * (0.85 + 0.3 * jit2);
            float hh;
            od += upperDensity(p + uSunDir * lk, 0.7 + 0.25 * lk, 0.0, hh) * (lk - prev);
            prev = lk;
          }
          od *= SIG;
          // multiple scattering as a sum of octaves (Wrenninge): each has less extinction and a flatter phase,
          // so deep cloud keeps a soft glow instead of going black, and thin cloud keeps its silver lining
          float cos0 = dot(rd, uSunDir);
          float aN = 1.0, bN = 1.0, cN = 1.0;
          for (int n = 0; n < 3; n++) { if (n == 2 && t > 28.0) break; litD += aN * exp(-od * bN) * cloudPhaseK(cos0, cN); aN *= 0.5; bN *= 0.42; cN *= 0.5; }
        }
        float cosT = dot(rd, uSunDir);
        // ambient: sky-coloured light from above, warm bounce from the deck below,
        // occluded in crevices and under overhangs (one tap straight up) and near the base
        float hh2;
        float dUp = t > 45.0 ? hn * 0.8 : upperDensity(p + vec3(0.0, 1.8, 0.0), 0.8, 0.0, hh2);
        float skyVis = exp(-dUp * SIG * 1.1);
        float ao = mix(0.28, 1.0, smoothstep(0.0, 0.5, hn)) * skyVis;
        vec3 ambTop = mix(vec3(0.022, 0.028, 0.05), vec3(0.135, 0.115, 0.17), day * sunReach(p.y + 4.0));
        vec3 ambBot = mix(vec3(0.02, 0.02, 0.03), vec3(0.25, 0.145, 0.075), day * 0.8);
        vec3 amb = mix(ambBot, ambTop, smoothstep(0.0, 0.85, hn)) * ao;
        // powder: thin edges scatter less, except looking toward the Sun (silver lining)
        float powder = 1.0 - exp(-d * 3.2);
        float fwd = smoothstep(0.5, 0.95, cosT);
        float pwd = mix(1.0, mix(0.55, 1.0, powder), 1.0 - fwd);
        vec3 sun = sc * sunTerm * (litD * pwd) * 1.2;
        col = vec3(0.97, 0.93, 0.88) * (amb + sun);
        col += lightning(p.xz, p.y) * 0.35;
      } else {
        // --- the deep: lit from below by the hot atmosphere, by lightning from inside,
        // and by almost nothing else
        // light comes up from the hot deep, so a lump is bright where little cloud lies
        // below it (undersides, rims, gaps) and dark where it sits on top of a thick column;
        // a tap upward does the same for the dim cool light from above
        float ao = mix(0.5, 1.0, smoothstep(0.0, 0.4, hn));
        float odDown = 0.0;
        float odUp = 0.0;
        float hq;
        odDown += waterDensity(p - vec3(0.0, 0.9, 0.0), 0.8, 0.0, hq) * 0.9;
        odDown += waterDensity(p - vec3(0.0, 2.2, 0.0), 0.8, 0.0, hq) * 1.3;
        odDown += waterDensity(p - vec3(0.0, 4.5, 0.0), 0.9, 0.0, hq) * 2.3;
        odUp += waterDensity(p + vec3(0.0, 1.6, 0.0), 0.8, 0.0, hq) * 1.6;
        float visDown = 0.08 + 0.92 * exp(-odDown * SIG * 0.55);
        float visUp = 0.25 + 0.75 * exp(-odUp * SIG * 0.8);
        vec3 glow = vec3(0.30, 0.12, 0.04) * (0.25 + 0.75 * pow(1.0 - smoothstep(0.0, 0.85, hn), 1.3)) * visDown;
        vec3 amb = vec3(0.07, 0.07, 0.10) * (0.35 + 0.65 * smoothstep(0.1, 1.0, hn)) * visUp;
        col = vec3(0.8, 0.7, 0.62) * (glow + amb) * ao;
        // flash: light spreads through the cloud, fading with distance and with the
        // cloud in between (one tap at the midpoint)
        vec3 fpos = vec3(uFlashPos.x, -48.0, uFlashPos.y);
        float dist3 = length(p - fpos);
        float hm;
        float dm = waterDensity(mix(p, fpos, 0.5), 1.2, 0.0, hm);
        float fl = uFlash * (exp(-dist3 / 14.0) + 0.2 * exp(-dist3 / 50.0)) * exp(-dm * dist3 * 0.06);
        fl = 1.0 - exp(-fl * 3.0); // soft-saturate: a strike lights a pocket of cloud, never the whole view
        col += vec3(0.5, 0.6, 1.0) * fl * (0.3 + 0.8 * d);
      }

      float a = 1.0 - exp(-d * SIG * dtt);
      float Tn = T * (1.0 - a);
      acc += T * a * col;
      tSum += T * a * t;
      T = Tn;
      t += dtt;
      if (T < (t > 25.0 ? 0.06 : 0.02)) break;
    }
  }
  float alpha = 1.0 - T;
  if (alpha > 0.06) tFirst = tSum / alpha; // alpha-weighted mean depth: smooth, so it can guide the upsample

  // aerial perspective: distance in-scatters the haze colour and strips saturation and
  // contrast, so near cloud is crisp and warm/white and far cloud is soft
  float tRef = tFirst < 1e3 ? tFirst : tStart;
  float fogDist = water ? 70.0 : 70.0 + 2.2 * max(0.0, uCamAlt - 24.0); // from high above, clear air between you and the tops
  float fog = (1.0 - exp(-tRef / fogDist)) * 0.9;
  if (!water) fog = max(fog, smoothstep(60.0, 190.0, tRef)); // far field: full aerial perspective
  vec3 haze = hazeColor(mix(uCamAlt, water ? -45.0 : 8.0, 0.5)) * (water ? 0.6 : 1.15);
  float lum = dot(acc, vec3(0.299, 0.587, 0.114));
  acc = mix(acc, vec3(lum), 0.45 * fog);
  acc = mix(acc, haze * alpha, fog);
  acc *= fade;
  alpha *= fade;
  vec4 cur = vec4(acc, alpha);

  // ---- temporal reprojection --------------------------------------------------
  vec3 dirPrev = rd;
  float expectD = 1e4;
  if (tFirst < 1e3) {
    vec3 P = ro + rd * tFirst;
    P.x += (water ? WWIND : CWIND) * (uTime - uPTime); // the cloud was a little upwind earlier
    dirPrev = P - vec3(0.0, uPAlt, 0.0);
    expectD = length(dirPrev);
  }
  vec3 pfw, prt, pup;
  basisRay(uPYaw, uPPitch, vec2(0.0), th, pfw, prt, pup);
  float z = dot(dirPrev, pfw);
  float wHist = 0.0;
  vec4 histC = vec4(0.0);
  if (uReset < 0.5 && z > 1e-3) {
    vec2 q = vec2(dot(dirPrev, prt), dot(dirPrev, pup)) / (z * th);
    vec2 uvP = vec2(q.x / aspect, q.y) * 0.5 + 0.5;
    uvP = clamp(uvP, 0.003, 0.997);
    {
      histC = texture(uHistC, uvP);
      float hd = texture(uHistD, uvP).r;
      bool ok = tFirst < 1e3 ? (hd < 1e3 && abs(hd - expectD) < 0.35 * expectD + 1.0) : hd >= 1e3;
      if (cur.a < 0.2 || histC.a < 0.2) ok = true; // thin haze: depth is meaningless, just accumulate
      // neighbourhood clamp: history may not stray from this frame's sample by more than the
      // local spread of last frame's own neighbours (plus a floor for jitter noise), so a cloud
      // that moved or changed colour sheds its ghost within a frame or two instead of smearing
      vec2 px = 1.0 / vec2(textureSize(uHistC, 0));
      vec4 n0 = texture(uHistC, uvP + vec2(px.x, 0.0)), n1 = texture(uHistC, uvP - vec2(px.x, 0.0));
      vec4 n2 = texture(uHistC, uvP + vec2(0.0, px.y)), n3 = texture(uHistC, uvP - vec2(0.0, px.y));
      vec4 mx = max(max(n0, n1), max(n2, n3)), mn = min(min(n0, n1), min(n2, n3));
      vec4 tol = 0.16 + (mx - mn) * 1.0;
      histC = clamp(histC, cur - tol, cur + tol);
      {
        wHist = ok ? 0.92 : 0.4;
      }
    }
  }
  gColor = mix(cur, histC, wHist);
  gDepth = vec4(tFirst, 0.0, 0.0, 1.0);
}
`

// Cloud shadows on the banded deck, baked into a small top-down map (192x192, +-48 km around
// the camera) a few times a second instead of marching the cloud field for every deck pixel.
export const shadowFragment = /* glsl */ `
${commonGlsl}
in vec2 vUv;
layout(location = 0) out vec4 gShadow;
void main() {
  vec2 xz = (vUv * 2.0 - 1.0) * 48.0;
  gShadow = vec4(deckShadow(vec3(xz.x, 2.0, xz.y)), 0.0, 0.0, 1.0);
}
`
