import { describe, it, expect } from 'vitest'
import {
  lonLatToTile, tileBounds, tileUrl, toVec3, fromVec3, angDist, ancestorRect, levelForView, minDistFor,
  sunDirection, subSolar, approxMoonSun, localSolarHours, tileCols, tileRows, wrapLon,
} from './geo.js'
import { sunAtSite } from '../../lib/astro/site.js'

describe('tile maths', () => {
  it('level sizes follow the Trek 2:1 matrix', () => {
    expect([tileCols(0), tileRows(0)]).toEqual([2, 1])
    expect([tileCols(7), tileRows(7)]).toEqual([256, 128])
  })
  it('lat/lon to tile index', () => {
    expect(lonLatToTile(0, -10, 50)).toMatchObject({ x: 0, y: 0 })
    expect(lonLatToTile(0, 10, -50)).toMatchObject({ x: 1, y: 0 })
    // Jezero (18.4 N, 77.5 E) at level 5: 64 x 32 tiles
    expect(lonLatToTile(5, 77.5, 18.4)).toEqual({ z: 5, x: Math.floor((257.5 / 360) * 64), y: Math.floor((71.6 / 180) * 32) })
    // the antimeridian and the poles stay inside the grid
    expect(lonLatToTile(3, 180, -90)).toMatchObject({ x: 0, y: 7 })
    expect(lonLatToTile(3, -180, 90)).toMatchObject({ x: 0, y: 0 })
    expect(lonLatToTile(3, 179.99, 89.99)).toMatchObject({ x: 15, y: 0 })
  })
  it('tile bounds round-trip the index', () => {
    for (const [z, lon, lat] of [[2, 33, -12], [6, -120.5, 61.2], [7, 0.01, 0.01]]) {
      const t = lonLatToTile(z, lon, lat)
      const b = tileBounds(t.z, t.x, t.y)
      expect(lon).toBeGreaterThanOrEqual(b.lon0); expect(lon).toBeLessThan(b.lon1)
      expect(lat).toBeGreaterThan(b.lat0); expect(lat).toBeLessThanOrEqual(b.lat1)
    }
    expect(tileBounds(0, 1, 0)).toEqual({ lon0: 0, lon1: 180, lat1: 90, lat0: -90 })
  })
  it('url template uses row then column', () => {
    const L = { url: 'https://x/{z}/{y}/{x}.jpg' }
    expect(tileUrl(L, 3, 4, 7)).toBe('https://x/3/7/4.jpg')
  })
  it('ancestor rect locates a child in a coarser tile', () => {
    expect(ancestorRect(5, 13, 6, 3)).toEqual({ z: 3, x: 3, y: 1, ox: 0.25, oy: 0.5, s: 0.25 })
    expect(ancestorRect(4, 7, 2, 4)).toMatchObject({ x: 7, y: 2, ox: 0, oy: 0, s: 1 })
  })
})

describe('pin placement', () => {
  it('north pole is +Y, lon 0 is +X, east goes to -Z (right-hand side seen from outside)', () => {
    const n = toVec3(90, 0), e = toVec3(0, 90), o = toVec3(0, 0)
    expect(n[1]).toBeCloseTo(1); expect(o[0]).toBeCloseTo(1)
    expect(e[2]).toBeCloseTo(-1)
  })
  it('round-trips and measures distance', () => {
    const p = fromVec3(toVec3(-14.6, 175.5))
    expect(p.lat).toBeCloseTo(-14.6, 6); expect(p.lon).toBeCloseTo(175.5, 6)
    expect(angDist({ lat: 0, lon: 0 }, { lat: 0, lon: 90 })).toBeCloseTo(90, 6)
    expect(angDist({ lat: 90, lon: 0 }, { lat: -90, lon: 33 })).toBeCloseTo(180, 6)
    expect(wrapLon(190)).toBeCloseTo(-170)
  })
})

describe('level of detail', () => {
  it('picks finer tiles as you come closer, never beyond the data', () => {
    const far = levelForView(4, 1700, 50, 7), mid = levelForView(1.4, 1700, 50, 7), near = levelForView(1.001, 1700, 50, 7)
    expect(far).toBeLessThan(mid); expect(mid).toBeLessThanOrEqual(near); expect(near).toBe(7)
  })
  it('minimum distance keeps the finest level at about one texel per pixel', () => {
    const d = minDistFor(7, 1700, 50)
    expect(d).toBeGreaterThan(1); expect(d).toBeLessThan(1.5)
    expect(levelForView(d, 1700, 50, 7)).toBe(7)
    expect(minDistFor(8, 1700, 50)).toBeLessThan(d)
  })
})

describe('sun on the globe', () => {
  const date = new Date('2026-12-03T23:00:00Z')
  it('sun direction is a unit vector and matches the astro engine at the sub-solar point', () => {
    for (const b of ['mars', 'moon', 'mercury', 'venus', 'jupiter', 'saturn']) {
      const s = sunDirection(b, date)
      expect(Math.hypot(...s)).toBeCloseTo(1, 9)
    }
    // at the sub-solar point of Mars the Sun is overhead, per sunAtSite
    const sun = sunDirection('mars', date), p = subSolar(sun)
    const site = sunAtSite('jezero', date)
    // local true solar time at Jezero from the sub-solar longitude equals the engine's solar hours
    expect(localSolarHours(77.5, p.lon)).toBeCloseTo(site.solarHours, 1)
  })
  it('Mars sub-solar latitude stays within the axial tilt, Moon within ~1.6 deg', () => {
    expect(Math.abs(subSolar(sunDirection('mars', date)).lat)).toBeLessThan(26)
    expect(Math.abs(subSolar(sunDirection('moon', date)).lat)).toBeLessThan(2)
  })
  it('the Sun moves west across the surface as the world turns (sub-solar lon decreases)', () => {
    const a = subSolar(sunDirection('mars', date)).lon
    const b = subSolar(sunDirection('mars', new Date(date.getTime() + 3600e3))).lon
    const d = ((b - a + 540) % 360) - 180
    expect(d).toBeLessThan(0)
    expect(Math.abs(d)).toBeGreaterThan(13); expect(Math.abs(d)).toBeLessThan(16) // 360/24.66 h = 14.6 deg per hour
  })
  it('illustrative moon lighting sweeps once per orbit', () => {
    const t = new Date('2026-12-03T00:00:00Z')
    const a = approxMoonSun(1.769138, t), b = approxMoonSun(1.769138, new Date(t.getTime() + 1.769138 * 86400000))
    expect(a[0]).toBeCloseTo(b[0], 6); expect(a[2]).toBeCloseTo(b[2], 6)
  })
})
