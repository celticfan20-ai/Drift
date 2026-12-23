// Where the Pleiades are: in space (parsecs from the Sun, J2000 equatorial axes) and in your sky.
import * as Astronomy from 'astronomy-engine'
import { NAMED, HOST } from './pleiades.data.js'

const D = Math.PI / 180, MIN = 60000, HOUR = 60 * MIN
export const LY = 3.261564, AU_PC = 206264.806
export const dirOf = (ra, dec) => [Math.cos(dec * D) * Math.cos(ra * D), Math.cos(dec * D) * Math.sin(ra * D), Math.sin(dec * D)]
export const placeOf = ({ ra, dec, pc }) => dirOf(ra, dec).map((v) => v * pc)
export const CENTRE = { ra: 56.75, dec: 24.12, pc: 135.3 }
export const STARS7 = Object.fromEntries(Object.entries(NAMED).map(([k, v]) => [k, { ...v, name: k, p: placeOf(v), M: v.mag - 5 * Math.log10(v.pc / 10) }]))
export const HOST_P = placeOf(HOST)
/** Brightness (magnitude) of a star of absolute magnitude M from pc parsecs away. */
export const magAt = (M, pc) => M + 5 * Math.log10(pc / 10)
/** Steps toward sky east and north at a direction. */
export const eastNorth = (ra, dec) => [[-Math.sin(ra * D), Math.cos(ra * D), 0], [-Math.sin(dec * D) * Math.cos(ra * D), -Math.sin(dec * D) * Math.sin(ra * D), Math.cos(dec * D)]]

/** The horizon at a place and moment, as directions among the stars: { north, west, up }. */
export function horizonAt(date, { lat, lon }) {
  const m = Astronomy.Rotation_HOR_EQJ(Astronomy.MakeTime(date), new Astronomy.Observer(lat, lon, 0)), t = Astronomy.MakeTime(date)
  const v = (x, y, z) => { const r = Astronomy.RotateVector(m, new Astronomy.Vector(x, y, z, t)); return [r.x, r.y, r.z] }
  return { north: v(1, 0, 0), west: v(0, 1, 0), up: v(0, 0, 1) }
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** Height and compass bearing (deg, from north through east) of a direction, without the lift air gives near the horizon. */
export const altAzOf = (d, h) => ({ alt: Math.asin(Math.max(-1, Math.min(1, dot(d, h.up)))) / D, az: ((Math.atan2(-dot(d, h.west), dot(d, h.north)) / D) + 360) % 360 })
const C = dirOf(CENTRE.ra, CENTRE.dec)
export const pleiadesAt = (date, here) => altAzOf(C, horizonAt(date, here))
export function sunAltAt(date, { lat, lon }) {
  const o = new Astronomy.Observer(lat, lon, 0), e = Astronomy.Equator(Astronomy.Body.Sun, date, o, true, true)
  return Astronomy.Horizon(date, o, e.ra, e.dec).altitude
}
export const DARK = -12 // the Sun this far down: dark enough for the cluster

const after = (d, ms) => new Date(d.getTime() + ms)
/** The first moment f() is true from `date` on, to the minute, or null. */
function first(date, f, hours, step = 10 * MIN) {
  if (f(date)) return date
  for (let ms = step; ms <= hours * HOUR; ms += step) if (f(after(date, ms))) { let a = ms - step, b = ms; while (b - a > MIN) { const m = (a + b) / 2; if (f(after(date, m))) b = m; else a = m } return after(date, b) }
  return null
}
const RISE = -0.5 // air lifts them by about half a degree at the horizon
export const nextRise = (date, here) => { const up = (d) => pleiadesAt(d, here).alt > RISE, down = up(date) ? first(date, (d) => !up(d), 25) : date; return down && first(down, up, 25) }

/**
 * The sky to show: now if it is dark, else the next darkness. { date, live, alt, az, up, rise, visible, never }
 * rise: when they next come up (if they are down). visible: the next moment they are up in a dark sky, when that is not already so.
 */
export function mySky(now, here) {
  const dark = (d) => sunAltAt(d, here) < DARK, date = dark(now) ? now : first(now, dark, 30) || now
  const a = pleiadesAt(date, here), up = a.alt > RISE
  const out = { date, live: date === now, dark: dark(date), ...a, up, rise: up ? null : nextRise(date, here), visible: null }
  const seen = (d) => pleiadesAt(d, here).alt > 5 && dark(d)
  if (!seen(date)) { // in spring the Sun is in the way for weeks: look ahead day by day
    out.visible = first(date, seen, 30)
    for (let n = 1; !out.visible && n < 130; n++) out.visible = first(after(date, n * 24 * HOUR), seen, 24, 30 * MIN)
  }
  return out
}

/** Tonight's stretch with the cluster well up in a dark sky: { start, end, active, alt } or null. */
export function wellPlaced(date, here, hours = 24) {
  const top = 90 - Math.abs(here.lat - CENTRE.dec), need = Math.min(35, top - 8); if (need < 12) return null
  const good = (d) => pleiadesAt(d, here).alt > need && sunAltAt(d, here) < DARK
  const start = first(date, good, hours); if (!start) return null
  const end = first(start, (d) => !good(d), 16); if (!end || end - start < 30 * MIN) return null
  return { start, end, active: start === date, alt: pleiadesAt(start, here).alt }
}
