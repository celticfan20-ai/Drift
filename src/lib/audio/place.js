// Which world's music plays on a page, and what time of day it is there. Pure: the date is passed in.
import * as Astronomy from 'astronomy-engine'
import { solarAt } from '../conditions/solar.js'
import { siteFor } from '../conditions/sites.js'
import { DEFAULT_LOCATION } from '../astro/location.js'
import { SITES } from '../astro/site.js'
import { PLACE_MOODS } from './placeMoods.js'
import { mainTime, MOODS } from './moods.js'

const WATCH_WORLD = { iss: 'earth', saturn: 'saturn', moon: 'moon', jupiter: 'jupiter', enceladus: 'enceladus', pleiades: 'pleiades', sky: 'earth' }
const at = (world, s) => ({ world, lat: s.lat, lon: s.lon ?? s.lonEast })
const EARTH = { world: 'earth', lat: DEFAULT_LOCATION.lat, lon: DEFAULT_LOCATION.lon }

/**
 * The world and the spot for a route. Pages that are not about one world (Home, Worlds, Now, Weather, Watch's list) are
 * Earth, where you are. A Watch scene has no spot: it reports the light in view itself.
 */
export function placeForRoute(path = '/', search = '') {
  const [, a, b] = (path.replace(/\/+$/, '') || '/').split('/'), q = new URLSearchParams(search), num = (k) => (q.get(k) ? Number(q.get(k)) : NaN)
  const world = (b || '').toLowerCase()
  if (a === 'globe') { // an unknown world opens Mars there
    const w = MOODS[world] && siteFor(world) ? world : 'mars', s = at(w, siteFor(w))
    return Number.isFinite(num('lat')) && Number.isFinite(num('lon')) ? { ...s, lat: num('lat'), lon: num('lon') } : s
  }
  if ((a === 'stand' || a === 'weather') && siteFor(world)) return at(world, siteFor(world, q.get('site')))
  if (a === 'station') return at('jupiter', siteFor('jupiter'))
  if (a === 'drift' || a === 'drift-lab' || (a === 'view' && (world === 'jupiter' || world === 'jupiter-clouds'))) return { ...at('jupiter', SITES.jupiter), ...(a !== 'view' && Number.isFinite(num('sun')) && { el: num('sun') }) }
  if (a === 'journey') return { world: 'pleiades', watch: true } // each stop reports its own world
  if (a === 'view') return at('mars', siteFor('mars', world))
  if (a === 'watch' && PLACE_MOODS[world]) return { world, watch: true }
  if (a === 'watch' && WATCH_WORLD[world]) return { world: WATCH_WORLD[world], watch: true }
  return EARTH
}
/** Kept for anything that only needs the world. */
export const moodForPath = (path, search) => placeForRoute(path, search).world

/** The Sun at a place: el (degrees up), hours (local solar time, noon = 12), top (how high it gets on this day). */
export function sunAt({ world, lat, lon }, date) {
  if (world === 'earth') {
    const o = new Astronomy.Observer(lat, lon, 0), e = Astronomy.Equator(Astronomy.Body.Sun, date, o, true, true)
    return { el: Astronomy.Horizon(date, o, e.ra, e.dec).altitude, hours: (Astronomy.HourAngle(Astronomy.Body.Sun, date, o) + 12) % 24, top: 90 - Math.abs(lat - e.dec) }
  }
  const s = solarAt(world, lat, lon, date)
  return s && { el: s.el, hours: s.hours, top: 90 - Math.abs(lat - s.subLat) }
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/**
 * How much of each time of day it is: { sunrise, day, sunset, night }, adding up to 1 and changing smoothly with the Sun's
 * height. Where the Sun never gets high (a polar site) its own highest point still counts as day. `rising` (0..1 or
 * true/false) may be given instead of the hour.
 */
export function timeWeights({ el, hours, top = 90, rising }) {
  const full = Math.min(20, Math.max(5, top * 0.75))
  const day = smooth(full * 0.25, full, el), night = 1 - smooth(-12, -3, el), low = Math.max(0, 1 - day - night)
  const h = hours ?? 0
  const up = rising != null ? Number(rising) : hours == null ? 0.5 : h > 12 ? (h > 23 ? 0.5 * smooth(23, 24, h) : 0.5 * (1 - smooth(12, 13, h))) : (h < 1 ? 0.5 + 0.5 * smooth(0, 1, h) : 1 - 0.5 * smooth(11, 12, h))
  return { sunrise: low * up, day, sunset: low * (1 - up), night }
}

/**
 * Everything the music needs: { world, weights, time, name }. `view` is what the open scene reports, if anything:
 * another spot ({ lat, lon }), its own clock ({ date }), or the light in view ({ el, rising }).
 */
export function musicPlace(path, search, date, view = null) {
  const p = { ...placeForRoute(path, search), ...view }, when = view?.date || date
  const sun = p.lat == null ? { el: p.el ?? 30, rising: p.rising } : { ...sunAt(p, when), ...(p.el != null && { el: p.el, top: 90 }) }
  const weights = timeWeights(sun), time = mainTime(weights)
  return { world: p.world, weights, time, name: MOODS[p.world].name }
}
