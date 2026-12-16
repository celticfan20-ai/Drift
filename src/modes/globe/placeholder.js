// Procedural stand-in textures for worlds whose real global map is not installed yet
// (see scripts/fetch-globe-textures.mjs). Always shown with a "texture pending" note in the UI.
import * as THREE from 'three'

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) }
function makeNoise(seed) {
  const r = rng(seed), N = 64, g = new Float32Array(N * N).map(() => r())
  const at = (x, y) => g[((y & (N - 1)) * N) + (x & (N - 1))]
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
    return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v
  }
}

export function makePlaceholder(color, W = 1024) {
  const H = W / 2, c = document.createElement('canvas')
  c.width = W; c.height = H
  const ctx = c.getContext('2d'), img = ctx.createImageData(W, H), d = img.data
  const n = makeNoise(color.bands ? 7 : 31)
  const [hr, hg, hb] = color.hue
  for (let y = 0; y < H; y++) {
    const lat = (0.5 - y / H) * Math.PI
    for (let x = 0; x < W; x++) {
      const u = x / W * 8, v = y / H * 4
      let f = 0, a = 0.5, px = u, py = v
      for (let o = 0; o < 5; o++) { f += a * n(px * 2 ** o, py * 2 ** o); a *= 0.5 }
      let k
      if (color.bands) {
        // belts and zones: a few latitude bands, wobbled by noise so the edges are not ruled lines
        const band = Math.sin(lat * (color.bands === 'jupiter' ? 11 : 7) + 1.2 * n(u * 0.6, v * 3) * 2 + 0.6 * Math.sin(lat * 23))
        k = 0.7 + color.contrast * (0.2 * band + 0.22 * (f - 0.5))
      } else {
        k = 0.7 + color.contrast * 0.6 * (f - 0.5)
      }
      const i = (y * W + x) * 4
      d[i] = Math.min(255, 255 * hr * k); d[i + 1] = Math.min(255, 255 * hg * k); d[i + 2] = Math.min(255, 255 * hb * k); d[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  if (color.bands === 'jupiter') {
    // the Great Red Spot, drawn where the pin says it is (22 deg S, 60 deg W), as a soft oval inside its zone
    const gx = ((-60 + 180) / 360) * W, gy = ((90 + 22) / 180) * H
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, W * 0.045)
    g.addColorStop(0, 'rgba(176,78,52,0.95)'); g.addColorStop(0.55, 'rgba(190,100,66,0.8)'); g.addColorStop(1, 'rgba(190,120,90,0)')
    ctx.save(); ctx.translate(gx, gy); ctx.scale(1.0, 0.62); ctx.translate(-gx, -gy)
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(gx, gy, W * 0.045, 0, 7); ctx.fill(); ctx.restore()
  }
  if (color.bands === 'saturn') {
    // a darker polar cap
    const g = ctx.createLinearGradient(0, 0, 0, H * 0.16)
    g.addColorStop(0, 'rgba(70,80,110,0.55)'); g.addColorStop(1, 'rgba(70,80,110,0)')
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H * 0.16)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = THREE.RepeatWrapping
  return t
}
