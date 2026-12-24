import { describe, it, expect } from 'vitest'
import * as Astronomy from 'astronomy-engine'
import { sunAtSite } from './site.js'
import { starsAtSite } from './siteStars.js'
import { moonsFromSite, MOONS, findTransits, planetsFromSite, planetSeenFrom, PLANETS, galacticRowsAtSite, galacticLB, galacticCentreAtSite, horizonDir } from './skyobjects.js'

const R2D = 180 / Math.PI, D2R = Math.PI / 180
const HOUR = 3600e3
const T0 = new Date('2026-12-03T00:00:00Z')

// altitude crossings of 0 for a moon over a span, sampled every `step` ms and refined by bisection
function crossings(site, id, from, spanMs, step = 60e3) {
  const alt = (t) => moonsFromSite(site, new Date(t)).find((m) => m.id === id).alt
  const out = []
  let prevT = from.getTime(), prev = alt(prevT)
  for (let t = prevT + step; t <= from.getTime() + spanMs; t += step) {
    const cur = alt(t)
    if ((prev < 0) !== (cur < 0)) {
      let lo = prevT, hi = t
      for (let k = 0; k < 20; k++) { const mid = (lo + hi) / 2; if ((alt(mid) < 0) === (prev < 0)) lo = mid; else hi = mid }
      const tt = (lo + hi) / 2
      out.push({ t: tt, rising: cur > 0, az: moonsFromSite(site, new Date(tt)).find((m) => m.id === id).az })
    }
    prevT = t; prev = cur
  }
  return out
}

describe('Phobos and Deimos', () => {
  it('Phobos rises in the west and sets in the east', () => {
    const c = crossings('jezero', 'phobos', T0, 30 * HOUR)
    const rises = c.filter((x) => x.rising), sets = c.filter((x) => !x.rising)
    expect(rises.length).toBeGreaterThanOrEqual(2)
    expect(sets.length).toBeGreaterThanOrEqual(2)
    for (const r of rises) expect(r.az).toBeGreaterThan(180) // west half
    for (const s of sets) expect(s.az).toBeLessThan(180) // east half
  })
  it('Phobos rises again every ~11.1 hours (its synodic period), 2 to 3 times a sol', () => {
    const rises = crossings('jezero', 'phobos', T0, 60 * HOUR).filter((x) => x.rising)
    const gaps = rises.slice(1).map((r, i) => (r.t - rises[i].t) / HOUR)
    for (const g of gaps) expect(Math.abs(g - 11.1)).toBeLessThan(0.5)
    // the underlying orbit really is 7.65 h: same inertial angle after one period
    const a = MOONS.phobos
    expect(a.periodDays * 24).toBeCloseTo(7.654, 2)
  })
  it('Deimos rises in the east, sets in the west, and is up for days at a time', () => {
    const c = crossings('jezero', 'deimos', T0, 14 * 24 * HOUR, 600e3)
    const rises = c.filter((x) => x.rising), sets = c.filter((x) => !x.rising)
    expect(rises.length).toBeGreaterThanOrEqual(2)
    for (const r of rises) expect(r.az).toBeLessThan(180)
    for (const s of sets) expect(s.az).toBeGreaterThan(180)
    // between a rise and the next set: about 2.7 Earth days above the horizon
    const r0 = rises[0].t, s0 = sets.find((s) => s.t > r0).t
    expect((s0 - r0) / (24 * HOUR)).toBeGreaterThan(2.2)
    expect((s0 - r0) / (24 * HOUR)).toBeLessThan(3.4)
    const gaps = rises.slice(1).map((r, i) => (r.t - rises[i].t) / (24 * HOUR))
    for (const g of gaps) expect(Math.abs(g - 5.48)).toBeLessThan(0.3) // synodic period of Deimos
  })
  it('sizes, distances and brightness are physical', () => {
    for (let h = 0; h < 24; h += 1) {
      const ms = moonsFromSite('jezero', new Date(T0.getTime() + h * HOUR))
      const ph = ms.find((m) => m.id === 'phobos'), de = ms.find((m) => m.id === 'deimos')
      expect(ph.distanceKm).toBeGreaterThan(5900); expect(ph.distanceKm).toBeLessThan(12800)
      expect(ph.angularDiameterDeg).toBeGreaterThan(0.1); expect(ph.angularDiameterDeg).toBeLessThan(0.23)
      expect(de.distanceKm).toBeGreaterThan(19900)
      expect(ph.magnitude).toBeGreaterThan(-10.5)
      expect(ph.illuminatedFraction).toBeGreaterThanOrEqual(0); expect(ph.illuminatedFraction).toBeLessThanOrEqual(1)
    }
  })
  it('finds Phobos transits of the Sun and agrees with the exact model', () => {
    const t = findTransits('jezero', 'phobos', T0, { sols: 700, stepS: 30 })
    expect(t.length).toBeGreaterThanOrEqual(2)
    const x = t[0]
    const m = moonsFromSite('jezero', x.at).find((q) => q.id === 'phobos')
    const sun = sunAtSite('jezero', x.at)
    expect(sun.alt).toBeGreaterThan(0)
    expect(m.alt).toBeGreaterThan(0)
    expect(m.sunSeparationDeg).toBeLessThan(sun.angularDiameterDeg / 2 + m.angularDiameterDeg / 2)
    expect(m.inTransit).toBe(true)
    expect(m.sunCoverage).toBeGreaterThan(0.05)
    expect(m.sunCoverage).toBeLessThan(0.7) // Phobos is smaller than the Sun
    // a transit is brief: well under 2 minutes of the clock
    expect((x.end - x.start) / 1000).toBeLessThan(150)
  }, 60000)
})

describe('planets from Mars', () => {
  it('magnitudes agree with astronomy-engine as seen from Earth (within 0.6 mag)', () => {
    const date = new Date('2026-10-01T00:00:00Z')
    const obs = (v) => [v.x, v.y, v.z]
    const earth = obs(Astronomy.HelioVector(Astronomy.Body.Earth, date))
    for (const p of PLANETS) {
      const ours = planetSeenFrom(p, date, earth).magnitude
      const theirs = Astronomy.Illumination(p.body, date).mag
      expect(Math.abs(ours - theirs)).toBeLessThan(0.6)
    }
  })
  it('Venus, Jupiter and Saturn from Jezero are plausible', () => {
    const ps = planetsFromSite('jezero', new Date('2026-12-03T10:00:00Z'))
    expect(ps.map((p) => p.id)).toEqual(['venus', 'jupiter', 'saturn'])
    for (const p of ps) { expect(p.alt).toBeGreaterThanOrEqual(-90); expect(p.alt).toBeLessThanOrEqual(90) }
    const v = ps[0], j = ps[1], s = ps[2]
    expect(v.magnitude).toBeLessThan(-1.5) // still the brightest planet from Mars
    expect(j.magnitude).toBeLessThan(-1.5); expect(j.magnitude).toBeGreaterThan(-3.5)
    expect(s.magnitude).toBeGreaterThan(-1.5); expect(s.magnitude).toBeLessThan(1.5)
  })
})

describe('Milky Way orientation', () => {
  const date = new Date('2026-12-03T10:00:00Z')
  const dirOf = (name) => { const s = starsAtSite('jezero', date, { minAlt: -90 }).find((x) => x.name === name); return horizonDir(s.alt, s.az) }
  const rows = galacticRowsAtSite('jezero', date)
  it('catalogue stars land at their published galactic coordinates (within 0.3°)', () => {
    const known = { Sirius: [227.23, -8.89], Antares: [351.95, 15.06], Vega: [67.45, 19.24], Deneb: [84.28, 2.0] }
    for (const [name, [l, b]] of Object.entries(known)) {
      const got = galacticLB(rows, dirOf(name))
      let dl = Math.abs(got.l - l); dl = Math.min(dl, 360 - dl)
      expect(dl * Math.cos(b * D2R)).toBeLessThan(0.3)
      expect(Math.abs(got.b - b)).toBeLessThan(0.3)
    }
  })
  it('the galactic centre sits where Sagittarius A* is relative to the stars (Antares is 17.7° away)', () => {
    const gc = galacticCentreAtSite('jezero', date)
    const gcDir = horizonDir(gc.alt, gc.az)
    const ant = dirOf('Antares')
    const sepMeasured = Math.acos(gcDir[0] * ant[0] + gcDir[1] * ant[1] + gcDir[2] * ant[2]) * R2D
    // true separation from RA/Dec: Sgr A* (266.405, −28.936), Antares (247.352, −26.432)
    const v = (ra, dec) => [Math.cos(dec * D2R) * Math.cos(ra * D2R), Math.cos(dec * D2R) * Math.sin(ra * D2R), Math.sin(dec * D2R)]
    const a = v(266.405, -28.936), b = v(247.352, -26.432)
    const sepTrue = Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) * R2D
    expect(Math.abs(sepMeasured - sepTrue)).toBeLessThan(0.1)
  })
  it('the galactic frame is orthonormal (the east-up-north horizon frame is left-handed, so x × y = −z)', () => {
    const [x, y, z] = rows
    const cross = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]
    for (let i = 0; i < 3; i++) expect(cross[i]).toBeCloseTo(-z[i], 6)
  })
})
