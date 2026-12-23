import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { Look, headingOf, dot, len } from './engine/look.js'
import { wantedTiles } from './engine/textures.js'
import { WatchClock } from './clock.js'
import { WATCH, watchScene } from './list.js'
import { sceneName } from '../../ui/SceneLoading.jsx'
import { isImmersive } from '../../lib/version.js'

describe('the Watch camera', () => {
  const run = (l, s, t = 0) => { for (let i = 0; i < s * 30; i++) l.update(1 / 30, t) }
  it('drifts by itself, stays where you leave it, and goes back on Recenter', () => {
    const l = new Look({ pitch: -20 }); run(l, 20); expect(Math.abs(l.yaw)).toBeGreaterThan(0.01)
    l.grab(); l.drag(-200, 0, 800); run(l, 5); const y = l.yaw; run(l, 60); expect(l.yaw).toBeCloseTo(y, 4)
    l.recenter(); run(l, 6); expect(Math.abs(l.dyaw)).toBeLessThan(0.05); expect(l.held).toBe(false)
  })
  it('ignores a clock that runs backwards and never tips over', () => {
    const l = new Look({ pitch: -20, minPitch: -80, maxPitch: 40 }); l.update(-5, 0); expect(Number.isFinite(l.yaw)).toBe(true); expect(l.t).toBe(0)
    l.grab(); for (let i = 0; i < 50; i++) l.drag(0, 200, 800); run(l, 3); expect(l.pitch * 57.2958).toBeLessThan(40.01)
  })
  it('gives square axes, and yaw turns right', () => {
    const l = new Look({ sway: { yaw: 0, pitch: 0 } }); l.held = true; l.dyaw = 90; l.update(0.01)
    const a = l.axes([1, 0, 0], [0, 0, 1]); expect(a.f[1]).toBeCloseTo(-1, 5); expect(dot(a.f, a.r)).toBeCloseTo(0, 6); expect(len(a.u)).toBeCloseTo(1, 6)
    expect(headingOf(a.f, [1, 0, 0], [0, 0, 1])).toBeCloseTo(90, 4)
  })
})
describe('map tiles', () => {
  const o = { tilesX: 32, tilesY: 16, cols: 8, rows: 5, minRow: 1, maxRow: 14 }
  it('covers 21 degrees around the station everywhere it goes, across the date line, with no slot used twice', () => {
    for (const lat of [-51.7, -20, 0, 33, 51.7]) for (const lon of [-180, -179, -90, 0, 100, 179.9]) {
      const w = wantedTiles(lon, lat, o); expect(w.tiles.length).toBe(40)
      expect(new Set(w.tiles.map((t) => `${t.c % 8},${t.r % 5}`)).size).toBe(40)
      for (const t of w.tiles) { expect(t.r).toBeGreaterThanOrEqual(1); expect(t.r).toBeLessThanOrEqual(14); expect(t.c).toBeGreaterThanOrEqual(0); expect(t.c).toBeLessThan(32) }
      const top = 90 - w.y0 * 11.25, bot = 90 - (w.y0 + 5) * 11.25; expect(top).toBeGreaterThanOrEqual(Math.min(78.75, lat + 20.3)); expect(bot).toBeLessThanOrEqual(Math.max(-78.75, lat - 20.3))
    }
  })
  it('every tile the window can ask for is in the app', () => { for (const m of ['dec', 'jul', 'night']) for (let r = 1; r <= 14; r++) for (let c = 0; c < 32; c++) expect(existsSync(`public/watch/earth/${m}/${c}-${r}.webp`)).toBe(true) })
})
describe('time', () => {
  it('Relaxed runs ahead, Real returns to now', () => {
    const c = new WatchClock(5, () => new Date(1e12)); c.tick(10); expect(c.now().getTime()).toBe(1e12 + 40000); expect(c.live).toBe(false)
    expect(c.setRate(1)).toBe(40000); expect(c.now().getTime()).toBe(1e12); expect(c.live).toBe(true); c.tick(-3); c.setRate(5); c.tick(-3); expect(c.ahead).toBe(0)
  })
})
describe('the list', () => {
  it('every scene has a picture, a credit and says what is real', () => {
    for (const s of WATCH) { expect(existsSync(`public/watch/cards/${s.id}.webp`), s.id).toBe(true); expect(s.credit).toMatch(/NASA/); expect(s.about.length).toBeGreaterThan(2); expect(s.rate).toBeGreaterThan(1); expect(sceneName(`/watch/${s.id}`)).toBe(s.world); expect(isImmersive(`/watch/${s.id}`)).toBe(true) }
    expect(watchScene('nope')).toBe(null); expect(isImmersive('/watch')).toBe(false)
  })
})
