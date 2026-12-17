// Conditions engine. `conditions(body, site, date)` is pure: same inputs, same output, no network, no clock.
// site: { lat, lon (east, degrees), altKm?, key? }. Every reading carries a tag:
//   LIVE (calculated from the real clock), LATEST (a real measurement, with its date), TYPICAL (climatology), ESTIMATED (model guess).
import { marsConditions, marsClimate } from './mars.js'
import { venusConditions } from './venus.js'
import { jupiterConditions, saturnConditions, iceGiantConditions } from './giants.js'
import { titanConditions, moonConditions, mercuryConditions, jovianMoonConditions } from './moons.js'

export const TAGS = ['LIVE', 'LATEST', 'TYPICAL', 'ESTIMATED']
export const TAG_WORDS = {
  LIVE: 'Calculated from the real clock right now.',
  LATEST: 'The most recent real measurement, with its date.',
  TYPICAL: 'The usual value for this season and time of day. Not today’s weather.',
  ESTIMATED: 'A model’s best guess. Not measured.',
}

export function conditions(body, site = {}, date = new Date()) {
  switch (body) {
    case 'mars': return marsConditions(site, date)
    case 'venus': return venusConditions(site, date)
    case 'jupiter': return jupiterConditions(site, date)
    case 'saturn': return saturnConditions(site, date)
    case 'titan': return titanConditions(site, date)
    case 'moon': return moonConditions(site, date)
    case 'mercury': return mercuryConditions(site, date)
    case 'uranus': case 'neptune': return iceGiantConditions(body, site, date)
    case 'io': case 'europa': return jovianMoonConditions(body, site, date)
    default: return []
  }
}

/** The few readings worth showing in a compact strip, in order. */
export const STRIP_IDS = { mars: ['time', 'temp', 'wind', 'dust'], venus: ['temp', 'pressure', 'wind'], jupiter: ['time', 'wind', 'temp'], saturn: ['time', 'wind', 'temp'], titan: ['temp', 'pressure', 'wind'], moon: ['sun', 'temp'], mercury: ['sun', 'temp'], uranus: ['temp', 'wind'], neptune: ['temp', 'wind'], io: ['temp'], europa: ['temp'] }
export const conditionsStrip = (body, site, date) => { const ids = STRIP_IDS[body] ?? []; const all = conditions(body, site, date); return ids.map((i) => all.find((r) => r.id === i)).filter(Boolean) }

export { marsClimate }
export { marsLs } from '../astro/mars.js'
