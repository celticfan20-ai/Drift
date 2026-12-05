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
uniform sampler2D uHistC;
uniform sampler2D uHistD;

const float WB = -60.0;   // water volume
const float WT = -29.0;
const float WWIND = 0.03;
const float SIG = 2.1;    // extinction per km at density 1
const float LK[5] = float[5](0.5, 1.1, 2.1, 3.6, 6.0);

// ---- water clouds: dark towering columns that rise from the deep ------------
float waterDensity(vec3 pw, float oct, float detOct, out float hn) {
  vec2 pp = pw.xz + vec2(uTime * WWIND, 0.0);
  float big = fbm(vec3(pp * 0.018, 5.0), min(oct, 3.0));
  float mid = fbm(vec3(pp * 0.045, 17.0), min(oct, 3.0));
  float col = smoothstep(0.42, 0.7, big * (0.6 + 0.8 * mid));              // where columns stand
  float tallN = fbm(vec3(pp * 0.03, 29.0), min(oct, 2.0));
  // most tops sit a few km BELOW the camera (-35 km); only the odd tower reaches up past it
  float top = WB + 8.0 + 12.0 * smoothstep(0.4, 0.8, tallN) * col + 4.0 * col + 9.0 * smoothstep(0.8, 0.92, tallN) * col;
  float h = (pw.y - WB) / max(top - WB, 0.2);
  hn = h;
  if (h < 0.0 || h > 1.05) return 0.0;
  float det = ridge(fbm(vec3(pp.x, pw.y, pp.y) * 0.3 + vec3(0.0, uTime * 0.012, 0.0), detOct));
  float d = (col * 1.15 - h * h * 0.3 - h * 0.3) * 1.8 + (det - 0.5) * (1.2 + 0.8 * h);
  d *= smoothstep(0.0, 0.05, h + 0.02) * (1.0 - smoothstep(0.92, 1.05, h));
  float near = smoothstep(12.0, 3.0, abs(pw.y - uCamAlt));
  d *= 1.0 - near * (1.0 - smoothstep(3.0, 7.0, length(pw.xz)));
  return clamp(d, 0.0, 1.0);
}

float density(vec3 p, float oct, float detOct, out float hn) {
  return uWater > 0.5 ? waterDensity(p, oct, detOct, hn) : upperDensity(p, oct, detOct, hn);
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

  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + 0.61803398 * uFrame);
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
    fade = smoothstep(230.0, 130.0, t0);
    float day = dayFactor();
    vec3 sc = sunColor();
    int nSteps = int(uSteps);
    int nLight = int(uLightSteps);
    // Two-rate march: big strides through clear air (stride grows with distance), fine strides
    // (~0.4 km up close) for as long as we are inside or just past cloud, so surfaces and
    // lumps are resolved where it matters and the budget isn't spent on empty sky.
    float t = t0 + jit * (0.5 + 0.17 * t0);
    int fineLeft = 0;
    for (int i = 0; i < 44; i++) {
      if (i >= nSteps || t > t1) break;
      float dtt = fineLeft > 0 ? 0.35 + 0.014 * t : 0.5 + 0.17 * t;
      vec3 p = ro + rd * t;
      float fp = t * pix;
      float oct = clamp(octFor(0.04, fp), 0.8, 3.0);
      float detOct = clamp(octFor(0.42, fp), 0.8, 4.2);
      float hn;
      float d = density(p, oct, detOct, hn);
      if (d < 0.012) {
        if (fineLeft > 0) fineLeft--;
        t += dtt;
        continue;
      }
      fineLeft = 4;
      dtt = 0.35 + 0.014 * t;

      vec3 col;
      if (!water) {
        // --- sunlight: march toward the Sun, Beer-Lambert with a multiple-scatter floor
        float reach = sunReach(p.y);
        float sunTerm = day * reach;
        float litD = 0.0;
        float litM = 0.0;
        if (sunTerm > 0.02) {
          float od = 0.0;
          float prev = 0.0;
          for (int k = 0; k < 5; k++) {
            if (k >= nLight) break;
            float lk = LK[k] * (0.85 + 0.3 * jit2);
            float hh;
            od += upperDensity(p + uSunDir * lk, 1.0, 1.0, hh) * (lk - prev);
            prev = lk;
          }
          od *= SIG;
          litD = exp(-od);               // direct light: Beer-Lambert
          litM = 0.26 * exp(-od * 0.25);   // multiple scattering: dimmer, travels deeper, no phase peak
        }
        float cosT = dot(rd, uSunDir);
        float phase = cloudPhase(cosT);
        // ambient: sky-coloured light from above, warm bounce from the deck below,
        // occluded in crevices and under overhangs (one tap straight up) and near the base
        float hh2;
        float dUp = upperDensity(p + vec3(0.0, 1.8, 0.0), 0.9, 0.9, hh2);
        float skyVis = exp(-dUp * SIG * 1.1);
        float ao = mix(0.28, 1.0, smoothstep(0.0, 0.5, hn)) * skyVis;
        vec3 ambTop = mix(vec3(0.022, 0.028, 0.05), vec3(0.10, 0.13, 0.22), day * sunReach(p.y + 4.0));
        vec3 ambBot = mix(vec3(0.02, 0.02, 0.03), vec3(0.20, 0.125, 0.08), day * 0.8);
        vec3 amb = mix(ambBot, ambTop, smoothstep(0.0, 0.85, hn)) * ao;
        // powder: thin edges scatter less, except looking toward the Sun (silver lining)
        float powder = 1.0 - exp(-d * 3.2);
        float fwd = smoothstep(0.5, 0.95, cosT);
        float pwd = mix(1.0, mix(0.55, 1.0, powder), 1.0 - fwd);
        vec3 sun = sc * sunTerm * (litD * phase * pwd + litM) * 1.05;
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
        odDown += waterDensity(p - vec3(0.0, 0.9, 0.0), 1.0, 1.0, hq) * 0.9;
        odDown += waterDensity(p - vec3(0.0, 2.2, 0.0), 1.0, 1.0, hq) * 1.3;
        odDown += waterDensity(p - vec3(0.0, 4.5, 0.0), 1.0, 1.0, hq) * 2.3;
        odUp += waterDensity(p + vec3(0.0, 1.6, 0.0), 1.0, 1.0, hq) * 1.6;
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
        float dm = waterDensity(mix(p, fpos, 0.5), 1.0, 1.0, hm);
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
      if (T < 0.02) break;
    }
  }
  float alpha = 1.0 - T;
  if (alpha > 0.06) tFirst = tSum / alpha; // alpha-weighted mean depth: smooth, so it can guide the upsample

  // aerial perspective: distance in-scatters the haze colour and strips saturation and
  // contrast, so near cloud is crisp and warm/white and far cloud is soft
  float tRef = tFirst < 1e3 ? tFirst : tStart;
  float fogDist = water ? 70.0 : 62.0;
  float fog = (1.0 - exp(-tRef / fogDist)) * 0.9;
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
