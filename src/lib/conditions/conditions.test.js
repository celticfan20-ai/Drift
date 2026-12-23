import { readingText } from '../units.js'
import { describe, it, expect } from 'vitest'
import { conditions, conditionsStrip, TAGS } from './index.js'
import { marsLs } from '../astro/mars.js'
import { marsAirTempK, marsPressurePa, marsDustTau, marsWindMs, marsSeasonName } from './mars.js'
import { saturnLs, uranusLs, neptuneLs } from './giants.js'
import { venusAt } from './venus.js'
import { airlessSurfaceK } from './moons.js'

const D = (s) => new Date(s)
const jez = { key: 'jezero', lat: 18.4446, lon: 77.4509 }
const gale = { key: 'gale', lat: -4.5895, lon: 137.4417 }
const get = (list, id) => list.find((r) => r.id === id)

describe('Mars season (Ls, Mars24)', () => {
  it('matches PDS-logged Ls at known dates', () => {
    expect(marsLs(D('2021-02-19T21:50:00Z'))).toBeCloseTo(6.06, 0) // MEDA sol 1 log: Ls 6.06
    expect(marsLs(D('2012-08-07T04:04:38Z'))).toBeCloseTo(151.0, 0) // REMS sol 1: Ls 151.0
  })
  it('puts the 2018 global storm onset near Ls 185', () => {
    expect(marsLs(D('2018-06-01T00:00:00Z'))).toBeGreaterThan(183)
    expect(marsLs(D('2018-06-01T00:00:00Z'))).toBeLessThan(188)
  })
  it('names seasons', () => { expect(marsSeasonName(95)).toBe('Northern summer') })
})

describe('Mars climatology stays in published ranges', () => {
  it('air temperature is cold at night and warmer by day, inside 170-290 K', () => {
    for (let ls = 0; ls < 360; ls += 15) for (let h = 0; h < 24; h += 1) {
      const t = marsAirTempK(ls, h, 18)
      expect(t).toBeGreaterThan(170); expect(t).toBeLessThan(290)
    }
    expect(marsAirTempK(250, 14)).toBeGreaterThan(marsAirTempK(250, 5) + 60)
    expect(marsAirTempK(250, 14)).toBeGreaterThan(marsAirTempK(100, 14))
  })
  it('afternoon is the warmest hour and pre-dawn the coldest', () => {
    const hs = [...Array(48)].map((_, i) => i / 2)
    const T = hs.map((h) => marsAirTempK(200, h))
    expect(hs[T.indexOf(Math.max(...T))]).toBeCloseTo(14, 0)
    expect(hs[T.indexOf(Math.min(...T))]).toBeCloseTo(5, 0)
  })
  it('pressure has its minimum near Ls 150 and maximum near Ls 260, in Gale/Jezero range', () => {
    const p = (ls) => marsPressurePa(ls, 12, 830)
    expect(p(150)).toBeLessThan(p(60)); expect(p(260)).toBeGreaterThan(p(150) * 1.15)
    for (let ls = 0; ls < 360; ls += 10) { expect(p(ls)).toBeGreaterThan(650); expect(p(ls)).toBeLessThan(960) }
  })
  it('dust is higher in storm season and wind peaks by day', () => {
    expect(marsDustTau(260)).toBeGreaterThan(marsDustTau(100))
    expect(marsWindMs(100, 13)).toBeGreaterThan(marsWindMs(100, 2) + 3)
  })
  it('flags dust storm season by Ls and always says it cannot be forecast', () => {
    const quiet = conditions('mars', jez, D('2026-12-17T12:00:00Z')) // Ls ~37
    expect(get(quiet, 'storm').display).toBe('Quiet season')
    const dusty = conditions('mars', jez, D('2018-07-01T12:00:00Z')) // Ls ~ 195
    expect(get(dusty, 'storm').display).toBe('Dust storm season')
    expect(get(dusty, 'storm').note).toMatch(/no way to forecast/)
    expect(get(dusty, 'storm').tag).toBe('TYPICAL')
  })
  it('tags: only calculations are LIVE, climatology TYPICAL', () => {
    const r = conditions('mars', gale, D('2026-06-01T03:00:00Z'))
    for (const id of ['time', 'ls', 'sun']) expect(get(r, id).tag).toBe('LIVE')
    for (const id of ['temp', 'pressure', 'wind', 'dust', 'storm']) expect(get(r, id).tag).toBe('TYPICAL')
  })
  it('local time follows the longitude: Jezero and Gale differ by their longitude', () => {
    const d = D('2026-06-01T03:00:00Z')
    const a = get(conditions('mars', jez, d), 'time').value, b = get(conditions('mars', gale, d), 'time').value
    const diff = (((b - a) / 60 + 36) % 24) - 12 // hours
    expect(Math.abs(Math.abs(diff) - (137.4417 - 77.4509) / 15)).toBeLessThan(0.05)
  })
})

describe('Venus', () => {
  it('surface is 737 K and 92 bar; clouds are cooler and thinner', () => {
    const s = venusAt(0); expect(s.tempK).toBeCloseTo(737, 0); expect(s.pressureBar).toBeCloseTo(92, 0)
    const c = venusAt(55); expect(c.tempK).toBeGreaterThan(280); expect(c.tempK).toBeLessThan(320); expect(c.pressureBar).toBeLessThan(1)
    expect(venusAt(65).windMs).toBeGreaterThan(80) // ~4-day superrotation
  })
  it('names cloud layers', () => {
    expect(get(conditions('venus', { lat: 0, lon: 0, altKm: 52 }, D('2026-12-17T00:00:00Z')), 'layer').display).toMatch(/Middle cloud/)
  })
})

describe('Jupiter', () => {
  const site = { lat: -19.4, lon: -60, altKm: 0 }
  it('has LIVE time/sun and TYPICAL wind from the real profile', () => {
    const r = conditions('jupiter', site, D('2026-12-17T00:00:00Z'))
    expect(get(r, 'time').tag).toBe('LIVE'); expect(get(r, 'wind').tag).toBe('TYPICAL')
    expect(get(conditions('jupiter', { lat: 7, lon: 0 }, D('2026-12-17T00:00:00Z')), 'wind').value).toBeGreaterThan(50)
  })
  it('1 bar is ~165 K; deeper is warmer and higher pressure', () => {
    const r = get(conditions('jupiter', { lat: 0, lon: 0, altKm: 0 }, new Date()), 'temp')
    expect(r.k).toBeGreaterThan(150); expect(r.k).toBeLessThan(180)
    const deep = conditions('jupiter', { lat: 0, lon: 0, altKm: -50 }, new Date())
    expect(get(deep, 'pressure').value).toBeGreaterThan(5)
  })
  it('lightning is rare at the equator, frequent near the poles', () => {
    expect(get(conditions('jupiter', { lat: 0, lon: 0 }, new Date()), 'lightning').display).toBe('Rare')
    expect(get(conditions('jupiter', { lat: 60, lon: 0 }, new Date()), 'lightning').display).toBe('Frequent')
  })
})

describe('Saturn and Titan seasons', () => {
  it('Saturn solstice/equinox dates', () => {
    expect(saturnLs(D('2017-05-24T00:00:00Z'))).toBeGreaterThan(87); expect(saturnLs(D('2017-05-24T00:00:00Z'))).toBeLessThan(93)
    expect(saturnLs(D('2025-05-06T00:00:00Z'))).toBeGreaterThan(177); expect(saturnLs(D('2025-05-06T00:00:00Z'))).toBeLessThan(183)
    expect(saturnLs(D('2009-08-11T00:00:00Z'))).toSatisfy((x) => x < 3 || x > 357)
  })
  it('Saturn equatorial wind is fast; hexagon note only at high north latitude', () => {
    expect(get(conditions('saturn', { lat: 0, lon: 0 }, new Date()), 'wind').value).toBeGreaterThan(300)
    expect(get(conditions('saturn', { lat: 70, lon: 0 }, new Date()), 'hexagon').display).toBe('Inside it')
  })
  it('Titan: Huygens surface values, LIVE sun', () => {
    const r = conditions('titan', { lat: -10, lon: 190 }, D('2026-12-17T00:00:00Z'))
    expect(get(r, 'temp').k).toBeCloseTo(93.7, 1); expect(get(r, 'pressure').value).toBeCloseTo(1.47, 1)
    expect(get(r, 'sun').tag).toBe('LIVE'); expect(get(r, 'ls').tag).toBe('LIVE')
    expect(['Likely', 'Unlikely']).toContain(get(r, 'clouds').display)
  })
})

describe('Moon, Mercury, ice giants', () => {
  it('airless surface temperature obeys the published extremes', () => {
    expect(airlessSurfaceK(90, 1)).toBeGreaterThan(370); expect(airlessSurfaceK(90, 1)).toBeLessThan(400)
    expect(airlessSurfaceK(-20, 1)).toBeLessThan(110)
    expect(airlessSurfaceK(90, 0.31)).toBeGreaterThan(600) // Mercury perihelion
    expect(airlessSurfaceK(90, 0.31)).toBeLessThan(750)
  })
  it('Moon and Mercury readings: LIVE Sun, ESTIMATED temperature', () => {
    for (const b of ['moon', 'mercury']) {
      const r = conditions(b, { lat: 0, lon: 0 }, D('2026-12-17T00:00:00Z'))
      expect(get(r, 'sun').tag).toBe('LIVE'); expect(get(r, 'temp').tag).toBe('ESTIMATED')
      expect(get(r, 'sun').value).toBeGreaterThanOrEqual(-90); expect(get(r, 'sun').value).toBeLessThanOrEqual(90)
    }
  })
  it('Uranus and Neptune are TYPICAL with error bars and cold', () => {
    for (const b of ['uranus', 'neptune']) {
      const t = get(conditions(b, { lat: 10, lon: 0 }, new Date()), 'temp')
      expect(t.tag).toBe('TYPICAL'); expect(t.range).toBeTruthy(); expect(t.k).toBeLessThan(80)
    }
    expect(uranusLs(D('2007-12-07T00:00:00Z'))).toBeLessThan(1)
    expect(neptuneLs(D('2005-06-01T00:00:00Z'))).toBeCloseTo(270, 0)
  })
})

describe('contract', () => {
  it('every reading has label, tag from the four, and text fields; no estimates labelled LIVE/LATEST', () => {
    for (const b of ['mars', 'venus', 'jupiter', 'saturn', 'titan', 'moon', 'mercury', 'uranus', 'neptune', 'io', 'europa']) {
      for (const r of conditions(b, { key: 'jezero', lat: 20, lon: 40 }, D('2026-12-17T12:00:00Z'))) {
        expect(r.label).toBeTruthy(); expect(TAGS).toContain(r.tag); expect(r.how).toBeTruthy(); expect(r.display).toBeTruthy()
        expect(r.tag).not.toBe('LATEST') // LATEST only comes from real rover data, merged in by the UI layer
      }
    }
  })
  it('strip is a subset and unknown bodies are empty', () => {
    expect(conditionsStrip('mars', jez, new Date()).length).toBe(4)
    expect(conditions('pluto', {}, new Date())).toEqual([])
  })
})

import { marsSkyClimate } from './mars.js'
describe('Mars sky link', () => {
  it('uses TYPICAL by default and LATEST when real wind/tau are supplied', () => {
    const d = D('2026-12-17T12:00:00Z')
    const t = marsSkyClimate(jez, d)
    expect(t.source).toBe('TYPICAL'); expect(t.tau).toBeGreaterThan(0.3); expect(t.tau).toBeLessThan(1.2)
    const r = marsSkyClimate(jez, d, { windMs: 9.5, date: '2026-09-01' })
    expect(r.source).toBe('LATEST'); expect(r.windMs).toBe(9.5); expect(r.tau).toBe(t.tau)
  })
  it('dust devils are unlikely at night and likelier at midday', () => {
    expect(marsSkyClimate(jez, D('2026-12-17T02:00:00Z')).devil).toBeLessThan(0.1) // ~23 h LMST
  })
})

describe('winds say which way, never a minus', () => {
  it('every world and latitude', () => {
    for (const w of ['jupiter', 'saturn', 'uranus', 'neptune', 'venus', 'titan', 'mars']) for (let lat = -80; lat <= 80; lat += 10) {
      const r = conditions(w, { lat, lon: 0, altKm: 0 }, new Date('2026-12-23T00:00:00Z')).find((x) => x.id === 'wind')
      for (const system of ['us', 'metric']) expect(readingText(r, { system }), `${w} ${lat}`).not.toMatch(/[−-]\d/)
    }
    const n = conditions('neptune', { lat: -20, lon: 0 }, new Date()).find((x) => x.id === 'wind')
    expect(readingText(n, { system: 'us' })).toBe('447 mph westward')
  })
  it('Venus and Titan pressures are compared with Earth’s', () => {
    expect(readingText(conditions('titan', {}, new Date()).find((x) => x.id === 'pressure'))).toMatch(/1\.4 times Earth’s/)
    expect(readingText(conditions('venus', { altKm: 0 }, new Date()).find((x) => x.id === 'pressure'))).toMatch(/9\d times Earth’s/)
  })
})
