import { describe, expect, it } from 'vitest'
import { solarAt, sunEventsAt, SOLAR_DAY_H, RETROGRADE, earthMinutesPerDegree } from './solar.js'
import { WEATHER_WORLDS } from './sites.js'

const D = new Date('2026-12-18T21:00:00Z')
const diffH = (a, b) => ((a - b) % 24 + 36) % 24 - 12 // signed, -12..12

describe('local solar time', () => {
  it('works for every Weather world', () => {
    for (const w of WEATHER_WORLDS) {
      const s = solarAt(w, 0, 0, D)
      expect(s.hours).toBeGreaterThanOrEqual(0); expect(s.hours).toBeLessThan(24)
      expect(Math.abs(s.el)).toBeLessThanOrEqual(90)
    }
  })
  it('two longitudes 10° apart differ by 10/15 of a local hour, i.e. 10 × (day / 360) of Earth time', () => {
    for (const w of WEATHER_WORLDS) {
      const a = solarAt(w, 5, 20, D).hours, b = solarAt(w, 5, 30, D).hours
      expect(Math.abs(diffH(b, a))).toBeCloseTo(10 / 15, 6)
      // and the planet's own spin makes that true in time: the earlier place catches up after 10° of rotation
      const dt = 10 * earthMinutesPerDegree(w) * 60e3
      const [ahead, behind] = RETROGRADE[w] ? [20, 30] : [30, 20]
      const later = solarAt(w, 5, behind, new Date(D.getTime() + dt)).hours
      // Mercury's Sun speeds up and slows down a lot over its very eccentric orbit, so the mean day only holds roughly there
      expect(Math.abs(diffH(later, solarAt(w, 5, ahead, D).hours)), w).toBeLessThan(w === 'mercury' ? 0.75 : 0.02) // 0.02 h ≈ 1 minute of that world's clock
    }
  })
  it('Earth-time spacing per degree uses each world’s own day (Mars ≈ 4.1 min, Jupiter ≈ 1.65 min)', () => {
    expect(earthMinutesPerDegree('mars')).toBeCloseTo(4.11, 2)
    expect(earthMinutesPerDegree('jupiter')).toBeCloseTo(1.654, 2)
    expect(earthMinutesPerDegree('venus') / earthMinutesPerDegree('mars')).toBeGreaterThan(100)
  })
  it('the clock runs forward on a backwards-spinning world (Venus)', () => {
    const a = solarAt('venus', -7.5, -57, D).hours, b = solarAt('venus', -7.5, -57, new Date(D.getTime() + 86400e3)).hours
    expect(diffH(b, a)).toBeCloseTo((24 * 24) / SOLAR_DAY_H.venus, 1)
  })
  it('finds a sunrise and a sunset within one day at an equatorial site', () => {
    const ev = sunEventsAt('jupiter', 7.5, -100, D)
    expect(ev.rise && ev.set).toBeTruthy()
    expect(ev.rise - D).toBeLessThan(SOLAR_DAY_H.jupiter * 3.6e6 * 1.02)
    expect(ev.daylightH).toBeGreaterThan(3.5); expect(ev.daylightH).toBeLessThan(6.5)
  })
})
