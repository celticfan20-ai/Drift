import { describe, it, expect } from 'vitest'
import { placeForRoute, musicPlace, timeWeights, sunAt } from './place.js'
import { MOODS, MOOD_IDS } from './moods.js'
import { PLACE_MOODS } from './placeMoods.js'
import { PLACES } from '../../modes/watch/places/list.js'
import { SOUND_WORLDS } from '../../audio/worlds.js'
import { APP_ROUTES } from '../../appRoutes.js'
import { STAND_WORLDS, WEATHER_WORLDS } from '../../ui/layout/routes.js'
import { WORLD_ORDER } from '../../modes/globe/worlds.js'
import { WATCH } from '../../modes/watch/list.js'
import { siteFor } from '../conditions/sites.js'
import { dayPlan } from '../astro/dayplan.js'

const NOW = new Date('2026-12-23T15:00:00Z')
const time = (path, date, view) => { const [p, q = ''] = path.split('?'); return musicPlace(p, q && `?${q}`, date, view).time }

// every page of the app and the world whose music belongs there
const WANT = {
  '/': 'earth', '/worlds': 'earth', '/now': 'earth', '/weather': 'earth', '/watch': 'earth', '/map': 'earth', '/journey': 'pleiades', '/style': 'earth', '/perf': 'earth',
  '/view/jupiter': 'jupiter', '/view/jupiter-clouds': 'jupiter', '/view/jezero': 'mars', '/view/gale': 'mars', '/station/jupiter': 'jupiter', '/station': 'jupiter', '/drift': 'jupiter', '/drift-lab': 'jupiter', '/globe': 'mars',
  '/watch/iss': 'earth', '/watch/saturn': 'saturn', '/watch/moon': 'moon', '/watch/jupiter': 'jupiter', '/watch/enceladus': 'enceladus', '/watch/pleiades': 'pleiades', '/watch/sky': 'earth',
  ...Object.fromEntries(PLACES.map((w) => [`/watch/${w.id}`, w.id])), ...Object.fromEntries(STAND_WORLDS.map((w) => [`/stand/${w}`, w])), ...Object.fromEntries(WEATHER_WORLDS.map((w) => [`/weather/${w}`, w])), ...Object.fromEntries(WORLD_ORDER.map((w) => [`/globe/${w}`, w])),
}

describe('every single place', () => {
  it('has its own music and its own sound, and no two are alike', () => {
    for (const p of PLACES) { expect(PLACE_MOODS[p.id], p.id).toBeTruthy(); expect(SOUND_WORLDS[p.hum], p.id).toBeTruthy(); expect(p.hum).toBe(p.id) }
    const all = [...MOOD_IDS.map((k) => MOODS[k]), ...Object.values(PLACE_MOODS)]
    expect(new Set(Object.values(PLACE_MOODS).map((m) => m.root + m.mode)).size).toBe(Object.keys(PLACE_MOODS).length); expect(new Set(all.map((m) => m.harm.join() + m.cutoff)).size).toBe(all.length)
  })
})
describe('which world plays where', () => {
  it('every route in the app has its own world, and none is forgotten', () => {
    for (const r of APP_ROUTES) for (const s of r.samples()) { const p = s.path.split('?')[0]; expect(WANT[p], `add ${p} to this list`).toBeTruthy(); expect(placeForRoute(p).world, p).toBe(WANT[p]) }
    for (const w of WATCH) expect(SOUND_WORLDS[w.hum], w.id).toBeTruthy()
    for (const w of WATCH) expect(placeForRoute(`/watch/${w.id}`).watch, w.id).toBe(true)
  })
  it('the short forms and stray paths too', () => {
    for (const [p, w] of Object.entries(WANT)) { expect(placeForRoute(p).world, p).toBe(w); expect(placeForRoute(`${p}/`).world, p).toBe(w); expect(MOODS[w]).toBeTruthy() }
    expect(placeForRoute('/globe/nowhere').world).toBe('mars'); expect(placeForRoute('/nowhere').world).toBe('earth'); expect(placeForRoute('/weather/pluto').world).toBe('earth')
  })
  it('the place is the named site, or the one in the link', () => {
    expect(placeForRoute('/view/gale').lon).toBeCloseTo(siteFor('mars', 'gale').lon, 0); expect(placeForRoute('/weather/mars', '?site=gale').lat).toBeCloseTo(-5.4, 1)
    expect(placeForRoute('/globe/moon')).toMatchObject({ lat: siteFor('moon').lat, lon: siteFor('moon').lon }); expect(placeForRoute('/globe/mars', '?lat=10&lon=20')).toMatchObject({ lat: 10, lon: 20 })
  })
})

describe('what time it is there', () => {
  it('follows Preview time on every scene and page: sunrise, day, sunset and night each give their own music', () => {
    for (const [path, world] of Object.entries(WANT)) {
      const p = placeForRoute(path); if (world === 'earth' || p.watch) continue
      const plan = dayPlan(world, p.lat, p.lon, NOW)
      for (const [mark, ms] of Object.entries(plan.marks)) if (ms != null) expect(time(path, new Date(ms)), `${path} at ${mark}`).toBe(mark)
    }
  })
  it('uses the Sun at the site, not the clock on the phone: Mars has all four times within one New York day', () => {
    const seen = new Set(); for (let h = 0; h < 25; h += 0.25) seen.add(time('/view/jezero', new Date(NOW.getTime() + h * 3.6e6)))
    expect([...seen].sort()).toEqual(['day', 'night', 'sunrise', 'sunset'])
    expect(time('/view/jezero', NOW) === time('/view/gale', NOW) && time('/stand/venus', NOW) === time('/stand/titan', NOW) && time('/stand/moon', NOW) === time('/stand/io', NOW)).toBe(false)
  })
  it('Earth pages follow the Sun over the default place on Earth', () => {
    const at = (h) => time('/', new Date(Date.UTC(2026, 5, 21, h)))
    expect(at(17)).toBe('day'); expect(at(5)).toBe('night'); expect(time('/', new Date('2026-06-21T09:30:00Z'))).toBe('sunrise'); expect(time('/', new Date('2026-06-22T00:25:00Z'))).toBe('sunset')
    expect(sunAt({ world: 'earth', lat: 40.79, lon: -73.13 }, new Date('2026-06-21T16:55:00Z')).hours).toBeCloseTo(12, 0)
  })
  it('Watch follows the light in view', () => {
    const w = (el, rising) => time('/watch/iss', NOW, { el, rising })
    expect(w(40)).toBe('day'); expect(w(-40)).toBe('night'); expect(w(0, true)).toBe('sunrise'); expect(w(0, false)).toBe('sunset')
    expect(time('/drift?sun=40', NOW)).toBe('day'); expect(time('/drift?sun=-40', NOW)).toBe('night')
  })
  it('a scene can bring its own spot and clock', () => {
    const s = siteFor('jupiter'), d = dayPlan('jupiter', s.lat, s.lon, NOW).marks
    expect(musicPlace('/globe/jupiter', '', new Date(d.night), { lat: s.lat, lon: s.lon }).time).toBe('night')
    expect(musicPlace('/globe/jupiter', '', new Date(d.night), { lat: s.lat, lon: s.lon + 180 }).time).toBe('day')
  })
})

describe('blending', () => {
  it('the four weights always add up to 1 and never jump, all day long, on every world', () => {
    for (const w of ['earth', ...WEATHER_WORLDS]) {
      const p = placeForRoute(w === 'earth' ? '/' : `/weather/${w}`), s = w === 'earth' ? { dayMs: 864e5, start: NOW.getTime() } : dayPlan(w, p.lat, p.lon, NOW); let prev = null
      for (let i = 0; i <= 1000; i++) {
        const k = timeWeights(sunAt(p, new Date(s.start + (i / 1000) * s.dayMs)))
        expect(k.sunrise + k.day + k.sunset + k.night).toBeCloseTo(1, 9)
        if (prev) for (const id in k) expect(Math.abs(k[id] - prev[id]), `${w} ${id} step ${i}`).toBeLessThan(0.1)
        prev = k
      }
    }
  })
})
