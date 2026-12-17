// Jupiter's rotation, the Great Red Spot's drift, the Galilean moons and their shadows.
// Real: rotation periods, moon positions (astronomy-engine JupiterMoons), Sun and Earth geometry.
// Approximate: the Great Red Spot's current longitude (a config value plus a constant drift), the
// belt/zone shear profile (shaped to be calm), and every cloud feature that is not the Spot.
import * as Astronomy from 'astronomy-engine'
import { sceneFrame } from '../../modes/globe/geo.js'

const D2R = Math.PI / 180
const mod = (a, n) => ((a % n) + n) % n
export const AU_KM = 149597870.7
export const JUP_R_KM = 69911 // the globe's unit sphere (mean radius)

// Rotation periods (seconds). System III is the planet's radio/magnetic frame (the IAU frame the globe uses).
export const PERIOD_III_S = 9 * 3600 + 55 * 60 + 29.7
export const PERIOD_II_S = 9 * 3600 + 55 * 60 + 40.632 // temperate belts and zones, where the Great Red Spot lives
export const PERIOD_I_S = 9 * 3600 + 50 * 60 + 30.003 // the equatorial band
export const rateDegPerDay = (periodS) => (360 * 86400) / periodS
export const RATE_III = rateDegPerDay(PERIOD_III_S) // 870.5366 deg/day
export const RATE_II = rateDegPerDay(PERIOD_II_S) // 870.2700
export const RATE_I = rateDegPerDay(PERIOD_I_S) // 877.9000
const DAY_MS = 86400000

/** Planet rotation (degrees, east) between two moments, in the System III frame. */
export const rotationDeg = (ms0, ms1) => ((ms1 - ms0) / DAY_MS) * RATE_III

// ---- Great Red Spot: approximate ------------------------------------------------------------------------
// Measured: 66 deg System II on 2024-12-13, drifting about +21 deg/year (JGRS / Great Red Spot Transits 2025 sheet).
// Frame link (approximate): System III minus System II was 147.6 deg on that date and grows by RATE_III - RATE_II per day;
// this agrees with the 0.32 deg/day System III drift reported by Simon et al. (2024).
export const GRS = {
  lonII: 66, epochMs: Date.UTC(2024, 11, 13), driftDegPerYear: 21, lat: -20.5, IIIminusII: 147.6,
  // where the Spot sits in the bundled Cassini map (December 2000), east longitude, measured from the image
  texLat: -20.3, texLonE: -48.75,
}
export const grsLonII = (ms) => mod(GRS.lonII + ((ms - GRS.epochMs) / DAY_MS) * (GRS.driftDegPerYear / 365.25), 360)
/** System III longitude, increasing westward (the amateur convention), degrees. */
export const grsLonIIIW = (ms) => mod(grsLonII(ms) + GRS.IIIminusII + ((ms - GRS.epochMs) / DAY_MS) * (RATE_III - RATE_II), 360)
/** East longitude in the globe's frame, -180..180. */
export const grsLonE = (ms) => { const e = mod(-grsLonIIIW(ms), 360); return e > 180 ? e - 360 : e }
/** The Spot's drift relative to System III, degrees/day east (negative = it falls behind the planet's rotation). */
export const GRS_RATE_E = -((RATE_III - RATE_II) + GRS.driftDegPerYear / 365.25)

// ---- Differential rotation (the shear), mirrored in the shader ------------------------------------------
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** East degrees/day relative to System III at a latitude: equatorial band fast, belts at the Spot's pace, poles slower. */
export function bandRate(latDeg) {
  const a = Math.abs(latDeg)
  const eq = 1 - smooth(6, 15, a)
  const mid = GRS_RATE_E - 1.2 * smooth(40, 75, a)
  return (RATE_I - RATE_III) * eq + mid * (1 - eq)
}
/** Texture-to-body longitude shift (east degrees) at a latitude, `days` after the anchor moment. */
export const bandShift = (latDeg, days, shift0 = 0) => shift0 + bandRate(latDeg) * days
/** The rigid shift that puts the map's Great Red Spot at its approximate current longitude. */
export const grsShift0 = (ms) => { let d = grsLonE(ms) - GRS.texLonE; d = mod(d + 180, 360) - 180; return d }

// ---- Galilean moons --------------------------------------------------------------------------------------
export const MOONS = [
  { id: 'io', name: 'Io', radiusKm: 1821.6, color: [1.0, 0.78, 0.32], orbitDays: 1.769, text: 'The most volcanic world known. Sulphur lava lakes and plumes colour it yellow and orange, and its tides are raised by Jupiter and its sisters.', num: '421,700 km from Jupiter, orbit 1.77 days' },
  { id: 'europa', name: 'Europa', radiusKm: 1560.8, color: [0.93, 0.9, 0.84], orbitDays: 3.551, text: 'A smooth ice shell, cracked with brown lines, over a deep salty ocean that may hold more water than all of Earth\'s.', num: '671,000 km from Jupiter, orbit 3.55 days' },
  { id: 'ganymede', name: 'Ganymede', radiusKm: 2634.1, color: [0.66, 0.6, 0.54], orbitDays: 7.155, text: 'The largest moon in the Solar System, bigger than Mercury, and the only one with a magnetic field of its own.', num: '1,070,000 km from Jupiter, orbit 7.15 days' },
  { id: 'callisto', name: 'Callisto', radiusKm: 2410.3, color: [0.32, 0.29, 0.27], orbitDays: 16.69, text: 'An ancient, dark, cratered ball of ice and rock. Nothing has resurfaced it in billions of years.', num: '1,883,000 km from Jupiter, orbit 16.7 days' },
]

/** Moon positions relative to Jupiter in J2000 equatorial axes, in Jupiter radii. */
export function moonPositionsEqj(date) {
  const m = Astronomy.JupiterMoons(date)
  const k = AU_KM / JUP_R_KM
  return MOONS.map((mo) => { const s = m[mo.id]; return [s.x * k, s.y * k, s.z * k] })
}
const unit = (v) => { const n = Math.hypot(...v) || 1; return [v[0] / n, v[1] / n, v[2] / n] }
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** Unit vectors from Jupiter to the Sun and to the Earth, J2000 equatorial. */
export function sunEarthDirs(date) {
  const h = Astronomy.HelioVector(Astronomy.Body.Jupiter, date)
  const g = Astronomy.GeoVector(Astronomy.Body.Jupiter, date, false)
  return { sun: unit([-h.x, -h.y, -h.z]), earth: unit([-g.x, -g.y, -g.z]) }
}

/** Where a moon's shadow lands on the cloud tops: unit vector, or null. `m` and `sun` in any common frame, radii. */
export function shadowPoint(m, sun) {
  const ms = dot(m, sun)
  const disc = ms * ms - dot(m, m) + 1
  if (disc < 0) return null
  const t = ms - Math.sqrt(disc)
  if (t <= 0) return null
  return [m[0] - t * sun[0], m[1] - t * sun[1], m[2] - t * sun[2]]
}

/** Moons and shadows in the globe's body-fixed scene axes, plus whether each is eclipsed by Jupiter. */
export function moonScene(date) {
  const f = sceneFrame('jupiter', date)
  const { sun } = sunEarthDirs(date)
  const sunS = f(sun)
  return moonPositionsEqj(date).map((p, i) => {
    const pos = f(p)
    const sh = shadowPoint(pos, sunS)
    const along = dot(pos, sunS)
    const perp = Math.sqrt(Math.max(0, dot(pos, pos) - along * along))
    return { ...MOONS[i], pos, shadow: sh, eclipsed: along < 0 && perp < 1 }
  })
}

/**
 * Transits and shadow transits as seen from Earth, for Io and Europa (or any moon ids), between `date` and `hours` later.
 * Steps of `stepMin` minutes: start and end are good to about that. Returns [{ kind, moon, start, end }] sorted by start.
 */
export function jovianEvents(date, hours = 72, { moons = ['io', 'europa'], stepMin = 3 } = {}) {
  const out = []
  const open = {}
  const t0 = date.getTime()
  const n = Math.ceil((hours * 60) / stepMin)
  for (let i = 0; i <= n; i++) {
    const d = new Date(t0 + i * stepMin * 60000)
    const { sun, earth } = sunEarthDirs(d)
    const pos = moonPositionsEqj(d)
    MOONS.forEach((mo, k) => {
      if (!moons.includes(mo.id)) return
      const m = pos[k]
      const e = dot(m, earth)
      const perp = Math.sqrt(Math.max(0, dot(m, m) - e * e))
      const tr = e > 0 && perp < 1 + mo.radiusKm / JUP_R_KM
      const sp = shadowPoint(m, sun)
      const sh = !!sp && dot(sp, earth) > 0.02
      for (const [kind, on] of [['transit', tr], ['shadow', sh]]) {
        const key = kind + mo.id
        if (on && !open[key]) open[key] = d
        else if (!on && open[key]) { out.push({ kind, moon: mo.id, start: open[key], end: d }); delete open[key] }
      }
    })
  }
  for (const key of Object.keys(open)) { // still going at the end of the window
    const kind = key.startsWith('transit') ? 'transit' : 'shadow'
    out.push({ kind, moon: key.slice(kind.length), start: open[key], end: null })
  }
  return out.sort((a, b) => a.start - b.start)
}

/** Sub-Earth point on Jupiter in the globe's frame (lat, east lon): put the camera here to see what a telescope sees. */
export function subEarthPoint(date) {
  const { earth } = sunEarthDirs(date)
  const e = sceneFrame('jupiter', date)(earth)
  return { lat: Math.asin(Math.max(-1, Math.min(1, e[1]))) / D2R, lon: Math.atan2(-e[2], e[0]) / D2R }
}

// ---- Magnetic field (for the aurora): approximate dipole ---------------------------------------------------
export const MAG = { tiltDeg: 9.6, northLonW: 202 } // north magnetic pole: 9.6 deg off the rotation axis toward System III 202 W
export const magNorth = () => {
  const lat = (90 - MAG.tiltDeg) * D2R, lon = -MAG.northLonW * D2R // east longitude
  return [Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)] // globe scene axes (see geo.toVec3)
}
