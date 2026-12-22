import { describe, it, expect } from 'vitest'
import { gradeFor, sunV, sunAmount, moonsInView, HORIZON_V } from './grade.js'

const far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]))

describe('Station time of day', () => {
  it('day, golden hour, sunset and night have clearly different skies', () => {
    const g = [45.7, 9.9, 0.9, -41].map(gradeFor)
    expect(g.map((x) => x.name)).toEqual(['day', 'golden', 'sunset', 'night'])
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) expect(far(g[i].hor, g[j].hor)).toBeGreaterThan(0.3)
  })
  it('changes smoothly with elevation', () => {
    for (let el = -30; el < 60; el += 0.25) expect(far(gradeFor(el).hor, gradeFor(el + 0.25).hor)).toBeLessThan(0.08)
  })
  it('night never goes black', () => {
    expect(Math.min(...gradeFor(-60).shadow)).toBeGreaterThan(0.04)
  })
  it('the Sun is high by day and on the horizon at sunset', () => {
    expect(sunV(45)).toBeLessThan(0.35)
    expect(sunV(0)).toBeCloseTo(HORIZON_V)
    expect(sunAmount(-10)).toBe(0)
    expect(sunAmount(1)).toBe(1)
  })
  it('draws only sunlit Io, Europa and Ganymede that are up, inside the frame', () => {
    const m = (id, az, el, ecl = false) => ({ id, az, el, angRadiusDeg: 0.2, phase: 0.5, color: [1, 1, 1], eclipsedByJupiter: ecl })
    const out = moonsInView([m('io', 264, 30, true), m('europa', 97, 40), m('ganymede', 348, -83), m('callisto', 269, 5)])
    expect(out.map((x) => x.id)).toEqual(['europa'])
    expect(out[0].x).toBeGreaterThan(0.1); expect(out[0].x).toBeLessThan(0.9)
  })
})
