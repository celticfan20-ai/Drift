// What is worth looking up for tonight from where you are, each at its best moment: when, which way and how high. All worked out on the phone.
import * as A from 'astronomy-engine'
import { dirOf, horizonAt, altAzOf, sunAltAt, wellPlaced, pleiadesAt } from './pleiades.js'
import { apply, earthFixedMatrix, stationAt } from './iss.js'

const MIN = 6e4, HOUR = 36e5, D = Math.PI / 180, after = (d, ms) => new Date(+d + ms)
const NAMES = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest']
export const way = (az) => NAMES[Math.round((((az % 360) + 360) % 360) / 45) % 8]
/** Your fist held out at arm's length covers about 10 degrees of sky. */
export const fists = (alt) => { if (alt > 78) return 'almost overhead'; const n = Math.max(1, Math.round(alt / 10)); return `${n} ${n === 1 ? 'fist' : 'fists'} above the horizon` }

/** The night to show: from now if it is dark, else from the next dusk, until dawn. The Sun at least 6 degrees down. Null where it does not get dark. */
export function nightOf(date, here) {
  const dark = (d) => sunAltAt(d, here) < -6; let start = null, end = null
  for (let m = 0; m <= 48 * 60; m += 5) { const d = after(date, m * MIN), k = dark(d); if (!start) { if (k) start = d } else if (!k) { end = d; break } if (!start && m > 25 * 60) return null }
  return start && { start, end: end || after(start, 14 * HOUR), now: start === date || +start === +date }
}
const placeOf = (body, d, o) => { const q = A.Equator(body, d, o, true, true), h = A.Horizon(d, o, q.ra, q.dec, 'normal'); return { alt: h.altitude, az: h.azimuth } }
/** The best moment within the night: the highest, but an evening hour is worth more than one long after midnight. */
function best(night, f) {
  let b = null; const late = 4 * HOUR
  for (let t = +night.start; t < +night.end; t += 10 * MIN) { const d = new Date(Math.round(t / (5 * MIN)) * 5 * MIN), p = f(d), s = p.alt - Math.max(0, t - night.start - late) / HOUR * 13; if (p.alt > 8 && (!b || s > b.s)) b = { ...p, s, t: d } }
  return b
}
const PHASES = [[0.03, 'New Moon'], [0.22, 'Crescent Moon'], [0.28, 'Half Moon'], [0.47, 'Almost full Moon'], [0.53, 'Full Moon'], [0.72, 'Waning Moon'], [0.78, 'Half Moon'], [0.97, 'Waning crescent Moon'], [1.01, 'New Moon']]
export const phaseName = (d) => { const f = A.MoonPhase(d) / 360; return PHASES.find(([x]) => f < x)[1] }
const SAY = { Mercury: 'Small and quick, never far from the Sun', Venus: 'The brightest thing up there after the Moon', Mars: 'A steady, rust-colored point', Jupiter: 'Very bright and steady. Binoculars show its moons', Saturn: 'Steady and golden. A small telescope shows the rings' }

// International Meteor Organization, 2027 Meteor Shower Calendar, Table 5: the Sun's longitude at the peak (J2000), the point they seem to come from, and the most an ideal observer sees in an hour
export const SHOWERS = [
  ['Quadrantids', 283.15, 230, 49, 80, 1], ['Lyrids', 32.32, 271, 34, 18, 1.5], ['Eta Aquariids', 45.5, 338, -1, 50, 3], ['Southern Delta Aquariids', 128, 340, -16, 25, 3], ['Perseids', 140, 48, 58, 100, 3], ['Orionids', 208, 95, 16, 20, 2.5], ['Leonids', 235.27, 152, 22, 10, 1.5], ['Geminids', 262.2, 112, 33, 150, 2.5], ['Ursids', 270.7, 217, 76, 10, 1],
].map(([name, sun, ra, dec, rate, near]) => ({ name, sun, ra, dec, rate, near }))
const sunLon = (d) => A.SunPosition(d).elon - 0.01397 * ((+d - Date.UTC(2000, 0, 1, 12)) / 31557600000) // of date, back to J2000
/** Days from `date` to a shower's nearest peak: negative once it has passed. */
export function daysToPeak(s, date) { return (((s.sun - sunLon(date) + 540) % 360) - 180) / 0.9856 }
export const nextShower = (date) => SHOWERS.map((s) => { const d = daysToPeak(s, date); return { ...s, days: d < 0 ? d + 365.24 : d } }).sort((a, b) => a.days - b.days)[0]

/** Passes of the space station you could see: it is in sunlight and your sky is dark. { rise, top, set, path: [{ t, alt, az }] } */
export function stationPasses(track, date, here, hours = 24) {
  const la = here.lat * D, lo = here.lon * D, U = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)], E = [-Math.sin(lo), Math.cos(lo), 0], N = [-Math.sin(la) * Math.cos(lo), -Math.sin(la) * Math.sin(lo), Math.cos(la)], e2 = 0.00669438, n = 6378.137 / Math.sqrt(1 - e2 * Math.sin(la) ** 2), me = [n * U[0], n * U[1], n * (1 - e2) * U[2]]
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], out = []
  const look = (ms) => { const d = new Date(ms), p = apply(earthFixedMatrix(d), track.at(ms).p), v = p.map((x, i) => x - me[i]), r = Math.hypot(...v), up = dot(v, U) / r; return { t: d, alt: Math.asin(up) / D, az: ((Math.atan2(dot(v, E), dot(v, N)) / D) + 360) % 360, km: r } }
  let cur = null
  for (let ms = +date, end = +date + hours * HOUR; ms < end;) {
    const q = look(ms); if (q.alt < 10) { if (cur) { out.push(cur); cur = null } ms += q.alt < -25 ? 3 * MIN : 20e3; continue }
    if (sunAltAt(q.t, here) < -5 && stationAt(track, q.t).lit) { cur ||= { path: [] }; cur.path.push(q) } else if (cur) { out.push(cur); cur = null }
    ms += 20e3
  }
  return out.filter((p) => p.path.length > 3).map((p) => { const top = p.path.reduce((a, b) => (b.alt > a.alt ? b : a)); return { path: p.path, rise: p.path[0], top, set: p.path[p.path.length - 1] } })
}

/** Everything for the card, in the order of the evening: { id, name, when, until?, dir, alt, note, path, rank } */
export function tonight(date, here, { track = null, estimate = false } = {}) {
  const night = nightOf(date, here), o = new A.Observer(here.lat, here.lon, 0), list = []; if (!night) return { night: null, list, next: nextShower(date) }
  const add = (id, name, p, note, find = id) => list.push({ id, name, when: p.t, alt: p.alt, az: p.az, dir: way(p.az), note, path: `/watch/sky?find=${find}&when=${p.t.toISOString()}` })
  const mid = after(night.start, (night.end - night.start) / 2), moon = best(night, (d) => placeOf('Moon', d, o)), lit = A.Illumination('Moon', mid).phase_fraction
  if (moon && lit > 0.02) add('the-moon', phaseName(moon.t), moon, `${Math.round(lit * 100)}% lit. ${lit > 0.75 ? 'Bright enough to walk by' : 'Look along the edge of the shadow for craters, with binoculars'}`)
  for (const b of ['Venus', 'Jupiter', 'Saturn', 'Mars', 'Mercury']) { const p = best(night, (d) => placeOf(b, d, o)); if (p && A.Illumination(b, p.t).mag < 1.9) add(b.toLowerCase(), b, p, SAY[b]) }
  const w = wellPlaced(night.start, here, 14); if (w) { const p = best({ start: w.start, end: w.end }, (d) => pleiadesAt(d, here)); if (p) add('pleiades', 'The Pleiades', p, lit > 0.7 && moon ? 'A small tight group. The Moon makes them harder tonight' : 'A small tight group. Most people count six or seven') }
  if (track) { const ps = stationPasses(track, date, here), p = ps.sort((a, b) => b.top.alt - a.top.alt)[0]; if (p && p.top.alt > 18) list.push({ id: 'station', name: 'The space station', when: p.rise.t, until: p.set.t, alt: p.top.alt, az: p.top.az, dir: way(p.top.az), note: `A bright, steady light, moving from the ${way(p.rise.az)} to the ${way(p.set.az)}`, estimate, pass: p, path: `/watch/sky?find=space-station&when=${p.top.t.toISOString()}` }) }
  for (const s of SHOWERS) {
    const days = daysToPeak(s, mid); if (Math.abs(days) > s.near) continue
    const c = dirOf(s.ra, s.dec); let p = null; for (let t = +night.start; t < +night.end; t += 20 * MIN) { const d = new Date(t), a = altAzOf(c, horizonAt(d, here)); if (a.alt > 15 && (!p || a.alt > p.alt)) p = { ...a, t: d } }
    if (!p) continue; const peak = Math.abs(days) < 0.6, n = Math.round(s.rate * Math.sin(p.alt * D) * (lit > 0.6 && moon ? 0.25 : 0.5) * Math.max(0.2, 1 - Math.abs(days) / (s.near + 0.6)))
    list.push({ id: 'shower', name: `${s.name} meteors`, when: p.t, alt: p.alt, az: p.az, dir: way(p.az), note: `${peak ? 'The peak is tonight' : days > 0 ? 'Building up to the peak' : 'Just past the peak'}. ${n < 3 ? 'A few' : `Perhaps ${n < 12 ? n : Math.round(n / 5) * 5}`} an hour from a dark place. Look anywhere`, path: `/watch/sky?find=${s.name.toLowerCase().replace(/ /g, '-')}&when=${p.t.toISOString()}` })
  }
  list.sort((a, b) => a.when - b.when); return { night, list, next: nextShower(date) }
}
