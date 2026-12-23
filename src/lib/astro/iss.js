// Where the International Space Station is. NASA's trajectory team (TOPO, Johnson Space Center) publishes the planned track as
// position and velocity every four minutes for about 15 days: https://spotthestation.nasa.gov/trajectory_data.cfm
// Between points we use a cubic Hermite curve (good to about 100 m); past the end we integrate the orbit with Earth's
// gravity and its equatorial bulge, which drifts from the truth by the day, and is labelled so.
import * as A from 'astronomy-engine'

const MU = 398600.4418, RE = 6378.137, J2 = 1.08262668e-3, F = 1 / 298.257223563
const D = Math.PI / 180

/** The NASA text file (CCSDS OEM) -> { created, rows: [[ms, x, y, z, vx, vy, vz], …] } in km and km/s, J2000 frame. */
export function parseOem(text) {
  if (!/OBJECT_NAME\s*=\s*ISS/.test(text) || !/REF_FRAME\s*=\s*EME2000/.test(text)) throw new Error('not an ISS J2000 ephemeris')
  const created = /CREATION_DATE\s*=\s*(\S+)/.exec(text)?.[1]
  const rows = []
  for (const line of text.split('\n')) {
    const p = line.trim().split(/\s+/)
    if (p.length < 7 || !/^\d{4}-\d\d-\d\dT/.test(p[0])) continue
    const r = [Date.parse(p[0].slice(0, 23) + 'Z'), ...p.slice(1, 7).map(Number)]
    if (r.every(Number.isFinite) && Math.abs(Math.hypot(r[1], r[2], r[3]) - 6790) < 200) rows.push(r)
  }
  if (rows.length < 10) throw new Error('no track in the file')
  rows.sort((a, b) => a[0] - b[0])
  return { created: created ? new Date(created.slice(0, 23) + 'Z').toISOString() : null, rows }
}

/** Small JSON: metres and mm/s as integers, times as seconds from t0. Keeps at most one point every `step` seconds. */
export function packTrack({ created, rows }, from = -Infinity, to = Infinity, step = 230) {
  const keep = []; let last = -Infinity
  for (const r of rows) if (r[0] >= from && r[0] <= to && r[0] - last >= step * 1000) { keep.push(r); last = r[0] }
  const t0 = keep[0][0]
  return { created, t0, rows: keep.map((r) => [Math.round((r[0] - t0) / 1000), ...r.slice(1, 4).map((v) => Math.round(v * 1000)), ...r.slice(4).map((v) => Math.round(v * 1e6))]) }
}
export const unpackTrack = (p) => ({ created: p.created, rows: p.rows.map((r) => [p.t0 + r[0] * 1000, r[1] / 1000, r[2] / 1000, r[3] / 1000, r[4] / 1e6, r[5] / 1e6, r[6] / 1e6]) })

const acc = ([x, y, z]) => {
  const r2 = x * x + y * y + z * z, r = Math.sqrt(r2), k = -MU / (r2 * r), j = 1.5 * J2 * (RE * RE) / r2, zz = 5 * z * z / r2
  return [k * x * (1 + j * (1 - zz)), k * y * (1 + j * (1 - zz)), k * z * (1 + j * (3 - zz))]
}
/** Runs the orbit forward or back by `sec` seconds from a state [x,y,z,vx,vy,vz] (fourth-order Runge-Kutta). */
export function propagate(s, sec) {
  let y = s.slice(); const n = Math.max(1, Math.ceil(Math.abs(sec) / 30)), h = sec / n
  const f = (q) => [q[3], q[4], q[5], ...acc(q)], ax = (a, b, k) => a.map((v, i) => v + b[i] * k)
  for (let i = 0; i < n; i++) { const a = f(y), b = f(ax(y, a, h / 2)), c = f(ax(y, b, h / 2)), d = f(ax(y, c, h)); y = y.map((v, j) => v + h / 6 * (a[j] + 2 * b[j] + 2 * c[j] + d[j])) }
  return y
}

export class Track {
  constructor({ created, rows }) { this.created = created; this.rows = rows; this.end = rows[rows.length - 1][0]; this.begin = rows[0][0]; this.ext = null }
  covers(ms) { return ms >= this.begin && ms <= this.end }
  /** Hours the shown moment lies outside NASA's published track (0 inside it). */
  hoursOutside(ms) { return ms > this.end ? (ms - this.end) / 36e5 : ms < this.begin ? (this.begin - ms) / 36e5 : 0 }
  /** { p, v } in km and km/s, J2000. */
  at(ms) {
    const R = this.rows
    if (this.covers(ms)) {
      let lo = 0, hi = R.length - 1
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (R[m][0] <= ms) lo = m; else hi = m }
      const a = R[lo], b = R[hi]
      if (b[0] - a[0] < 6e5) return hermite(a, b, ms)
      const s = propagate(a.slice(1), (ms - a[0]) / 1000); return { p: s.slice(0, 3), v: s.slice(3) }
    }
    // outside: keep a segment around the moment asked for, so a smooth ride does not integrate weeks for every frame
    const SEG = 240e3, k = Math.floor(ms / SEG)
    if (!this.ext || this.ext.k !== k) {
      const past = ms < this.begin, from = this.ext && Math.abs(this.ext.k - k) === 1 ? this.ext.a : past ? R[0] : R[R.length - 1]
      const step = (t) => [t, ...propagate(from.slice(1), (t - from[0]) / 1000)]
      const a = step(k * SEG); this.ext = { k, a, b: [a[0] + SEG, ...propagate(a.slice(1), SEG / 1000)] }
    }
    return hermite(this.ext.a, this.ext.b, ms)
  }
}
function hermite(a, b, ms) {
  const T = (b[0] - a[0]) / 1000, u = (ms - a[0]) / 1000 / T, u2 = u * u, u3 = u2 * u
  const p = [], v = []
  for (let i = 1; i <= 3; i++) {
    const p0 = a[i], p1 = b[i], m0 = a[i + 3] * T, m1 = b[i + 3] * T
    p.push((2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * m1)
    v.push(((6 * u2 - 6 * u) * p0 + (3 * u2 - 4 * u + 1) * m0 + (-6 * u2 + 6 * u) * p1 + (3 * u2 - 2 * u) * m1) / T)
  }
  return { p, v }
}

/** Rows of the rotation J2000 -> Earth-fixed (x: Greenwich, z: north pole), with precession, nutation and Earth's turning. */
export function earthFixedMatrix(date) {
  const r = A.Rotation_EQJ_EQD(date).rot, g = A.SiderealTime(date) * 15 * D, c = Math.cos(g), s = Math.sin(g)
  // astronomy-engine keeps rot[col][row]: out[row] = sum rot[col][row] * in[col]
  const M = [0, 1, 2].map((row) => [0, 1, 2].map((col) => r[col][row]))
  return [M[0].map((_, i) => c * M[0][i] + s * M[1][i]), M[0].map((_, i) => -s * M[0][i] + c * M[1][i]), M[2]]
}
export const apply = (M, v) => M.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2])

/** Earth-fixed km -> { lat, lon, alt } above the WGS84 ellipsoid. */
export function geodetic([x, y, z]) {
  const e2 = F * (2 - F), p = Math.hypot(x, y); let lat = Math.atan2(z, p * (1 - e2)), N = RE
  for (let i = 0; i < 4; i++) { N = RE / Math.sqrt(1 - e2 * Math.sin(lat) ** 2); lat = Math.atan2(z + e2 * N * Math.sin(lat), p) }
  return { lat: lat / D, lon: Math.atan2(y, x) / D, alt: p * Math.cos(lat) + z * Math.sin(lat) - RE * RE / N }
}

/** Unit vector to the Sun or Moon as seen from Earth's centre, J2000. */
export function bodyDir(name, date) { const v = A.GeoVector(name, date, true), r = Math.hypot(v.x, v.y, v.z); return [v.x / r, v.y / r, v.z / r] }

/** Everything about the station at a moment. sunAlt is the Sun's height over the ground point; lit: the station itself is in sunlight. */
export function stationAt(track, date) {
  const { p, v } = track.at(date.getTime()), M = earthFixedMatrix(date), sun = bodyDir('Sun', date)
  const g = geodetic(apply(M, p)), r = Math.hypot(...p), c = (p[0] * sun[0] + p[1] * sun[1] + p[2] * sun[2]) / r
  const dip = Math.acos(Math.min(1, 6371 / r)) / D, sunAlt = 90 - Math.acos(Math.max(-1, Math.min(1, c))) / D
  return { ...g, p, v, M, sun, sunAlt, dip, lit: sunAlt > -dip - 0.27, speed: Math.hypot(...v) }
}

/** The next time the Sun rises (or sets) as seen from the station, after `date`. Null if it stays up (or down) for `hours`. */
export function nextStationSun(track, date, { rise = true, hours = 4 } = {}) {
  const f = (ms) => { const s = stationAt(track, new Date(ms)); return s.sunAlt + s.dip + 0.27 }
  let a = date.getTime(), fa = f(a)
  for (let i = 0; i < hours * 60; i++) {
    const b = a + 6e4, fb = f(b)
    if (rise ? fa <= 0 && fb > 0 : fa >= 0 && fb < 0) { let lo = a, hi = b; while (hi - lo > 500) { const m = (lo + hi) / 2; if ((f(m) > 0) === rise) hi = m; else lo = m } return new Date(hi) }
    a = b; fa = fb
  }
  return null
}
