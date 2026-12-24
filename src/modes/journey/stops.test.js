import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { STOPS, STOP_S, MINUTES, wordAt } from './stops.js'
describe('the Night journey', () => {
  it('lasts about twenty minutes, through finished places only', () => {
    expect(STOPS.length).toBeGreaterThanOrEqual(6); expect(Math.abs(STOPS.length * STOP_S - MINUTES * 60)).toBeLessThan(15); for (const s of STOPS) { expect(s.scene.load, s.id).toBeTypeOf('function'); expect(s.scene.wait && !import.meta.env.VITE_ALL, s.id).toBeFalsy() }
  })
  it('has a picture for every stop', () => { for (const s of STOPS) expect(existsSync(`public/watch/cards/${s.id}.webp`), s.id).toBe(true) })
  it('keeps the captions short, with four at each stop', () => { for (const s of STOPS) { expect(s.words.length).toBe(4); for (const w of s.words) expect(w.length, w).toBeLessThan(105) } })
  it('shows each caption once, in order, with silence between', () => {
    const seen = []; for (let t = 0; t < STOP_S; t += 0.25) { const k = wordAt(t); if (k !== seen.at(-1)) seen.push(k) }
    expect(seen).toEqual([-1, 0, -1, 1, -1, 2, -1, 3, -1])
  })
})
