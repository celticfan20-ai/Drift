import { describe, it, expect } from 'vitest'
import { siteFrame, stationSky, discOverlap, nextSunEclipse, zonalWind, atmosphereAt, lightVsEarth, horizonDipDeg, lstLabel } from './station.js'
import { STATION_SITES } from '../../modes/station/sites.js'

const site = STATION_SITES['neb-ez']
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

describe('station frame', () => {
  it('east, north, up are orthonormal', () => {
    const f = siteFrame(7.5, -100)
    expect(dot(f.east, f.north)).toBeCloseTo(0, 9)
    expect(dot(f.east, f.up)).toBeCloseTo(0, 9)
    expect(dot(f.north, f.up)).toBeCloseTo(0, 9)
    expect(Math.hypot(...f.up)).toBeCloseTo(1, 9)
  })
})

describe('local solar time at the site', () => {
  it('runs 24 equal hours in one Jovian solar day (about 9 h 55.5 min) and the Sun is up at local noon', () => {
    const t0 = new Date('2026-12-17T00:00:00Z')
    // step until local time 12.0 using bisection on the 24 h clock
    let ms = t0.getTime()
    for (let i = 0; i < 40; i++) { const l = stationSky(site, new Date(ms)).lst; const err = ((l - 12 + 36) % 24) - 12; ms -= (err / 24) * 9.926 * 3600000 }
    const noon = stationSky(site, new Date(ms))
    expect(Math.abs(noon.lst - 12)).toBeLessThan(0.01)
    expect(noon.sun.el).toBeGreaterThan(80) // Sun within ~3 deg of the zenith at 7.5 N (sub-solar latitude is within 3.1 deg)
    const next = stationSky(site, new Date(ms + 9.926 * 3600000))
    expect(Math.abs(next.lst - 12)).toBeLessThan(0.05)
    const mid = stationSky(site, new Date(ms + (9.926 / 2) * 3600000))
    expect(mid.sun.el).toBeLessThan(-80) // local midnight
  })
  it('sunset happens about a quarter day after noon', () => {
    const t0 = new Date('2026-12-17T00:00:00Z').getTime()
    let ms = t0
    for (let i = 0; i < 40; i++) { const l = stationSky(site, new Date(ms)).lst; const err = ((l - 18 + 36) % 24) - 12; ms -= (err / 24) * 9.926 * 3600000 }
    expect(Math.abs(stationSky(site, new Date(ms)).sun.el)).toBeLessThan(4)
  })
  it('formats as hh:mm', () => { expect(lstLabel(5.5)).toBe('05:30') })
})

describe('moons in the sky', () => {
  it('Io is about 6 times wider than the Sun when overhead', () => {
    // find a moment when Io is high
    const t0 = Date.parse('2026-12-17T00:00:00Z')
    let best = null
    for (let m = 0; m < 24 * 60; m += 5) {
      const s = stationSky(site, new Date(t0 + m * 60000)); const io = s.moons[0]
      if (!best || io.el > best.io.el) best = { io, sun: s.sun }
    }
    const ratio = best.io.angRadiusDeg / best.sun.radiusDeg
    expect(ratio).toBeGreaterThan(5); expect(ratio).toBeLessThan(10)
    expect(best.io.angRadiusDeg * 2).toBeGreaterThan(0.45); expect(best.io.angRadiusDeg * 2).toBeLessThan(0.75) // about half a degree
  })
  it('the Sun is 0.1 degrees across', () => {
    const s = stationSky(site, new Date('2026-12-17T00:00:00Z'))
    expect(s.sun.radiusDeg * 2).toBeGreaterThan(0.09); expect(s.sun.radiusDeg * 2).toBeLessThan(0.105)
  })
})

describe('eclipses of the Sun by the moons', () => {
  it('disc overlap is 0, partial, full', () => {
    expect(discOverlap(1, 3, 10)).toBe(0)
    expect(discOverlap(1, 3, 0)).toBe(1)
    expect(discOverlap(1, 1, 1)).toBeGreaterThan(0.3); expect(discOverlap(1, 1, 1)).toBeLessThan(0.45)
    expect(discOverlap(3, 1, 0)).toBeCloseTo(1 / 9, 9)
  })
  const eq = { ...site, lat: 0 }
  it('finds a total Io eclipse at the equator on 2026-12-20 and the Sun is fully covered at the middle', () => {
    const e = nextSunEclipse(eq, new Date('2026-12-17T05:50:00Z'), 24 * 5, 3, ['io'])
    expect(e).toBeTruthy()
    expect(e.moon).toBe('io')
    expect(e.total).toBe(true)
    expect(e.start.toISOString().slice(0, 10)).toBe('2026-12-20')
    const mid = new Date((e.start.getTime() + e.end.getTime()) / 2)
    const s = stationSky(eq, mid)
    expect(Math.max(...s.moons.map((m) => m.coversSun))).toBeGreaterThan(0.95)
    expect(e.end - e.start).toBeGreaterThan(60000); expect(e.end - e.start).toBeLessThan(15 * 60000)
    // and just before it, nothing
    expect(stationSky(eq, new Date(e.start.getTime() - 5 * 60000)).sunCover).toBe(0)
  })
  it('at 7.5 N an eclipse is rare: none within three days of 2026-12-17', () => {
    expect(nextSunEclipse(site, new Date('2026-12-17T05:50:00Z'), 72)).toBeNull()
  })
})

describe('atmosphere readouts', () => {
  it('pressure is 1 bar at 0 km and 0.5 bar one scale-height-ln2 up; ~165 K at 1 bar', () => {
    expect(atmosphereAt(0).pressureBar).toBeCloseTo(1, 6)
    expect(atmosphereAt(27 * Math.LN2).pressureBar).toBeCloseTo(0.5, 6)
    expect(atmosphereAt(0).tempK).toBe(165)
  })
  it('light is about 1/27 of Earth, horizon dips about 1.4 degrees at 20 km, eastward wind near the equator', () => {
    const l = lightVsEarth(new Date('2026-12-17T00:00:00Z'))
    expect(1 / l).toBeGreaterThan(25); expect(1 / l).toBeLessThan(30)
    expect(horizonDipDeg(20)).toBeGreaterThan(1.3); expect(horizonDipDeg(20)).toBeLessThan(1.45)
    expect(zonalWind(7.5)).toBeGreaterThan(80)
  })
})
