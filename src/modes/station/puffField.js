// The lit-puff cloud field: thousands of soft, lit spheres ("puffs") laid out from a composition config.
// Pure data generation (seeded), no GL. Positions are in the view frame: x = right of the view axis (km), z = ahead (km), y = up
// relative to the camera. Each puff: [x, y, z, radius, hn, seed, kind, sx, sy, angle, density, fade].
//   kind 0 deck puff, 1 tower puff, 2 high streak, 3 veil, 4 far-deck flat bank
const D2R = Math.PI / 180
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const R = 69911

/** altitude (km above the 1-bar level) -> y relative to a camera at camAlt, at horizontal distance d (curvature drops the surface away) */
const yFor = (alt, camAlt, d) => alt - camAlt - (d * d) / (2 * (R + camAlt))

export const FIELD_FIELDS = 12
export function buildPuffs(comp, camAlt = 20, quality = 1) {
  const r = rng(comp.seed)
  const out = []
  const P = (az, dist, alt, rad, hn, kind, o = {}) => {
    const a = az * D2R
    const x = Math.sin(a) * dist, z = Math.cos(a) * dist
    out.push([x, yFor(alt, camAlt, dist), z, rad, hn, r(), kind, o.sx ?? 1, o.sy ?? 1, o.angle ?? 0, o.dens ?? 1, 1])
  }

  // ---- the broad deck: rings of flattened puffs, bigger with distance so every one covers a similar patch of sky
  const dk = comp.deck
  let dist = 9
  while (dist < 900) {
    const rad = Math.max(1.6, dist * 0.085) * (0.6 + 0.9 * r() * r() + 0.4 * r())
    const arc = (150 * D2R) * dist
    const n = Math.min(260, Math.ceil((arc / (rad * 1.05)) * dk.density * quality))
    for (let i = 0; i < n; i++) {
      const az = (r() - 0.5) * 150
      const patch = r() < dk.patchy * 0.16 // gaps: leave holes so the dark deck below shows
      if (patch) continue
      const top = dk.top + (r() - 0.5) * 4
      const lump = 0.75 + 0.5 * r()
      P(az, dist * (0.95 + 0.1 * r()), top - rad * 0.35 + r() * rad * 0.5, rad * lump, 0.5, dist > 260 ? 4 : 0, { sy: dist > 260 ? 0.42 : 0.62, dens: 0.85 + 0.3 * r() })
    }
    dist *= 1.075 + 0.02 * r()
  }

  // ---- towers: a bulging body of stacked puffs, cauliflower bumps on the skin, a domed top and an optional anvil
  for (const t of comp.towers) {
    const base = 8, top = t.h
    const rows = Math.max(5, Math.round((top - base) / (t.w * 0.38)))
    for (let i = 0; i <= rows; i++) {
      const f = i / rows
      const alt = base + f * (top - base)
      const bulge = Math.sin(Math.min(1, f * 1.15 + 0.1) * Math.PI * 0.62) // fat at the bottom-middle, tapering up
      const rad = t.w * 0.5 * (0.32 + 0.68 * Math.pow(Math.max(0.05, 1 - f * 0.85), 0.7)) * (0.9 + 0.2 * r()) * (0.6 + 0.4 * bulge)
      const lean = (f * f) * t.w * 0.18 * (r() - 0.4)
      const count = Math.max(4, Math.round(rad * 1.6 * quality))
      for (let k = 0; k < count; k++) {
        const ang = r() * Math.PI * 2, rr = Math.sqrt(r()) * rad * 0.85
        const x = Math.sin(t.az * D2R) * t.dist + Math.cos(ang) * rr + lean
        const z = Math.cos(t.az * D2R) * t.dist + Math.sin(ang) * rr
        const d = Math.hypot(x, z)
        const pr = rad * (0.85 + 0.5 * r())
        out.push([x, yFor(alt + (r() - 0.5) * rad * 0.5, camAlt, d), z, pr, f, r(), 1, 1, 1, 1.1, 1])
      }
    }
    // domed cap
    for (let k = 0; k < 8; k++) {
      const ang = r() * Math.PI * 2, rr = Math.sqrt(r()) * t.w * 0.22
      const x = Math.sin(t.az * D2R) * t.dist + Math.cos(ang) * rr, z = Math.cos(t.az * D2R) * t.dist + Math.sin(ang) * rr
      out.push([x, yFor(top + t.w * 0.08 * r(), camAlt, Math.hypot(x, z)), z, t.w * (0.12 + 0.1 * r()), 1, r(), 1, 1, 1, 1.0, 1])
    }
    // anvil: a flat spread of wide thin puffs at the top
    const an = Math.round(14 * t.anvil * quality)
    for (let k = 0; k < an; k++) {
      const ang = r() * Math.PI * 2, rr = (0.4 + 0.9 * Math.sqrt(r())) * t.w * (0.7 + t.anvil)
      const x = Math.sin(t.az * D2R) * t.dist + Math.cos(ang) * rr, z = Math.cos(t.az * D2R) * t.dist + Math.sin(ang) * rr * 0.8
      out.push([x, yFor(top - t.w * 0.05 + (r() - 0.5) * 1.4, camAlt, Math.hypot(x, z)), z, t.w * (0.18 + 0.18 * r()), 0.95, r(), 1, 1.8, 0.45, 0.7, 0.9])
    }
  }

  // ---- high streaky cloud: long thin sheared wisps filling the upper third of the sky, fanning with azimuth
  const st = comp.streaks
  for (let i = 0; i < st.count * 1.8 * quality; i++) {
    const az = (r() - 0.5) * 150
    const el = (6 + 26 * Math.pow(r(), 0.8)) * D2R        // elevation above the horizontal, 6..32 deg
    const alt = st.height + 14 + r() * 30                    // 37..59 km above the 1-bar level
    const d = Math.min(520, Math.max(85, (alt - camAlt) / Math.tan(el)))
    const rad = d * (0.05 + 0.06 * r())
    const sh = st.shear * (0.5 + r()) * (az / 60)
    out.push([Math.sin(az * D2R) * d, yFor(alt, camAlt, d), Math.cos(az * D2R) * d, rad, 1, r(), 2, 5 + 8 * r(), 0.07 + 0.07 * r(), (sh + (r() - 0.5) * 4) * D2R, 0.45 + 0.5 * r(), 1])
  }

  // ---- the veil: mid-layer cloud the low Sun glows from behind. Offsets (km) are in the plane across the Sun's direction.
  const vl = comp.veil
  const vn = Math.round(18 * quality)
  for (let i = 0; i < vn; i++) {
    const x = (r() - 0.5) * 95 + (vl.az || 0) * 1.5
    const y = -36 + r() * 22 - Math.abs(x) * 0.12
    const rad = 8 + 9 * r()
    out.push([x, y, 85 + r() * 18, rad, 0.5 + 0.5 * r(), r(), 3, 1.1, 0.8, 0, (0.22 + 0.3 * r()) * vl.thickness, 1])
  }
  return out
}

/** Pack into typed arrays sorted back to front (largest horizontal+vertical distance first), for instancing. */
export function packPuffs(list, extra = []) {
  const all = list.concat(extra)
  all.sort((a, b) => Math.hypot(b[0], b[1], b[2]) - Math.hypot(a[0], a[1], a[2]))
  const n = all.length
  const A = { n, center: new Float32Array(n * 3), size: new Float32Array(n * 4), shape: new Float32Array(n * 4) }
  all.forEach((p, i) => {
    A.center.set([p[0], p[1], p[2]], i * 3)
    A.size.set([p[3], p[4], p[5], p[6]], i * 4)
    A.shape.set([p[7], p[8], p[9], p[10]], i * 4)
  })
  return A
}
