// The land of the six solid worlds, as plain numbers for the Mars ground engine (view/mars/MarsGround.js): height of the
// ground, two masks the shader reads, where rocks lie, the skyline, and colours (linear albedo). No three.js here.
// Positions are metres, x = east, z = north; the eye is at (0, 0). What is real and what is invented: docs/COLOR_SCIENCE.md.
import { fbm, noise2, smooth, clamp } from '../view/mars/terrain.js'

const D2R = Math.PI / 180
const h1 = (i, j, s) => { let n = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 2147483647)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296 }
const lerp = (a, b, t) => a + (b - a) * t

/**
 * Impact craters of several sizes. levels: [cell m, largest radius m, share of cells with one, depth / radius].
 * Returns { h, fresh }: height, and 0..1 bright young ejecta. No crater wider than a few metres opens under the viewer.
 */
export function craterField(seed, levels) {
  return (x, z) => {
    let h = 0, fresh = 0
    for (let l = 0; l < levels.length; l++) {
      const [cell, rMax, share, deep] = levels[l], ix = Math.floor(x / cell), iz = Math.floor(z / cell)
      for (let j = iz - 1; j <= iz + 1; j++) for (let i = ix - 1; i <= ix + 1; i++) {
        const s = seed + l * 31
        if (h1(i, j, s) > share) continue
        const u = h1(i, j, s + 1), R = rMax * (0.22 + 0.78 * u * u * u), cx = (i + h1(i, j, s + 2)) * cell, cz = (j + h1(i, j, s + 3)) * cell
        const dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz
        if (d2 > R * R * 5.3 || (R > 1.2 && cx * cx + cz * cz < (R * 1.7 + 1.5) ** 2)) continue
        const age = h1(i, j, s + 4), t = Math.sqrt(d2) / R * (1 + 0.10 * (noise2(cx + Math.atan2(dz, dx) * 1.6 + 9, cz) - 0.5))
        const D = R * deep * lerp(1, 0.3, age), rim = D * 0.24 // old craters are worn shallow
        h += t < 1 ? -D * (1 - t * t) + rim * smooth(0.55, 1, t) : rim * Math.max(0, (1 - (t - 1) / 1.25)) ** 3
        if (age < 0.14) fresh = Math.max(fresh, smooth(2.2, 0.7, t) * (1 - age / 0.14))
      }
    }
    return { h, fresh }
  }
}

/** Flat plates by nearest seed point: { id (0..1 random per plate), edge: distance to the plate's border, dx, dz }. */
function plate(x, z, cell, s) {
  const px = x / cell, pz = z / cell, ix = Math.floor(px), iz = Math.floor(pz)
  let a = 9, b = 9, id = 0, ox = 0, oz = 0, qx = 0, qz = 0
  for (let j = iz - 1; j <= iz + 1; j++) for (let i = ix - 1; i <= ix + 1; i++) {
    const dx = i + 0.12 + 0.76 * h1(i, j, s) - px, dz = j + 0.12 + 0.76 * h1(i, j, s + 1) - pz, d = Math.hypot(dx, dz)
    if (d < a) { b = a; qx = ox; qz = oz; a = d; id = h1(i, j, s + 2); ox = dx; oz = dz } else if (d < b) { b = d; qx = dx; qz = dz }
  }
  const w = Math.hypot(qx - ox, qz - oz) || 1
  return { id, edge: ((b * b - a * a) / (2 * w)) * cell, dx: -ox * cell, dz: -oz * cell }
}
/** Height relative to the viewer kept low near them, so nothing blocks the view. */
const open = (x, z, r0, r1) => smooth(r0, r1, Math.hypot(x, z))
const roll = (x, z, s, wide, high) => (fbm(x / wide + s, z / wide, 3) - 0.5) * high

const bump = (az, c, w) => { const d = Math.abs(((az - c + 540) % 360) - 180) / w; return Math.exp(-d * d) }
const ridge = (az, f, s, o = 4) => { const a = az * D2R; return fbm(Math.cos(a) * f + 50 + s, Math.sin(a) * f + 50, o) }

const moonC = craterField(3, [[2.6, 1.0, 0.8, 0.36], [10, 4.4, 0.75, 0.38], [52, 23, 0.7, 0.38], [330, 120, 0.5, 0.30]])
const mercC = craterField(47, [[3.2, 1.1, 0.7, 0.34], [13, 5, 0.7, 0.38], [62, 25, 0.65, 0.40], [300, 118, 0.65, 0.36]])

const memo = (f) => { let kx, kz, v; return (x, z) => { if (x !== kx || z !== kz) { v = f(x, z); kx = x; kz = z } return v } }

// ---- Europa: rafts of old ridged crust, broken, tilted and frozen in again ----
const raft = memo((x, z) => {
  const wx = x + (fbm(x / 60, z / 60, 3) - 0.5) * 46, wz = z + (fbm(x / 60 + 9, z / 60 + 4, 3) - 0.5) * 46
  const p = plate(wx, wz, 175, 11), up = p.id < 0.62 ? 1 : 0
  const gap = open(x, z, 70, 190) * Math.max(smooth(0.18, 0.42, 1 + x / (Math.hypot(x, z) + 1)), open(x, z, 700, 1100) * 0.4) // clear to the west, where Jupiter sits
  const sz = 12 + 34 * h1(Math.floor(p.id * 9999), 3, 5), tx = (h1(Math.floor(p.id * 9999), 4, 5) - 0.5) * 0.16, tz = (h1(Math.floor(p.id * 9999), 5, 5) - 0.5) * 0.16
  const jag = (fbm(x / 7, z / 7, 3) - 0.5) * 7
  const wall = smooth(10, 24 + (1 - p.id) * 10, p.edge + jag) * up * gap
  return { wall, top: sz + tx * p.dx + tz * p.dz, id: p.id, edge: p.edge, foot: smooth(-6, 14, p.edge + jag) * up * gap }
})

// ---- Io: a cooled lava shore: a dark crusted lake to the west, frosted sulfur plains to the east ----
const lava = memo((x, z) => { const s = -x * 0.8 + z * 0.35 - 13 + (fbm(x / 26, z / 26, 4) - 0.5) * 46; return { lake: smooth(-1.5, 2.5, s), s } })

export const LAND = {
  moon: {
    S: {
      fine: 14, seed: 3, eye: 1.7, sand: [0.115, 0.108, 0.100], dark: [0.078, 0.073, 0.067], rock: [0.150, 0.142, 0.132], slab: [0.15, 0.14, 0.13],
      strata: 0, ripple: 0, beta: 0, low: 0, softShadow: 0.45, opp: 0.55, hue: 0, night: 1.15, nightTint: [0.93, 1.0, 1.12], pitted: 0.1, mix: [0.42, 0.18],
      height: (x, z) => moonC(x, z).h + roll(x, z, 3, 90, 2.6) + roll(x, z, 8, 14, 0.30) + roll(x, z, 5, 1.1, 0.035), masks: (x, z) => [moonC(x, z).fresh, 0],
      fields: [[2600, 1.2, 8, 0.008, 0.035, 1.8], [2600, 2, 34, 0.03, 0.11, 2.8], [1900, 6, 170, 0.08, 0.42, 3.4], [1500, 40, 620, 0.25, 1.3, 3.2]],
      rockAt: (x, z) => 0.09 + 0.8 * moonC(x, z).fresh + 0.5 * smooth(0.50, 0.70, fbm(x * 0.06 + 5, z * 0.06, 3)),
    },
    hills: [{ top: (az) => 0.12 + 0.62 * smooth(0.40, 0.74, ridge(az, 2.6, 4, 4)) + 0.05 * ridge(az, 22, 9, 3), near: 1.45, far: 2.6, tint: [0.105, 0.098, 0.090], strata: 0 }],
  },
  mercury: {
    S: {
      fine: 9, seed: 47, eye: 1.7, sand: [0.088, 0.077, 0.066], dark: [0.052, 0.046, 0.040], rock: [0.108, 0.095, 0.082], slab: [0.10, 0.09, 0.08],
      strata: 0, ripple: 0, beta: 0, low: 0, softShadow: 0.9, opp: 0.45, hue: 0.15, night: 2.2, nightTint: [0.95, 1.0, 1.10], pitted: 0.25, mix: [0.15, 0.30],
      height: (x, z) => mercC(x, z).h + roll(x, z, 13, 120, 5.0) + roll(x, z, 8, 12, 0.36) + roll(x, z, 5, 1.0, 0.045), masks: (x, z) => [mercC(x, z).fresh, 0],
      fields: [[3000, 1.2, 8, 0.008, 0.04, 1.8], [4200, 2, 34, 0.03, 0.15, 2.5], [3600, 5, 170, 0.09, 0.5, 2.8], [2300, 40, 620, 0.25, 1.4, 2.8]],
      rockAt: (x, z) => 0.10 + 0.8 * mercC(x, z).fresh + 0.55 * smooth(0.50, 0.70, fbm(x * 0.06 + 25, z * 0.06, 3)),
    },
    hills: [ // Caloris floor: smooth lava plains, wrinkled into low ridges, with the basin's hummocks beyond
      { top: (az) => 0.25 + 1.25 * smooth(0.46, 0.74, ridge(az, 3.4, 14, 5)) + 0.12 * ridge(az, 30, 2, 3), near: 1.5, far: 4.2, tint: [0.074, 0.065, 0.056], strata: 0 },
      { top: (az) => 0.05 + 0.42 * smooth(0.50, 0.66, ridge(az, 7, 31, 4)), near: 1.45, far: 2.2, tint: [0.082, 0.072, 0.062], strata: 0 },
    ],
  },
  venus: {
    S: {
      fine: 8, seed: 13, eye: 1.6, sand: [0.060, 0.052, 0.044], dark: [0.034, 0.030, 0.026], rock: [0.080, 0.070, 0.060], slab: [0.115, 0.100, 0.086],
      strata: 0, ripple: 0, beta: 13, low: 0, hue: 0, night: 0.95, nightTint: [1.45, 0.88, 0.42], pitted: 0.1, mix: [0.05, 0.55], rough: 0.8,
      height: (x, z) => {
        const wx = x + (noise2(x * 1.7, z * 1.7) - 0.5) * 0.35, wz = z + (noise2(x * 1.7 + 8, z * 1.7 + 3) - 0.5) * 0.35
        const a = plate(wx, wz, 1.9, 21), b = plate(wx * 1.0 + 40, wz + 11, 5.2, 27)
        const lay = 0.035 * a.id * smooth(0, 0.07, a.edge) + 0.10 * (b.id > 0.45 ? b.id : 0) * smooth(0.02, 0.14, b.edge)
        return roll(x, z, 6, 60, 3.2) + roll(x, z, 2, 11, 0.42) + lay
      },
      masks: (x, z) => [smooth(0.47, 0.66, fbm(x * 0.20 + 3, z * 0.20 + 8, 4)), 0],
      fields: [[5200, 1.2, 8, 0.008, 0.04, 1.8], [2600, 2, 30, 0.03, 0.10, 2.8], [900, 6, 120, 0.08, 0.28, 3]],
      rockAt: (x, z) => 0.08 + 0.75 * smooth(0.45, 0.62, fbm(x * 0.20 + 3, z * 0.20 + 8, 4)), slabs: 0,
    },
    hills: [ // low rises, just showing through the haze
      { top: (az) => 0.5 + 2.6 * smooth(0.36, 0.72, ridge(az, 2.6, 17, 4)), near: 0.17, far: 0.21, tint: [0.05, 0.043, 0.037], strata: 0 },
      { top: (az) => 0.1 + 1.3 * smooth(0.40, 0.70, ridge(az, 4, 41, 4)), near: 0.08, far: 0.12, tint: [0.05, 0.043, 0.037], strata: 0 },
    ],
  },
  titan: {
    S: {
      fine: 5, seed: 61, eye: 1.5, sand: [0.068, 0.050, 0.034], dark: [0.036, 0.027, 0.019], rock: [0.150, 0.118, 0.083], slab: [0.15, 0.12, 0.09],
      strata: 0, ripple: 0.25, beta: 8, low: 0, hue: 0.12, night: 0.80, nightTint: [1.40, 0.90, 0.46], pitted: 0, mix: [0.96, 0], rough: 0.35, sink: 0.42,
      height: (x, z) => { // a dry stream bed: shallow braided channels between low bars
        const c = Math.abs(fbm(x / 34 + z / 90 + 3, z / 60 + 7, 3) - 0.5)
        return roll(x, z, 4, 85, 2.4) + roll(x, z, 9, 10, 0.20) - 0.20 * smooth(0.055, 0.0, c) + roll(x, z, 5, 0.9, 0.022)
      },
      masks: (x, z) => [smooth(0.10, 0.0, Math.abs(fbm(x / 34 + z / 90 + 3, z / 60 + 7, 3) - 0.5)), 0], // damp channel floors
      fields: [[9000, 1.15, 7, 0.012, 0.055, 1.5], [6200, 1.6, 24, 0.035, 0.085, 1.7], [2600, 5, 70, 0.06, 0.16, 2.2], [900, 30, 260, 0.12, 0.3, 2.4]],
      rockAt: (x, z) => 0.10 + 0.72 * smooth(0.40, 0.62, fbm(x * 0.16 + 5, z * 0.16 + 61, 3)),
    },
    hills: [ // the bright, stream-cut hills Huygens saw on its way down, lost in haze
      { top: (az) => 0.4 + 3.6 * bump(az, 12, 48) * (0.35 + 1.0 * ridge(az, 6, 17, 4)) + 0.8 * ridge(az, 5, 3, 3), near: 0.26, far: 0.34, tint: [0.115, 0.088, 0.058], strata: 0 },
      { top: (az) => 0.1 + 1.8 * smooth(0.42, 0.75, ridge(az, 4, 27, 4)), near: 0.12, far: 0.18, tint: [0.085, 0.063, 0.040], strata: 0 },
    ],
  },
  io: {
    S: {
      fine: 2.2, seed: 71, eye: 1.7, sand: [0.74, 0.525, 0.165], dark: [0.52, 0.315, 0.080], rock: [0.42, 0.32, 0.14], slab: [0.66, 0.63, 0.53],
      strata: 0, ripple: 0, beta: 0, low: 0, softShadow: 0.6, opp: 0.2, hue: 0.4, night: 0.52, nightTint: [1.0, 0.98, 0.96], pitted: 0.7, mix: [0.12, 0.3],
      height: (x, z) => {
        const L = lava(x, z), a = plate(x + (noise2(x * 0.5, z * 0.5) - 0.5) * 2.2, z + (noise2(x * 0.5 + 7, z * 0.5) - 0.5) * 2.2, 4.6, 5)
        const crust = -0.9 + 0.16 * a.id * smooth(0.05, 0.4, a.edge) - 0.09 * smooth(0.16, 0.0, a.edge) + 0.02 * Math.sin((a.dx + a.dz * 0.6) * 9 + a.id * 40) * smooth(0.1, 0.5, a.edge)
        const shore = roll(x, z, 21, 70, 3.4) * smooth(2, -14, L.s) + roll(x, z, 6, 8, 0.34) + roll(x, z, 4, 1.3, 0.05) + 0.45 * Math.exp(-(((L.s + 3) / 4) ** 2))
        return lerp(shore, crust, L.lake)
      },
      masks: (x, z) => { const L = lava(x, z); return [L.lake, smooth(0.47, 0.58, fbm(x * 0.09 + 182, z * 0.09 + 9, 4)) * (1 - L.lake)] },
      fields: [[3000, 1.2, 8, 0.008, 0.04, 1.8], [2600, 2, 34, 0.03, 0.14, 2.6], [2200, 5, 170, 0.09, 0.5, 2.8], [1300, 40, 620, 0.25, 1.4, 2.8]],
      rockAt: (x, z) => { const L = lava(x, z); return (1 - L.lake) * (0.06 + 0.5 * Math.exp(-(((L.s + 4) / 6) ** 2)) + 0.3 * smooth(0.55, 0.72, fbm(x * 0.07 + 5, z * 0.07 + 71, 3))) },
    },
    hills: [ // a mountain block and the low walls of the patera
      { top: (az) => 0.10 + 5.2 * bump(az, 296, 9) * (0.35 + 1.1 * ridge(az, 16, 3, 5)) + 3.0 * bump(az, 281, 6) * (0.2 + 1.2 * ridge(az, 24, 9, 5)) + 3.4 * bump(az, 196, 13) * (0.3 + 1.1 * ridge(az, 12, 8, 5)), near: 3, far: 16, tint: [0.50, 0.375, 0.155], strata: 0.35 },
      { top: (az) => 0.08 + 0.45 * smooth(0.36, 0.72, ridge(az, 5, 22, 5)) + 0.05 * ridge(az, 26, 5, 3), near: 1.5, far: 2.8, tint: [0.36, 0.26, 0.095], strata: 0.7 },
    ],
  },
  europa: {
    S: {
      fine: 4, seed: 83, eye: 1.7, sand: [0.70, 0.735, 0.765], dark: [0.33, 0.215, 0.145], rock: [0.70, 0.745, 0.79], slab: [0.72, 0.76, 0.80],
      strata: 0, ripple: 0, beta: 0, low: 0, softShadow: 0.6, opp: 0.15, hue: 0, night: 0.36, nightTint: [0.90, 1.0, 1.14], pitted: 0, mix: [0.02, 0.12], rough: 0.4,
      height: (x, z) => {
        const r = raft(x, z)
        const lumps = Math.abs(fbm(x / 9 + 3, z / 9, 4) - 0.5) * -3.2 + roll(x, z, 7, 30, 3.0) + roll(x, z, 2, 1.8, 0.16) // the jumbled matrix between
        const rd = Math.abs(((x * 0.72 + z * 0.55 + (fbm(x / 40, z / 40, 2) - 0.5) * 30) / 26 + r.id * 7) % 1 - 0.5) // old ridges ride along on the rafts
        return lumps * open(x, z, 2, 14) * (1 - 0.7 * r.wall) + roll(x, z, 12, 1.5, 0.06) + r.foot * (1 - r.wall) * 2.4 * noise2(x / 3, z / 3) + r.wall * (r.top + 3.2 * smooth(0.22, 0.0, rd) - 1.6 * smooth(0.05, 0, rd))
      },
      masks: (x, z) => { // reddish-brown salts stain the matrix and the cracks; raft walls and tops are clean ice
        const r = raft(x, z), low = fbm(x / 9 + 3, z / 9, 4), rd = Math.abs(((x * 0.72 + z * 0.55 + (fbm(x / 40, z / 40, 2) - 0.5) * 30) / 26 + r.id * 7) % 1 - 0.5)
        return [clamp(smooth(0.13, 0.02, Math.abs(low - 0.5)) * 0.95 * (1 - r.foot) + smooth(0.52, 0.70, fbm(x * 0.03 + 3, z * 0.03, 3)) * 0.55 * (1 - r.wall) + r.wall * 0.85 * smooth(0.07, 0.01, rd), 0, 1), r.wall]
      },
      fields: [[1700, 1.2, 8, 0.010, 0.05, 1.8], [1700, 2, 34, 0.04, 0.20, 2.6], [2600, 9, 170, 0.14, 1.5, 2.4], [3400, 30, 640, 0.6, 5.0, 2.4]],
      rockAt: (x, z) => { const r = raft(x, z); return (0.08 + 0.85 * r.foot * (1 - r.wall) + 0.75 * smooth(0.46, 0.62, fbm(x * 0.09 + 5, z * 0.09 + 83, 3))) * (1 - 0.95 * r.wall) },
    },
    hills: [
      { top: (az) => (0.35 + 1.5 * smooth(0.50, 0.535, ridge(az, 6, 8, 2)) * (0.7 + 0.35 * ridge(az, 3, 5, 2))) * (1 - 0.8 * bump(az, 272, 20)) + 0.9 * (1 - 0.85 * bump(az, 272, 20)) * smooth(0.54, 0.57, ridge(az, 13, 28, 2)) + 0.22 * ridge(az, 34, 2, 4), near: 1.6, far: 3.5, tint: [0.54, 0.545, 0.55], strata: 0.25 },
    ],
  },
}
