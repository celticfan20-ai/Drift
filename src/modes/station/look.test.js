import { describe, it, expect } from 'vitest'
import { turnDrag, clampPitch } from './look.js'

describe('Station free look', () => {
  it('turns past a full circle without a jump', () => {
    let v = { yaw: 350, pitch: 0 }
    for (let i = 0; i < 100; i++) v = turnDrag(v, -100, 0, 0.075)
    expect(v.yaw).toBeCloseTo(350 + 750)
    expect(v.pitch).toBe(0)
  })
  it('stops at 30 down and straight up', () => {
    expect(turnDrag({ yaw: 0, pitch: 0 }, 0, -5000, 0.075).pitch).toBe(-30)
    expect(turnDrag({ yaw: 0, pitch: 0 }, 0, 5000, 0.075).pitch).toBe(89.5)
    expect(clampPitch(12)).toBe(12)
  })
})
