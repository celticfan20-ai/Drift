import { describe, it, expect } from 'vitest'
import {
  distanceFromEarth, lightTime, moonPhase, marsLocalTime, whatsUpTonight, voyagerDistance, AU_KM,
} from './index.js'

const utc = (s) => new Date(s)
const within = (actual, expected, frac) => expect(Math.abs(actual - expected) / expected).toBeLessThan(frac)

describe('distances', () => {
  it('Moon is 356 000–407 000 km away, light takes ~1.3 s', () => {
    const d = distanceFromEarth('moon')
    expect(d.km).toBeGreaterThan(356000)
    expect(d.km).toBeLessThan(407000)
    expect(lightTime('moon').seconds).toBeGreaterThan(1.1)
    expect(lightTime('moon').seconds).toBeLessThan(1.4)
  })
  it('Sun is ~1 AU away (J2000 mean ≈ 0.983 AU on 2000-01-03 perihelion)', () => {
    within(distanceFromEarth('sun', utc('2000-01-03T05:00:00Z')).au, 0.98327, 0.0005)
  })
  it('Jupiter at the 2026-01-10 opposition is ~4.2 AU (≈ 633 million km, about 393 million miles) away', () => {
    const d = distanceFromEarth('jupiter', utc('2026-01-10T12:00:00Z'))
    expect(d.au).toBeGreaterThan(4.19)
    expect(d.au).toBeLessThan(4.27)
    expect(d.miles).toBeCloseTo(d.km / 1.609344, 3)
  })
  it('light time is distance / c', () => {
    const d = distanceFromEarth('saturn')
    within(lightTime('saturn').seconds, d.km / 299792.458, 1e-9)
  })
})

describe('moon', () => {
  it('2026-12-24 ~01:28 UTC is the next full moon (timeanddate: Dec 24 2026 01:28 UTC)', () => {
    const p = moonPhase(utc('2026-12-03T19:00:00Z'))
    expect(Math.abs(p.nextFullMoon - utc('2026-12-24T01:28:00Z'))).toBeLessThan(5 * 60e3)
    expect(p.name).toBe('Waning crescent')
    expect(p.percentIlluminated).toBeGreaterThan(20)
    expect(p.percentIlluminated).toBeLessThan(30)
  })
  it('is ~100 % lit at full moon and ~0 % at new moon', () => {
    expect(moonPhase(utc('2026-12-24T01:28:00Z')).percentIlluminated).toBeGreaterThan(99.5)
    expect(moonPhase(utc('2026-12-09T00:52:00Z')).percentIlluminated).toBeLessThan(0.5)
    expect(moonPhase(utc('2026-12-24T01:28:00Z')).name).toBe('Full Moon')
  })
})

describe('Mars time', () => {
  // NASA press kit: Perseverance touchdown 15:53 LMST (spacecraft time ≈ 20:43:38 UTC, 2021-02-18).
  it('Jezero is at 3:53 pm local mean solar time at Perseverance touchdown', () => {
    const t = marsLocalTime('jezero', utc('2021-02-18T20:43:38Z'))
    expect(t.hours).toBe(15)
    expect(Math.abs(t.minutes - 53)).toBeLessThanOrEqual(1)
    expect(t.sol).toBe(0)
  })
  // NASA PDS MSL catalog: Curiosity landed 15:03 LMST, 2012-08-06 05:17:57 UTC SCET.
  it('Gale is at 15:03 local mean solar time at Curiosity touchdown', () => {
    const t = marsLocalTime('gale', utc('2012-08-06T05:17:57Z'))
    expect(t.hours).toBe(15)
    expect(Math.abs(t.minutes - 3)).toBeLessThanOrEqual(1)
    expect(t.sol).toBe(0)
  })
  // Sol milestones published by NASA
  it('Perseverance sol 1000 began on 12 Dec 2023 (UTC)', () => {
    expect(marsLocalTime('jezero', utc('2023-12-11T23:00:00Z')).sol).toBe(999)
    expect(marsLocalTime('jezero', utc('2023-12-12T23:59:00Z')).sol).toBe(1000)
  })
  it('Curiosity sol 1000 = 30/31 May 2015 (it spans both UTC dates; NASA APOD says 31 May), sol 3980 = 17 Oct 2023 (NASA, Sequoia drill), sol 4000 = 6 Nov 2023', () => {
    expect(marsLocalTime('gale', utc('2015-05-30T12:00:00Z')).sol).toBe(1000)
    expect(marsLocalTime('gale', utc('2023-10-17T12:00:00Z')).sol).toBe(3980)
    expect(marsLocalTime('gale', utc('2023-11-06T23:59:00Z')).sol).toBe(4000)
  })
  it('a sol is 24 h 39 m 35.244 s: local time advances 24 h per 88 775.244 s', () => {
    const a = marsLocalTime('jezero', utc('2026-12-03T00:00:00Z'))
    const b = marsLocalTime('jezero', new Date(utc('2026-12-03T00:00:00Z').getTime() + 88775244))
    expect(b.sol - a.sol).toBe(1)
    expect(Math.abs(b.hoursFloat - a.hoursFloat)).toBeLessThan(0.001)
  })
})

describe('Voyager', () => {
  it('Voyager 1 is one light-day (25.902 billion km) away at 2026-11-18 10:16:07 UTC (NASA)', () => {
    within(voyagerDistance(1, utc('2026-11-18T10:16:07Z')).km, 25.902e9, 0.0005)
  })
  it('Voyager 1 reference: 172.37 AU from Earth on 2026-10-08 (JPL Horizons via WatchSat)', () => {
    within(voyagerDistance(1, utc('2026-10-08T00:00:00Z')).au, 172.37, 0.0005)
  })
  it('Voyager 2 reference: 21 727 061 621 km on 2026-12-03 18:03:19 UTC (JPL Horizons via Orbinauts)', () => {
    within(voyagerDistance(2, utc('2026-12-03T18:03:19Z')).km, 21727061621, 0.0005)
  })
  it('Voyager 2: NASA odometer 140.81264 AU around 2025-10-04', () => {
    within(voyagerDistance(2, utc('2025-10-04T05:14:00Z')).au, 140.81264, 0.001)
  })
  it('one-way signal time is about 24 hours for Voyager 1 now', () => {
    const v = voyagerDistance(1, utc('2026-12-03T19:00:00Z'))
    expect(v.lightTime.hours).toBeGreaterThan(23.9)
    expect(v.lightTime.hours).toBeLessThan(24.2)
    expect(v.approx).toBe(true)
  })
})

describe("what's up tonight", () => {
  it('returns planets with a direction and text, sorted, for Long Island', () => {
    const r = whatsUpTonight(40.79, -73.13, utc('2026-12-03T22:00:00Z'), { timeZone: 'America/New_York' })
    expect(r.planets.length).toBeGreaterThan(0)
    for (const p of r.planets) {
      expect(p.text.startsWith(p.name)).toBe(true)
      expect(p.peakAltitude).toBeGreaterThan(8)
    }
    // Dec 2026 evening: Saturn up in the southeast, Jupiter rises late (stargazing sites agree)
    expect(r.planets.map((p) => p.name)).toContain('Saturn')
    expect(r.planets.map((p) => p.name)).toContain('Jupiter')
  })
  it('AU constant is exact', () => expect(AU_KM).toBe(149597870.7))
})
