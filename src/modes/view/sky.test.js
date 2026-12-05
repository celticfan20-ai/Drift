import { describe, it, expect } from 'vitest'
import { limitingMagnitude } from './SkyViewer.js'

describe('limiting magnitude (what you can see as the Sun moves)', () => {
  it('is full dark below -18°, and falls monotonically to a bright-day value', () => {
    expect(limitingMagnitude(-40)).toBeCloseTo(6.4, 1)
    let prev = 99
    for (let a = -30; a <= 30; a += 2) { const l = limitingMagnitude(a); expect(l).toBeLessThanOrEqual(prev + 1e-9); prev = l }
    expect(limitingMagnitude(40)).toBeLessThan(-3)
  })
  it('Earth (about -2.5) is hidden in full daylight but visible at dusk; Sirius survives longer', () => {
    expect(limitingMagnitude(30)).toBeLessThan(-2.5)
    expect(limitingMagnitude(-6)).toBeGreaterThan(-2.5)
    expect(limitingMagnitude(-1)).toBeGreaterThan(-1.44)
  })
})
