import { describe, expect, it } from 'vitest'
import { WORLD_SITES, WEATHER_WORLDS, siteFor, conditionsSite, formatLatLon } from './sites.js'
import { conditions } from './index.js'
import { educatedGuesses } from './guesses.js'

const D = new Date('2026-12-18T21:00:00Z')

describe('named sites', () => {
  it('every Weather world has at least one site, Mars has Jezero and Gale', () => {
    for (const w of WEATHER_WORLDS) expect(WORLD_SITES[w]?.length).toBeGreaterThan(0)
    expect(WORLD_SITES.mars.map((s) => s.key)).toEqual(['jezero', 'gale'])
  })
  it('every site has lat in [-90, 90] and east lon in [-180, 180] (Drift’s convention), a name and a why line', () => {
    for (const w of WEATHER_WORLDS) for (const s of WORLD_SITES[w]) {
      expect(s.lat).toBeGreaterThanOrEqual(-90); expect(s.lat).toBeLessThanOrEqual(90)
      expect(s.lon).toBeGreaterThanOrEqual(-180); expect(s.lon).toBeLessThanOrEqual(180)
      expect(Number.isFinite(s.altKm)).toBe(true)
      expect(s.name.length).toBeGreaterThan(2); expect(s.why.length).toBeGreaterThan(10)
    }
  })
  it('every site gives a non-empty conditions list and a non-empty, all-ESTIMATED guess list', () => {
    for (const w of WEATHER_WORLDS) for (const s of WORLD_SITES[w]) {
      const rows = conditions(w, conditionsSite(s), D)
      expect(rows.length, `${w}/${s.key}`).toBeGreaterThan(0)
      for (const r of rows) expect(['LIVE', 'LATEST', 'TYPICAL', 'ESTIMATED']).toContain(r.tag)
      const g = educatedGuesses(w, s, D)
      expect(g.length, `${w}/${s.key}`).toBeGreaterThan(3)
      for (const r of g) { expect(r.tag).toBe('ESTIMATED'); expect(r.how?.length).toBeGreaterThan(10); expect(r.display).toBeTruthy() }
    }
  })
  it('formats coordinates with east longitude 0..360', () => {
    expect(formatLatLon(0.6741, 23.473)).toBe('0.67°N 23.47°E')
    expect(formatLatLon(-7.5, -57)).toBe('7.5°S 303°E')
    expect(formatLatLon(siteFor('jupiter').lat, siteFor('jupiter').lon)).toBe('7.5°N 260°E')
    expect(siteFor('mars', 'gale').key).toBe('gale')
    expect(siteFor('mars', 'nope').key).toBe('jezero')
  })
})
