import { describe, it, expect } from 'vitest'
import { planStorm, ROUTES } from './storm.js'
describe('planStorm', () => {
  it('is deterministic, in range and mixes actions', () => {
    const a = planStorm({ n: 150, seed: 7 }), b = planStorm({ n: 150, seed: 7 })
    expect(a).toEqual(b)
    expect(a).toHaveLength(150)
    expect(a.every((s) => s.wait >= 60 && s.wait <= 600 && ROUTES.includes(s.to))).toBe(true)
    expect(new Set(a.map((s) => s.kind))).toEqual(new Set(['go', 'back', 'forward', 'double']))
  })
})
