import { describe, it, expect } from 'vitest'
import { ringFrame, ride, ringSpeed, partOf } from './scenes/saturn.js'
import { dot, cross } from './engine/look.js'
describe('Saturn ring ride', () => {
  it('has the Sun where the almanacs put it: edge-on in May 2025, about 27 degrees at the 2017 solstice', () => {
    expect(Math.abs(ringFrame(new Date('2025-05-06T00:00Z')).sunLat)).toBeLessThan(0.4)
    expect(ringFrame(new Date('2017-05-24T00:00Z')).sunLat).toBeCloseTo(26.7, 0)
    expect(ringFrame(new Date('2026-12-23T00:00Z')).sunLat).toBeLessThan(-5) // the south side is lit now
  })
  it('puts z on the lit side, in a right-handed frame', () => { for (const d of ['2017-05-24', '2026-12-23']) { const f = ringFrame(new Date(d)); expect(dot(cross(f.x, f.y), f.z)).toBeCloseTo(1, 6); expect(f.flip).toBe(f.sunLat > 0 ? 1 : -1) } })
  it('the path joins up, crosses in the A and C rings and never jumps', () => {
    expect(partOf(ride(0).r)).toBe('the A ring'); expect(partOf(ride(0.5).r)).toBe('the C ring'); expect(ride(0).h).toBeCloseTo(0, 9); expect(ride(0.25).h).toBeCloseTo(15000, 0); expect(ride(0.75).h).toBeCloseTo(-15000, 0)
    for (let i = 0; i < 4000; i++) { const a = ride(i / 4000), b = ride((i + 1) / 4000); expect(Math.abs(a.r - b.r)).toBeLessThan(400); expect(Math.abs(Math.asinh(a.h / 0.0036) - Math.asinh(b.h / 0.0036))).toBeLessThan(0.05) }
  })
  it('keeps pace with the ice at the real speed', () => { expect(ringSpeed(133589)).toBeCloseTo(16.8, 0); expect(partOf(120000)).toBe('the Cassini Division') })
})
