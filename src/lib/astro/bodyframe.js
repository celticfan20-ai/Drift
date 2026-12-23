// Any planet's own turning frame from the IAU rotation model in astronomy-engine.
import * as A from 'astronomy-engine'
const D = Math.PI / 180
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** Rows of the matrix from J2000 directions to the body-fixed frame: x at longitude 0, z along the north pole (east positive). */
export function bodyMatrix(body, date) {
  const ax = A.RotationAxis(body, date), n = [ax.north.x, ax.north.y, ax.north.z], ra = ax.ra * 15 * D, w = ax.spin * D
  const q = [-Math.sin(ra), Math.cos(ra), 0], m = [n[1] * q[2] - n[2] * q[1], n[2] * q[0] - n[0] * q[2], n[0] * q[1] - n[1] * q[0]]
  return [q.map((v, i) => v * Math.cos(w) + m[i] * Math.sin(w)), m.map((v, i) => v * Math.cos(w) - q[i] * Math.sin(w)), n]
}
export const toBody = (M, v) => M.map((r) => dot(r, v))
export const fromBody = (M, v) => [0, 1, 2].map((k) => M[0][k] * v[0] + M[1][k] * v[1] + M[2][k] * v[2])
/** Unit vector from a planet to the Sun (J2000) and the distance in AU. */
export function sunFrom(body, date) { const h = A.HelioVector(body, date), r = Math.hypot(h.x, h.y, h.z); return { dir: [-h.x / r, -h.y / r, -h.z / r], au: r } }
