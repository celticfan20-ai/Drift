// Pictures for the Watch scenes, decoded off the main thread and freed as soon as the graphics chip has them.
import * as THREE from 'three'

export async function fetchBitmap(url, signal, tries = 3) {
  let err
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { signal })
      if (!r.ok) throw new Error(`${r.status} ${url}`)
      const b = await r.blob()
      if (!b.type.startsWith('image/')) throw new Error(`not an image: ${url}`)
      return await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
    } catch (e) { err = e; if (signal?.aborted) throw e; await new Promise((s) => setTimeout(s, 500 * (i + 1))) }
  }
  throw err
}

/** A whole picture as a texture. gray: one channel (a quarter of the memory). */
export async function loadTexture(renderer, url, { signal, gray = false, srgb = !gray, wrapX = true, wrapY = false, aniso = 8, mip = true } = {}) {
  const bmp = await fetchBitmap(url, signal)
  if (signal?.aborted) { bmp.close(); throw new DOMException('gone', 'AbortError') }
  const t = new THREE.Texture(bmp)
  t.format = gray ? THREE.RedFormat : THREE.RGBAFormat
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.flipY = false; t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter
  t.wrapS = wrapX ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.wrapT = wrapY ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  t.anisotropy = Math.min(aniso, renderer.capabilities.getMaxAnisotropy())
  t.needsUpdate = true
  t.onUpdate = () => { bmp.close?.(); t.onUpdate = null }
  renderer.initTexture(t)
  return t
}

/** Which tiles a window of cols x rows needs around a place; column wraps round the world. Nearest first. Pure. */
export function wantedTiles(lon, lat, { tilesX, tilesY, cols, rows, minRow = 0, maxRow = tilesY - 1 }) {
  const fx = (lon + 180) / 360 * tilesX, fy = (90 - lat) / 180 * tilesY
  const x0 = Math.round(fx - cols / 2), y0 = Math.min(Math.max(Math.round(fy - rows / 2), minRow), maxRow - rows + 1)
  const out = []
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = x0 + i, y = y0 + j
    out.push({ c: ((x % tilesX) + tilesX) % tilesX, r: y, d: Math.hypot(x + 0.5 - fx, y + 0.5 - fy) })
  }
  return { x0, y0, tiles: out.sort((a, b) => a.d - b.d) }
}

/**
 * A window onto a huge map: only the tiles near the camera are in memory. Tile (c, r) always lands in slot (c mod cols, r mod rows),
 * so neighbours stay neighbours and the texture simply repeats as the window moves.
 */
export class TileWindow {
  constructor(renderer, { url, tilesX = 32, tilesY = 16, cols = 8, rows = 5, size = 512, gray = false, minRow = 1, maxRow = 14, aniso = 8 }) {
    Object.assign(this, { renderer, url, tilesX, tilesY, cols, rows, size, minRow, maxRow })
    // columns must divide the world so the slots line up across the date line
    if (tilesX % cols) throw new Error('cols must divide tilesX')
    const t = this.tex = new THREE.DataTexture(null, cols * size, rows * size, gray ? THREE.RedFormat : THREE.RGBAFormat, THREE.UnsignedByteType)
    t.colorSpace = gray ? THREE.NoColorSpace : THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter
    t.generateMipmaps = true; t.anisotropy = Math.min(aniso, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true
    renderer.initTexture(t)
    t.generateMipmaps = false
    this.ready = new THREE.DataTexture(new Uint8Array(cols * rows), cols, rows, THREE.RedFormat); this.ready.unpackAlignment = 1; this.ready.needsUpdate = true
    this.slots = Array.from({ length: cols * rows }, () => ({ key: null, fade: 0, have: false }))
    this.queue = []; this.busy = 0; this.done = []; this.abort = new AbortController(); this.window = { x0: 0, y0: 0 }; this.dirty = false; this.lastMip = 0
  }
  /** Call every frame or so with the place below the camera. */
  update(lon, lat, dt) {
    if (this.dead) return
    const w = wantedTiles(lon, lat, this)
    this.window = w
    this.queue = []
    for (const t of w.tiles) {
      const s = this.slots[(t.r % this.rows) * this.cols + (t.c % this.cols)], key = `${t.c}-${t.r}`
      if (s.key !== key) { s.key = key; s.have = false; s.fade = 0; s.pending = false; s.fail = 0 }
      if (!s.have && !s.pending && (s.fail || 0) < 3) this.queue.push([t, s, key])
    }
    while (this.busy < 5 && this.queue.length) this._load(...this.queue.shift())
    if (this.done.length) { this._upload(this.done.shift()); this.dirty = true }
    const now = performance.now()
    if (this.dirty && (!this.done.length || now - this.lastMip > 700)) { this._mips(); this.dirty = false; this.lastMip = now }
    const d = this.ready.image.data; let ch = false
    this.slots.forEach((s, i) => { if (s.live) s.fade = Math.min(1, s.fade + dt * 1.6); const v = s.have && s.live ? Math.round(s.fade * 255) : 0; if (d[i] !== v) { d[i] = v; ch = true } })
    if (ch) this.ready.needsUpdate = true
  }
  get loaded() { return this.slots.filter((s) => s.have && s.live).length }
  get complete() { return this.loaded === this.slots.length }
  async _load(t, s, key) {
    s.pending = true; s.live = false; this.busy++
    try {
      const bmp = await fetchBitmap(`${this.url}/${key}.webp`, this.abort.signal, 2)
      if (this.dead || s.key !== key) bmp.close(); else this.done.push({ t, s, bmp, key })
    } catch { if (s.key === key) { s.pending = false; s.fail = (s.fail || 0) + 1 } } finally { this.busy-- }
  }
  _upload({ t, s, bmp, key }) {
    if (s.key !== key) { bmp.close(); return }

    const gl = this.renderer.getContext()
    const h = this.renderer.properties.get(this.tex).__webglTexture
    this.renderer.state.bindTexture(gl.TEXTURE_2D, h)
    for (const [k, v] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_ALIGNMENT, 4], [gl.UNPACK_ROW_LENGTH, 0], [gl.UNPACK_SKIP_ROWS, 0], [gl.UNPACK_SKIP_PIXELS, 0]]) gl.pixelStorei(k, v)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, (t.c % this.cols) * this.size, (t.r % this.rows) * this.size, this.tex.format === THREE.RedFormat ? gl.RED : gl.RGBA, gl.UNSIGNED_BYTE, bmp)
    this.renderer.state.unbindTexture()
    bmp.close(); s.have = true; s.pending = false
  }
  _mips() {
    const gl = this.renderer.getContext()
    this.renderer.state.bindTexture(gl.TEXTURE_2D, this.renderer.properties.get(this.tex).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D); this.renderer.state.unbindTexture()
    this.slots.forEach((s) => { if (s.have) s.live = true })
  }
  dispose() { this.dead = true; this.abort.abort(); this.done.forEach((d) => d.bmp.close()); this.done = []; this.tex.dispose(); this.ready.dispose() }
}
