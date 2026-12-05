import * as Astronomy from 'astronomy-engine'
import { getSite, bodyFrames, toHorizon, sunVector, vec, BODY, sunAtSite } from './site.js'
import { AU_KM } from './constants.js'

/**
 * Things in another world's sky beyond the Sun, stars and Earth:
 *   - planets (Venus, Jupiter, Saturn) with a magnitude from their phase,
 *   - Phobos and Deimos on a simple circular-orbit model (see MOONS),
 *   - the Milky Way's orientation (galactic frame in the site's horizon frame).
 * Everything uses the same IAU rotation path as starsAtSite().
 */

const D2R = Math.PI / 180
const R2D = 180 / Math.PI
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a) => Math.hypot(a[0], a[1], a[2])
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k]

// ---------------------------------------------------------------------------
// Planets
// ---------------------------------------------------------------------------
export const PLANETS = [
  { id: 'venus', name: 'Venus', body: Astronomy.Body.Venus, color: [1.0, 0.96, 0.86] },
  { id: 'jupiter', name: 'Jupiter', body: Astronomy.Body.Jupiter, color: [1.0, 0.93, 0.8] },
  { id: 'saturn', name: 'Saturn', body: Astronomy.Body.Saturn, color: [1.0, 0.89, 0.68] },
]

/**
 * Apparent visual magnitude from heliocentric distance r, observer distance d (AU), phase
 * angle alpha (deg). Mallama & Hilton (2018) disc + phase terms. Saturn includes the rings'
 * tilt (sinB = sine of the saturnicentric latitude of the observer).
 */
export function planetMagnitude(id, r, d, alphaDeg, sinB = 0) {
  const a = alphaDeg
  const dist = 5 * Math.log10(r * d)
  if (id === 'venus') return -4.384 - 1.044e-3 * a + 3.687e-4 * a ** 2 - 2.814e-6 * a ** 3 + 8.938e-9 * a ** 4 + dist
  if (id === 'jupiter') return -9.395 - 3.7e-4 * a + 6.16e-4 * a ** 2 + dist
  if (id === 'saturn') return -8.914 - 1.825 * Math.abs(sinB) + 0.026 * a - 0.378 * Math.abs(sinB) * Math.exp(-2.25 * a) + dist
  throw new Error(`no magnitude for ${id}`)
}

/** Heliocentric position of a planet seen from `observerHelio` (AU vectors) -> magnitude etc. */
export function planetSeenFrom(p, date, observerHelio) {
  const hp = vec(Astronomy.HelioVector(p.body, date))
  const v = sub(hp, observerHelio)
  const r = len(hp), d = len(v), ro = len(observerHelio)
  const cosA = (r * r + d * d - ro * ro) / (2 * r * d)
  const alpha = Math.acos(Math.min(1, Math.max(-1, cosA))) * R2D
  let sinB = 0
  if (p.id === 'saturn') {
    const ax = Astronomy.RotationAxis(p.body, date)
    const a = ax.ra * 15 * D2R, de = ax.dec * D2R
    const pole = [Math.cos(de) * Math.cos(a), Math.cos(de) * Math.sin(a), Math.sin(de)]
    sinB = dot(pole, scale(v, -1 / d))
  }
  return { v, r, d, alphaDeg: alpha, magnitude: planetMagnitude(p.id, r, d, alpha, sinB) }
}

/** Venus, Jupiter and Saturn as seen from a site: altitude/azimuth, magnitude (ESTIMATED), phase. */
export function planetsFromSite(placeId, date = new Date()) {
  const s = getSite(placeId)
  const R = bodyFrames(s.body, date).toBF
  const obs = vec(Astronomy.HelioVector(BODY[s.body], date))
  return PLANETS.map((p) => {
    const g = planetSeenFrom(p, date, obs)
    const { alt, az } = toHorizon(R(g.v), s.lat, s.lonEast)
    return { id: p.id, name: p.name, color: p.color, alt, az, magnitude: g.magnitude, phaseAngleDeg: g.alphaDeg, distanceAU: g.d, distanceKm: g.d * AU_KM }
  })
}

// ---------------------------------------------------------------------------
// Phobos and Deimos
// ---------------------------------------------------------------------------
const MARS_R_KM = 3389.5 // mean radius
const SUN_MAG = -26.74 // at 1 AU

/**
 * Circular, slightly inclined orbits in Mars's equatorial frame. Real: semi-major axis,
 * period, direction of travel (prograde), radius, albedo. Modelled: eccentricity is ignored
 * (Phobos 0.015, Deimos 0.0003: at most ~2 minutes of timing for Phobos), the orbit plane's
 * slow precession is ignored, and the phase of each moon at J2000 is an ARBITRARY epoch (no
 * ephemeris is shipped), so *where in its orbit a moon is right now is not the real position*.
 * Rise/set direction, rate, size, brightness and phase geometry are physical.
 */
export const MOONS = {
  phobos: { id: 'phobos', name: 'Phobos', aKm: 9376, periodDays: 0.31891023, inclDeg: 1.08, lon0Deg: 40, radiusKm: 11.1, albedo: 0.07, color: [0.95, 0.9, 0.84] },
  deimos: { id: 'deimos', name: 'Deimos', aKm: 23463.2, periodDays: 1.26244, inclDeg: 1.79, lon0Deg: 215, radiusKm: 6.2, albedo: 0.08, color: [0.95, 0.91, 0.86] },
}
const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0)
const MARS_SIDEREAL_DAY_S = 88642.6635

/** A moon's position in Mars's equatorial inertial frame (km). */
function moonInertial(m, tMs) {
  const th = (m.lon0Deg + (360 * (tMs - J2000_MS)) / 86400000 / m.periodDays) * D2R
  const i = m.inclDeg * D2R
  return [m.aKm * Math.cos(th), m.aKm * Math.sin(th) * Math.cos(i), m.aKm * Math.sin(th) * Math.sin(i)]
}

const siteBF = (s) => {
  const phi = s.lat * D2R, lam = s.lonEast * D2R
  return [MARS_R_KM * Math.cos(phi) * Math.cos(lam), MARS_R_KM * Math.cos(phi) * Math.sin(lam), MARS_R_KM * Math.sin(phi)]
}

function discOverlapFraction(sepDeg, rBig, rSmall) {
  // fraction of the big disc covered by the small disc
  if (sepDeg >= rBig + rSmall) return 0
  if (sepDeg <= Math.abs(rBig - rSmall)) return rSmall >= rBig ? 1 : (rSmall * rSmall) / (rBig * rBig)
  const d = sepDeg
  const a1 = Math.acos((d * d + rBig * rBig - rSmall * rSmall) / (2 * d * rBig))
  const a2 = Math.acos((d * d + rSmall * rSmall - rBig * rBig) / (2 * d * rSmall))
  const area = rBig * rBig * a1 + rSmall * rSmall * a2 - 0.5 * Math.sqrt((-d + rBig + rSmall) * (d + rBig - rSmall) * (d - rBig + rSmall) * (d + rBig + rSmall))
  return area / (Math.PI * rBig * rBig)
}

/** Both moons from a Mars site: alt/az, size, phase, magnitude (ESTIMATED), eclipse, Sun overlap. */
export function moonsFromSite(placeId, date = new Date()) {
  const s = getSite(placeId)
  if (s.body !== 'mars') return []
  const f = bodyFrames('mars', date)
  const sunBF = (() => { const v = f.toBF(sunVector('mars', date)); return scale(v, 1 / len(v)) })()
  const sunAU = len(sunVector('mars', date))
  const sunInfo = sunAtSite(placeId, date)
  const o = siteBF(s)
  return Object.values(MOONS).map((m) => {
    const p = f.toBodyFixed(moonInertial(m, date.getTime()))
    const topo = sub(p, o)
    const d = len(topo)
    const { alt, az } = toHorizon(topo, s.lat, s.lonEast)
    const cosA = dot(sunBF, scale(topo, -1 / d)) // at the moon: Sun direction vs direction back to the observer
    const alpha = Math.acos(Math.min(1, Math.max(-1, cosA)))
    const lambert = (Math.sin(alpha) + (Math.PI - alpha) * Math.cos(alpha)) / Math.PI
    // eclipsed when inside Mars's cylindrical shadow (penumbra ~ 3 % of the radius, soft edge)
    const along = dot(p, sunBF)
    const perp = len(sub(p, scale(sunBF, along)))
    const eclipse = along < 0 ? Math.min(1, Math.max(0, (MARS_R_KM * 1.03 - perp) / (MARS_R_KM * 0.06))) : 0
    const magnitude = SUN_MAG + 5 * Math.log10(sunAU) - 2.5 * Math.log10(Math.max(1e-9, m.albedo * (m.radiusKm / d) ** 2 * lambert * (1 - 0.97 * eclipse)))
    const angDiam = 2 * Math.atan(m.radiusKm / d) * R2D
    // overlap with the Sun's disc (angles in this site's horizon frame)
    const sunDir = (() => { const c = Math.cos(sunInfo.alt * D2R); return [c * Math.sin(sunInfo.az * D2R), Math.sin(sunInfo.alt * D2R), c * Math.cos(sunInfo.az * D2R)] })()
    const md = (() => { const c = Math.cos(alt * D2R); return [c * Math.sin(az * D2R), Math.sin(alt * D2R), c * Math.cos(az * D2R)] })()
    const sepDeg = Math.acos(Math.min(1, Math.max(-1, dot(sunDir, md)))) * R2D
    const coverage = alt > -0.3 && sunInfo.alt > -0.5 ? discOverlapFraction(sepDeg, sunInfo.angularDiameterDeg / 2, angDiam / 2) : 0
    return {
      id: m.id, name: m.name, color: m.color, alt, az, distanceKm: d, angularDiameterDeg: angDiam,
      phaseAngleDeg: alpha * R2D, illuminatedFraction: (1 + Math.cos(alpha)) / 2, magnitude, eclipsed: eclipse > 0.5,
      sunSeparationDeg: sepDeg, sunCoverage: coverage, inTransit: coverage > 0 && sepDeg < sunInfo.angularDiameterDeg / 2 + angDiam / 2,
      aboveHorizon: alt > 0,
    }
  })
}

/**
 * Transits of the Sun by a moon seen from a site, found by scanning. Fast path: the Sun's
 * J2000 direction is interpolated per sol and the moon/site geometry is analytic, so a whole
 * Mars year scans in a few seconds; each hit is then re-checked with moonsFromSite().
 * Returns [{ moon, start, end, minSepDeg, coverage, at }] for transits with the Sun up.
 */
export function findTransits(placeId, moonId, from, { sols = 3, stepS = 20 } = {}) {
  const s = getSite(placeId)
  const m = MOONS[moonId]
  const o = siteBF(s)
  const solMs = 88775244
  const out = []
  const t0 = from.getTime()
  const tEnd = t0 + sols * solMs
  const sunR = (sunAtSite(placeId, from).angularDiameterDeg / 2) * D2R
  const hit = (t, fr, sunIn0, sunIn1, tt0, tt1) => {
    const k = (t - tt0) / (tt1 - tt0)
    const sIn = [0, 1, 2].map((i) => sunIn0[i] + (sunIn1[i] - sunIn0[i]) * k)
    const sl = len(sIn)
    const sunInert = scale(sIn, 1 / sl)
    const W = ((fr.W0 + ((t - fr.t0) / 1000) * (360 / MARS_SIDEREAL_DAY_S) * D2R) % (2 * Math.PI))
    const rot = (v) => [Math.cos(W) * v[0] + Math.sin(W) * v[1], -Math.sin(W) * v[0] + Math.cos(W) * v[1], v[2]]
    const pBF = rot(moonInertial(m, t))
    const sBF = rot(sunInert)
    const topo = sub(pBF, o)
    const d = len(topo)
    const cs = dot(scale(topo, 1 / d), sBF)
    const sep = Math.acos(Math.min(1, Math.max(-1, cs)))
    // up at the site = o / |o|; both Sun and moon above the horizon
    const up = scale(o, 1 / len(o))
    const moonUp = dot(topo, up) / d > 0
    const sunUp = dot(sBF, up) > 0
    return { sep, mr: Math.atan(m.radiusKm / d), moonUp, sunUp }
  }
  // per-sol chunks: interpolate the Sun's inertial direction between chunk ends
  const chunk = solMs / 2
  for (let c0 = t0; c0 < tEnd; c0 += chunk) {
    const c1 = c0 + chunk
    const fa = bodyFrames('mars', new Date(c0))
    const fb = bodyFrames('mars', new Date(c1))
    const sa = fa.toInertial(sunVector('mars', new Date(c0)))
    const sb = fb.toInertial(sunVector('mars', new Date(c1)))
    const fr = { W0: fa.W, t0: c0 }
    // W is linear in time between the sampled ends (unwrapped from c0)
    let best = null
    for (let t = c0; t < c1; t += stepS * 1000) {
      const h = hit(t, fr, sa, sb, c0, c1)
      if (h.moonUp && h.sunUp && h.sep < h.mr + sunR) {
        if (!best) best = { start: t, end: t, minSep: h.sep, at: t, mr: h.mr }
        best.end = t
        if (h.sep < best.minSep) { best.minSep = h.sep; best.at = t }
      } else if (best) { out.push(best); best = null }
    }
    if (best) out.push(best)
  }
  // merge adjacent chunk boundary duplicates, then verify with the exact model
  const merged = []
  for (const h of out.sort((a, b) => a.start - b.start)) {
    const last = merged[merged.length - 1]
    if (last && h.start - last.end <= stepS * 1500) { last.end = h.end; if (h.minSep < last.minSep) { last.minSep = h.minSep; last.at = h.at } } else merged.push(h)
  }
  return merged
    .map((h) => {
      const mm = moonsFromSite(placeId, new Date(h.at)).find((x) => x.id === moonId)
      return { moon: moonId, start: new Date(h.start), end: new Date(h.end), at: new Date(h.at), minSepDeg: h.minSep * R2D, coverage: mm.sunCoverage }
    })
    .filter((h) => h.coverage > 0)
}

// ---------------------------------------------------------------------------
// The Milky Way: the galactic frame in a site's horizon frame
// ---------------------------------------------------------------------------
// Galactic axes in J2000 equatorial coordinates (Hipparcos / ESA 1997, vol. 1, sec. 1.5.3):
// toward the galactic centre (l=0,b=0), toward l=90°,b=0, and the north galactic pole.
export const GAL_X = [-0.0548755604, -0.8734370902, -0.4838350155]
export const GAL_Y = [0.4941094279, -0.44482963, 0.7469822445]
export const GAL_Z = [-0.867666149, -0.1980763734, 0.4559837762]

const horizonDir = (alt, az) => [Math.cos(alt * D2R) * Math.sin(az * D2R), Math.sin(alt * D2R), Math.cos(alt * D2R) * Math.cos(az * D2R)]

/**
 * Rows of the matrix that turns a horizon-frame unit vector (x east, y up, z north) into
 * galactic coordinates (x to the centre, y to l=90°, z to the north pole).
 */
export function galacticRowsAtSite(placeId, date = new Date()) {
  const s = getSite(placeId)
  const R = bodyFrames(s.body, date).toBF
  return [GAL_X, GAL_Y, GAL_Z].map((g) => {
    const { alt, az } = toHorizon(R(g), s.lat, s.lonEast)
    return horizonDir(alt, az)
  })
}

/** Galactic longitude/latitude (deg) of a horizon direction, given the rows. */
export function galacticLB(rows, dir) {
  const x = dot(rows[0], dir), y = dot(rows[1], dir), z = dot(rows[2], dir)
  return { l: ((Math.atan2(y, x) * R2D) + 360) % 360, b: Math.asin(Math.max(-1, Math.min(1, z))) * R2D }
}

/** Where the galactic centre is (Sagittarius), as altitude/azimuth. */
export function galacticCentreAtSite(placeId, date = new Date()) {
  const s = getSite(placeId)
  const R = bodyFrames(s.body, date).toBF
  return toHorizon(R(GAL_X), s.lat, s.lonEast)
}

export { horizonDir }
