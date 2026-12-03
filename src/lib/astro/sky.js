import * as Astronomy from 'astronomy-engine'
import { DEFAULT_LOCATION } from './location.js'

const PLANETS = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn']
const STEP_MS = 10 * 60 * 1000
const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest']

export const compass = (az) => COMPASS[Math.round((((az % 360) + 360) % 360) / 45) % 8]

function heightWord(alt) {
  if (alt < 20) return 'low'
  if (alt < 45) return 'halfway up'
  return 'high'
}

function fmtTime(d, tz) {
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: tz }).replace(':00', '').replace(' ', ' ').toLowerCase()
}

function altAz(body, t, obs) {
  const eq = Astronomy.Equator(body, t, obs, true, true)
  const h = Astronomy.Horizon(t, obs, eq.ra, eq.dec, 'normal')
  return { alt: h.altitude, az: h.azimuth }
}

/**
 * Which bright planets are up tonight, and roughly where.
 * "Tonight" = from now (if it is already dark) or from the next dusk, until the sky brightens
 * (Sun below −6°, civil twilight). A planet is listed if it climbs above 8° during that window.
 */
export function whatsUpTonight(lat = DEFAULT_LOCATION.lat, lon = DEFAULT_LOCATION.lon, date = new Date(), { timeZone } = {}) {
  const obs = new Astronomy.Observer(lat, lon, 0)
  const sunAlt = (t) => altAz(Astronomy.Body.Sun, t, obs).alt
  // find the window
  let start = null
  let end = null
  for (let ms = 0; ms <= 30 * 3600e3; ms += STEP_MS) {
    const t = new Date(date.getTime() + ms)
    const dark = sunAlt(t) < -6
    if (start === null && dark) start = t
    if (start !== null && !dark) { end = t; break }
  }
  if (!start) return { location: { lat, lon }, windowStart: null, windowEnd: null, planets: [], isDarkNow: false } // polar day
  if (!end) end = new Date(start.getTime() + 14 * 3600e3)

  const planets = []
  for (const name of PLANETS) {
    const body = Astronomy.Body[name]
    let peak = { alt: -90, az: 0, t: start }
    let first = null // first moment above 8°
    let last = null
    let atStart = null
    for (let ms = 0; start.getTime() + ms <= end.getTime(); ms += STEP_MS) {
      const t = new Date(start.getTime() + ms)
      const s = altAz(body, t, obs)
      if (ms === 0) atStart = s
      if (s.alt > peak.alt) peak = { ...s, t }
      if (s.alt >= 8) { if (!first) first = { ...s, t }; last = { ...s, t } }
    }
    if (peak.alt < 8) continue
    const upAtStart = atStart.alt >= 8
    const nowIsStart = start.getTime() - date.getTime() < STEP_MS
    let text
    let ref
    if (upAtStart) {
      ref = atStart
      text = `${name} — ${heightWord(atStart.alt)} in the ${compass(atStart.az)}${nowIsStart ? '' : ' at dusk'}`
      const sets = last.t.getTime() < end.getTime() - STEP_MS
      if (sets) text += `, setting around ${fmtTime(last.t, timeZone)}`
    } else {
      ref = first
      text = `${name} — rises in the ${compass(first.az)} around ${fmtTime(first.t, timeZone)}`
    }
    planets.push({
      name, text,
      altitude: ref.alt, azimuth: ref.az, direction: compass(ref.az),
      peakAltitude: peak.alt, peakAzimuth: peak.az, peakTime: peak.t,
      upNow: altAz(body, date, obs).alt >= 0,
    })
  }
  planets.sort((a, b) => b.peakAltitude - a.peakAltitude)
  return { location: { lat, lon }, windowStart: start, windowEnd: end, isDarkNow: start.getTime() - date.getTime() < STEP_MS, planets }
}
