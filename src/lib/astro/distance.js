import * as Astronomy from 'astronomy-engine'
import { AU_KM, C_KM_S, KM_PER_MILE } from './constants.js'

// Bodies Drift can talk about. Keys are what other modes pass in.
const BODIES = {
  moon: Astronomy.Body.Moon,
  sun: Astronomy.Body.Sun,
  mercury: Astronomy.Body.Mercury,
  venus: Astronomy.Body.Venus,
  mars: Astronomy.Body.Mars,
  jupiter: Astronomy.Body.Jupiter,
  saturn: Astronomy.Body.Saturn,
  uranus: Astronomy.Body.Uranus,
  neptune: Astronomy.Body.Neptune,
}

function resolve(body) {
  const b = BODIES[String(body).toLowerCase()]
  if (!b) throw new Error(`Unknown body: ${body}`)
  return b
}

/** Straight-line distance from Earth's centre to the body's centre right now. */
export function distanceFromEarth(body, date = new Date()) {
  const v = Astronomy.GeoVector(resolve(body), date, true) // true = aberration-corrected
  const au = Math.hypot(v.x, v.y, v.z)
  const km = au * AU_KM
  return { au, km, miles: km / KM_PER_MILE }
}

/**
 * How long light takes to travel from the body to Earth.
 * `agoMinutes` is when the light you see now left it.
 */
export function lightTime(body, date = new Date()) {
  const { km } = distanceFromEarth(body, date)
  return lightTimeFromKm(km)
}

export function lightTimeFromKm(km) {
  const seconds = km / C_KM_S
  return { seconds, minutes: seconds / 60, hours: seconds / 3600, text: formatDuration(seconds) }
}

export function formatDuration(seconds) {
  if (seconds < 90) return `${Math.round(seconds * 10) / 10 === Math.round(seconds) ? Math.round(seconds) : seconds.toFixed(1)} seconds`
  const m = seconds / 60
  if (m < 90) return `${Math.round(m)} minutes`
  const h = seconds / 3600
  return `${h < 10 ? h.toFixed(1) : Math.round(h)} hours`
}
