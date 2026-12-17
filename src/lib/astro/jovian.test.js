import { describe, it, expect } from 'vitest'
import * as Astronomy from 'astronomy-engine'
import {
  PERIOD_III_S, PERIOD_II_S, PERIOD_I_S, RATE_I, RATE_II, RATE_III, rotationDeg, grsLonII, grsLonIIIW, grsLonE, grsShift0, GRS, bandRate, bandShift,
  moonPositionsEqj, jovianEvents, shadowPoint, magNorth, sunEarthDirs,
} from './jovian.js'

const mod = (a, n) => ((a % n) + n) % n

describe('Jupiter rotation', () => {
  it('System III is 9h 55m 29.7s: 870.5366 deg per day, and one period is exactly one turn', () => {
    expect(PERIOD_III_S).toBeCloseTo(35729.7, 6)
    expect(RATE_III).toBeCloseTo(870.5366, 3)
    const t0 = Date.UTC(2026, 11, 17)
    expect(mod(rotationDeg(t0, t0 + PERIOD_III_S * 1000), 360)).toBeCloseTo(0, 6)
    expect(rotationDeg(t0, t0 + PERIOD_III_S * 500)).toBeCloseTo(180, 6)
  })
  it('matches the IAU spin angle astronomy-engine uses (same rate, to better than 0.01 deg/day)', () => {
    const a = Astronomy.RotationAxis(Astronomy.Body.Jupiter, new Date(Date.UTC(2026, 0, 1)))
    const b = Astronomy.RotationAxis(Astronomy.Body.Jupiter, new Date(Date.UTC(2026, 0, 2)))
    expect(mod(b.spin - a.spin, 360)).toBeCloseTo(mod(RATE_III, 360), 2)
  })
  it('the equatorial band (System I, 9h50m30s) is faster than System III, and System II is slightly slower', () => {
    expect(PERIOD_I_S).toBeCloseTo(35430.003, 3)
    expect(RATE_I).toBeCloseTo(877.9, 1)
    expect(RATE_I).toBeGreaterThan(RATE_III)
    expect(RATE_II).toBeLessThan(RATE_III)
    expect(RATE_III - RATE_II).toBeCloseTo(0.2666, 3)
  })
  it('the shear is calm: the equator gains about 7 degrees a day on the planet frame, belts lag a little, poles lag most', () => {
    expect(bandRate(0)).toBeCloseTo(RATE_I - RATE_III, 6)
    expect(bandRate(-20)).toBeLessThan(0); expect(bandRate(-20)).toBeGreaterThan(-0.6)
    expect(bandRate(80)).toBeLessThan(bandRate(-20))
    expect(bandRate(80)).toBeGreaterThan(-2)
    // smooth: no jump between neighbouring latitudes
    for (let l = -89; l < 89; l += 0.5) expect(Math.abs(bandRate(l + 0.5) - bandRate(l))).toBeLessThan(1.2)
    expect(bandRate(10)).toBeCloseTo(bandRate(-10), 9)
  })
  it('band shift grows linearly from the anchor', () => { expect(bandShift(0, 2, 5)).toBeCloseTo(5 + 2 * bandRate(0), 9) })
})

describe('Great Red Spot (approximate)', () => {
  it('is at the configured System II longitude at the epoch and drifts about 21 deg a year', () => {
    expect(grsLonII(GRS.epochMs)).toBeCloseTo(66, 6)
    expect(grsLonII(GRS.epochMs + 365.25 * 86400000)).toBeCloseTo(87, 4)
  })
  it('its System III drift is about 0.32 deg/day westward, matching the published rate', () => {
    const d = mod(grsLonIIIW(GRS.epochMs + 100 * 86400000) - grsLonIIIW(GRS.epochMs), 360)
    expect(d / 100).toBeGreaterThan(0.30); expect(d / 100).toBeLessThan(0.34)
    // the published point: about 119 deg (System III) on 2024-02-24
    expect(grsLonIIIW(Date.UTC(2024, 1, 24))).toBeGreaterThan(112); expect(grsLonIIIW(Date.UTC(2024, 1, 24))).toBeLessThan(126)
  })
  it('east longitude is the negative of the west one, and the map shift puts the map spot there', () => {
    const t = Date.UTC(2026, 11, 17)
    expect(mod(grsLonE(t) + grsLonIIIW(t), 360)).toBeCloseTo(0, 6)
    expect(mod(GRS.texLonE + grsShift0(t) - grsLonE(t) + 540, 360) - 180).toBeCloseTo(0, 6)
  })
})

describe('Galilean moons', () => {
  const d = new Date(Date.UTC(2026, 11, 17, 3, 0, 0))
  it('sit at their known distances from Jupiter (Jupiter radii)', () => {
    const p = moonPositionsEqj(d).map((v) => Math.hypot(...v))
    const km = p.map((r) => r * 69911)
    expect(km[0]).toBeGreaterThan(400000); expect(km[0]).toBeLessThan(445000) // Io about 422,000
    expect(km[1]).toBeGreaterThan(650000); expect(km[1]).toBeLessThan(690000) // Europa about 671,000
    expect(km[2]).toBeGreaterThan(1040000); expect(km[2]).toBeLessThan(1100000)
    expect(km[3]).toBeGreaterThan(1850000); expect(km[3]).toBeLessThan(1920000)
  })
  it('a moon on the sunward side throws its shadow on the lit cloud tops; one behind Jupiter does not', () => {
    const s = [1, 0, 0]
    const sp = shadowPoint([6, 0.3, 0], s)
    expect(sp).not.toBeNull()
    expect(Math.hypot(...sp)).toBeCloseTo(1, 6)
    expect(sp[0]).toBeGreaterThan(0.9) // on the day side
    expect(shadowPoint([-6, 0, 0], s)).toBeNull()
    expect(shadowPoint([6, 3, 0], s)).toBeNull() // misses the disc
  })
  it('finds transits and shadow transits for Io and Europa: Io about every 1.77 days, lasting 2 to 3.5 hours', () => {
    const ev = jovianEvents(d, 96)
    const io = ev.filter((e) => e.moon === 'io' && e.kind === 'transit' && e.end)
    expect(io.length).toBeGreaterThanOrEqual(2)
    for (const e of io) { const h = (e.end - e.start) / 3600000; expect(h).toBeGreaterThan(1.5); expect(h).toBeLessThan(3.6) }
    const gap = (io[1].start - io[0].start) / 86400000
    expect(gap).toBeGreaterThan(1.7); expect(gap).toBeLessThan(1.85)
    expect(ev.some((e) => e.kind === 'shadow' && e.moon === 'io')).toBe(true)
    expect(ev.some((e) => e.moon === 'europa')).toBe(true)
    for (let i = 1; i < ev.length; i++) expect(ev[i].start.getTime()).toBeGreaterThanOrEqual(ev[i - 1].start.getTime())
  })
  it('a transit is a moon in front of the disc as seen from Earth', () => {
    const [e0] = jovianEvents(d, 72, { moons: ['io'] }).filter((e) => e.kind === 'transit' && e.end)
    const mid = new Date((e0.start.getTime() + e0.end.getTime()) / 2)
    const { earth } = sunEarthDirs(mid)
    const m = moonPositionsEqj(mid)[0]
    const along = m[0] * earth[0] + m[1] * earth[1] + m[2] * earth[2]
    expect(along).toBeGreaterThan(0)
    expect(Math.sqrt(m[0] ** 2 + m[1] ** 2 + m[2] ** 2 - along * along)).toBeLessThan(1.1)
  })
})

describe('magnetic axis (approximate dipole)', () => {
  it('is tilted about 9.6 degrees from the rotation axis', () => {
    const m = magNorth()
    expect(Math.acos(m[1]) * 180 / Math.PI).toBeCloseTo(9.6, 6)
    expect(Math.hypot(...m)).toBeCloseTo(1, 9)
  })
})
