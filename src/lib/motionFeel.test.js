import { describe, expect, it } from 'vitest'
import { Flick, follow } from './motionFeel.js'
import { Boost } from './perf/power.js'
import { Look } from '../modes/watch/engine/look.js'

describe('Flick', () => {
  const drag = (f, n = 8) => { for (let i = 0; i < n; i++) f.add(10, 0, i * 16); return (n - 1) * 16 }
  it('gives the finger speed, however often the screen reports', () => {
    const a = new Flick(), b = new Flick(); const t = drag(a); for (let i = 0; i < 16; i++) b.add(5, 0, i * 8)
    expect(a.end(t)[0]).toBeCloseTo(625, -1); expect(b.end(120)[0]).toBeCloseTo(625, -1)
  })
  it('does not glide after holding still, or after a tap', () => {
    const f = new Flick(), t = drag(f); expect(f.end(t + 80)).toEqual([0, 0])
    f.add(3, 0, 0); expect(f.end(5)).toEqual([0, 0])
  })
})
it('the view stays with the finger, and turns slowly only when the app turns it', () => {
  const left = (turning) => { let x = 1; for (let i = 0; i < 6; i++) x *= 1 - follow(1 / 60, turning, 7); return x }
  expect(left(false)).toBeLessThan(0.03); expect(left(true)).toBeGreaterThan(0.4)
})
it('a Watch view glides at finger speed and settles', () => {
  const L = new Look({ fov: 60 }); L.grab(); for (let i = 0; i < 8; i++) L.drag(-10, 0, 600, i * 16)
  const at = L.dyaw; L.release(112); expect(L.vy).toBeCloseTo(62.5, 0)
  for (let i = 0; i < 240; i++) L.update(1 / 60); expect(L.dyaw - at).toBeGreaterThan(10); expect(L.dyaw - at).toBeLessThan(15)
})
describe('Boost', () => {
  const run = (b, dt, n, t = 1000) => { let r; for (let i = 0; i < n; i++) { t += dt; r = b.rate(t, 30, true); b.drew(t) } return [r, t] }
  it('60 only while moving, and only from the standard 30', () => {
    const b = new Boost(); expect(b.rate(1, 30, true)).toBe(60); expect(b.rate(1, 30, false)).toBe(30); expect(b.rate(1, 20, true)).toBe(20); expect(b.rate(1, 8, true)).toBe(8)
  })
  it('keeps 60 through a hitch, gives an even 30 when a scene cannot do it, and tries again', () => {
    const a = new Boost(); expect(run(a, 16.7, 200)[0]).toBe(60); a.rate(9000, 30, true); a.drew(9000); expect(a.rate(9001, 30, true)).toBe(60)
    const b = new Boost(), [r, t] = run(b, 28, 40); expect(r).toBe(30); expect(b.rate(t + 25000, 30, true)).toBe(60)
  })
})
