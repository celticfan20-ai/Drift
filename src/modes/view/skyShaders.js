// Shaders for the Mars sky (SkyViewer): bgFrag draws the baked single-scattering table (marsSky.js), the Milky Way, the
// Sun and moons crossing it. Stars, planets and moons go on top as point sprites, then the 3D ground (mars/MarsGround.js).
// skyCommon is shared with the ground shaders so haze on a far hill is exactly the sky's colour.

const MARS_SUN = /* glsl */ `  sky += vec3(0.92, 0.97, 1.0) * (3.2 * exp(-max(ang - r, 0.0) * 170.0) + 0.5 * exp(-max(ang - r, 0.0) * 30.0)) * on;
  sky = mix(sky, vec3(24.0), disc);`
export const bgVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`

export const skyCommon = /* glsl */ `
precision highp float;
uniform vec2 uRes; uniform float uYaw, uPitch, uFov, uReveal, uTime;
uniform vec3 uSun;          // unit vector toward the Sun (x east, y up, z north)
uniform float uSunAlt;      // degrees
uniform sampler2D uSkyLUT;  // baked sky: x = sqrt(azimuth offset from the Sun / pi), y = sqrt(elevation / 90)
uniform vec2 uLutSize;
const float PI = 3.14159265;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
vec3 viewDir(){
  vec2 uv = gl_FragCoord.xy / uRes * 2.0 - 1.0; uv.x *= uRes.x / uRes.y;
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
  vec3 t = c / (1.0 + 0.75 * L);
  float M = max(c.r, max(c.g, c.b));
  float k = 0.6 * smoothstep(0.0, 1.0, clamp((M - 1.2) / 9.0, 0.0, 1.0));
  float mx = max(t.r, max(t.g, t.b));
  t += (vec3(mx) - t) * k;
  t = mix(vec3(dot(t, vec3(0.3, 0.59, 0.11))), t, 0.95);   // a little dust-haze desaturation: a clean blue never survives the real atmosphere's scattered light
  mx = max(t.r, max(t.g, t.b));
  if (mx > 1.0) t /= mx;
  return pow(t, vec3(1.0 / 2.2));
}
vec3 finish(vec3 c){
  c = tonemap(c);
  c *= mix(0.82, 1.0, smoothstep(1.7, 0.4, length(gl_FragCoord.xy / uRes * 2.0 - 1.0)));
  c += (hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * (1.5 / 255.0);   // just enough dither to hide banding
  return c * uReveal;
}
`

/** decl / body: extra code another world puts between the sky and the Sun's glare (discs, plumes); its Sun has its own glare. */
export const makeBgFrag = (decl = '', body = '', sun = MARS_SUN) => /* glsl */ `${skyCommon}
${decl}
uniform float uSunSize;     // angular diameter, radians
uniform float uVeil;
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
  I += grain * disc * 0.09 * (0.4 + lon);
  // colour: warm old stars toward the centre, bluer young stars in the arms
  vec3 warm = vec3(1.0, 0.82, 0.58), cool = vec3(0.7, 0.8, 1.0);
  vec3 c = mix(cool, warm, clamp(exp(-pow(ld / 40.0, 2.0)) * 0.9 + bulge * 0.4, 0.0, 1.0));
  return c * I;
}

void main(){
  vec3 rd = viewDir();
  float ang = acos(clamp(dot(rd, uSun), -1.0, 1.0));
  vec3 sky = skyAtDir(rd);
  // haze is never quite even: broad banks of it drift by, thickest low down
  if (uVeil > 0.0 && rd.y > -0.05) {
    vec2 vp = rd.xz / (max(rd.y, 0.0) + 0.22); vp.x -= uTime * 0.035;
    float vb = vnoise(vp * 1.1 + 5.0) * 0.55 + vnoise(vec2(vp.x * 2.6 - uTime * 0.03, vp.y * 3.4)) * 0.30 + vnoise(vec2(vp.x * 5.5 - uTime * 0.07, vp.y * 7.0)) * 0.15;
    sky *= 1.0 + uVeil * 2.0 * (vb - 0.5) * smoothstep(1.0, 0.1, rd.y);
  }
  // the Milky Way, fading toward the horizon (haze) and with the brightening sky
  if (uMW > 0.004 && rd.y > -0.02) sky += milkyWay(rd) * 0.13 * uMW * smoothstep(-0.02, 0.22, rd.y);
  // the Sun: a true-size disc (tinted by its path) and a tight glare; the broad glow is in the baked sky
  float on = step(-2.0, uSunAlt);
  float r = uSunSize * 0.5;
  float disc = smoothstep(r * 1.15, r * 0.85, ang) * on;
  // a moon crossing the Sun is a dark disc in front of it
  for (int i = 0; i < 2; i++) {
    float rm = uOcc[i].w;
    if (rm > 0.0) disc *= 1.0 - smoothstep(rm * 1.08, rm * 0.92, acos(clamp(dot(rd, uOcc[i].xyz), -1.0, 1.0)));
  }
${sun}
${body}
  gl_FragColor = vec4(finish(sky), 1.0);
}
`
export const bgFrag = makeBgFrag()
