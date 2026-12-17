import * as THREE from 'three'

// Bakes a small atlas of cauliflower "puff" impostors once, on the GPU, at start-up.
// 16 variants in a 4x4 grid of 256 px tiles (1024x1024 RGBA8, about 5 MB with mips).
// Per texel: R = opacity (how much cloud lies along the view ray), G,B = surface normal x,y (facing the viewer),
// A = ambient occlusion at the surface. The runtime shader lights these with the real Sun, sky, flashes and moons.
const frag = /* glsl */ `
precision highp float;
out vec4 outCol;
float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn3(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm3(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn3(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }
float field(vec3 p, float seed) {
  float f = -1.0;
  for (int k = 0; k < 8; k++) {
    float fk = float(k);
    vec3 r3 = vec3(h31(vec3(seed, fk, 1.0)), h31(vec3(seed, fk, 2.0)), h31(vec3(seed, fk, 3.0)));
    vec3 c = (r3 - 0.5) * vec3(1.0, 0.62, 0.7);
    c.y += 0.18 * (0.5 - length(c.xz)); // a heap: the middle sits higher
    float rr = 0.26 + 0.26 * h31(vec3(seed, fk, 4.0));
    vec3 d = (p - c) / rr;
    f = max(f, 1.0 - dot(d, d));
  }
  f += (fbm3(p * 3.4 + seed * 7.0) - 0.5) * 0.60 + (fbm3(p * 8.0 + seed * 3.0) - 0.5) * 0.26;
  return f;
}
void main() {
  vec2 px = gl_FragCoord.xy / 256.0;
  vec2 tile = floor(px);
  float seed = tile.x + tile.y * 4.0 + 1.0;
  vec2 q = (fract(px) - 0.5) * 2.0 / 0.94;           // -1..1 across the tile, a little padding
  if (abs(q.x) > 1.0 || abs(q.y) > 1.0) { outCol = vec4(0.0, 0.5, 0.5, 1.0); return; }
  vec2 xy = q * 1.1;
  float T = 0.0; vec3 hit = vec3(0.0); bool got = false;
  const int N = 44;
  for (int i = 0; i < N; i++) {
    float z = -1.1 + 2.2 * (float(i) + 0.5) / float(N);
    vec3 p = vec3(xy, z);
    float f = field(p, seed);
    float d = smoothstep(0.0, 0.32, f);
    if (!got && d > 0.5) { got = true; hit = p; }
    T += d * (2.2 / float(N)) * 7.0;
    if (T > 5.0) break;
  }
  float alpha = 1.0 - exp(-T);
  vec3 n = vec3(0.0, 0.0, 1.0); float ao = 1.0;
  if (got) {
    float e = 0.03;
    vec3 g = vec3(field(hit + vec3(e, 0, 0), seed) - field(hit - vec3(e, 0, 0), seed), field(hit + vec3(0, e, 0), seed) - field(hit - vec3(0, e, 0), seed), field(hit + vec3(0, 0, e), seed) - field(hit - vec3(0, 0, e), seed));
    n = normalize(-g + vec3(0.0, 0.0, 1e-4));
    float fo = field(hit + n * 0.22, seed);
    ao = 1.0 - smoothstep(-0.6, 0.35, fo) * 0.85;
  }
  outCol = vec4(alpha, n.xy * 0.5 + 0.5, ao);
}`

export function bakePuffAtlas(renderer) {
  const rt = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false })
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: frag, depthTest: false, depthWrite: false })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false
  const scene = new THREE.Scene(); scene.add(quad)
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const prev = renderer.getRenderTarget(), pr = renderer.getPixelRatio()
  renderer.setPixelRatio(1)
  renderer.setRenderTarget(rt); renderer.render(scene, cam)
  renderer.setRenderTarget(prev); renderer.setPixelRatio(pr)
  quad.geometry.dispose(); mat.dispose()
  return rt
}
