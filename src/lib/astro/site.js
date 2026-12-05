import * as Astronomy from 'astronomy-engine'
import { MARS_SITES } from './mars.js'
import { STARS } from './stars.data.js'
import { AU_KM } from './constants.js'

/**
 * Sky as seen from a point on another world, at any moment.
 *
 * Orientation of the body comes from the IAU Working Group rotation elements
 * (pole right ascension/declination and prime-meridian angle W), as published in
 * Archinal et al. 2018 and exposed by astronomy-engine's RotationAxis().
 * Rotating a J2000 equatorial vector into the body-fixed frame uses the standard
 *   R = R3(W) · R1(90° − δ0) · R3(90° + α0)
 * (Archinal et al., "Report of the IAU Working Group on Cartographic Coordinates
 * and Rotational Elements: 2015", Celest Mech Dyn Astr 130:22).
 * Positions of the Sun and Earth are astronomy-engine's heliocentric VSOP87
 * vectors (no light-time correction; a minute of arc at most).
 */

const D2R = Math.PI / 180
const R2D = 180 / Math.PI
const mod = (x, m) => ((x % m) + m) % m

// ---------------------------------------------------------------------------
// Sites. Mars sites come from MARS_SITES (one source of truth for coordinates).
// Longitudes here are IAU planetocentric EAST longitudes, latitudes planetocentric.
// ---------------------------------------------------------------------------
// Jupiter has no surface; "Drift" floats at the latitude of the Great Red Spot
// (about 22° S planetographic; 19.4° S planetocentric after Jupiter's flattening,
// tan φc = (b/a)² tan φg, b/a = 0.9349) at a fixed System III longitude of 60° W.
// IAU/System III longitude increases westward, so east longitude = −60°.
const JUPITER_GRS_LAT_PG = -22
const jupiterLatPc = Math.atan((0.9349 ** 2) * Math.tan(JUPITER_GRS_LAT_PG * D2R)) * R2D

export const SITES = {
  jezero: { body: 'mars', name: 'Jezero Crater', lat: MARS_SITES.jezero.lat, lonEast: MARS_SITES.jezero.lonEast, daySeconds: 88775.244 },
  gale: { body: 'mars', name: 'Gale Crater', lat: MARS_SITES.gale.lat, lonEast: MARS_SITES.gale.lonEast, daySeconds: 88775.244 },
  jupiter: { body: 'jupiter', name: 'Jupiter, over the Great Red Spot', lat: jupiterLatPc, lonEast: -60, daySeconds: 9.925 * 3600 },
}

export const BODY = { mars: Astronomy.Body.Mars, jupiter: Astronomy.Body.Jupiter, moon: Astronomy.Body.Moon }

export function getSite(id) {
  const s = SITES[id]
  if (!s) throw new Error(`Unknown site: ${id}`)
  return s
}

// IAU J2000-equatorial -> body-fixed rotation, returned as a function.
// Split in two so moons can be placed in the body's (non-rotating) equatorial frame:
// toInertial: J2000 -> body equatorial inertial (z = pole, x = ascending node on the J2000 equator),
// toBodyFixed: that frame -> body-fixed (rotates with W).
export function bodyFrames(bodyKey, date) {
  const ax = Astronomy.RotationAxis(BODY[bodyKey], date)
  const a = ax.ra * 15 * D2R
  const d = ax.dec * D2R
  const W = mod(ax.spin, 360) * D2R
  const r3 = (t, [x, y, z]) => [Math.cos(t) * x + Math.sin(t) * y, -Math.sin(t) * x + Math.cos(t) * y, z]
  const r1 = (t, [x, y, z]) => [x, Math.cos(t) * y + Math.sin(t) * z, -Math.sin(t) * y + Math.cos(t) * z]
  const toInertial = (v) => r1(Math.PI / 2 - d, r3(Math.PI / 2 + a, v))
  const toBodyFixed = (v) => r3(W, v)
  return { toInertial, toBodyFixed, toBF: (v) => toBodyFixed(toInertial(v)), W }
}
export function bodyFrame(bodyKey, date) { return bodyFrames(bodyKey, date).toBF }

// Body-fixed vector -> altitude/azimuth (azimuth clockwise from north) at a site.
export function toHorizon(v, latDeg, lonEastDeg) {
  const phi = latDeg * D2R
  const lam = lonEastDeg * D2R
  const up = [Math.cos(phi) * Math.cos(lam), Math.cos(phi) * Math.sin(lam), Math.sin(phi)]
  const east = [-Math.sin(lam), Math.cos(lam), 0]
  const north = [-Math.sin(phi) * Math.cos(lam), -Math.sin(phi) * Math.sin(lam), Math.cos(phi)]
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const len = Math.hypot(v[0], v[1], v[2])
  const alt = Math.asin(dot(v, up) / len) * R2D
  const az = mod(Math.atan2(dot(v, east), dot(v, north)) * R2D, 360)
  return { alt, az }
}

export const vec = (v) => [v.x, v.y, v.z]
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]

// Direction from the site's world to the Sun / Earth, in J2000 equatorial, AU.
export function sunVector(bodyKey, date) {
  const h = vec(Astronomy.HelioVector(BODY[bodyKey], date))
  return [-h[0], -h[1], -h[2]]
}
function earthVector(bodyKey, date) {
  const e = vec(Astronomy.HelioVector(Astronomy.Body.Earth, date))
  const b = vec(Astronomy.HelioVector(BODY[bodyKey], date))
  return sub(e, b)
}

const SUN_RADIUS_KM = 695700 // IAU 2015 nominal solar radius

/** Where the Sun is, and what time it is by the Sun, at a site. */
export function sunAtSite(placeId, date = new Date()) {
  const s = getSite(placeId)
  const R = bodyFrame(s.body, date)
  const sv = sunVector(s.body, date)
  const bf = R(sv)
  const { alt, az } = toHorizon(bf, s.lat, s.lonEast)
  // sub-solar east longitude; local true solar time = 12 h + (site lon − subsolar lon) / 15°
  const subLon = Math.atan2(bf[1], bf[0]) * R2D
  const hours = mod(12 + (mod(s.lonEast - subLon + 180, 360) - 180) / 15, 24)
  const distKm = Math.hypot(...sv) * AU_KM
  const angularDiameterDeg = 2 * Math.atan(SUN_RADIUS_KM / distKm) * R2D
  return {
    alt, az,
    solarHours: hours, // local TRUE solar time, 0..24 "hours" of this world's day
    angularDiameterDeg,
    distanceAU: distKm / AU_KM,
    state: dayState(alt),
  }
}

/** Day / Golden hour / Twilight / Night, from the Sun's altitude. */
export function dayState(alt) {
  if (alt >= 12) return 'Day'
  if (alt >= 0) return 'Golden hour'
  if (alt >= -12) return 'Twilight'
  return 'Night'
}

/**
 * Next sunrise and sunset after `date` (the moment the Sun's upper limb crosses
 * the horizon, no atmosphere), found by scanning and bisecting. Each event also
 * carries the local solar time on that world's clock.
 */
export function sunEvents(placeId, date = new Date()) {
  const s = getSite(placeId)
  const stepMs = (s.daySeconds * 1000) / 288 // 5 "minutes" of local time
  const limb = (t) => {
    const r = sunAtSite(placeId, new Date(t))
    return r.alt + r.angularDiameterDeg / 2
  }
  const out = { sunrise: null, sunset: null }
  let t = date.getTime()
  let prev = limb(t)
  for (let i = 0; i < 300 && !(out.sunrise && out.sunset); i++) {
    const nt = t + stepMs
    const cur = limb(nt)
    if ((prev < 0) !== (cur < 0)) {
      let lo = t, hi = nt
      for (let k = 0; k < 30; k++) {
        const mid = (lo + hi) / 2
        if ((limb(mid) < 0) === (prev < 0)) lo = mid
        else hi = mid
      }
      const when = new Date((lo + hi) / 2)
      const kind = cur >= 0 ? 'sunrise' : 'sunset'
      if (!out[kind]) out[kind] = { date: when, solarHours: sunAtSite(placeId, when).solarHours }
    }
    t = nt
    prev = cur
  }
  return out
}

/** Earth in this site's sky: altitude/azimuth, distance, phase, and an estimated brightness. */
export function earthFromSite(placeId, date = new Date()) {
  const s = getSite(placeId)
  const R = bodyFrame(s.body, date)
  const ev = earthVector(s.body, date)
  const { alt, az } = toHorizon(R(ev), s.lat, s.lonEast)
  const sv = sunVector(s.body, date)
  const earthSun = vec(Astronomy.HelioVector(Astronomy.Body.Earth, date))
  const rES = Math.hypot(...earthSun)
  const delta = Math.hypot(...ev)
  // phase angle at Earth between the Sun and the observer (the site's world)
  const eToSun = [-earthSun[0], -earthSun[1], -earthSun[2]]
  const eToSite = [-ev[0], -ev[1], -ev[2]]
  const cosA = (eToSun[0] * eToSite[0] + eToSun[1] * eToSite[1] + eToSun[2] * eToSite[2]) / (rES * delta)
  const alpha = Math.acos(Math.min(1, Math.max(-1, cosA)))
  const lambert = (Math.sin(alpha) + (Math.PI - alpha) * Math.cos(alpha)) / Math.PI
  // Earth's absolute magnitude V(1,0) = −3.99 (Astronomical Almanac); Lambert-sphere phase law. An estimate.
  const magnitude = -3.99 + 5 * Math.log10(rES * delta) - 2.5 * Math.log10(Math.max(lambert, 1e-4))
  const elongation = Math.acos(
    (ev[0] * sv[0] + ev[1] * sv[1] + ev[2] * sv[2]) / (Math.hypot(...ev) * Math.hypot(...sv)),
  ) * R2D
  return { alt, az, distanceAU: delta, distanceKm: delta * AU_KM, phaseAngleDeg: alpha * R2D, illuminatedFraction: (1 + Math.cos(alpha)) / 2, magnitude, elongationDeg: elongation, aboveHorizon: alt > 0 }
}

// Pre-computed unit vectors for the catalogue (J2000).
const STAR_VECS = STARS.map(([ra, dec]) => {
  const a = ra * D2R, d = dec * D2R
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)]
})

/**
 * Every catalogued star's altitude/azimuth from the site. Uses the world's real
 * spin axis, so Mars's north pole sits near Deneb, not Polaris. Stars are so far
 * away that no parallax is applied.
 */
export function starsAtSite(placeId, date = new Date(), { minAlt = -90, maxMag = 99 } = {}) {
  const s = getSite(placeId)
  const R = bodyFrame(s.body, date)
  const out = []
  for (let i = 0; i < STARS.length; i++) {
    const [ra, dec, mag, bv, name] = STARS[i]
    if (mag > maxMag) continue
    const { alt, az } = toHorizon(R(STAR_VECS[i]), s.lat, s.lonEast)
    if (alt < minAlt) continue
    out.push({ alt, az, mag, bv, name, ra, dec })
  }
  return out
}

/** The point a world's north pole points at on the sky, J2000 (degrees). */
export function northPoleOf(bodyKey, date = new Date()) {
  const ax = Astronomy.RotationAxis(BODY[bodyKey], date)
  return { raDeg: ax.ra * 15, decDeg: ax.dec }
}

const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest']
const COMPASS_ADJ = ['northern', 'north-eastern', 'eastern', 'south-eastern', 'southern', 'south-western', 'western', 'north-western']
export const compassWord = (az) => COMPASS[Math.round(mod(az, 360) / 45) % 8]
const compassAdj = (az) => COMPASS_ADJ[Math.round(mod(az, 360) / 45) % 8]

/** "Sun 12° above the western horizon" / "Sun 30° below the horizon". */
export function sunWords(alt, az) {
  const a = Math.round(Math.abs(alt))
  if (alt >= 0.5) return `Sun ${a}° above the ${compassAdj(az)} ${a < 20 ? 'horizon' : 'sky'}`
  if (alt > -0.5) return `Sun on the ${compassAdj(az)} horizon`
  return `Sun ${a}° below the horizon`
}

/** 13.5 → "1:30 PM" (this world's 24-"hour" clock, 12-hour style). */
export function formatSolar12(hours) {
  const total = Math.floor(mod(hours, 24) * 60 + 1e-6)
  const h = Math.floor(total / 60) % 24
  const m = total % 60
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
