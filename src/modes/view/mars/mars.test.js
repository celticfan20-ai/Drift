import { describe, it, expect } from 'vitest'
import { photoUV, photoAz, PHOTO, PX_PER_DEG } from './photo.js'
import { buildSky, skyAt } from '../marsSky.js'
import { nightLift } from './MarsGround.js'
import { SITES, SHAPES, HILLS, heightAt, placeRocks, shapeRadius, groundWedge } from './terrain.js'

describe('NASA photo mapping', () => {
  it('keeps equal scale up and across, with the horizon at eye level', () => {
    const o = photoUV(PHOTO.centerAz, 0)
    expect(o.u).toBeCloseTo(0.5)
    expect(o.v * PHOTO.h).toBeCloseTo(PHOTO.horizonRow)
    const across = (photoUV(PHOTO.centerAz + 1, 0).u - o.u) * PHOTO.w, down = (photoUV(PHOTO.centerAz, -1).v - o.v) * PHOTO.h
    expect(across).toBeCloseTo(PX_PER_DEG); expect(down).toBeCloseTo(PX_PER_DEG)
  })
  it('turns a column back into the same bearing', () => { for (const az of [0, 95, 200, 359]) expect(photoAz(photoUV(az, 0).u)).toBeCloseTo(az) })
  it('gives the 3D hills the photo’s skyline: high in the west, low in the east', () => {
    const top = HILLS.jezero[0].top
    expect(top(259)).toBeGreaterThan(3)   // photo column 920
    expect(top(95)).toBeLessThan(0.8)
  })
})
describe('Mars terrain', () => {
  for (const id of ['jezero', 'gale']) {
    const S = SITES[id]
    it(`${id}: starts at your feet and never hides the hills`, () => {
      expect(heightAt(S, 0, 0)).toBe(0)
      for (let a = 0; a < 360; a += 5) for (const d of [30, 120, 500, 1400]) {
        const h = heightAt(S, Math.sin(a * Math.PI / 180) * d, Math.cos(a * Math.PI / 180) * d)
        expect(Math.atan2(h - S.eye, d) * 180 / Math.PI).toBeLessThan(0.6)
      }
    })
    it(`${id}: rocks are repeatable, outside your feet, small near and big far`, () => {
      const a = placeRocks(S, 0.3), b = placeRocks(S, 0.3)
      expect(a.length).toBe(b.length); expect(a[7]).toEqual(b[7]); expect(a.length).toBeGreaterThan(1000)
      for (const k of a) { expect(Math.hypot(k.x, k.z) - k.s).toBeGreaterThanOrEqual(0.99); expect(Number.isFinite(k.y)).toBe(true) }
    })
  }
  it('rock shapes are closed and sane', () => { for (const s of SHAPES) for (const d of [[1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0.577, 0.577, 0.577]]) { const r = shapeRadius(s, d); expect(r).toBeGreaterThan(0.3); expect(r).toBeLessThan(1.6) } })
  it('ground wedges meet without a gap', () => {
    const a = groundWedge(SITES.jezero, 0, 8, 64, 20), b = groundWedge(SITES.jezero, 1, 8, 64, 20)
    for (let j = 0; j < 20; j++) for (let k = 0; k < 3; k++) expect(a.pos[(j * 9 + 8) * 3 + k]).toBeCloseTo(b.pos[(j * 9) * 3 + k], 5)
  })
  it('Mount Sharp stands south-east of the landing site', () => {
    const top = HILLS.gale[1].top
    expect(top(141)).toBeGreaterThan(6); expect(top(330)).toBeLessThan(0.5)
  })
})
describe('Mars dusk', () => {
  it('has no black band on the horizon after sunset', () => {
    const lum = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]
    for (const alt of [0, -3, -6]) { const k = buildSky(alt); expect(lum(skyAt(k, 0.5, 0.3))).toBeGreaterThan(0.6 * lum(skyAt(k, 7, 0.3))) }
  })
  it('lifts the ground before the light is gone', () => {
    expect(nightLift(20)).toBe(0); expect(nightLift(-3)).toBeGreaterThan(0.6); expect(nightLift(-12)).toBe(1)
  })
})
