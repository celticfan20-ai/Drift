import { describe, it, expect } from 'vitest'
import { buildSky, skyAt, toDisplay, NIGHT_DISPLAY } from './marsSky.js'

const lum = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]

describe('Mars dust sky', () => {
  it('day sky is butterscotch: R > G > B away from the Sun', () => {
    const s = buildSky(50)
    const c = skyAt(s, 40, 2.4)
    expect(c[0]).toBeGreaterThan(c[1])
    expect(c[1]).toBeGreaterThan(c[2])
  })
  it('sunset has a small pale-blue halo around the Sun and a tan sky away from it', () => {
    const s = buildSky(0.5)
    const near = skyAt(s, 1, 0.03)
    const mid = skyAt(s, 8, 0.4)
    const far = skyAt(s, 25, 3.0)
    expect(near[2]).toBeGreaterThan(near[0] * 0.9)   // pale blue at the Sun
    expect(near[1]).toBeLessThan(near[2] * 1.05)    // cyan-blue, not green
    expect(mid[0]).toBeGreaterThan(mid[2])          // already tan 20+ degrees away
    expect(far[0]).toBeGreaterThan(far[2])
  })
  it('by day the glow round the Sun is pale, not blue, and brighter than the sky beside it', () => {
    const s = buildSky(30), near = skyAt(s, 30, 0.03), side = skyAt(s, 30, 0.5)
    expect(near[2]).toBeLessThan(near[0])
    expect(lum(near)).toBeGreaterThan(lum(side))
  })
  it('night sits at the dark floor and stars can be seen', () => {
    const s = buildSky(-30)
    const c = skyAt(s, 45, 1.0)
    expect(lum(c)).toBeLessThan(NIGHT_DISPLAY * 3)
    expect(s.limMag).toBeGreaterThan(5)
  })
  it('limiting magnitude falls monotonically as the Sun rises', () => {
    let prev = Infinity
    for (const a of [-30, -15, -6, -2, 0, 3, 10, 40]) {
      const m = buildSky(a).limMag
      expect(m).toBeLessThanOrEqual(prev + 1e-6)
      prev = m
    }
  })
  it('tone map stays in range and whitens very bright blue', () => {
    const t = toDisplay([2, 4, 40])
    expect(Math.max(...t)).toBeLessThanOrEqual(1.0001)
    expect(t[0]).toBeGreaterThan(0.3)
  })
})
