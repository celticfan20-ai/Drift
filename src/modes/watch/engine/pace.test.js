import { describe, it, expect } from 'vitest'
import { Pace } from './pace.js'
const W = 1 / 30
const run = (p, sec, dt) => { let n = 0; for (let t = 0; t < sec; t += dt) if (p.tick(dt, W)) n++; return n }
describe('picture sharpness follows the phone', () => {
  it('starts at 2.4x, and goes up to 2.5x only after a calm stretch', () => { const p = new Pace(); expect(p.level[1]).toBe(2.4); expect(run(p, 15, W)).toBe(0); run(p, 15, W); expect(p.level[1]).toBe(2.5); expect(run(p, 600, W)).toBe(0) })
  it('never traces more rays than the old fixed 1.6x, at any level or power mode', () => { for (const m of ['full', 'low', 'saver']) for (const [ray, out] of new Pace(m).levels) { expect(ray).toBeLessThan(1.6); expect(out).toBeGreaterThanOrEqual(ray); expect(out).toBeLessThanOrEqual(2.5) } })
  it('softens within a few seconds when frames come late, then climbs back when they do not', () => { const p = new Pace(); run(p, 3.2, W); run(p, 4, 0.05); expect(p.level[1]).toBeLessThan(2.4); run(p, 120, W); expect(p.level[1]).toBe(2.5) })
  it('one hitch, a pause or a stray late frame changes nothing', () => { const p = new Pace(); run(p, 4, W); p.tick(0.9, W); p.tick(0.25, W); p.tick(NaN, W); for (let i = 0; i < 300; i++) p.tick(i % 6 ? W : 0.05, W); expect(p.level[1]).toBe(2.4) })
  it('does not go up while frames are few on purpose, but still goes down when they come late', () => { const p = new Pace(); for (let i = 0; i < 6000; i++) p.tick(0.05, 0.05, false); expect(p.level[1]).toBe(2.4); for (let i = 0; i < 40; i++) p.tick(0.1, 0.05, false); expect(p.level[1]).toBeLessThan(2.4) })
  it('does not flip-flop on a phone that cannot hold the higher level', () => {
    const p = new Pace(); let n = 0, high = 0; for (let t = 0; t < 1800;) { const dt = p.i > 2 ? 0.05 : W; t += dt; if (p.i > 2) high += dt; if (p.tick(dt, W)) n++ }
    expect(n).toBeLessThanOrEqual(14); expect(high / 1800).toBeLessThan(0.02) // half an hour: a handful of tries, further and further apart
  })
  it('stops at the bottom', () => { const p = new Pace(); run(p, 120, 0.06); expect(p.i).toBe(0); expect(p.level[1]).toBe(1.7) })
})
