// Skies of the far, locked worlds: Pluto with Charon, Triton with Neptune, Miranda with Uranus.
// Poles and turning: IAU Working Group on Cartographic Coordinates, 2015 report. A locked world's longitude 0 faces its partner.
import * as Astronomy from 'astronomy-engine'
import { vec } from '../../../lib/astro/site.js'
import { now as appNow } from '../../../lib/astro/clock.js'
import { dirAt } from './onWorld.js'

const D = Math.PI / 180, AU = 149597870.7, s = (x) => Math.sin(x * D), c = (x) => Math.cos(x * D)
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const n = Math.hypot(...a) || 1; return a.map((x) => x / n) }
/** [pole right ascension, pole declination, turn], degrees, d days and T centuries after J2000 */
const TURN = {
  pluto: (d) => [132.993, -6.163, 302.695 + 56.3625225 * d], charon: (d) => [132.993, -6.163, 122.695 + 56.3625225 * d],
  miranda: (d, T) => { const a = 102.23 - 2024.22 * T, b = 316.41 + 2863.96 * T; return [257.43 + 4.41 * s(a) - 0.04 * s(2 * a), -15.08 + 4.25 * c(a) - 0.02 * c(2 * a), 30.70 - 254.6906892 * d - 1.27 * s(b) + 0.15 * s(2 * b) + 1.15 * s(a) - 0.09 * s(2 * a)] },
  uranus: (d) => [257.311, -15.175, 203.81 - 501.1600928 * d],
  triton: (d, T) => { const N = 177.85 + 52.316 * T; return [299.36 - 32.35 * s(N) - 6.28 * s(2 * N) - 2.08 * s(3 * N) - 0.74 * s(4 * N), 41.17 + 22.55 * c(N) + 2.10 * c(2 * N) + 0.55 * c(3 * N) + 0.16 * c(4 * N), 296.53 - 61.2572637 * d + 22.25 * s(N) + 6.73 * s(2 * N) + 2.05 * s(3 * N) + 0.74 * s(4 * N)] },
  neptune: (d, T) => { const N = 357.85 + 52.316 * T; return [299.36 + 0.70 * s(N), 43.46 - 0.51 * c(N), 249.978 + 541.1397757 * d - 0.48 * s(N)] },
}
const BODY = { pluto: { sunFrom: 'Pluto', km: 1188.3, partner: 'charon', far: 19596, wide: 606 }, triton: { sunFrom: 'Neptune', km: 1353.4, partner: 'neptune', far: 354759, wide: 24764 }, miranda: { sunFrom: 'Uranus', km: 235.8, partner: 'uranus', far: 129872, wide: 25559 } }
/** The body's own axes (x to longitude 0, y to 90 east, z north) in J2000 equatorial coordinates. */
export function axes(id, date) {
  const d = (date.getTime() - Date.UTC(2000, 0, 1, 12)) / 864e5, [ra, dec, w] = TURN[id](d, d / 36525), n = [-s(ra), c(ra), 0], z = [c(dec) * c(ra), c(dec) * s(ra), s(dec)], q = [z[1] * n[2] - z[2] * n[1], z[2] * n[0] - z[0] * n[2], z[0] * n[1] - z[1] * n[0]]
  return [n.map((v, i) => v * c(w) + q[i] * s(w)), n.map((v, i) => -v * s(w) + q[i] * c(w)), z]
}
/** What stands over a spot: the ground's directions among the stars, the Sun, and the partner world. */
export function farSky(id, { lat, lon }, date) {
  const B = BODY[id], A = axes(id, date), mix = (k) => [0, 1, 2].map((i) => A[0][i] * k[0] + A[1][i] * k[1] + A[2][i] * k[2])
  const up = mix([c(lat) * c(lon), c(lat) * s(lon), s(lat)]), east = mix([-s(lon), c(lon), 0]), north = mix([-s(lat) * c(lon), -s(lat) * s(lon), c(lat)]), local = (v) => [dot(v, east), dot(v, north), dot(v, up)]
  const h = vec(Astronomy.HelioVector(B.sunFrom, date)), sunV = h.map((x) => -x * AU), to = A[0].map((x, i) => x * B.far - up[i] * B.km), far = Math.hypot(...to), P = axes(B.partner, date)
  return { east, north, up, sun: local(unit(sunV)), sunAU: Math.hypot(...h), disc: { dir: local(unit(to)), radius: Math.asin(B.wide / far), sun: local(unit(sunV.map((x, i) => x - to[i]))), map: P.map(local), far } }
}
/** Pieces of a panoPlace config. o: { body, site, sun: [az, el], days } */
export function onBody(o) {
  let memo = null; const want = dirAt(...o.sun)
  const when = () => {
    const n = appNow(); if (memo && memo.date > n) return memo; const off = (t) => dot(farSky(o.body, o.site, new Date(t)).sun, want), t0 = n.getTime(), dt = o.days * 864e5 / 500; let best = t0, top = -2
    for (let i = 0; i <= 500; i++) { const v = off(t0 + i * dt); if (v > top + 1e-6) { top = v; best = t0 + i * dt } }
    for (let w = dt / 2; w > 3e4; w /= 2) for (const t of [best - w, best + w]) { const v = off(t); if (v > top && t >= t0) { top = v; best = t } }
    return memo = { date: new Date(best), off: Math.acos(Math.min(1, top)) / D }
  }
  const sky = (p) => { if (p.fsDate !== p.when.date) { p.fsDate = p.when.date; p.fs = farSky(o.body, o.site, p.when.date) } return p.fs }
  return { when, sky, frame: (date) => farSky(o.body, o.site, date), disc: (p) => sky(p).disc }
}
