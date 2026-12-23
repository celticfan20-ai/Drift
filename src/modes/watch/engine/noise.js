// A small tiling noise picture the shaders use for fine detail: r billows, g wisps, b fine grain, a broad patches.
import * as THREE from 'three'
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
export function noiseData(N = 256, seed = 7) {
  const r = rng(seed), out = new Uint8Array(N * N * 4)
  const layer = (cells) => { const g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = r(); return (x, y) => { const fx = x * cells / N, fy = y * cells / N, ix = Math.floor(fx), iy = Math.floor(fy); let u = fx - ix, v = fy - iy; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); const a = (i, j) => g[((iy + j) % cells) * cells + ((ix + i) % cells)]; return (a(0, 0) * (1 - u) + a(1, 0) * u) * (1 - v) + (a(0, 1) * (1 - u) + a(1, 1) * u) * v } }
  const B = [4, 8, 16, 32, 64, 128].map(layer), G = [6, 12, 24, 48, 96].map(layer), A = [2, 4, 8, 16].map(layer), F = [64, 128].map(layer)
  const ch = [new Float32Array(N * N), new Float32Array(N * N), new Float32Array(N * N), new Float32Array(N * N)]
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let a = 0, w = 0.5, s = 0; for (const f of B) { a += (1 - Math.abs(f(x, y) * 2 - 1)) * w; s += w; w *= 0.55 } a /= s
    let b = 0; w = 0.5; s = 0; for (const f of G) { b += f(x, y) * w; s += w; w *= 0.58 } b /= s
    let d = 0; w = 0.5; s = 0; for (const f of A) { d += f(x, y) * w; s += w; w *= 0.5 } d /= s
    const i = y * N + x; ch[0][i] = a; ch[1][i] = b; ch[2][i] = F[0](x, y) * 0.5 + F[1](x, y) * 0.5; ch[3][i] = d
  }
  ch.forEach((c, k) => { let lo = 1e9, hi = -1e9; for (const v of c) { lo = Math.min(lo, v); hi = Math.max(hi, v) } for (let i = 0; i < c.length; i++) out[i * 4 + k] = Math.round((c[i] - lo) / (hi - lo) * 255) })
  return out
}
export function noiseTexture(N = 256, seed = 7) {
  const t = new THREE.DataTexture(noiseData(N, seed), N, N, THREE.RGBAFormat)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true
  return t
}
