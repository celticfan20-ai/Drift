// Mars ground as plain numbers: height of the land, where the rocks are, what shape they have, and the hills on the
// horizon. No three.js here, so it can be tested. Positions are metres, x = east, z = north, y = up; the eye is at (0, 0).
import { JEZERO_SKYLINE } from './jezeroSkyline.js'
import { photoUV } from './photo.js'

const D2R = Math.PI / 180
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const lerp = (a, b, t) => a + (b - a) * t

/** Small seeded random generator (mulberry32): the same site always gets the same rocks. */
export function rng(seed) {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const PERM = (() => { const r = rng(77), p = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]] } return Uint8Array.from([...p, ...p]) })()
const VAL = (() => { const r = rng(5); return Float32Array.from({ length: 256 }, () => r()) })()
/** Smooth value noise, 0..1. */
export function noise2(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy
  const X = ix & 255, Y = iy & 255, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
  const a = VAL[PERM[PERM[X] + Y]], b = VAL[PERM[PERM[X + 1] + Y]], c = VAL[PERM[PERM[X] + Y + 1]], d = VAL[PERM[PERM[X + 1] + Y + 1]]
  return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v
}
export function noise3(x, y, z) { // cheap 3D: blend of two 2D slices
  const iz = Math.floor(z), f = z - iz, w = f * f * (3 - 2 * f)
  return lerp(noise2(x + iz * 17.13, y + iz * 9.71), noise2(x + (iz + 1) * 17.13, y + (iz + 1) * 9.71), w)
}
export function fbm(x, y, oct = 4) { let a = 0.5, s = 0, n = 0; for (let i = 0; i < oct; i++) { s += a * noise2(x, y); n += a; const t = x; x = 1.62 * x + 1.18 * y + 3.1; y = 1.62 * y - 1.18 * t + 7.7; a *= 0.5 } return s / n }

// ---- sites -------------------------------------------------------------------------------------------------
// Colours are linear albedos. Jezero's are tuned so the lit ground matches the photo's own ground colour.
export const SITES = {
  jezero: {
    seed: 11, eye: 2.0, // Mastcam-Z sits about 2 m up
    sand: [0.102, 0.044, 0.0175], dark: [0.050, 0.0255, 0.0125], rock: [0.062, 0.039, 0.024], slab: [0.150, 0.080, 0.040],
    strata: 0.12, terrace: 0, dune: 0.35, slabs: 1, bigRocks: 1, ripple: 0.45, night: 1.3,
  },
  gale: {
    seed: 29, eye: 2.1,
    sand: [0.050, 0.031, 0.020], dark: [0.026, 0.020, 0.016], rock: [0.083, 0.058, 0.040], slab: [0.125, 0.084, 0.056],
    strata: 1, terrace: 1, dune: 1, slabs: 1.25, bigRocks: 0.8, ripple: 0.9, night: 2.25,
  },
}

/** 0..1: how much of the ground at a point is loose drifted sand (the rest is pebbly, firm soil). */
export function sandMask(S, x, z) { if (S.masks) return S.masks(x, z)[0]; return smooth(0.50, 0.68, fbm(x * 0.045 + S.seed, z * 0.045 + 3.3, 3)) }
/** 0..1: where flat bedrock shows through. */
export function bedMask(S, x, z) { if (S.masks) return S.masks(x, z)[1]; return smooth(0.50, 0.62, fbm(x * 0.06 + 40 + S.seed, z * 0.06 + 11, 3)) * (1 - 0.8 * sandMask(S, x, z)) }

function rawHeight(S, x, z) {
  if (S.height) return S.height(x, z)
  const r = Math.hypot(x, z)
  // gentle swells that never rise enough to hide the hills
  let h = (fbm(x / 55 + S.seed, z / 55, 3) - 0.5) * Math.min(3.2, 0.7 + r * 0.02)
  h += (fbm(x / 9 + 9, z / 9 + S.seed, 3) - 0.5) * 0.42
  h += (fbm(x / 1.7, z / 1.7 + 5, 3) - 0.5) * 0.065
  const s = sandMask(S, x, z)
  if (s > 0.01) { // wind drifts: sharp-ish crests, uneven, about 1.6 m apart
    const w = (fbm(x / 6 + 2, z / 6, 2) - 0.5) * 5
    const q = (x * 0.82 + z * 0.57 + w) / (S.dune > 0.8 ? 2.3 : 1.6)
    const t = q - Math.floor(q), crest = t < 0.68 ? smooth(0, 0.68, t) : 1 - smooth(0.68, 1, t)
    h += s * S.dune * 0.17 * crest * (0.4 + 0.6 * noise2(x / 3 + 8, z / 3))
  }
  if (S.terrace) { // bedrock ledges: steps a hand high with worn tops
    const b = smooth(0.42, 0.60, fbm(x * 0.035 + 71, z * 0.035 + 23, 3))
    const e = fbm(x / 13 + 31, z / 13 + 8, 4) * 1.9 + noise2(x * 1.3, z * 1.3) * 0.05, st = 0.17
    const k = e / st, f = k - Math.floor(k)
    h += b * ((Math.floor(k) + smooth(0.80, 0.98, f)) * st - 0.9) * 0.95
  }
  return h
}
/** Land height relative to the eye's feet. */
export function heightAt(S, x, z) { return rawHeight(S, x, z) - (S._h0 ??= rawHeight(S, 0, 0)) }

// ---- the ground mesh: a polar grid, fine at your feet and coarse far away, cut into wedges ---------------------
export const R_MIN = 0.12, R_MAX = 1500
export function groundWedge(S, k, wedges, nAng, nRad) {
  const n = nAng / wedges, W = n + 1, pos = new Float32Array(W * nRad * 3), nor = new Float32Array(W * nRad * 3), mask = new Float32Array(W * nRad * 2)
  const step = Math.log(R_MAX / R_MIN) / (nRad - 1)
  for (let j = 0; j < nRad; j++) {
    const r = R_MIN * Math.exp(step * j)
    const e = Math.max(0.012, r * step * 0.7)
    for (let i = 0; i < W; i++) {
      const a = ((k * n + i) / nAng) * 2 * Math.PI, x = Math.sin(a) * r, z = Math.cos(a) * r, o = (j * W + i) * 3
      const h = heightAt(S, x, z)
      pos[o] = x; pos[o + 1] = h; pos[o + 2] = z
      const dx = heightAt(S, x + e, z) - h, dz = heightAt(S, x, z + e) - h, l = Math.hypot(dx, e, dz)
      nor[o] = -dx / l; nor[o + 1] = e / l; nor[o + 2] = -dz / l
      mask[(j * W + i) * 2] = sandMask(S, x, z); mask[(j * W + i) * 2 + 1] = bedMask(S, x, z)
    }
  }
  const idx = new Uint32Array(n * (nRad - 1) * 6)
  let q = 0
  for (let j = 0; j < nRad - 1; j++) for (let i = 0; i < n; i++) { const a = j * W + i; idx.set([a, a + 1, a + W, a + 1, a + W + 1, a + W], q); q += 6 }
  return { pos, nor, mask, idx }
}

// ---- rocks ---------------------------------------------------------------------------------------------------
// Shapes: a ball cut by random planes gives the broken, angular look; noise roughens it; strata cut ledges into it.
export const SHAPES = [
  ...[1, 2, 3, 4, 5].map((s) => ({ kind: 'rock', seed: s * 13, cuts: 11, strata: 0 })),
  ...[6, 7].map((s) => ({ kind: 'layered', seed: s * 17, cuts: 9, strata: 1 })),
  ...[8, 9, 10, 11].map((s) => ({ kind: 'slab', seed: s * 19, cuts: 6, strata: 0 })),
  ...[12, 13].map((s) => ({ kind: 'round', seed: s * 23, cuts: 5, strata: 0 })), // worn smooth
  ...[14, 15].map((s) => ({ kind: 'shard', seed: s * 29, cuts: 7, strata: 0 })), // freshly split: few, large, sharp faces
]
/** Radius of a shape in direction d (unit vector), about 1. */
export function shapeRadius(sh, d) {
  const P = (sh._p ??= (() => {
    const r = rng(sh.seed), out = []
    if (sh.kind === 'slab') {
      for (let i = 0; i < sh.cuts; i++) { const a = ((i + r() * 0.75) / sh.cuts) * 2 * Math.PI; out.push([Math.cos(a), 0.10 * (r() - 0.3), Math.sin(a), 0.62 + r() * 0.32]) }
      out.push([0.05 * (r() - 0.5), 1, 0.05 * (r() - 0.5), 0.72], [0, -1, 0, 0.72])
    } else {
      for (let i = 0; i < sh.cuts; i++) {
        const y = 1 - (2 * (i + 0.5)) / sh.cuts, a = i * 2.4 + r() * 1.3, s = Math.sqrt(1 - y * y)
        out.push([Math.cos(a) * s, y, Math.sin(a) * s, sh.kind === 'round' ? 0.86 + r() * 0.16 : sh.kind === 'shard' ? 0.42 + r() * 0.36 : 0.58 + r() * 0.34])
      }
    }
    return out
  })())
  let R = 1.12
  for (const p of P) { const c = d[0] * p[0] + d[1] * p[1] + d[2] * p[2]; if (c > 0.05) { const q = p[3] / c; const h = clamp(0.5 + (0.5 * (R - q)) / 0.05, 0, 1); R = lerp(R, q, h) - 0.05 * h * (1 - h) } } // smooth minimum: slightly worn edges
  const s = sh.seed
  R += (noise3(d[0] * 2.3 + s, d[1] * 2.3, d[2] * 2.3) - 0.5) * (sh.kind === 'slab' ? 0.10 : 0.20)
  const rough = sh.kind === 'round' ? 0.35 : sh.kind === 'shard' ? 0.6 : 1
  R += (noise3(d[0] * 6 + s, d[1] * 6 + 4, d[2] * 6) - 0.5) * 0.085 * rough
  R += (noise3(d[0] * 15 + s, d[1] * 15 + 4, d[2] * 15) - 0.5) * 0.035 * rough
  if (sh.strata) {
    const k = d[1] * R * 6.5 + noise3(d[0] * 1.5, d[1] * 1.5, d[2] * 1.5 + s) * 1.1, f = k - Math.floor(k)
    R *= 0.90 + 0.13 * smooth(0, 0.28, f) * (1 - smooth(0.78, 1, f)) + 0.05 * VAL[(Math.floor(k) + s) & 255]
  }
  return R
}

/** Every rock of a site: { shape, x, y, z, s (radius, m), sx sy sz (stretch), yaw, tilt, tone, dust, hue, pits (0..1), lod }. */
export function placeRocks(S, quality = 1) {
  const r = rng(S.seed * 101), out = []
  const layered = S.strata
  const pick = (kind) => { const l = SHAPES.map((s, i) => [s, i]).filter(([s]) => s.kind === kind); return l[Math.floor(r() * l.length)][1] }
  const add = (kind, x, z, s, sy, sink, tone, dust) => {
    const d = Math.hypot(x, z)
    if (d - s < 1.0) return // nothing at the viewer's own feet
    const px = s / d, lod = px > 0.045 ? 0 : px > 0.014 ? 1 : 2 // px: apparent size, radians
    // loose stones come in several makes: broken blocks, worn cobbles, split shards; specks far off need only one
    if (kind === 'rock' && lod < 2) { const m = r(), x = S.mix ?? [0.24, 0.20]; kind = m < x[0] ? 'round' : m < x[0] + x[1] ? 'shard' : 'rock' }
    out.push({
      sx: kind === 'slab' ? 1 : 0.78 + r() * 0.5, sz: kind === 'slab' ? 1 : 0.78 + r() * 0.5, hue: r(), pits: kind === 'rock' && r() < (S.pitted ?? 0.4) ? 0.5 + 0.5 * r() : 0,
      shape: pick(kind), x, z, s, sy, y: heightAt(S, x, z) - s * sy * sink, base: heightAt(S, x, z), yaw: r() * 6.283,
      tilt: kind === 'slab' ? (r() - 0.5) * 0.12 : (r() - 0.5) * 0.7, tone, dust, lod,
    })
  }
  // rings of rock sizes: small ones only near you, where they can be seen
  const field = (n, rMin, rMax, sMin, sMax, pow = 2.6) => {
    for (let i = 0; i < n * quality; i++) {
      const d = rMin * Math.pow(rMax / rMin, Math.pow(r(), 0.8)), a = r() * 6.2832, x = Math.sin(a) * d, z = Math.cos(a) * d
      const patch = fbm(x * 0.11 + 5, z * 0.11 + S.seed, 3), sand = sandMask(S, x, z)
      if (S.rockAt ? r() > S.rockAt(x, z) : r() > smooth(0.30, 0.62, patch) * (1 - 0.85 * sand) + 0.05) continue
      const s = sMin * Math.pow(sMax / sMin, Math.pow(r(), pow))
      const kind = r() < layered * 0.62 + 0.06 ? 'layered' : 'rock'
      add(kind, x, z, s, kind === 'layered' ? 0.5 + r() * 0.35 : 0.55 + r() * 0.45, S.sink ?? 0.10 + r() * 0.5, r(), r())
    }
  }
  if (S.fields) { for (const f of S.fields) field(...f); if (!S.clusters) return out }
  else {
  field(6500, 1.2, 9, 0.010, 0.045, 1.8)
  field(4200, 2, 32, 0.035, 0.13)
  field(4600 * S.bigRocks, 5, 170, 0.09, 0.42)
  field(3000 * S.bigRocks, 30, 560, 0.25, 0.95)
  }
  // clusters: a few broken blocks sitting together, as in the photo's middle distance
  for (let i = 0; i < 46 * quality * S.bigRocks; i++) {
    const d = 6 * Math.pow(22, r()), a = r() * 6.2832, cx = Math.sin(a) * d, cz = Math.cos(a) * d, m = 4 + Math.floor(r() * 9), w = 0.5 + d * 0.025
    for (let j = 0; j < m; j++) { const s = (0.05 + 0.20 * r() * r()) * (1 + d * 0.012); add(r() < 0.25 + 0.5 * layered ? 'layered' : 'rock', cx + (r() + r() - 1) * w, cz + (r() + r() - 1) * w, s, 0.6 + r() * 0.4, 0.1 + r() * 0.3, r(), r() * 0.6) }
  }
  // flat bedrock slabs, nearly level with the ground, in broken pavements
  for (let i = 0; i < 900 * quality * S.slabs; i++) {
    const d = 2.2 * Math.pow(70, Math.pow(r(), 0.8)), a = r() * 6.2832, cx = Math.sin(a) * d, cz = Math.cos(a) * d
    if (r() > bedMask(S, cx, cz) * 1.1 + 0.05) continue
    const m = 2 + Math.floor(r() * 5), base = 0.16 + 0.30 * r()
    for (let j = 0; j < m; j++) {
      const s = base * (0.55 + 0.8 * r()), an = (j / m) * 6.283 + r(), w = j ? base * (1.35 + r() * 0.9) : 0
      add('slab', cx + Math.cos(an) * w, cz + Math.sin(an) * w, s, 0.13 + 0.10 * r(), 0.12 + 0.42 * r(), r(), r())
    }
  }
  return out
}

// ---- hills on the horizon ----------------------------------------------------------------------------------------
const bump = (az, c, w) => { const d = Math.abs(((az - c + 540) % 360) - 180) / w; return Math.exp(-d * d) }
const ridge = (az, f, s, o = 4) => { const a = az * D2R; return fbm(Math.cos(a) * f + 50 + s, Math.sin(a) * f + 50, o) }
/** Layers from far to near: height in degrees by compass bearing, distance in km at the foot and the crest, and rock tint. */
export const HILLS = {
  jezero: [
    { // the crater rim and the delta scarp: the real skyline, read from NASA's photo
      top: (az) => { const u = photoUV(az, 0).u * 1440 - 0.5, i = Math.floor(u), f = u - i, g = (k) => JEZERO_SKYLINE[((k % 1440) + 1440) % 1440]; return Math.max(0.12, lerp(g(i), g(i + 1), f) / 100) },
      near: 2.5, far: 11, tint: [0.098, 0.052, 0.030], strata: 0.15,
    },
    { top: (az) => 0.10 + 0.55 * smooth(0.5, 0.75, ridge(az, 5, 9)) * (0.3 + bump(az, 290, 60)), near: 1.4, far: 3, tint: [0.080, 0.043, 0.025], strata: 0.3 },
  ],
  gale: [
    { // Gale's rim, 25 km and more away: a pale, even wall, highest to the north
      top: (az) => 0.9 + 1.0 * bump(az, 350, 80) + 0.7 * (ridge(az, 4, 3, 5) - 0.4), near: 14, far: 30, tint: [0.100, 0.057, 0.035], strata: 0.1,
    },
    { // Mount Sharp: the summit bears about 140 degrees from the landing site, 38 km away and 5 km up, so about 8 degrees
      top: (az) => 3.4 * bump(az, 141, 15) + 3.0 * bump(az, 146, 34) + 1.7 * bump(az, 168, 11) + 1.9 * bump(az, 105, 26) + 2.2 * bump(az, 194, 24) + 1.5 * (ridge(az, 9, 7, 5) - 0.45) * smooth(110, 45, Math.abs(((az - 143 + 540) % 360) - 180)),
      near: 7, far: 34, tint: [0.110, 0.071, 0.046], strata: 1, mount: 1,
    },
    { // the layered foothills in front of it, with flat-topped buttes
      top: (az) => {
        const w = smooth(115, 60, Math.abs(((az - 143 + 540) % 360) - 180)), b = ridge(az, 13, 21, 3)
        return w * (0.35 + (0.3 + 1.3 * ridge(az, 7, 2, 2)) * smooth(0.40, 0.66, b) + 0.45 * smooth(0.60, 0.72, b) + 0.5 * ridge(az, 26, 4, 5)) + 0.05
      }, near: 1.4, far: 4.5, tint: [0.050, 0.031, 0.021], strata: 0.7,
    },
  ],
}
