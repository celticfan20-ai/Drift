import { describe, it, expect } from 'vitest'
import { LAND } from './land.js'
import { airlessLight, hazeLight, HAZE, gasLight, GAS } from './light.js'
import { STAND } from './info.js'
import { STAND_WORLDS, standPath, WEATHER_WORLDS, isImmersive } from '../../ui/layout/routes.js'
import { isImmersive as noReload } from '../../lib/version.js'
import { heightAt } from '../view/mars/terrain.js'

describe('land', () => {
  for (const [w, L] of Object.entries(LAND)) {
    it(`${w}: finite, repeatable, and open around the viewer`, () => {
      let max = -1e9
      for (let i = 0; i < 700; i++) {
        const r = 0.2 + i * 0.35, a = i * 2.4, x = Math.sin(a) * r, z = Math.cos(a) * r, h = heightAt(L.S, x, z)
        expect(Number.isFinite(h)).toBe(true); expect(L.S.height(x, z)).toBe(L.S.height(x, z))
        for (const m of L.S.masks(x, z)) { expect(m).toBeGreaterThanOrEqual(0); expect(m).toBeLessThanOrEqual(1.0001) }
        if (r < 25) max = Math.max(max, h - heightAt(L.S, 0, 0))
      }
      expect(max).toBeLessThan(L.S.eye * 1.6) // nothing walls the viewer in
      for (const H of L.hills) for (let az = 0; az < 360; az += 3) { expect(H.top(az)).toBeGreaterThan(-1); expect(H.top(az)).toBeLessThan(16) }
      for (const c of ['sand', 'dark', 'rock', 'slab']) for (const v of L.S[c]) { expect(v).toBeGreaterThan(0); expect(v).toBeLessThan(0.8) } // real albedos
    })
  }
  it('Mercury is darker than the Moon, and Europa and Io are far brighter', () => {
    expect(LAND.mercury.S.sand[1]).toBeLessThan(LAND.moon.S.sand[1]); expect(LAND.europa.S.sand[1]).toBeGreaterThan(0.5); expect(LAND.io.S.sand[1]).toBeGreaterThan(0.4)
  })
})

describe('light', () => {
  it('an airless sky is black at noon', () => { for (const v of airlessLight(60, { k: 10 }).lut.filter((_, i) => i % 4 < 3)) expect(v).toBeLessThan(0.001) })
  it('the Sun is cut off by the horizon and by an eclipse, and night is never black', () => {
    expect(airlessLight(5, { k: 10 }).face[0]).toBeGreaterThan(5); expect(airlessLight(-1, { k: 10 }).face[0]).toBe(0); expect(airlessLight(40, { k: 10, cover: 1 }).face[0]).toBe(0)
    expect(airlessLight(-40, { k: 10 }).night).toBeGreaterThan(0.3)
  })
  it('under haze there is no direct Sun, blue is weakest, and night still shows the ground', () => {
    for (const h of Object.values(HAZE)) {
      const m = hazeLight(60, h); expect(m.face).toEqual([0, 0, 0]); expect(m.groundAmbient[0]).toBeGreaterThan(m.groundAmbient[2] * 3)
      const n = hazeLight(-50, h); expect(n.night).toBe(1); expect(n.lut[0]).toBeGreaterThan(0.01); expect(n.lut[0]).toBeLessThan(m.lut[0] * 0.3)
    }
  })
})

describe('giant planets', () => {
  it('Saturn is gold, Uranus pale cyan, Neptune the bluest; night is dim, not black', () => {
    const sky = (w, alt) => { const l = gasLight(alt, GAS[w]).lut, i = (40 * 96 + 60) * 4; return [l[i], l[i + 1], l[i + 2]] }
    const s = sky('saturn', 3), u = sky('uranus', 15), n = sky('neptune', 40)
    expect(s[0]).toBeGreaterThan(s[2]); expect(u[1]).toBeGreaterThan(u[0]); expect(u[2]).toBeGreaterThan(u[0]); expect(n[2] / n[0]).toBeGreaterThan(u[2] / u[0])
    for (const w of Object.keys(GAS)) { const m = gasLight(-30, GAS[w]); expect(m.night).toBe(1); expect(m.face[0]).toBe(0); expect(sky(w, -30)[2]).toBeGreaterThan(0.002) }
  })
  it('light is finite and never negative at any Sun height', () => { for (const c of Object.values(GAS)) for (let a = -90; a <= 90; a += 5) { const m = gasLight(a, c); expect([...m.lut, ...m.face, ...m.groundAmbient].every((v) => v >= 0 && v < 1e4)).toBe(true) } })
})

describe('stand here', () => {
  it('every scene says it is a reconstruction’s basis, and has a route', () => {
    for (const w of STAND_WORLDS) { expect(STAND[w].based).toMatch(/^Based on/); expect(standPath(w)).toBe(`/stand/${w}`); expect(isImmersive(`/stand/${w}`)).toBe(true); expect(noReload(`/stand/${w}`)).toBe(true) }
    expect(standPath('mars', 'gale')).toBe('/view/gale'); expect(standPath('jupiter')).toBe('/station/jupiter')
    for (const w of WEATHER_WORLDS) expect(standPath(w), w).toBeTruthy() // every world has a scene
  })
})
