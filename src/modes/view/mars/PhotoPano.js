import * as THREE from 'three'
import { quadVert, photoFrag } from './groundShaders.js'
import { PHOTO, PX_PER_DEG } from './photo.js'

/** NASA's Jezero panorama wrapped round the viewer. Loads the picture the first time it is asked for. */
export class PhotoPano {
  constructor(renderer, sky) {
    this.renderer = renderer
    this.U = { ...sky, uPhoto: { value: null }, uEdge: { value: null }, uCenterAz: { value: PHOTO.centerAz }, uPxDeg: { value: PX_PER_DEG }, uHorizonRow: { value: PHOTO.horizonRow }, uPhotoSize: { value: new THREE.Vector2(PHOTO.w, PHOTO.h) } }
    this.mat = new THREE.ShaderMaterial({ vertexShader: quadVert, fragmentShader: photoFrag, uniforms: this.U, depthTest: false, depthWrite: false })
    this.scene = new THREE.Scene()
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat))
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this.ready = false
  }
  load() { return (this.loading ??= this._load().catch((e) => { this.loading = undefined; throw e })) }
  async _load() {
    const img = await new THREE.ImageLoader().loadAsync(PHOTO.url)
    if (this.dead) return
    const tex = (this.tex = new THREE.Texture(img))
    tex.colorSpace = THREE.NoColorSpace; tex.flipY = false; tex.wrapS = THREE.RepeatWrapping; tex.generateMipmaps = false; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true
    // edge colours, blurred round the circle: row 0-1 sky at the top of the strip, 1 deck at the bottom, 2 mean sky, 3 mean deck
    const c = document.createElement('canvas'), N = 256
    c.width = PHOTO.w; c.height = PHOTO.h
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0)
    const band = (y, h) => {
      const d = g.getImageData(0, y, PHOTO.w, h).data, col = Array.from({ length: N }, () => [0, 0, 0]), cnt = PHOTO.w / N
      for (let x = 0; x < PHOTO.w; x++) for (let j = 0; j < h; j++) for (let k = 0; k < 3; k++) col[Math.floor(x / cnt)][k] += d[(j * PHOTO.w + x) * 4 + k] / (h * cnt)
      const R = 14
      return col.map((_, i) => [0, 1, 2].map((k) => { let s = 0, w = 0; for (let j = -R; j <= R; j++) { const q = Math.exp(-((j / 6) ** 2)); s += col[(i + j + N) % N][k] * q; w += q } return s / w }))
    }
    const sky = band(12, 9), deck = band(560, 50), mean = (a) => [0, 1, 2].map((k) => a.reduce((s, v) => s + v[k], 0) / N)
    const data = new Uint8Array(N * 4 * 4), rows = [sky, deck, sky.map(() => mean(sky)), deck.map(() => mean(deck).map((v) => v * 0.6))]
    rows.forEach((r, j) => r.forEach((v, i) => data.set([...v.map(Math.round), 255], (j * N + i) * 4)))
    const e = (this.edge = new THREE.DataTexture(data, N, 4)); e.wrapS = THREE.RepeatWrapping; e.magFilter = e.minFilter = THREE.LinearFilter; e.needsUpdate = true
    this.U.uPhoto.value = tex; this.U.uEdge.value = e
    this.ready = true
  }
  render() { this.renderer.autoClear = true; this.renderer.render(this.scene, this.cam) }
  dispose() { this.dead = true; this.tex?.dispose(); this.edge?.dispose(); this.mat.dispose(); this.scene.children[0].geometry.dispose() }
}
