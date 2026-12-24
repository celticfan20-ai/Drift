import { describe, it, expect, beforeEach } from 'vitest'
import { axesFrom, headingOf, TiltView, skyAxes, _feed, _reset } from './tilt.js'
import { declination } from './astro/declination.js'

const alt = (A) => Math.asin(A.f[2]) * 57.29578
describe('tilt', () => {
  beforeEach(_reset)
  it('knows where the back of the phone points', () => {
    expect(alt(axesFrom(0, 90, 0))).toBeCloseTo(0) // upright: level
    expect(headingOf(axesFrom(0, 90, 0))).toBeCloseTo(0) // facing north
    expect(headingOf(axesFrom(270, 90, 0))).toBeCloseTo(90) // turned a quarter clockwise: east
    expect(headingOf(axesFrom(270, 20, 0))).toBeCloseTo(90) // and the same held almost flat
    expect(headingOf(axesFrom(270, 150, 0))).toBeCloseTo(90) // and held overhead
    expect(alt(axesFrom(0, 130, 0))).toBeCloseTo(40)
  })
  it('turning right looks right, tipping back looks up, and there is no jump past north', () => {
    const v = new TiltView(); v.from(axesFrom(5, 80, 0), 0); let q
    for (let a = 5; a >= -40; a -= 1) q = v.from(axesFrom((a + 360) % 360, 80, 0), 100)
    expect(q.yaw).toBeCloseTo(45); expect(q.pitch).toBeCloseTo(0)
    expect(v.from(axesFrom(320, 95, 0), 100).pitch).toBeCloseTo(15)
  })
  it('a quick lean shows as roll, and settles', () => {
    const v = new TiltView(); v.from(axesFrom(0, 90, 0), 0)
    const c = axesFrom(0, 90, 0), t = 20 / 57.29578, lean = { f: c.f, r: c.r.map((x, i) => x * Math.cos(t) - c.u[i] * Math.sin(t)), u: c.u.map((x, i) => x * Math.cos(t) + c.r[i] * Math.sin(t)) }
    expect(v.from(lean, 16).roll).toBeCloseTo(20, 0); let q; for (let i = 0; i < 600; i++) q = v.from(lean, 16 + i * 100); expect(Math.abs(q.roll)).toBeLessThan(0.1)
  })
  it('works lying on your side: turning the phone about its own long edge is still yaw', () => {
    const side = (turn) => { const a = turn / 57.29578; return { u: [1, 0, 0], f: [0, Math.cos(a), Math.sin(a)], r: [0, Math.sin(a), -Math.cos(a)] } }
    const v = new TiltView(); v.from(side(0), 0); const q = v.from(side(30), 10); expect(Math.abs(q.yaw)).toBeCloseTo(30); expect(q.pitch).toBeCloseTo(0)
  })
  it('lines the sky up with the compass, corrected to true north', () => {
    for (let i = 0; i < 5; i++) _feed({ alpha: 200, beta: 60, gamma: 0, webkitCompassHeading: 100, webkitCompassAccuracy: 5 })
    const A = skyAxes(-12.9, 0, 1); expect(headingOf(A)).toBeCloseTo(87.1, 1); expect(alt(A)).toBeCloseTo(-30)
  })
  it('magnetic declination matches the full model', () => {
    const d = new Date('2025-12-24')
    expect(declination(40.8, -73.2, d)).toBeCloseTo(-12.86, 0); expect(declination(68.35, 18.8, d)).toBeCloseTo(10.5, 0); expect(declination(34, -118, d)).toBeCloseTo(11.34, 0)
  })
})
