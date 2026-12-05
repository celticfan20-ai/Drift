// Shaders for the Mars sky (SkyViewer). Two full-screen passes with the same camera:
//   bgFrag  the sky: the baked single-scattering table (marsSky.js), the Milky Way, the Sun, moons crossing it
//   (stars, planets and moons are drawn on top by SkyViewer as point sprites)
//   fgFrag  the foreground, drawn after them with alpha: ground, layered ridgelines, slow low dust
// Both end in the same finish() so haze on a far ridge is exactly the sky's colour.

export const bgVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`

const common = /* glsl */ `
precision highp float;
uniform vec2 uRes; uniform float uYaw, uPitch, uFov, uReveal, uTime;
uniform vec3 uSun;          // unit vector toward the Sun (x east, y up, z north)
uniform float uSunAlt;      // degrees
uniform sampler2D uSkyLUT;  // baked sky: x = sqrt(azimuth offset from the Sun / pi), y = sqrt(elevation / 90)
uniform vec2 uLutSize;
varying vec2 vUv;
const float PI = 3.14159265;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
vec3 viewDir(){
  vec2 uv = vUv * 2.0 - 1.0; uv.x *= uRes.x / uRes.y;
  float th = tan(uFov * 0.5);
  vec3 fw = vec3(cos(uPitch) * sin(uYaw), sin(uPitch), cos(uPitch) * cos(uYaw));
  vec3 rt = normalize(vec3(cos(uYaw), 0.0, -sin(uYaw)));
  vec3 up = normalize(cross(fw, rt));
  return normalize(fw + uv.x * th * rt + uv.y * th * up);
}
// the baked sky (display-linear, already exposed) at a direction; below the horizon it holds the horizon value
vec3 skyAtDir(vec3 rd){
  float el = degrees(asin(clamp(rd.y, 0.0, 1.0)));
  float dphi = abs(mod(atan(rd.x, rd.z) - atan(uSun.x, uSun.z) + PI, 2.0 * PI) - PI);
  vec2 q = vec2(sqrt(dphi / PI), sqrt(el / 90.0));
  return texture2D(uSkyLUT, (q * (uLutSize - 1.0) + 0.5) / uLutSize).rgb;
}
// luminance Reinhard, glare toward white (keyed on the brightest channel, so a blue glow whitens too), hue-preserving gamut compression (same as marsSky.js toDisplay)
vec3 tonemap(vec3 c){
  float L = dot(c, vec3(0.3, 0.59, 0.11));
  vec3 t = c / (1.0 + 0.35 * L);
  float M = max(c.r, max(c.g, c.b));
  float k = 0.8 * smoothstep(0.0, 1.0, clamp((M - 0.6) / 4.4, 0.0, 1.0));
  float mx = max(t.r, max(t.g, t.b));
  t += (vec3(mx) - t) * k;
  t = mix(vec3(dot(t, vec3(0.3, 0.59, 0.11))), t, 0.8);   // a little dust-haze desaturation: a clean blue never survives the real atmosphere's scattered light
  mx = max(t.r, max(t.g, t.b));
  if (mx > 1.0) t /= mx;
  return pow(t, vec3(1.0 / 2.2));
}
vec3 finish(vec3 c){
  c = tonemap(c);
  c *= mix(0.82, 1.0, smoothstep(1.7, 0.4, length(vUv * 2.0 - 1.0)));
  c += (hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * 0.012;
  return c * uReveal;
}
`

export const bgFrag = /* glsl */ `${common}
uniform float uSunSize;     // angular diameter, radians
uniform vec3 uSunColor;     // tint of the Sun's disc from its path through the dust
uniform mat3 uGal;          // horizon frame -> galactic frame (x to the centre, z to the pole)
uniform float uMW;          // Milky Way visibility 0..1 (from the sky's darkness)
uniform vec4 uOcc[2];       // moons that may cross the Sun: xyz direction, w angular radius (rad)

float h31(vec3 p){ p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h31(i), h31(i+vec3(1,0,0)), f.x), mix(h31(i+vec3(0,1,0)), h31(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i+vec3(0,0,1)), h31(i+vec3(1,0,1)), f.x), mix(h31(i+vec3(0,1,1)), h31(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm3(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }

// The Milky Way, built in galactic coordinates: a thin disc brightest toward the centre in
// Sagittarius (l = 0), a bulge, patchy structure (fbm), and the Great Rift, the dark dust lane
// that splits the band from Cygnus (l ~ 80) down to the centre. Returns linear colour.
vec3 milkyWay(vec3 rd){
  vec3 g = uGal * rd;
  float bd = degrees(asin(clamp(g.z, -1.0, 1.0)));
  if (abs(bd) > 34.0) return vec3(0.0);
  float ld = degrees(atan(g.y, g.x));                       // -180..180, 0 at the galactic centre
  float aldeg = abs(ld);
  float warp = (fbm3(g * 2.6) - 0.5) * 9.0;                 // the band is not a clean stripe
  float b = bd + warp * 0.55;
  float w = mix(8.5, 5.2, smoothstep(0.0, 100.0, aldeg));
  float disc = exp(-pow(b / w, 2.0));
  float lon = 0.30 + 0.70 * exp(-pow(ld / 58.0, 2.0)) + 0.14 * exp(-pow((ld - 78.0) / 20.0, 2.0)); // Sagittarius, Cygnus
  float bulge = 1.35 * exp(-pow(ld / 26.0, 2.0) - pow(bd / 10.5, 2.0));
  float clump = 0.45 + 0.9 * fbm3(g * 7.0 + 3.0);
  float cloud = 1.0 - 0.55 * smoothstep(0.52, 0.78, fbm3(g * 11.0 + 9.0)) * disc;
  float I = (disc * lon * clump + bulge * (0.7 + 0.5 * fbm3(g * 5.0))) * cloud;
  // the Great Rift: lane a little north of the plane, rising toward the centre (the Dark Horse, Pipe Nebula)
  float laneB = 0.8 + 4.2 * exp(-pow(ld / 16.0, 2.0));
  float mask = smoothstep(-34.0, -8.0, ld) * (1.0 - smoothstep(75.0, 105.0, ld));
  float lane = exp(-pow((bd + warp * 0.3 - laneB) / (2.2 + 1.6 * exp(-pow(ld / 18.0, 2.0))), 2.0));
  lane *= mask * (0.45 + 0.75 * fbm3(g * 8.0 + 21.0));
  I *= 1.0 - clamp(lane, 0.0, 1.0) * 0.82;
  // unresolved stars: fine grain that follows the band
  float grain = pow(h31(floor(g * 330.0)), 14.0) * 5.0;
  I += grain * disc * 0.25 * (0.4 + lon);
  // colour: warm old stars toward the centre, bluer young stars in the arms
  vec3 warm = vec3(1.0, 0.82, 0.58), cool = vec3(0.7, 0.8, 1.0);
  vec3 c = mix(cool, warm, clamp(exp(-pow(ld / 40.0, 2.0)) * 0.9 + bulge * 0.4, 0.0, 1.0));
  return c * I;
}

void main(){
  vec3 rd = viewDir();
  float ang = acos(clamp(dot(rd, uSun), -1.0, 1.0));
  vec3 sky = skyAtDir(rd);
  // the Milky Way, fading toward the horizon (haze) and with the brightening sky
  if (uMW > 0.004 && rd.y > -0.02) sky += milkyWay(rd) * 0.085 * uMW * smoothstep(-0.02, 0.22, rd.y);
  // the Sun: a true-size disc (tinted by its path) and a tight glare; the broad glow is in the baked sky
  float on = step(-2.0, uSunAlt);
  float r = uSunSize * 0.5;
  float disc = smoothstep(r * 1.15, r * 0.85, ang) * on;
  // a moon crossing the Sun is a dark disc in front of it
  for (int i = 0; i < 2; i++) {
    float rm = uOcc[i].w;
    if (rm > 0.0) disc *= 1.0 - smoothstep(rm * 1.08, rm * 0.92, acos(clamp(dot(rd, uOcc[i].xyz), -1.0, 1.0)));
  }
  sky += uSunColor * 1.4 * exp(-max(ang - r, 0.0) * 70.0) * on;
  sky = mix(sky, uSunColor * 4.5, disc);
  gl_FragColor = vec4(finish(sky), 1.0);
}
`

export const fgFrag = /* glsl */ `${common}
uniform vec3 uGroundDirect;   // light on flat ground from the Sun (display units): E * T * sin(alt) * exposure
uniform vec3 uGroundAmbient;  // irradiance from the sky
uniform float uBeta;          // dust extinction per km at the ground (tau0 / H)
uniform float uSeed;
uniform vec2 uRim;            // far crater rim: base elevation, amplitude (deg)
uniform vec4 uFeat[3];        // features: azimuth, half-width (deg), height (deg), kind (0 bell, 1 mesa, 2 terraced mound)
uniform vec3 uFeatLayer;      // which ridge layer each feature belongs to (0 near .. 3 far)
uniform float uDust;          // 0..1 slow dust near the horizon

float circNoise(float a, float f, float s){ return vnoise(vec2(cos(a), sin(a)) * f + s); }
float fbmC(float a, float f, float s){ return circNoise(a, f, s) * 0.55 + circNoise(a, f * 2.1, s + 7.1) * 0.3 + circNoise(a, f * 4.3, s + 3.7) * 0.15; }

float featureShape(vec4 f, float azDeg){
  float d = abs(mod(azDeg - f.x + 180.0, 360.0) - 180.0);
  float t = d / f.y;
  if (f.w < 0.5) return f.z * exp(-t * t);
  if (f.w < 1.5) return f.z * smoothstep(1.0, 0.72, t) * (1.0 + 0.04 * vnoise(vec2(azDeg * 0.6, 3.0)));
  float s = pow(smoothstep(1.0, 0.0, t), 0.85);
  float st = s * 8.0;
  float terr = (floor(st) + smoothstep(0.35, 0.65, fract(st))) / 8.0;   // Mount Sharp's strata
  return f.z * mix(s, terr, 0.6);
}

// elevation (deg) of ridge layer i at azimuth az (radians). Near hummocks .. the far crater rim.
float prof(int i, float az){
  float azDeg = degrees(az);
  float base, amp, f;
  if (i == 0) { base = 0.12; amp = 0.20; f = 9.0; }
  else if (i == 1) { base = 0.32; amp = 0.34; f = 5.0; }
  else if (i == 2) { base = 0.55; amp = 0.5; f = 3.5; }
  else { base = uRim.x; amp = uRim.y; f = 2.6; }
  float n = fbmC(az, f, uSeed + float(i) * 17.3);
  if (i == 3) n = mix(n, 1.0 - abs(2.0 * n - 1.0), 0.6);                  // ridged: crater-rim crags
  float e = (base + amp * n) * 1.7;                                          // heights are exaggerated: true ones are only a few pixels tall on a phone
  for (int k = 0; k < 3; k++) if (int(uFeatLayer[k] + 0.5) == i) e += featureShape(uFeat[k], azDeg);
  return e;
}

void main(){
  vec3 rd = viewDir();
  float el = degrees(asin(clamp(rd.y, -1.0, 1.0)));
  float az = atan(rd.x, rd.z);
  float sunAz = atan(uSun.x, uSun.z);
  float aa = max(fwidth(el) * 1.1, 0.0005);
  float sinA = max(uSun.y, 0.0);
  vec3 eFace = uGroundDirect / max(sinA, 0.08);
  vec3 fogCol = skyAtDir(normalize(vec3(rd.x, 0.0, rd.z) + vec3(0.0, max(rd.y, 0.006), 0.0)));   // haze takes the sky's own colour at this elevation, so far ridges melt into it with no hard edge
  vec3 starlit = vec3(0.0008, 0.0007, 0.0006);

  vec3 P = vec3(0.0); float A = 0.0;
  if (el < 18.0) {
    // ridge layers, far to near; each one's haze comes from the dust's own extinction over its distance
    for (int i = 3; i >= 0; i--) {
      float e = prof(i, az);
      float m = smoothstep(e + aa, e - aa, el);
      if (m > 0.0) {
        float dist = i == 0 ? 3.0 : (i == 1 ? 9.0 : (i == 2 ? 24.0 : 70.0));
        float fog = 1.0 - exp(-uBeta * dist);
        float slope = prof(i, az + 0.011) - prof(i, az - 0.011);
        float facing = clamp(-cos(sunAz - az) * 0.85 + 0.2, 0.0, 1.0);        // faces toward the observer are lit when the Sun is behind us
        float lit = facing * (0.75 + 0.25 * tanh(slope * 40.0) * sin(sunAz - az));
        vec3 albedo = i == 0 ? vec3(0.085, 0.043, 0.024) : (i == 1 ? vec3(0.09, 0.046, 0.026) : vec3(0.098, 0.05, 0.028));
        float tone = 0.85 + 0.3 * vnoise(vec2(az * 14.0 + float(i) * 5.0, max(el, 0.0) * 6.0));
        vec3 rock = albedo * tone / PI * (uGroundAmbient + eFace * lit) + starlit;
        vec3 col = mix(rock, fogCol, fog);
        P = P * (1.0 - m) + col * m;
        A = A * (1.0 - m) + m;
      }
    }
  }
  // the ground
  if (el < 0.0) {
    float t = 1.6 / max(-rd.y, 0.0002);                                       // metres along the ray to the ground plane
    vec2 gp = rd.xz * t;
    float fw = 0.0012 * t * t;                                                // pixel footprint on the ground, metres
    float n1 = mix(0.5, vnoise(gp * 1.3), 1.0 - smoothstep(0.25, 0.9, fw));
    float n2 = mix(0.5, vnoise(gp * 6.0), 1.0 - smoothstep(0.06, 0.2, fw));
    float n3 = mix(0.5, vnoise(gp * 28.0), 1.0 - smoothstep(0.012, 0.04, fw));
    float tex = 0.80 + 0.30 * n1 + 0.16 * n2 + 0.08 * n3;
    vec2 cell = floor(gp / 0.8); float h = hash(cell);
    if (h > 0.9 && fw < 0.5) {                                                // scattered small rocks
      vec2 c = (cell + 0.5 + (vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5) * 0.5) * 0.8;
      float rr = 0.07 + 0.16 * hash(cell + 1.7);
      tex *= mix(1.0, 0.55 + 0.7 * hash(cell + 9.0), smoothstep(rr, rr * 0.6, length(gp - c)) * (1.0 - smoothstep(0.1, 0.5, fw)));
    }
    float km = t * 0.001;
    vec3 g = vec3(0.085, 0.043, 0.024) * tex / PI * (uGroundAmbient + uGroundDirect) + starlit;
    vec3 col = mix(g, fogCol, 1.0 - exp(-uBeta * km));
    P = col; A = 1.0;
  }
  // slow dust hanging near the horizon: drifting patches, thickest at the ground
  float lowF = exp(-max(el, 0.0) / 2.6);
  float dn = vnoise(vec2(az * 3.1 + uTime * 0.018, el * 0.35 + uTime * 0.006)) * 0.6 + vnoise(vec2(az * 7.3 - uTime * 0.011, el * 0.9)) * 0.4;
  float da = clamp(lowF * (0.04 + 0.22 * dn) * uDust, 0.0, 0.5) * step(-3.0, el);
  P = P * (1.0 - da) + fogCol * da;
  A = A * (1.0 - da) + da;
  vec3 C = P / max(A, 1e-4);
  gl_FragColor = vec4(finish(C), A);
}
`
