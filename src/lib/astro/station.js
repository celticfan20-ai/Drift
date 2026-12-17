// The sky and the clock for a fixed point in Jupiter's atmosphere (Station mode).
// Everything is derived from the same frames the Globe uses: scene axes where
// toVec3(lat, lonE) = [cos lat cos lon, sin lat, -cos lat sin lon] is a point on the planet, in units of Jupiter radii.
import * as Astronomy from 'astronomy-engine'
import { toVec3, sunDirection, localSolarHours, wrapLon, fromVec3 } from '../../modes/globe/geo.js'
import { moonScene, MOONS, JUP_R_KM } from './jovian.js'

const D2R = Math.PI / 180
const R2D = 180 / Math.PI
export const SUN_R_KM = 695700
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const len = (a) => Math.hypot(a[0], a[1], a[2])
const unit = (a) => { const n = len(a) || 1; return [a[0] / n, a[1] / n, a[2] / n] }

/** East / north / up unit vectors at a site, in scene axes. */
export function siteFrame(latDeg, lonE) {
  const p = latDeg * D2R, l = lonE * D2R
  return {
    up: toVec3(latDeg, lonE),
    east: [-Math.sin(l), 0, -Math.cos(l)],
    north: [-Math.sin(p) * Math.cos(l), Math.cos(p), Math.sin(p) * Math.sin(l)],
  }
}
export const toENU = (f, v) => [dot(v, f.east), dot(v, f.north), dot(v, f.up)]
export const enuToAzEl = ([e, n, u]) => ({ az: (Math.atan2(e, n) * R2D + 360) % 360, el: Math.asin(u / (Math.hypot(e, n, u) || 1)) * R2D })

/** Sun's distance from Jupiter in km. */
export function sunDistKm(date) { return Astronomy.HelioVector(Astronomy.Body.Jupiter, date).Length() * 149597870.7 }

/** Horizon dip below the horizontal at height h (km): the true horizon sits this far below eye level. */
export const horizonDipDeg = (hKm) => Math.acos(JUP_R_KM / (JUP_R_KM + hKm)) * R2D

/**
 * Overlap of two discs (angular radii r1, r2, centres d apart) as a fraction of disc 1's area.
 * 0 = clear, 1 = disc 1 completely covered.
 */
export function discOverlap(r1, r2, d) {
  if (d >= r1 + r2) return 0
  if (d <= Math.abs(r1 - r2)) return r2 >= r1 ? 1 : (r2 * r2) / (r1 * r1)
  const a1 = Math.acos((d * d + r1 * r1 - r2 * r2) / (2 * d * r1))
  const a2 = Math.acos((d * d + r2 * r2 - r1 * r1) / (2 * d * r2))
  const area = r1 * r1 * (a1 - Math.sin(2 * a1) / 2) + r2 * r2 * (a2 - Math.sin(2 * a2) / 2)
  return Math.min(1, area / (Math.PI * r1 * r1))
}

/**
 * The whole sky at a site and moment: Sun (direction, size), local solar time, the four Galilean moons (direction,
 * size, phase, how much of the Sun they cover). `alt` is km above the 1-bar level.
 */
export function stationSky(site, date, alt = site.altKm ?? 20) {
  const f = siteFrame(site.lat, site.lonE)
  const P = toVec3(site.lat, site.lonE, 1 + alt / JUP_R_KM)
  const sunS = sunDirection('jupiter', date)
  const sunENU = toENU(f, sunS)
  const sun = { ...enuToAzEl(sunENU), enu: sunENU, radiusDeg: Math.asin(SUN_R_KM / sunDistKm(date)) * R2D }
  const sub = fromVec3(sunS)
  const lst = localSolarHours(site.lonE, sub.lon)
  const moons = moonScene(date).map((m) => {
    const r = sub_(m.pos, P)
    const d = len(r) * JUP_R_KM
    const enu = toENU(f, r)
    const ae = enuToAzEl(enu)
    const rad = Math.asin(m.radiusKm / d)
    const toObs = unit(sub_(P, m.pos))
    const cosI = dot(toObs, sunS) // angle at the moon between the Sun and us
    const k = (1 + cosI) / 2
    const sep = Math.acos(Math.min(1, Math.max(-1, dot(unit(enu), unit(sunENU)))))
    const cover = discOverlap(sun.radiusDeg * D2R, rad, sep)
    return { id: m.id, name: m.name, color: m.color, radiusKm: m.radiusKm, distKm: d, enu: unit(enu), az: ae.az, el: ae.el, angRadiusDeg: rad * R2D, phase: k, coversSun: cover, sepDeg: sep * R2D, eclipsedByJupiter: m.eclipsed }
  })
  return { frame: f, sun, lst, moons, sunCover: Math.max(0, ...moons.map((m) => m.coversSun)) }
}
const sub_ = sub

/** Local solar time as hh:mm of this world's own 9.9-hour day (24 equal "Jovian hours"). */
export function lstLabel(h) {
  const hh = Math.floor(h), mm = Math.floor((h - hh) * 60)
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

/** A word for the light, from the Sun's elevation (degrees; the horizon dip is already allowed for by the caller). */
export function lightWord(el) {
  if (el > 20) return 'Day'
  if (el > 4) return 'Golden hour'
  if (el > -1) return 'Sunset'
  if (el > -12) return 'Twilight'
  return 'Night'
}

/**
 * Next time one of the moons covers part of the Sun as seen from the site (sun above the horizon), scanning
 * `hours` ahead. Returns { moon, start, end, peak, total } or null.
 */
export function nextSunEclipse(site, date, hours = 72, stepMin = 3, moons = ['io', 'europa', 'ganymede', 'callisto']) {
  const t0 = date.getTime()
  const eclAt = (ms) => {
    const s = stationSky(site, new Date(ms))
    if (s.sun.el < -1) return { near: false, cover: 0, moon: null }
    let best = { near: false, cover: 0, moon: null }
    for (const m of s.moons) {
      if (!moons.includes(m.id)) continue
      if (m.sepDeg < 2) best.near = true
      if (m.coversSun > best.cover) best = { ...best, cover: m.coversSun, moon: m.id }
    }
    return best
  }
  const n = Math.ceil((hours * 60) / stepMin)
  let i = 0
  const cur = eclAt(t0)
  if (cur.cover > 0.001) { // already under way: step back to its start
    let ms = t0
    while (eclAt(ms - 10000).cover > 0.001 && t0 - ms < 3600000) ms -= 10000
    return finishEclipse(eclAt, ms, t0)
  }
  for (; i <= n; i++) {
    const ms = t0 + i * stepMin * 60000
    const e = eclAt(ms)
    if (!e.near) continue
    // refine around a close pass: 10 s steps over +-(step) minutes
    for (let k = -stepMin * 6; k <= stepMin * 6; k++) {
      const m2 = ms + k * 10000
      if (m2 < t0) continue
      if (eclAt(m2).cover > 0.001) return finishEclipse(eclAt, m2, t0)
    }
    i += Math.ceil(10 / stepMin) // skip the rest of this pass
  }
  return null
}
function finishEclipse(eclAt, start, t0) {
  let ms = start, peak = 0, moon = null
  while (ms - start < 3 * 3600000) {
    const e = eclAt(ms)
    if (e.cover <= 0.001) break
    if (e.cover > peak) { peak = e.cover; moon = e.moon }
    ms += 10000
  }
  return { moon, start: new Date(start), end: new Date(ms), peak, total: peak > 0.999, underway: start <= t0 }
}

// ---- wind and atmosphere readouts -------------------------------------------------------------------------
// Zonal (east-west) cloud-level wind relative to System III, m/s, east positive: a smooth reading of the combined
// Voyager / Cassini / Hubble profile near the equator. Uncertainty about +-20 m/s; see docs/station/RESEARCH.md.
const WIND = [[-30, 5], [-23, -25], [-17, 15], [-10, -5], [-4, 40], [0, 95], [4, 100], [7.5, 105], [10, 60], [13, 20], [16, -10], [19, 25], [23, 140], [27, 40], [32, 5], [40, 0]]
export function zonalWind(latDeg) {
  if (latDeg <= WIND[0][0]) return WIND[0][1]
  for (let i = 0; i < WIND.length - 1; i++) {
    const [a, ua] = WIND[i], [b, ub] = WIND[i + 1]
    if (latDeg <= b) { const t = (latDeg - a) / (b - a); const s = t * t * (3 - 2 * t); return ua + (ub - ua) * s }
  }
  return WIND[WIND.length - 1][1]
}
/** Wind shear dU/dlat (m/s per degree of latitude) from the profile. */
export const windShear = (latDeg) => (zonalWind(latDeg + 0.25) - zonalWind(latDeg - 0.25)) / 0.5

const H_KM = 27
const TEMP = [[60, 112], [30, 125], [14, 140], [0, 165], [-20, 205], [-50, 265]]
/** Pressure (bar) and temperature (K) at altitude above the 1-bar level (TYPICAL values, not live). */
export function atmosphereAt(altKm) {
  const p = Math.exp(-altKm / H_KM)
  let t = TEMP[0][1]
  if (altKm <= TEMP[TEMP.length - 1][0]) t = TEMP[TEMP.length - 1][1]
  for (let i = 0; i < TEMP.length - 1; i++) {
    const [a0, t0] = TEMP[i], [a1, t1] = TEMP[i + 1]
    if (altKm <= a0 && altKm >= a1) t = t0 + ((altKm - a0) / (a1 - a0)) * (t1 - t0)
  }
  return { pressureBar: p, tempK: t }
}

/** Light at Jupiter as a fraction of Earth's (inverse-square in the Sun's distance). */
export const lightVsEarth = (date) => 1 / (sunDistKm(date) / 149597870.7) ** 2
/** Distance Jupiter-Earth in km and one-way light time in minutes. */
export function earthDist(date) {
  const g = Astronomy.GeoVector(Astronomy.Body.Jupiter, date, false)
  const km = g.Length() * 149597870.7
  return { km, lightMin: km / 299792.458 / 60 }
}
export { MOONS, wrapLon }
