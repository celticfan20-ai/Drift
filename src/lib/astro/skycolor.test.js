import { describe, it, expect } from 'vitest'
import { blackbodySRGB, rayleighDepth, airmass, sunLight, skyRadiance, encodeSRGB, luminance, skyTable, skyShown } from './skycolor.js'

function hsv([r, g, b]) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn
  const h = d === 0 ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: h * 60, s: mx ? d / mx : 0, v: mx }
}
const shown = (view, sun, az) => encodeSRGB(skyShown(view, sun, az))
const blueness = (c) => c[2] / (c[0] + c[1] + c[2])

describe('sunlight', () => {
  it('is near-white and slightly warm at 5772 K', () => {
    const [r, g, b] = blackbodySRGB(5772)
    expect(r).toBeCloseTo(1); expect(g).toBeGreaterThan(0.92); expect(b).toBeGreaterThan(0.86); expect(b).toBeLessThan(g)
  })
  it('follows temperature', () => {
    expect(blackbodySRGB(2000)[2]).toBeLessThan(0.3)
    expect(blackbodySRGB(12000)[2]).toBeCloseTo(1)
  })
  it('reddens only toward the horizon', () => {
    const ratio = (el) => { const c = sunLight(el); return c[2] / c[0] }
    expect(ratio(60)).toBeGreaterThan(0.7)
    expect(ratio(10)).toBeLessThan(ratio(60))
    expect(ratio(1)).toBeLessThan(0.2)
  })
})

describe('Jupiter sky', () => {
  it('Rayleigh strength goes as 1/wavelength^4 and is thinner than on Earth', () => {
    expect(rayleighDepth(450) / rayleighDepth(650)).toBeCloseTo((650 / 450) ** 4, 5)
    expect(rayleighDepth(550)).toBeGreaterThan(0.02)
    expect(rayleighDepth(550)).toBeLessThan(0.097)
  })
  it('has a long path at the horizon', () => {
    expect(airmass(90)).toBeCloseTo(1, 2)
    expect(airmass(0)).toBeCloseTo(64, 0)
  })
  it('is bluer at high Sun than at low Sun', () => {
    for (const az of [0, 90, 180]) expect(blueness(shown(30, 45, az))).toBeGreaterThan(blueness(shown(3, 1, az)))
    expect(blueness(shown(45, 45, 180))).toBeGreaterThan(0.38)
  })
  it('is orange-red near a low Sun', () => {
    const { h, s } = hsv(shown(1.5, 1, 3))
    expect(h).toBeLessThan(45); expect(s).toBeGreaterThan(0.4)
  })
  it('never leaves the blue to orange-red arc: no purple, magenta or pink', () => {
    for (let sun = -10; sun <= 80; sun += 1) {
      for (const view of [0, 2, 5, 10, 20, 35, 60, 90]) {
        for (const az of [0, 5, 20, 60, 120, 180]) {
          const { h, s, v } = hsv(shown(view, sun, az))
          if (s > 0.08 && v > 0.02) expect(h, `sun ${sun} view ${view} az ${az}`).toSatisfy((x) => x <= 250 || x >= 352)
        }
      }
    }
  })
  it('is near-dark at night', () => {
    expect(luminance(skyRadiance(30, -20, 90))).toBeLessThan(luminance(skyRadiance(30, 30, 90)) / 1000)
  })
  it('builds a finite table', () => {
    for (const el of [-8, 0, 45]) expect(skyTable(el).every(Number.isFinite)).toBe(true)
  })
})
