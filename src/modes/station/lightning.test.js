import { describe, it, expect } from 'vitest'
import { Lightning, pickStrike, nextGap } from './lightning.js'

describe('lightning', () => {
  it('comes every 10 to 20 s at night, less often by day, and mostly where you are looking', () => {
    for (let i = 0; i < 200; i++) { const n = nextGap(true, false); expect(n).toBeGreaterThanOrEqual(10); expect(n).toBeLessThanOrEqual(20); expect(nextGap(false, false)).toBeGreaterThan(20) }
    let seen = 0; const look = { az: 90, alt: 2 }, half = { x: 16, y: 32 }
    for (let i = 0; i < 2000; i++) { const p = pickStrike(look, half); if (Math.abs(p.az - 90) < 16 && Math.abs(p.el - 2) < 32) seen++; expect(p.el).toBeLessThanOrEqual(4) }
    expect(seen / 2000).toBeGreaterThan(0.8)
  })
  it('with steady: every 10 to 20 s and always in view at night, also with Motion: Real', () => {
    const hits = [], look = { az: 40, alt: 0 }, half = { x: 16, y: 32 }, L = new Lightning({ onStrike: (p) => hits.push(p) }); let t = 0
    const at = []; for (; t < 600; t += 1 / 30) { const n = hits.length; L.update(t, 1 / 30, { night: 1, real: true, look, half, steady: true }); if (hits.length > n) at.push(t) }
    at.slice(1).forEach((x, i) => { expect(x - at[i]).toBeGreaterThan(9.9); expect(x - at[i]).toBeLessThan(20.2) })
    for (const p of hits) expect(Math.abs(((p.az - 40 + 540) % 360) - 180)).toBeLessThan(16)
    expect(hits.length).toBeGreaterThan(28)
  })
  it('flashes, tells the sound once per strike, is weaker by day, and never strobes', () => {
    let strikes = 0
    const run = (night) => { const L = new Lightning({ onStrike: () => strikes++ }); let max = 0, lit = 0, rises = 0, prev = 0, up = false
      for (let t = 0; t < 120; t += 1 / 60) { const w = L.update(t, 1 / 60, { night, look: { az: 0, alt: 0 }, half: { x: 16, y: 32 } }); max = Math.max(max, w); if (w > 0.05) lit++; if (w > prev + 1e-4 && !up) { up = true; rises++ } else if (w < prev) up = false; prev = w }
      return { max, lit, rises } }
    const n = run(1), before = strikes, d = run(0)
    expect(before).toBeGreaterThanOrEqual(6); expect(before).toBeLessThanOrEqual(12)
    expect(n.max).toBeGreaterThan(0.6); expect(d.max).toBeLessThan(n.max * 0.75); expect(n.rises).toBeLessThanOrEqual(before * 3)
  })
})
