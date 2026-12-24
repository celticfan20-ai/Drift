import { describe, it, expect } from 'vitest'
import { sunAtSite, sunEvents, earthFromSite, northPoleOf, dayState, sunWords, compassWord } from './site.js'
import { marsLocalTime, MARS_SITES } from './mars.js'
import { starsAtSite } from './siteStars.js'
import { STARS } from './stars.data.js'

const utc = (s) => new Date(s)
const R = Math.PI / 180
const sinD = (d) => Math.sin(d * R)

// Mars24 (Allison & McEwen 2000, https://www.giss.nasa.gov/tools/mars24/help/algorithm.html):
// areocentric solar longitude Ls, equation of time, and solar declination, written out
// independently of site.js so the two implementations can be compared.
function mars24(date) {
  const jdTT = date.getTime() / 86400000 + 2440587.5 + (37 + 32.184) / 86400
  const dt = jdTT - 2451545.0
  const M = 19.3871 + 0.52402073 * dt
  const fms = 270.3871 + 0.524038496 * dt
  const nu = (10.691 + 3.0e-7 * dt) * sinD(M) + 0.623 * sinD(2 * M) + 0.05 * sinD(3 * M) + 0.005 * sinD(4 * M) + 0.0005 * sinD(5 * M)
  const Ls = (((fms + nu) % 360) + 360) % 360
  const eotDeg = 2.861 * sinD(2 * Ls) - 0.071 * sinD(4 * Ls) + 0.002 * sinD(6 * Ls) - nu
  const decl = Math.asin(sinD(25.19) * sinD(Ls)) / R // solar declination, ~25.19° axial tilt
  return { Ls, eotHours: (eotDeg * 24) / 360, decl }
}

describe('Mars sun vs Mars24', () => {
  const moments = ['2021-02-18T20:43:38Z', '2024-06-01T03:00:00Z', '2026-12-03T19:00:00Z', '2027-09-15T11:30:00Z']
  for (const iso of moments) {
    it(`true solar time at Jezero matches Mars24 LMST + EOT within 5 minutes (${iso})`, () => {
      const d = utc(iso)
      const lmst = marsLocalTime('jezero', d).hoursFloat
      const { eotHours } = mars24(d)
      const expected = (((lmst + eotHours) % 24) + 24) % 24
      const got = sunAtSite('jezero', d).solarHours
      let diff = Math.abs(got - expected)
      diff = Math.min(diff, 24 - diff)
      expect(diff * 60).toBeLessThan(5)
    })
  }
  it('noon sun altitude is 90° − |latitude − solar declination| (Mars24 declination), within 1.5°', () => {
    // scan one sol around local noon at Jezero
    const start = utc('2026-12-03T00:00:00Z').getTime()
    let best = -90
    for (let i = 0; i < 400; i++) best = Math.max(best, sunAtSite('jezero', new Date(start + i * 270000)).alt)
    const { decl } = mars24(new Date(start + 100 * 270000))
    expect(Math.abs(best - (90 - Math.abs(MARS_SITES.jezero.lat - decl)))).toBeLessThan(1.5)
  })
  it('at local noon the Sun is due south for a northern site in northern winter/spring and the azimuth flips with declination', () => {
    const start = utc('2026-12-03T00:00:00Z').getTime()
    let top = null
    for (let i = 0; i < 400; i++) {
      const s = sunAtSite('jezero', new Date(start + i * 270000))
      if (!top || s.alt > top.alt) top = s
    }
    // Jezero is 18.4°N; the Sun is south of it when the solar declination is below that latitude
    const { decl } = mars24(utc('2026-12-03T10:00:00Z'))
    const southern = decl < 18.44
    expect(Math.abs(top.az - (southern ? 180 : 0)) < 15 || Math.abs(top.az - (southern ? 180 : 360)) < 15).toBe(true)
  })
  it('Sun is ~0.33–0.40° across from Mars (about 2/3 of the 0.53° seen from Earth)', () => {
    const s = sunAtSite('gale', utc('2026-12-03T19:00:00Z'))
    expect(s.angularDiameterDeg).toBeGreaterThan(0.31)
    expect(s.angularDiameterDeg).toBeLessThan(0.41)
  })
})

describe('sunrise and sunset', () => {
  it('finds both within the next sol, with the Sun below the horizon before sunrise', () => {
    const d = utc('2026-12-03T19:00:00Z')
    const ev = sunEvents('jezero', d)
    expect(ev.sunrise.date.getTime()).toBeGreaterThan(d.getTime())
    expect(ev.sunset.date.getTime()).toBeGreaterThan(d.getTime())
    const lim = (e) => sunAtSite('jezero', e.date)
    const r = lim(ev.sunrise)
    expect(r.alt + r.angularDiameterDeg / 2).toBeCloseTo(0, 2)
    // near the equinox-ish latitudes the sol is about 12 h of daylight (±1.5 h at 18°N)
    expect(ev.sunrise.solarHours).toBeGreaterThan(4.5)
    expect(ev.sunrise.solarHours).toBeLessThan(7.5)
    expect(ev.sunset.solarHours).toBeGreaterThan(16.5)
    expect(ev.sunset.solarHours).toBeLessThan(19.5)
  })
})

describe('Earth from Mars', () => {
  it('at the 2025-01-16 Mars opposition Earth is ~0.64 AU away, a thin "new Earth" next to the Sun', () => {
    const e = earthFromSite('jezero', utc('2025-01-16T00:00:00Z'))
    expect(e.distanceAU).toBeGreaterThan(0.63)
    expect(e.distanceAU).toBeLessThan(0.65)
    expect(e.elongationDeg).toBeLessThan(3)
    expect(e.illuminatedFraction).toBeLessThan(0.05)
  })
  it('Earth never strays more than ~48° from the Sun in Mars\'s sky (max elongation ≈ 1/1.524 → asin = 41°; allow slack for orbits)', () => {
    for (const iso of ['2024-03-01', '2025-06-01', '2026-12-03', '2027-05-01', '2028-09-09']) {
      expect(earthFromSite('gale', utc(`${iso}T12:00:00Z`)).elongationDeg).toBeLessThan(48)
    }
  })
  it('brightness is in the −3.5…+1 range', () => {
    const m = earthFromSite('jezero', utc('2026-12-03T19:00:00Z')).magnitude
    expect(m).toBeGreaterThan(-3.5)
    expect(m).toBeLessThan(1)
  })
})

describe('stars from Mars', () => {
  it('catalogue has Sirius at mag −1.44 and ~1200 stars', () => {
    expect(STARS.length).toBeGreaterThan(1000)
    expect(STARS[0][2]).toBeLessThan(-1.4)
    expect(STARS[0][4]).toBe('Sirius')
  })
  it('Mars\'s north pole is near Deneb (≈10° away), not Polaris (≈ 40°)', () => {
    const pole = northPoleOf('mars', utc('2026-12-03T00:00:00Z'))
    expect(pole.raDeg).toBeCloseTo(317.67, 0) // IAU: α0 = 317.68°
    expect(pole.decDeg).toBeCloseTo(52.89, 0) // IAU: δ0 = 52.89°
    const sep = (ra1, d1, ra2, d2) => Math.acos(Math.sin(d1 * R) * Math.sin(d2 * R) + Math.cos(d1 * R) * Math.cos(d2 * R) * Math.cos((ra1 - ra2) * R)) / R
    const deneb = STARS.find((s) => s[4] === 'Deneb')
    const polaris = STARS.find((s) => s[4] === 'Polaris')
    expect(sep(pole.raDeg, pole.decDeg, deneb[0], deneb[1])).toBeLessThan(12)
    expect(sep(pole.raDeg, pole.decDeg, polaris[0], polaris[1])).toBeGreaterThan(30)
  })
  it('Deneb circles the Martian pole: always above the horizon at Jezero, 8°–29° high', () => {
    const start = utc('2026-12-03T00:00:00Z').getTime()
    let lo = 90, hi = -90
    for (let i = 0; i < 100; i++) {
      const d = starsAtSite('jezero', new Date(start + i * 880000)).find((s) => s.name === 'Deneb')
      lo = Math.min(lo, d.alt)
      hi = Math.max(hi, d.alt)
    }
    expect(lo).toBeGreaterThan(7)
    expect(hi).toBeLessThan(30)
    expect(hi - lo).toBeGreaterThan(10)
  })
  it('altitude/azimuth are consistent: the pole star-ish point stays at azimuth ~north', () => {
    const d = starsAtSite('jezero', utc('2026-12-03T19:00:00Z')).find((s) => s.name === 'Deneb')
    expect(d.az < 80 || d.az > 280).toBe(true)
  })
  it('can filter by altitude and magnitude', () => {
    const all = starsAtSite('gale', utc('2026-12-03T19:00:00Z'))
    const up = starsAtSite('gale', utc('2026-12-03T19:00:00Z'), { minAlt: 0, maxMag: 3 })
    expect(up.length).toBeLessThan(all.length)
    expect(up.every((s) => s.alt >= 0 && s.mag <= 3)).toBe(true)
  })
})

describe('Jupiter site', () => {
  it('returns a sun altitude and a ~9.9 h day (sun moves ~36°/h)', () => {
    const a = sunAtSite('jupiter', utc('2026-12-03T19:00:00Z'))
    const b = sunAtSite('jupiter', utc('2026-12-03T20:00:00Z'))
    expect(Math.abs(a.alt)).toBeLessThanOrEqual(90)
    const dh = (((b.solarHours - a.solarHours) % 24) + 24) % 24
    expect(dh).toBeGreaterThan(2.3)
    expect(dh).toBeLessThan(2.6) // 24 "hours" per 9.925 h → 2.418 per real hour
  })
})

describe('words', () => {
  it('day states', () => {
    expect(dayState(40)).toBe('Day')
    expect(dayState(5)).toBe('Golden hour')
    expect(dayState(-6)).toBe('Twilight')
    expect(dayState(-40)).toBe('Night')
  })
  it('compass and sun words', () => {
    expect(compassWord(268)).toBe('west')
    expect(sunWords(12.3, 268)).toBe('Sun 12° above the western horizon')
    expect(sunWords(-30, 10)).toBe('Sun 30° below the horizon')
  })
})
