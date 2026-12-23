import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { moonSky, lonLat } from '../../lib/astro/moonframe.js'
import { orbitAt, pickWay, RATE, DIP, ORBIT, moonPlace } from './scenes/moon.js'
import { WatchClock } from './clock.js'
import { dot, norm, sub, mul } from './engine/look.js'
const D = Math.PI / 180
describe('the sky from the Moon', () => {
  it('keeps Earth over the near side, within the known wobble, all year', () => {
    let hi = 0; for (let d = 0; d < 365; d += 2) { const [lo, la] = lonLat(moonSky(new Date(Date.UTC(2026, 0, 1 + d))).earth); expect(Math.abs(lo)).toBeLessThan(8.3); expect(Math.abs(la)).toBeLessThan(7); hi = Math.max(hi, Math.abs(lo)) }
    expect(hi).toBeGreaterThan(5)
  })
  it('has Earth nearly dark at full Moon and nearly full at new Moon', () => { expect(moonSky(new Date('2026-12-24T01:28Z')).lit).toBeLessThan(0.01); expect(moonSky(new Date('2027-01-07T20:24Z')).lit).toBeGreaterThan(0.99) })
  it('puts the Sun over the lit side at half Moon', () => { const [lo] = lonLat(moonSky(new Date('2026-12-17T05:43Z')).sun); expect(Math.abs(lo - 90)).toBeLessThan(10) })
  it('on 24 December 1968 Earth is a bit more than half lit, as in the photograph', () => { const k = moonSky(new Date('1968-12-24T16:38Z')).lit; expect(k).toBeGreaterThan(0.6); expect(k).toBeLessThan(0.8) })
})
describe('the orbit', () => {
  it('goes round in 118 minutes with Earth on the horizon at time 0', () => {
    expect(360 / RATE / 60).toBeCloseTo(117.8, 0)
    for (const way of [-1, 1]) { const sky = moonSky(new Date('2026-12-28T00:00Z')), le = lonLat(sky.earth)[0]; const el = (t) => { const { up, fwd } = orbitAt(t, way, le); expect(dot(up, fwd)).toBeCloseTo(0, 9); return Math.asin(dot(up, norm(sub(mul(sky.earth, sky.km), mul(up, ORBIT))))) / D + DIP }; expect(Math.abs(el(0))).toBeLessThan(1); expect(el(120)).toBeGreaterThan(el(-120) + 8) }
  })
  it('picks the better lit edge', () => { expect(pickWay({ earth: [1, 0, 0], sun: [0, 1, 0] })).toBe(-1); expect(pickWay({ earth: [1, 0, 0], sun: [0, -1, 0] })).toBe(1) })
  it('names what is below', () => { expect(moonPlace(129, -20)).toBe('Tsiolkovsky crater'); expect(moonPlace(87, -1)).toBe('Mare Smythii'); expect(moonPlace(180, 20)).toBe('the far side highlands') })
  it('has every tile', () => { for (const k of ['high', 'color']) for (let c = 0; c < 32; c++) for (let r = 5; r <= 10; r++) expect(existsSync(`public/watch/moon/${k}/${c}-${r}.webp`)).toBe(true) })
  it('can live on another day and come back', () => { let t = 1e12; const c = new WatchClock(1, () => new Date(t)); c.setEpoch('apollo8', '1968-12-24T16:38:00Z'); t += 5000; expect(c.now().toISOString()).toBe('1968-12-24T16:38:05.000Z'); c.setEpoch('now'); expect(c.now().getTime()).toBe(t) })
})
