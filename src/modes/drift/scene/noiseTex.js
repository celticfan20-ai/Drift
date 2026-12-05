import * as THREE from 'three'

// Baked 3D noise for the cloud march (the Nubis / Horizon Zero Dawn approach: Schneider 2015, 2017).
// Instead of evaluating fractal noise per ray sample, three small tileable volumes are generated ONCE on
// the GPU at start-up (about 128 small draws; no worker, no download, no CPU work) and sampled with one
// filtered tap each:
//   shape   128^3 RGBA8  R: Perlin-Worley, GBA: inverted Worley at 4, 8, 16 cells per tile (round billows)
//   detail   32^3 RGBA8  RGB: inverted Worley at 4, 8, 16 cells (edge erosion lumps)
//   weather 128x128x16   R/G/B: cumulus, tower and large-scale noise; the 3rd axis is TIME, wrapped, so
//                        sliding through it makes coverage grow and fade (the "living" weather map)
// Memory: 8.4 MB + 0.13 MB + 1 MB (+ mips, about 14 %) = about 11 MB.
// All three tile seamlessly (periodic noise), repeat-wrapped, trilinear-filtered, isotropic: the same
// feature size along every axis, so nothing can stretch into streaks.

const vert = /* glsl */ `
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`

const frag = /* glsl */ `
precision highp float;
precision highp int;
in vec2 vUv;
layout(location = 0) out vec4 gOut;
uniform float uSlice;   // 0..1 across the volume's third axis
uniform int uKind;      // 0 shape, 1 detail, 2 weather

uvec3 pcg3d(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 h3(vec3 c, float P) {
  c = mod(c + P * 8.0, P);
  return vec3(pcg3d(uvec3(ivec3(c)))) * (1.0 / 4294967295.0);
}

// Worley F1 on a lattice that repeats every P cells; roughly 0..1
float worley(vec3 p, float P) {
  vec3 i = floor(p), f = fract(p);
  float d = 8.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 r = g + h3(i + g, P) - f;
    d = min(d, dot(r, r));
  }
  return clamp(sqrt(d) * 1.15, 0.0, 1.0);
}

// periodic gradient noise, about 0..1
vec3 grad(vec3 c, float P) { return normalize(h3(c, P) * 2.0 - 1.0 + 1e-4); }
float perlin(vec3 p, float P) {
  vec3 i = floor(p), f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float n[8];
  for (int k = 0; k < 8; k++) {
    vec3 o = vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1));
    n[k] = dot(grad(i + o, P), f - o);
  }
  float x0 = mix(mix(n[0], n[1], u.x), mix(n[2], n[3], u.x), u.y);
  float x1 = mix(mix(n[4], n[5], u.x), mix(n[6], n[7], u.x), u.y);
  return clamp(mix(x0, x1, u.z) * 1.1 + 0.5, 0.0, 1.0);
}
float pfbm(vec3 uvw, float f) {
  return perlin(uvw * f, f) * 0.57 + perlin(uvw * f * 2.0, f * 2.0) * 0.29 + perlin(uvw * f * 4.0, f * 4.0) * 0.14;
}
float wInv(vec3 uvw, float f) { return 1.0 - worley(uvw * f, f); }

void main() {
  vec3 uvw = vec3(vUv, uSlice);
  if (uKind == 0) {
    float pn = pfbm(uvw, 4.0);
    float wf = wInv(uvw, 4.0) * 0.625 + wInv(uvw, 8.0) * 0.25 + wInv(uvw, 16.0) * 0.125;
    float pw = wf + pn * (1.0 - wf);                      // Perlin-Worley: billows with a soft Perlin body
    gOut = vec4(pw, wInv(uvw, 4.0), wInv(uvw, 8.0), wInv(uvw, 16.0));
  } else if (uKind == 1) {
    gOut = vec4(wInv(uvw, 4.0), wInv(uvw, 8.0), wInv(uvw, 16.0), 1.0);
  } else {
    // weather: x,y wrap every 256 km, z wraps in time. Different lattices per channel.
    float a = pfbm(uvw, 5.0);
    float t = pfbm(uvw + vec3(0.31, 0.17, 0.0), 9.0);
    float m = pfbm(uvw + vec3(0.7, 0.5, 0.0), 2.0);
    float w = wInv(uvw + vec3(0.13, 0.41, 0.0), 6.0);
    gOut = vec4(a, t, m, w);
  }
}
`

function makeTarget(w, h, d, filter) {
  const rt = new THREE.WebGL3DRenderTarget(w, h, d, {
    type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
  })
  rt.texture.wrapS = rt.texture.wrapT = rt.texture.wrapR = THREE.RepeatWrapping
  rt.texture.generateMipmaps = false // done once, by hand, after the last slice (three would redo it per slice)
  return rt
}

/** Generate the three volumes on the GPU. Call once; keep `.shape/.detail/.weather` textures; dispose() frees them. */
export function makeNoiseTextures(renderer) {
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: frag, uniforms: { uSlice: { value: 0 }, uKind: { value: 0 } }, depthTest: false })
  const scene = new THREE.Scene()
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat))
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const gl = renderer.getContext()
  const prev = renderer.getRenderTarget()
  const out = {}
  const specs = [['shape', 128, 128, 128, 0], ['detail', 32, 32, 32, 1], ['weather', 128, 128, 16, 2]]
  const rts = []
  for (const [name, w, h, d, kind] of specs) {
    const rt = makeTarget(w, h, d)
    mat.uniforms.uKind.value = kind
    for (let z = 0; z < d; z++) {
      mat.uniforms.uSlice.value = (z + 0.5) / d
      renderer.setRenderTarget(rt, z)
      renderer.render(scene, cam)
    }
    rts.push(rt)
    out[name] = rt.texture
  }
  if (typeof window !== 'undefined' && /[?&]noisedebug/.test(window.location.search)) {
    // debug: statistics of one slice of each volume, via a 2D target
    for (const [name, w, h, d, kind] of specs) {
      const t2 = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, depthBuffer: false })
      mat.uniforms.uKind.value = kind; mat.uniforms.uSlice.value = 0.37
      renderer.setRenderTarget(t2); renderer.render(scene, cam)
      const buf = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(t2, 0, 0, w, h, buf)
      const st = [0, 1, 2, 3].map((c) => { let mn = 255, mx = 0, sm = 0; for (let i = c; i < buf.length; i += 4) { mn = Math.min(mn, buf[i]); mx = Math.max(mx, buf[i]); sm += buf[i] } return `${(sm / (w * h) / 255).toFixed(2)}[${mn}-${mx}]` })
      console.log('noise', name, st.join(' '))
      t2.dispose()
    }
  }
  renderer.setRenderTarget(prev)
  // mip chains, once
  for (const rt of rts) {
    const tex = renderer.properties.get(rt.texture).__webglTexture
    gl.bindTexture(gl.TEXTURE_3D, tex)
    gl.generateMipmap(gl.TEXTURE_3D)
    gl.bindTexture(gl.TEXTURE_3D, null)
  }
  renderer.resetState()
  mat.dispose()
  out.dispose = () => rts.forEach((r) => r.dispose())
  out.bytes = 128 * 128 * 128 * 4 + 32 ** 3 * 4 + 128 * 128 * 16 * 4
  return out
}

// 64x64 tileable blue-noise tile (void-and-cluster style: repeatedly place the next rank at the
// emptiest spot of a gaussian energy field). ~15 ms once; gives the ray jitter a spectrum that
// the temporal blend turns into smooth gradients instead of grain.
export function makeBlueNoise(THREE) {
  const N = 64, n2 = N * N, sig2 = 2 * 1.9 * 1.9
  const energy = new Float32Array(n2), rank = new Float32Array(n2), used = new Uint8Array(n2)
  const kr = 6, ker = []
  for (let dy = -kr; dy <= kr; dy++) for (let dx = -kr; dx <= kr; dx++) ker.push([dx, dy, Math.exp(-(dx * dx + dy * dy) / sig2)])
  let seed = 1337
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
  let pick = Math.floor(rnd() * n2)
  for (let r = 0; r < n2; r++) {
    used[pick] = 1; rank[pick] = r / n2
    const px = pick % N, py = (pick / N) | 0
    for (const [dx, dy, w] of ker) energy[((py + dy + N) % N) * N + ((px + dx + N) % N)] += w
    let best = 1e9, bi = 0
    for (let i = 0; i < n2; i++) if (!used[i] && energy[i] < best) { best = energy[i]; bi = i }
    pick = bi
  }
  const data = new Uint8Array(n2)
  for (let i = 0; i < n2; i++) data[i] = Math.min(255, Math.floor(rank[i] * 256))
  const tex = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.UnsignedByteType)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.minFilter = tex.magFilter = THREE.NearestFilter
  tex.needsUpdate = true
  return tex
}
