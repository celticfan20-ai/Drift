// The sky at a named place on any world, at any moment: Sun, planets, big neighbours (Earth from the Moon, Jupiter from
// Io and Europa), stars and the Milky Way. Real positions throughout (astronomy-engine, IAU rotation elements); each
// world's frame is the one its Weather page uses (conditions/solar.js). Horizon frame: x east, y up, z north.
import * as Astronomy from 'astronomy-engine'
import { worldFrame, solarAt, sunDir, SOLAR_DAY_H } from '../conditions/solar.js'
import { sceneFrame } from '../../modes/globe/geo.js'
import { siteFrame, discOverlap, SUN_R_KM } from './station.js'
import { planetSeenFrom, PLANETS, GAL_X, GAL_Y, GAL_Z } from './skyobjects.js'
import { MOONS, JUP_R_KM, grsShift0 } from './jovian.js'
import { vec } from './site.js'
import { STARS } from './stars.data.js'

const D2R = Math.PI / 180, R2D = 180 / Math.PI, AU = 149597870.7
const RADIUS_KM = { moon: 1737.4, mercury: 2439.7, venus: 6051.8, titan: 2574.7, io: 1821.6, europa: 1560.8, saturn: 58232, uranus: 25362, neptune: 24622, jupiter: JUP_R_KM }
const PARENT = { titan: 'Saturn', io: 'Jupiter', europa: 'Jupiter' }
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const len = (a) => Math.hypot(a[0], a[1], a[2])
const unit = (a) => { const n = len(a) || 1; return [a[0] / n, a[1] / n, a[2] / n] }
const altAz = ([e, u, n]) => ({ alt: Math.asin(Math.min(1, Math.max(-1, u))) * R2D, az: (Math.atan2(e, n) * R2D + 360) % 360 })
const cosAng = (a, b) => Math.min(1, Math.max(-1, dot(unit(a), unit(b))))

const moonVec = (id, date) => { const s = Astronomy.JupiterMoons(date)[id]; return [s.x, s.y, s.z] }
/** Heliocentric position of a world, AU, J2000 equatorial. */
export function helio(world, date) {
  if (world === 'moon') return add(vec(Astronomy.HelioVector('Earth', date)), vec(Astronomy.GeoVector('Moon', date, false)))
  if (world === 'io' || world === 'europa') return add(vec(Astronomy.HelioVector('Jupiter', date)), moonVec(world, date))
  return vec(Astronomy.HelioVector(PARENT[world] ?? world[0].toUpperCase() + world.slice(1), date))
}

const STAR_V = STARS.map(([ra, dec]) => { const a = ra * D2R, d = dec * D2R; return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)] })

// planets shown as points; the ones planetSeenFrom does not know use a Lambert sphere with V(1,0) from the Astronomical Almanac
const OTHERS = [
  { id: 'mercury', name: 'Mercury', v10: -0.6, color: [0.95, 0.9, 0.84] },
  { id: 'earth', name: 'Earth', v10: -3.99, color: [0.62, 0.8, 1.0] },
  { id: 'mars', name: 'Mars', v10: -1.5, color: [1.0, 0.72, 0.5] },
]
function lambertMag(v10, hp, obs) {
  const v = sub(hp, obs), r = len(hp), d = len(v)
  const a = Math.acos(cosAng([-hp[0], -hp[1], -hp[2]], [-v[0], -v[1], -v[2]]))
  const l = (Math.sin(a) + (Math.PI - a) * Math.cos(a)) / Math.PI
  return { v, d, magnitude: v10 + 5 * Math.log10(r * d) - 2.5 * Math.log10(Math.max(l, 1e-4)), phase: (1 + Math.cos(a)) / 2 }
}

/** The names of everything worldSky can report as a point, in a fixed order. */
export const pointIds = (world) => [...OTHERS, ...PLANETS].filter((p) => p.id !== world && !(world === 'moon' && p.id === 'earth') && !(PARENT[world] && p.name === PARENT[world]))

/**
 * Everything overhead at site { lat, lon } on `world`. Directions are unit vectors in the horizon frame.
 * discs: neighbours big enough to show a shape, with their angular radius, phase, the Sun's direction and (for the main
 * one) the rows that turn a horizon-frame direction into its own map frame.
 */
export function worldSky(world, site, date, { stars = true } = {}) {
  const F = worldFrame(world, date), f = siteFrame(site.lat, site.lon)
  const hz = (eq) => { const s = F(eq); return [dot(s, f.east), dot(s, f.up), dot(s, f.north)] } // J2000 equatorial -> horizon frame
  const obs = helio(world, date), R = RADIUS_KM[world]
  // the site itself, from the world's centre, in the horizon frame (straight up by one radius)
  const here = [0, (R + (site.altKm || 0)) / AU, 0]
  const sunV = hz([-obs[0], -obs[1], -obs[2]]), sd = unit(sunV), dist = len(obs)
  const sol = solarAt(world, site.lat, site.lon, date)
  const sunR = Math.asin(SUN_R_KM / (dist * AU))
  const sun = { ...altAz(sd), dir: sd, angularDiameterDeg: 2 * sunR * R2D, distanceAU: dist, solarHours: sol.hours }

  const points = pointIds(world).map((p) => {
    const body = p.name
    const hp = vec(Astronomy.HelioVector(body, date))
    const g = p.v10 !== undefined ? lambertMag(p.v10, hp, obs) : planetSeenFrom(p, date, obs)
    const dir = unit(hz(g.v))
    return { id: p.id, name: p.name, kind: 'planet', color: p.color, dir, ...altAz(dir), magnitude: g.magnitude, distanceKm: g.d * AU }
  })

  const discs = []
  const disc = (id, name, eqRel, radiusKm, color, frame) => { // eqRel: from this world's centre, AU, J2000
    const h = sub(hz(eqRel), here), d = len(h), dir = unit(h)
    const toSun = unit(sub(sunV, h)) // the Sun as seen from that body
    const cosA = -dot(toSun, dir)
    const o = { id, name, kind: 'disc', color, dir, ...altAz(dir), radius: Math.asin(radiusKm / (d * AU)), distanceKm: d * AU, phase: (1 + cosA) / 2, sunDir: toSun }
    o.sunCover = discOverlap(sunR, o.radius, Math.acos(cosAng(dir, sd))) * (dot(h, sd) > 0 ? 1 : 0)
    if (frame) { // rows: horizon axes expressed in that body's map frame (x to lon 0, y north, z to 90 W)
      const inv = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((e) => { // horizon -> J2000: transpose of hz
        const ex = hz([1, 0, 0]), ey = hz([0, 1, 0]), ez = hz([0, 0, 1])
        return [dot(ex, e), dot(ey, e), dot(ez, e)]
      }).map((v) => frame(v))
      o.map = [0, 1, 2].map((r) => inv.map((c) => c[r]))
    }
    discs.push(o)
  }
  if (world === 'moon') disc('earth', 'Earth', [-1, -1, -1].map((s, i) => s * vec(Astronomy.GeoVector('Moon', date, false))[i]), 6371, [0.55, 0.66, 0.85], sceneFrame('earth', date))
  if (world === 'io' || world === 'europa') {
    const me = moonVec(world, date)
    disc('jupiter', 'Jupiter', [-me[0], -me[1], -me[2]], 69911, [0.86, 0.78, 0.66], sceneFrame('jupiter', date))
    discs[0].lonShift = grsShift0(date.getTime())
    for (const m of MOONS) if (m.id !== world) disc(m.id, m.name, sub(moonVec(m.id, date), me), m.radiusKm, m.color)
    for (const m of discs.slice(1)) { // a moon behind Jupiter cannot be seen, and one in its shadow is dark
      const J = discs[0], sep = Math.acos(cosAng(m.dir, J.dir))
      m.hidden = m.distanceKm > J.distanceKm && sep < J.radius
      const rel = sub(m.dir.map((x) => x * m.distanceKm), J.dir.map((x) => x * J.distanceKm)), along = -dot(rel, sd)
      m.dark = along > 0 && len(add(rel, sd.map((x) => x * along))) < 69911
    }
  }
  const st = stars ? STARS.map((s, i) => ({ dir: hz(STAR_V[i]), mag: s[2], bv: s[3], name: s[4], ra: s[0], dec: s[1] })).map((s) => ({ ...s, ...altAz(s.dir) })) : []
  return { date, sun, points, discs, stars: st, gal: [GAL_X, GAL_Y, GAL_Z].map((g) => hz(g)), sunCover: Math.max(0, ...discs.map((d) => d.sunCover)) }
}

export { sunDir, SOLAR_DAY_H, RADIUS_KM }
