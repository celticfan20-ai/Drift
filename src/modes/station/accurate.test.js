import { describe, it, expect } from 'vitest'
import { cloudLight, nightAmount, moonRadius, sunRadius, CLOUDS } from './accurate.js'

describe('Accurate Station colours', () => {
  it('lights clouds near-white at noon and orange at a low Sun', () => {
    const noon = cloudLight(45).direct, low = cloudLight(1).direct
    expect(noon[2] / noon[0]).toBeGreaterThan(0.68)
    expect(low[2] / low[0]).toBeLessThan(0.3)
  })
  it('keeps shadows cool: never redder than blue, never black', () => {
    for (const el of [45, 10, 1]) {
      const a = cloudLight(el).ambient
      expect(a[2]).toBeGreaterThanOrEqual(a[0])
      expect(a[2]).toBeGreaterThan(0.02)
    }
  })
  it('draws the Sun at true size, a fifth of its size from Earth', () => {
    expect(sunRadius(0.0512) * 64).toBeCloseTo(0.533 / 2 / 5.2, 3)
    expect(moonRadius(0.215)).toBeGreaterThan(moonRadius(0.125))
  })
  it('switches to the night view only after sunset', () => {
    expect(nightAmount(0.9)).toBe(0)
    expect(nightAmount(-41)).toBe(1)
  })
  it('has the white towers brightest', () => {
    const y = (c) => c[0] + c[1] + c[2]
    for (const k of ['brown', 'ochre', 'tan', 'cream']) expect(y(CLOUDS[k])).toBeLessThan(y(CLOUDS.white))
  })
})
