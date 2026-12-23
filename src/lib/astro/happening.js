// What is worth watching today, worked out from real positions. Every entry comes from a calculation for the moment given; when nothing qualifies it is left out.
import { sunEvents } from './site.js'
import { nextShadow, nextEclipse, eventPath } from './moonshadows.js'
import { moonSky } from './moonframe.js'
import { nextStationSun } from './iss.js'
import { wellPlaced } from './pleiades.js'

const HOUR = 3600000
/** Names for how much of Earth is lit, as seen from the Moon. */
export function earthPhase(date) {
  const lit = moonSky(date).lit, grows = moonSky(new Date(date.getTime() + 6 * HOUR)).lit > lit
  const name = lit > 0.985 ? 'Full Earth' : lit < 0.015 ? 'New Earth' : Math.abs(lit - 0.5) < 0.03 ? 'Half Earth' : `${lit > 0.5 ? 'Gibbous' : 'Crescent'} Earth`
  return { lit, grows, name }
}
/**
 * Events in time order, the ones under way first: { id, kind, title, note, start, end?, active, path, action }.
 * here: { lat, lon } of the reader, for what is up in their own sky (left out without it).
 * track: the space station's orbit (optional; without it there is no station entry). hours: how far ahead Jupiter is searched.
 */
export function happening(date, { track = null, estimate = false, hours = 24, here = null } = {}) {
  const out = [], ms = date.getTime()
  const sh = nextShadow(date, hours)
  if (sh) out.push({ id: 'shadow', kind: 'Jupiter', title: `${sh.name}’s shadow on Jupiter`, note: 'A moon’s shadow crosses the clouds', start: sh.start, end: sh.end, active: sh.active, path: eventPath(sh), action: 'Take me there' })
  const ec = nextEclipse(date, hours)
  if (ec) out.push({ id: 'eclipse', kind: 'Jupiter', title: `${ec.name} in eclipse`, note: `${ec.name} passes through Jupiter’s shadow`, start: ec.start, end: ec.end, active: ec.active, path: eventPath(ec), action: 'Take me there' })
  if (track) {
    const r = nextStationSun(track, date)
    if (r) out.push({ id: 'iss', kind: 'Space station', title: 'Sunrise from the space station', note: estimate ? 'Estimated from an older NASA track' : 'From NASA’s published track', start: r, estimate, active: false, path: '/watch/iss' })
  }
  if (here) {
    const p = wellPlaced(date, here, hours)
    if (p) out.push({ id: 'pleiades', kind: 'Your sky', title: here.isDefault ? 'The Pleiades, high over Long Island' : 'The Pleiades, high in your sky', note: 'Dark enough and well up', start: p.start, end: p.end, active: p.active, path: '/watch/pleiades?view=sky' })
  }
  for (const [id, name] of [['jezero', 'Jezero'], ['gale', 'Gale']]) {
    const s = sunEvents(id, date).sunset
    if (s) out.push({ id: `sunset-${id}`, kind: 'Mars', title: `Sunset at ${name}`, note: 'The next one on Mars', start: s.date, active: false, path: `/view/${id}?go=sunset`, action: 'Take me there' })
  }
  out.sort((a, b) => b.active - a.active || a.start - b.start)
  const e = earthPhase(date)
  out.push({ id: 'earth', kind: 'Moon', title: `${e.name} from the Moon`, note: `${e.lit < 0.01 ? 'Under 1' : Math.round(e.lit * 100)}% lit and ${e.grows ? 'growing' : 'shrinking'}`, start: new Date(ms), active: true, always: true, path: '/watch/moon' })
  return out
}
/** "in 25 min", "in 2 h 10 min", "in 18 h", from now to then. */
export function until(ms) {
  const m = Math.max(0, Math.round(ms / 60000)); if (m < 1) return 'now'
  return m >= 240 ? `in ${Math.round(m / 60)} h` : m < 60 ? `in ${m} min` : `in ${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`
}
