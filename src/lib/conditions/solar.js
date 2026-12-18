// The Sun at a named place on any world: its direction, its elevation, local solar time, and the next sunrise and
// sunset. Pure: the date is always passed in. Longitudes are planetocentric EAST (see sites.js), scene axes as in
// src/modes/globe/geo.js (+Y = north pole, toVec3 for a place).
//
// How each world's Sun is found:
// - Moon, Mercury, Venus, Mars, Jupiter, Saturn: geo.sunDirection (IAU rotation elements, real positions).
// - Uranus, Neptune: the same IAU method, via astronomy-engine's RotationAxis.
// - Io, Europa: they always keep one face to Jupiter (longitude 0 faces Jupiter), so their frame comes from the
//   moon's real position and velocity around Jupiter (astronomy-engine JupiterMoons).
// - Titan: no orbit model in the app, so the Sun sweeps once per orbit from J2000 (approximate, flagged).
import * as Astronomy from 'astronomy-engine'
import { sunDirection, approxMoonSun, toVec3, fromVec3, wrapLon, mod, clamp, R2D } from '../../modes/globe/geo.js'
import { vec } from '../astro/site.js'

/** Length of one sunrise-to-sunrise day on each world, in Earth hours. */
export const SOLAR_DAY_H = {
  moon: 708.734, mercury: 4222.6, venus: 2802.0, mars: 24.6597, jupiter: 9.9259, saturn: 10.656,
  uranus: 17.24, neptune: 16.11, io: 42.477, europa: 85.30, titan: 382.69,
}
/** Worlds that spin backwards relative to their IAU north pole: the Sun rises in the west there. */
export const RETROGRADE = { venus: true, uranus: true }
/** Worlds whose Sun position here is only approximate. */
export const APPROX_SUN = { titan: true }

const IAU = { uranus: Astronomy.Body.Uranus, neptune: Astronomy.Body.Neptune }
const D2R = Math.PI / 180

// body-fixed (x to lon 0, y to lon 90E, z north) -> scene axes
const toScene = (b) => { const n = Math.hypot(b[0], b[1], b[2]) || 1; return [b[0] / n, b[2] / n, -b[1] / n] }

function iauSun(bodyKey, date) {
  const h = vec(Astronomy.HelioVector(IAU[bodyKey], date))
  const ax = Astronomy.RotationAxis(IAU[bodyKey], date)
  const a = ax.ra * 15 * D2R, d = ax.dec * D2R, W = mod(ax.spin, 360) * D2R
  const r3 = (t, [x, y, z]) => [Math.cos(t) * x + Math.sin(t) * y, -Math.sin(t) * x + Math.cos(t) * y, z]
  const r1 = (t, [x, y, z]) => [x, Math.cos(t) * y + Math.sin(t) * z, -Math.sin(t) * y + Math.cos(t) * z]
  return toScene(r3(W, r1(Math.PI / 2 - d, r3(Math.PI / 2 + a, [-h[0], -h[1], -h[2]]))))
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a) => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n, a[2] / n] }

/** Body frame of a synchronously rotating Galilean moon: x toward Jupiter, z along the orbit pole, y = z × x (trailing side). */
export function galileanFrame(moon, date) {
  const s = Astronomy.JupiterMoons(date)[moon]
  const r = [s.x, s.y, s.z], v = [s.vx, s.vy, s.vz]
  const x = unit([-r[0], -r[1], -r[2]])
  const z = unit(cross(r, v))
  const y = cross(z, x)
  return { x, y, z, distKm: Math.hypot(...r) * 149597870.7 }
}

function galileanSun(moon, date) {
  const f = galileanFrame(moon, date)
  const h = vec(Astronomy.HelioVector(Astronomy.Body.Jupiter, date))
  const s = [-h[0], -h[1], -h[2]]
  return toScene([dot(s, f.x), dot(s, f.y), dot(s, f.z)])
}

/** Unit vector toward the Sun in the world's scene axes, or null for an unknown world. */
export function sunDir(world, date) {
  if (world === 'io' || world === 'europa') return galileanSun(world, date)
  if (IAU[world]) return iauSun(world, date)
  if (world === 'titan') return approxMoonSun(15.945421, date)
  return sunDirection(world, date)
}

/** Local solar time (0..24 h on the world's own clock) at an east longitude, given the sub-solar longitude. */
export function solarHours(world, lonE, subLonE) {
  const dir = RETROGRADE[world] ? -1 : 1
  return mod(12 + (dir * wrapLon(lonE - subLonE)) / 15, 24)
}

/** The Sun at a place: elevation (deg), local solar time (hours of that world's day), sub-solar point, approx flag. */
export function solarAt(world, lat, lonE, date) {
  const s = sunDir(world, date)
  if (!s) return null
  const el = Math.asin(clamp(dot(s, toVec3(lat, lonE)), -1, 1)) * R2D
  const sub = fromVec3(s)
  return { el, hours: solarHours(world, lonE, sub.lon), subLat: sub.lat, subLon: sub.lon, approx: !!APPROX_SUN[world] }
}

/** Earth minutes of clock time per degree of longitude on this world (Earth: 4). The Sun reaches the eastern place
 * first on a normal world, and the western one first on a retrograde one. */
export const earthMinutesPerDegree = (world) => (SOLAR_DAY_H[world] * 60) / 360

/**
 * Next sunrise and sunset at a place (centre of the Sun on a flat horizon), and how many of the next day's hours
 * are in daylight. Scans one full solar day in `steps` steps, then refines each horizon crossing by bisection.
 */
export function sunEventsAt(world, lat, lonE, date, steps = 360) {
  const dayMs = SOLAR_DAY_H[world] * 3600e3
  const up = toVec3(lat, lonE)
  const el = (t) => dot(sunDir(world, new Date(t)), up)
  const t0 = date.getTime(), dt = (dayMs * 1.02) / steps
  let rise = null, set = null, lit = 0, prev = el(t0)
  const nowUp = prev > 0
  const refine = (a, b, fa) => {
    for (let i = 0; i < 26; i++) { const m = (a + b) / 2, fm = el(m); if ((fm > 0) === (fa > 0)) { a = m; fa = fm } else b = m }
    return new Date((a + b) / 2)
  }
  for (let i = 1; i <= steps; i++) {
    const t = t0 + i * dt, cur = el(t)
    if (i * dt <= dayMs && cur > 0) lit++
    if (!rise && prev <= 0 && cur > 0) rise = refine(t - dt, t, prev)
    if (!set && prev > 0 && cur <= 0) set = refine(t - dt, t, prev)
    prev = cur
  }
  const n = Math.floor(dayMs / dt)
  const polar = !rise && !set ? (nowUp ? 'day' : 'night') : null
  return { up: nowUp, rise, set, polar, daylightH: (lit / n) * SOLAR_DAY_H[world], dayH: SOLAR_DAY_H[world] }
}
