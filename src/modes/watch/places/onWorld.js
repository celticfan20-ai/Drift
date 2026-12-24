// The real sky at a named spot on another world, at the next moment when the Sun stands where the baked ground is lit from.
import { worldSky } from '../../../lib/astro/worldsky.js'
import { worldFrame } from '../../../lib/conditions/solar.js'
import { siteFrame } from '../../../lib/astro/station.js'
import { now as appNow } from '../../../lib/astro/clock.js'

const D = Math.PI / 180, enu = ([e, u, n]) => [e, n, u]
const dirAt = (az, el) => [Math.sin(az * D) * Math.cos(el * D), Math.cos(az * D) * Math.cos(el * D), Math.sin(el * D)]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** East, north and up of a spot, as directions among the stars (J2000). */
export function axesOn(world, site, date) {
  const F = worldFrame(world, date), f = siteFrame(site.lat, site.lon), c = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(F), to = (a) => c.map((v) => dot(v, a))
  return { east: to(f.east), north: to(f.north), up: to(f.up) }
}
/** The next moment, within `days`, when the Sun is closest to the direction the ground was lit from. */
export function litMoment(world, site, [az, el], from, days, steps = 400) {
  const want = dirAt(az, el), off = (t) => dot(enu(worldSky(world, site, new Date(t), { stars: false }).sun.dir), want), t0 = from.getTime(), dt = days * 864e5 / steps; let best = t0, top = -2
  for (let i = 0; i <= steps; i++) { const v = off(t0 + i * dt); if (v > top + 1e-5) { top = v; best = t0 + i * dt } }
  for (let w = dt / 2; w > 3e4; w /= 2) for (const t of [best - w, best + w]) { const v = off(t); if (v > top && t >= t0) { top = v; best = t } }
  return { date: new Date(best), off: Math.acos(Math.min(1, top)) / D }
}
/** Pieces of a panoPlace config. o: { world, site, sun: [az, el], days, disc: 'jupiter' } */
export function onWorld(o) {
  let memo = null
  return {
    when: () => { const n = appNow(); if (!memo || memo.date < n) memo = litMoment(o.world, o.site, o.sun, n, o.days); return memo },
    frame: (date) => axesOn(o.world, o.site, date),
    sky(s) { if (s.wsDate !== s.when.date) { s.wsDate = s.when.date; s.ws = worldSky(o.world, o.site, s.when.date, { stars: false }) } return s.ws },
    disc(s) { const d = this.sky(s).discs.find((x) => x.id === o.disc); if (!d) return null; const m = d.map; return { dir: enu(d.dir), radius: d.radius, sun: enu(d.sunDir), map: m ? [m[0], m[2].map((v) => -v), m[1]].map((r) => [r[0], r[2], r[1]]) : null } },
    points(s) { return this.sky(s).points.map((p) => ({ name: p.name, dir: enu(p.dir), mag: p.magnitude, ci: 0.6 })).filter((p) => p.dir[2] > 0) },
    moons(s) { return this.sky(s).discs.filter((d) => d.id !== o.disc && !d.hidden) },
  }
}
export { dirAt }
