// The Moon's own frame: directions of Earth and Sun as seen from its surface, libration included.
import * as A from 'astronomy-engine'
const KM = 149597870.7, D = Math.PI / 180
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const MOON_R = 1737.4, MOON_GM = 4902.8
/** Rows of the matrix that turns J2000 directions into the Moon-fixed frame (x toward the mean Earth side, z north). */
export function moonMatrix(date) {
  const ax = A.RotationAxis('Moon', date), n = [ax.north.x, ax.north.y, ax.north.z], ra = ax.ra * 15 * D, w = ax.spin * D
  const q = [-Math.sin(ra), Math.cos(ra), 0], m = [n[1] * q[2] - n[2] * q[1], n[2] * q[0] - n[0] * q[2], n[0] * q[1] - n[1] * q[0]] // q: node of the equator, m: 90 degrees on
  const x = q.map((v, i) => v * Math.cos(w) + m[i] * Math.sin(w)), y = m.map((v, i) => v * Math.cos(w) - q[i] * Math.sin(w))
  return [x, y, n]
}
/** Earth and Sun from the Moon's centre: unit vectors in the Moon frame, Earth's distance in km, how much of Earth is lit (0..1). */
export function moonSky(date) {
  const M = moonMatrix(date), g = A.GeoVector('Moon', date, true), h = A.HelioVector('Moon', date), t = (v) => M.map((r) => dot(r, v)), u = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l) }
  const earthJ = u([-g.x, -g.y, -g.z]), sunJ = u([-h.x, -h.y, -h.z]), earth = t(earthJ), sun = t(sunJ)
  return { M, earth, sun, km: Math.hypot(g.x, g.y, g.z) * KM, lit: (1 - dot(earthJ, sunJ)) / 2, sunR: 696000 / (Math.hypot(h.x, h.y, h.z) * KM) }
}
export const lonLat = (v) => [Math.atan2(v[1], v[0]) / D, Math.asin(Math.max(-1, Math.min(1, v[2] / Math.hypot(...v)))) / D]
