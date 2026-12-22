import * as THREE from 'three'

// Loads the baked cloud panoramas (public/station/sky, made by scripts/station-sky) and packs them on the GPU.
// Two layers, each a full circle: 'deck' (the cloud floor and the banks on the horizon) and 'towers' (nearer cumulus).
//   A = light from east, north, west, south    B = light from above, open sky, cover, log2(distance in km) / 10
//   HD (8192 wide) = fine light and shade; for the towers also their exact outline
export const LAYERS = {
  deck: { e0: -65, e1: 8 },
  towers: { e0: -16, e1: 40 },
}
const vert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
const packFrag = 'precision highp float; varying vec2 vUv; uniform sampler2D t0, t1, t2, t3; void main(){ gl_FragColor = vec4(texture2D(t0, vUv).r, texture2D(t1, vUv).r, texture2D(t2, vUv).r, texture2D(t3, vUv).r); }'

export async function loadSkyPanoramas(renderer, { hd = true, alive = () => true } = {}) {
  const ld = new THREE.ImageLoader(), out = { dispose() { for (const t of kept) t.dispose() } }, kept = []
  const grey = async (name) => {
    let img
    for (let i = 0; !img; i++) { // a dropped request, or a page served in place of the picture during a release: try again
      try { img = await ld.loadAsync(`/station/sky/${name}.webp${i ? `?r=${Date.now()}` : ''}`) }
      catch (e) { if (i >= 3 || !alive()) throw e; await new Promise((r) => setTimeout(r, 800 * 2 ** i)) }
    }
    const t = new THREE.Texture(img)
    t.format = THREE.RedFormat; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; t.unpackAlignment = 1; t.needsUpdate = true
    return t
  }
  const mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: packFrag, uniforms: { t0: { value: null }, t1: { value: null }, t2: { value: null }, t3: { value: null } }, depthTest: false, depthWrite: false })
  const scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  scene.add(quad)
  const pack = async (names, format, own) => {
    const T = await Promise.all(names.map(grey))
    if (!alive()) { T.forEach((t) => t.dispose()); return null }
    const { width: w, height: h } = T[0].image
    const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, format, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, generateMipmaps: false })
    for (let i = 0; i < 4; i++) mat.uniforms[`t${i}`].value = T[i % T.length]
    const prev = renderer.getRenderTarget()
    renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(prev)
    T.forEach((t) => { t.dispose(); t.image = null })
    kept.push(rt); out[own] = rt.texture
    return rt
  }
  const big = hd && renderer.capabilities.maxTextureSize >= 8192
  // one after another keeps the peak memory low on a phone
  for (const [n, k] of [['deck', 'D'], ['towers', 'T']]) {
    await pack(['e', 'n', 'w', 's'].map((c) => `${n}-${c}`), THREE.RGBAFormat, `u${k}a`)
    await pack(['up', 'sky', 'a', 'd'].map((c) => `${n}-${c}`), THREE.RGBAFormat, `u${k}b`)
  }
  if (big) { await pack(['deck-hd'], THREE.RedFormat, 'uDh'); await pack(['towers-hd', 'towers-ha'], THREE.RGFormat, 'uTh') }
  mat.dispose(); quad.geometry.dispose()
  if (!alive()) { out.dispose(); return null }
  out.hd = big
  return out
}
