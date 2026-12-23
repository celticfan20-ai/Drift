// Enceladus as it is at a moment: how it is turned (IAU rotation model), where the Sun and Saturn stand in its sky. Its own frame: x toward longitude 0 (the side that faces Saturn), z north. Distances in its radius, 252.1 km.
import * as A from 'astronomy-engine'
import { sunFrom, toBody } from './bodyframe.js'
const D = Math.PI / 180
export const R_KM = 252.1, SATURN_AT = 238042 / R_KM, SATURN_R = 60268 / R_KM, SPIN = 262.7318996 // deg a day: one turn is one orbit
const POLAR = 0.90204
export function matrix(date) {
  const d = A.MakeTime(date).tt, T = d / 36525, ra = (40.66 - 0.036 * T) * D, de = (83.52 - 0.004 * T) * D, w = ((6.32 + SPIN * d) % 360) * D
  const n = [Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de)], q = [-Math.sin(ra), Math.cos(ra), 0], m = [n[1] * q[2] - n[2] * q[1], n[2] * q[0] - n[0] * q[2], n[0] * q[1] - n[1] * q[0]]
  return [q.map((v, i) => v * Math.cos(w) + m[i] * Math.sin(w)), m.map((v, i) => v * Math.cos(w) - q[i] * Math.sin(w)), n]
}
/** { M, sun, lon, lat, sunR, lit }: Sun direction in its frame, its longitude and latitude there (deg), apparent radius (rad), and how much of the Sun Saturn leaves uncovered (0..1). */
export function sky(date) {
  const M = matrix(date), s = sunFrom('Saturn', date), sun = toBody(M, s.dir), sunR = 695700 / (s.au * 149597870.7)
  const q = [-SATURN_AT / SATURN_R, 0, 0], e = [sun[0], sun[1], sun[2] / POLAR], l = Math.hypot(...e), b = (q[0] * e[0]) / l, near = b < 0 ? Math.sqrt(q[0] ** 2 - b * b) : 9
  const k = Math.min(1, Math.max(0, (near - 0.997) / 0.006))
  return { M, sun, sunR, lon: Math.atan2(sun[1], sun[0]) / D, lat: Math.asin(sun[2]) / D, lit: k * k * (3 - 2 * k) }
}
const FROM = 16.5, TO = 42
/** When the Sun next stands just beside Saturn, after coming out from behind it. active: it does now. */
export function nextBacklit(date) {
  const l = sky(date).lon; if (l < -FROM && l > -TO) return { at: date, active: true }
  return { at: new Date(date.getTime() + ((((l + FROM) % 360) + 360) % 360) / SPIN * 86400000), active: false }
}
