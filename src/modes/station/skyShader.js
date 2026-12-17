// GLSL for the Station sky: Rayleigh sky for hydrogen-helium air above the ammonia clouds, the Sun's disc, the
// four Galilean moons as lit discs, and the real stars (a baked equirectangular star map, rotated by the planet).
// World axes here: x east, y up, z north. Radiance units: Sun irradiance at Jupiter = 1.

export const skyGlsl = /* glsl */ `
const float PI = 3.14159265;
uniform vec3 uSunDir;        // world
uniform float uSunRad;       // angular radius, radians
uniform vec4 uMoon[4];       // dir.xyz (world), angular radius
uniform vec4 uMoonC[4];      // rgb albedo colour, illuminated fraction
uniform float uSunEl;        // sun elevation, radians (geometric)
uniform float uCover;        // fraction of the Sun covered by a moon (eclipse)
const vec3 TAU = vec3(0.037, 0.072, 0.16);  // Rayleigh optical depth above the camera at 650/550/450 nm (H2/He, ~0.5 bar overhead)

float airMass(float s) { return 1.0 / (max(s, 0.0) + 0.0156); }

// Single-scattering sky radiance looking up through a slab of Rayleigh optical depth TAU
vec3 skyRadiance(vec3 rd) {
  float mu = max(rd.y, 0.0);
  float mv = airMass(mu);
  float ss = max(uSunDir.y, -0.05);
  float ms = airMass(max(ss, 0.0));
  vec3 e1 = exp(-TAU * mv), e2 = exp(-TAU * ms);
  float dm = ms - mv;
  vec3 slab = abs(dm) > 0.05 ? mv / dm * (e1 - e2) : TAU * mv * e1;
  float cg = dot(rd, uSunDir);
  float ph = 0.75 * (1.0 + cg * cg) / (4.0 * PI);
  vec3 L = vec3(1.0) * ph * slab * 2.2;
  // multiple scattering and light bounced up from the bright cloud deck: a soft, pale floor of colour
  float up = smoothstep(-0.02, 0.35, uSunDir.y);
  L += (1.0 - exp(-TAU * mv * 1.4)) * vec3(0.55, 0.60, 0.72) * 0.045 * up;
  L += vec3(0.8, 0.62, 0.5) * exp(-mu * 9.0) * 0.012 * up; // warm horizon haze from the chromophore layer
  // twilight: the upper atmosphere is still lit after the Sun sets
  float tw = smoothstep(-0.30, 0.02, uSunDir.y);
  vec3 twc = vec3(0.30, 0.34, 0.62) * 0.030 + vec3(0.95, 0.45, 0.30) * 0.020 * exp(-mu * 5.0) * max(dot(normalize(vec3(rd.x, 0.0, rd.z) + 1e-5), normalize(vec3(uSunDir.x, 0.0, uSunDir.z) + 1e-5)), 0.0);
  return L * tw * smoothstep(-0.30, 0.0, uSunDir.y) + twc * tw * (1.0 - up * 0.8);
}

// Sun and moons as bright discs
vec3 sunTrans() { return exp(-TAU * airMass(max(uSunDir.y, 0.0)) * 1.0); }
vec3 discs(vec3 rd, out float opaque) {
  vec3 col = vec3(0.0);
  opaque = 0.0;
  float cs = dot(rd, uSunDir);
  float sr = sin(uSunRad);
  float ang = acos(clamp(cs, -1.0, 1.0));
  float limb = 1.0 - smoothstep(uSunRad * 0.94, uSunRad * 1.02, ang);
  if (limb > 0.0 && uSunDir.y > -0.03) {
    float r = ang / uSunRad;
    float ld = 1.0 - 0.55 * (1.0 - sqrt(max(1.0 - r * r, 0.0))); // limb darkening
    col += limb * ld * sunTrans() * 28000.0;
  }
  for (int i = 0; i < 4; i++) {
    vec3 md = uMoon[i].xyz; float mr = uMoon[i].w;
    float c = dot(rd, md);
    float a = acos(clamp(c, -1.0, 1.0));
    if (a < mr * 1.06 && uMoon[i].w > 0.0) {
      vec3 t = rd - md * c;
      float rr = length(t) / sin(mr);
      float nz = sqrt(max(1.0 - rr * rr, 0.0));
      vec3 n = normalize(t / max(sin(mr), 1e-6) - md * nz);
      float lit = max(dot(n, uSunDir), 0.0);
      float edge = 1.0 - smoothstep(mr * 0.985, mr * 1.02, a);
      vec3 albedo = uMoonC[i].rgb;
      // soft terminator and a little earthshine-like fill from the cloud deck
      float term = smoothstep(0.0, 0.12, dot(n, uSunDir));
      vec3 L = albedo * (lit * term / PI + 0.0035) * sunTrans();
      col = mix(col, L, edge);
      opaque = max(opaque, edge);
    }
  }
  return col;
}

`
