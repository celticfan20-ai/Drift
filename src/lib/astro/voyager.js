import * as Astronomy from 'astronomy-engine'
import { AU_KM, C_KM_S, KM_PER_MILE } from './constants.js'
import { lightTimeFromKm } from './distance.js'

/**
 * Approximate distance of Voyager 1 / 2 from Earth — always shown with "≈".
 *
 * Model: the probe sits at heliocentric distance R(t) = R_ref + v·(t − t_ref) along a fixed direction
 * (both are moving almost exactly radially away from the Sun), and Earth's real position comes from
 * astronomy-engine. That captures the yearly wobble in the distance that a plain "distance + speed" line misses.
 *
 * Reference data (checked in src/lib/astro/astro.test.js):
 *  Voyager 1
 *   - NASA/JPL: 25.902 billion km (16.094 billion mi) from Earth = one light-day, at 2026-11-18 10:16:07 UTC
 *     (2:16:07 a.m. PST). Source: NASA Science "Where Are Voyager 1 and 2 Now?" and NASA news release
 *     "NASA's Voyager 1 Makes History Reaching One Light-Day From Earth" (19 Nov 2026).
 *   - JPL Horizons state vector as relayed by WatchSat (2026-10-08 00:00 UTC): 171.99 AU from the Sun,
 *     172.37 AU from Earth, 16.92 km/s relative to the Sun, gaining 3.56 AU/yr.
 *  Voyager 2
 *   - JPL Horizons figures relayed by WatchSat (2026-10-08 00:00 UTC): 144.15 AU from the Sun, 144.06 AU from Earth,
 *     3.17 AU/yr outward.
 *   - Orbinauts' JPL-Horizons-based table: 21 727 061 621 km from Earth at 2026-12-03 18:03:19 UTC.
 *   - NASA's own odometer copy (WatchSat, 14 Oct 2025): 140.81264 AU from Earth (~4 Oct 2025).
 *
 * The direction of each probe (equatorial J2000 RA/Dec) was fitted to those Earth distances. The fit lands on
 * Ophiuchus for Voyager 1 and Pavo for Voyager 2, matching where NASA says they are heading, and reproduces
 * all three Voyager 2 reference distances to ~0.0002 AU. Expect the result to be good to roughly 0.1 %.
 */
const PROBES = {
  1: { name: 'Voyager 1', refDate: Date.UTC(2026, 9, 8), refSunAU: 171.99, auPerYear: 3.56, ra: 258.889, dec: 12.863 },
  2: { name: 'Voyager 2', refDate: Date.UTC(2026, 9, 8), refSunAU: 144.15, auPerYear: 3.17, ra: 303.822, dec: -59.372 },
}
const YEAR_MS = 365.25 * 86400e3

export function voyagerDistance(which, date = new Date()) {
  const p = PROBES[which]
  if (!p) throw new Error('voyagerDistance expects 1 or 2')
  const t = date.getTime()
  const rAU = p.refSunAU + (p.auPerYear * (t - p.refDate)) / YEAR_MS
  const ra = (p.ra * Math.PI) / 180
  const dec = (p.dec * Math.PI) / 180
  const u = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)]
  const e = Astronomy.HelioVector(Astronomy.Body.Earth, date)
  const au = Math.hypot(rAU * u[0] - e.x, rAU * u[1] - e.y, rAU * u[2] - e.z)
  const km = au * AU_KM
  return {
    name: p.name,
    approx: true,
    au,
    km,
    miles: km / KM_PER_MILE,
    sunAu: rAU,
    lightTime: lightTimeFromKm(km),
    oneWaySeconds: km / C_KM_S,
  }
}
