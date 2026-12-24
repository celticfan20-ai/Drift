import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { DEEP, SHELVES, WORLDS, everyPlace, onMap, visitFor } from './atlas.js'
import { WATCH } from '../watch/list.js'
import { matchRoute } from '../../appRoutes.js'
describe('the atlas', () => {
  it('holds every Watch place exactly once on the shelves, and all of them on the map', () => {
    const on = SHELVES.flatMap((s) => s.scenes.map((x) => x.id)); expect([...on].sort()).toEqual(WATCH.map((x) => x.id).sort()); expect(new Set(on).size).toBe(on.length)
    const paths = everyPlace().map((p) => p.path); for (const x of WATCH) expect(paths, x.id).toContain(`/watch/${x.id}`)
  })
  it('only leads to real screens, with a name and a picture', () => {
    for (const p of everyPlace()) { expect(matchRoute(p.path), p.path).toBeTruthy(); expect(p.name, p.path).toBeTruthy() }
    for (const x of WORLDS) expect(existsSync(x.card ? `public/watch/cards/${x.card}.webp` : `public/home/globes/${x.id}.webp`), x.id).toBe(true)
  })
  it('leads from the sky to the place', () => {
    expect(visitFor({ name: 'The Moon' })).toBe('/globe/moon'); expect(visitFor({ name: 'Saturn' })).toBe('/globe/saturn'); expect(visitFor({ name: 'Orion Nebula', go: '/watch/orion' })).toBe('/watch/orion'); expect(visitFor({ name: 'Vega' })).toBe(null)
  })
  it('puts things where they are along the Milky Way', () => {
    const [x, y] = onMap(266.417, -29.008); expect(x).toBeCloseTo(240 / 360, 2); expect(y).toBeCloseTo(0.5, 2); for (const d of DEEP) { const p = onMap(d.ra, d.dec); expect(p[1]).toBeGreaterThan(0.1); expect(p[1]).toBeLessThan(0.9) }
  })
})
