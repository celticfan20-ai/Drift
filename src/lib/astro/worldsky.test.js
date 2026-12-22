import { describe, it, expect } from 'vitest'
import { worldSky, lockedMoon, ringLimitLat } from './worldsky.js'
import { solarAt } from '../conditions/solar.js'
import { sceneFrame } from '../../modes/globe/geo.js'
import { siteFor, WORLD_SITES } from '../conditions/sites.js'

const at = (w, iso) => worldSky(w, siteFor(w), new Date(iso), { stars: false })
describe('the sky at a named place', () => {
  it('has the same Sun as the Weather page', () => {
    for (const w of ['moon', 'mercury', 'venus', 'titan', 'io', 'europa', 'saturn', 'uranus', 'neptune']) for (const t of ['2026-12-22T12:00:00Z', '2027-03-04T05:06:00Z']) {
      const s = siteFor(w), d = new Date(t)
      expect(at(w, t).sun.alt, w).toBeCloseTo(solarAt(w, s.lat, s.lon, d).el, 1)
    }
  })
  it('Apollo 11: a low morning Sun in the east and Earth high in the west', () => {
    const k = at('moon', '1969-07-20T20:17:00Z')
    expect(k.sun.alt).toBeGreaterThan(9); expect(k.sun.alt).toBeLessThan(12) // NASA: about 10.8 degrees at landing
    expect(k.sun.az).toBeGreaterThan(80); expect(k.sun.az).toBeLessThan(95)
    const e = k.discs[0]
    expect(e.alt).toBeGreaterThan(55); expect(e.alt).toBeLessThan(75); expect(e.az).toBeGreaterThan(240)
    expect(e.radius * 2 * 57.2958).toBeGreaterThan(1.7); expect(e.radius * 2 * 57.2958).toBeLessThan(2.1)
  })
  it('Earth’s phase is the opposite of the Moon’s: nearly new at full Moon (24 December 2026)', () => { expect(at('moon', '2026-12-24T01:30:00Z').discs[0].phase).toBeLessThan(0.01) })
  it('the Earth map is turned the right way: at 12:00 UTC the Sun stands over the Greenwich meridian', () => {
    const k = at('moon', '2026-12-22T12:00:00Z').discs[0]
    const p = k.map.map((r) => r[0] * k.sunDir[0] + r[1] * k.sunDir[1] + r[2] * k.sunDir[2])
    expect(Math.atan2(-p[2], p[0]) * 57.2958).toBeCloseTo(0, -1); expect(Math.asin(p[1]) * 57.2958).toBeCloseTo(-23.4, 0)
  })
  it('Jupiter hangs still over Loki, about 39 times the width of our Moon, and sits on Conamara’s western horizon', () => {
    for (const t of ['2026-12-22T00:00:00Z', '2026-12-23T00:00:00Z']) {
      const j = at('io', t).discs[0]
      expect(j.alt).toBeGreaterThan(34); expect(j.alt).toBeLessThan(39); expect(j.az).toBeGreaterThan(240); expect(j.az).toBeLessThan(275)
      expect(j.radius * 2 * 57.2958).toBeGreaterThan(18); expect(j.radius * 2 * 57.2958).toBeLessThan(20)
      const e = at('europa', t).discs[0]
      expect(Math.abs(e.alt - 4)).toBeLessThan(2); expect(e.az).toBeGreaterThan(260); expect(e.az).toBeLessThan(280)
      expect(e.radius * 2 * 57.2958).toBeGreaterThan(11); expect(e.radius * 2 * 57.2958).toBeLessThan(13)
    }
  })
  it('Huygens landed where the Sun was well up, at 192.3 degrees west', () => {
    expect(WORLD_SITES.titan[0].lon).toBeCloseTo(360 - 192.3, 1)
    expect(at('titan', '2005-01-14T11:38:00Z').sun.alt).toBeGreaterThan(50)
  })
  it('Titan circles close to Saturn’s equator, Triton steeply and backwards round Neptune', () => {
    const ang = (id, w) => { // tilt of the orbit against the planet's equator, and which way round
      const d = new Date('2026-12-22T00:00:00Z'), f = sceneFrame(w, d), a = f(lockedMoon(id, d)), b = f(lockedMoon(id, new Date(d.getTime() + 86400e3)))
      const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
      return (Math.acos(n[1] / Math.hypot(...n)) * 180) / Math.PI
    }
    expect(ang('titan', 'saturn')).toBeLessThan(1.5)
    expect(ang('triton', 'neptune')).toBeGreaterThan(155); expect(ang('triton', 'neptune')).toBeLessThan(159)
  })
  it('Saturn’s main rings cannot be seen from the hexagon at 78 north', () => { expect(ringLimitLat(136775 / 60268)).toBeGreaterThan(63); expect(ringLimitLat(136775 / 60268)).toBeLessThan(65) })
  it('Jupiter covers the Sun once an orbit at Loki', () => {
    let n = 0
    for (let h = 0; h < 43; h += 0.5) n += at('io', new Date(Date.UTC(2026, 11, 22) + h * 3600e3).toISOString()).sunCover > 0.99 ? 1 : 0
    expect(n).toBeGreaterThan(2); expect(n).toBeLessThan(7)
  })
})
