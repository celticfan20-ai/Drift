// Titan, Moon, Mercury, Io, Europa.
import * as Astronomy from 'astronomy-engine'
import { approxMoonSun, toVec3, fromVec3, localSolarHours, R2D } from '../../modes/globe/geo.js'
import { saturnLs, saturnSeasonName } from './giants.js'
import { sunAt, clock12, tempReading, earthPressure, earthWind, fmtNum, clamp, mod, K } from './util.js'

const calc = 'Computed from IAU rotation elements and real planetary positions at the real clock time.'

/** Titan: Sun position is illustrative (no rotation model in the app), so it is ESTIMATED. */
export function titanConditions(site, date) {
  const lat = site.lat ?? 0, lon = site.lon ?? site.lonE ?? 0
  const s = approxMoonSun(15.945421, date)
  const up = toVec3(lat, lon)
  const el = Math.asin(clamp(s[0] * up[0] + s[1] * up[1] + s[2] * up[2], -1, 1)) * R2D
  const hours = localSolarHours(lon, fromVec3(s).lon)
  const ls = saturnLs(date)
  const north = Math.floor(ls / 90)
  // Methane clouds: southern-summer outbursts (Ls 240–330) and northern-summer (Ls 40–130); otherwise quiet.
  const cloudy = (ls >= 240 && ls < 330 && lat < -30) || (ls >= 40 && ls < 130 && lat > 30)
  const typ = 'Huygens probe measured these once, in January 2005, and Cassini filled in the seasons. Not today’s weather.'
  return [
    { id: 'ls', label: 'Season', value: Math.round(ls), display: `Ls ${Math.round(ls)}°`, unit: '', tag: 'LIVE', note: saturnSeasonName(ls), plain: 'Titan shares Saturn’s 29.5-year year, so seasons last about seven Earth years.', how: 'Season from the Sun’s latitude on Saturn at the real clock time. A calculation.' },
    { id: 'time', label: 'Local time (approx.)', value: Math.round(hours * 60), display: clock12(hours), unit: '', tag: 'ESTIMATED', note: 'A Titan day is 15.9 Earth days.', plain: 'Even at noon Titan’s haze makes the sky dusky orange, like dusk on Earth.', how: 'Titan is tidally locked; the app has no rotation model for it, so this assumes a uniform orbit start at J2000. Good to about an hour at best.' },
    { id: 'sun', label: 'Sun elevation (approx.)', value: Math.round(el), display: fmtNum(el), unit: '°', tag: 'ESTIMATED', note: 'Illustrative; ignores the 27° seasonal tilt.', plain: 'The Sun is about 1/90 as bright as on Earth, and haze removes most of that.', how: 'Same approximation as local time.' },
    tempReading({ id: 'temp', label: 'Surface temperature', k: 93.7, spreadK: 2, tag: 'TYPICAL', note: typ, plain: 'Cold enough to freeze water into rock and keep methane as a liquid.', how: 'Huygens surface measurement 93.7 K; day–night difference is under 1 K.' }),
    { id: 'pressure', label: 'Pressure', value: 1.47, display: '1.47', unit: 'bar', tag: 'TYPICAL', note: typ, plain: 'The only moon with a thick atmosphere. You could stand there without a pressure suit, though not without a heater and oxygen.', earth: earthPressure(146700), how: 'Huygens surface pressure 1.467 bar.' },
    { id: 'wind', label: 'Wind at the surface', value: 0.5, display: '0.5', unit: 'm/s', tag: 'TYPICAL', note: typ, plain: 'Nearly calm: you would barely feel it, though dense air makes even this push noticeably.', earth: earthWind(0.5), how: 'Huygens measured under 1 m/s near the surface; winds aloft reach ~100 m/s.', range: [0, 1.5] },
    { id: 'clouds', label: 'Methane clouds', value: cloudy ? 'Likely at this latitude' : 'Unlikely here now', display: cloudy ? 'Likely' : 'Unlikely', unit: '', tag: 'ESTIMATED', note: 'Cloud season by latitude, an approximation.', plain: 'Methane clouds form where summer sunlight warms the surface; methane rain is rare but reshapes the ground.', how: 'Cassini observed clouds near the summer pole; this flag is a simplification of those findings.' },
  ]
}

/** Equilibrium-ish airless surface temperature: night floor plus (cos zenith)^¼ day law, scaled by distance. */
export function airlessSurfaceK(sunEl, au, { tNoon1au = 390, night = 95 } = {}) {
  if (sunEl <= 0) return night
  const noon = tNoon1au / Math.sqrt(au)
  const c = Math.sin((sunEl * Math.PI) / 180)
  return Math.max(night, noon * c ** 0.25)
}

function airless(bodyKey, site, date, o) {
  const lat = site.lat ?? 0, lon = site.lon ?? site.lonE ?? 0
  const sun = sunAt(bodyKey, lat, lon, date)
  const au = bodyKey === 'moon' ? 1 : Astronomy.HelioVector(Astronomy.Body[o.astro], date).Length()
  const Tk = airlessSurfaceK(sun.el, au, o)
  return [
    { id: 'time', label: 'Local solar time', value: Math.round(sun.solarHours * 60), display: clock12(sun.solarHours), unit: '', tag: 'LIVE', note: o.dayNote, plain: o.dayPlain, how: calc },
    { id: 'sun', label: 'Sun elevation', value: Math.round(sun.el), display: fmtNum(sun.el), unit: '°', tag: 'LIVE', note: sun.el > 0 ? 'above the horizon' : 'below the horizon', plain: sun.el > 0 ? 'The Sun is a hard white disc in a black sky; there is no air to soften it.' : 'Night: the sky is black and the ground radiates its heat straight into space.', how: calc },
    tempReading({ id: 'temp', label: 'Surface temperature', k: Tk, spreadK: o.spread, tag: 'ESTIMATED', note: `Estimated from the Sun’s height with a simple heat model. ${o.extremes}`, plain: o.plain(Tk), how: `A physical estimate, not a reading. ${o.how}` }),
    { id: 'atm', label: 'Air', value: 'None to speak of', display: 'None', unit: '', tag: 'TYPICAL', note: o.atmNote, plain: 'No air means no wind, no weather, and no sky glow: temperature changes with sunlight alone.', how: o.atmHow },
  ]
}
export const moonConditions = (site, date) => airless('moon', site, date, {
  astro: 'Earth', tNoon1au: 390, night: 95, spread: 20, extremes: 'Equator: ~95 K at night, ~390 K at noon. Permanently shadowed polar craters drop to ~25–40 K.',
  dayNote: 'The Moon’s day (sunrise to sunrise) lasts 29.5 Earth days.', dayPlain: 'Two weeks of sunlight, then two weeks of night.',
  plain: (k) => (k > 350 ? 'Sunlight alone does this: there is no air to carry the heat away.' : k < 130 ? 'Colder than Antarctica by a wide margin.' : 'Warming or cooling quickly.'),
  how: 'Real measurements by LRO Diviner agree within ~±20 K at the equator.', atmNote: 'A trace exosphere, billions of times thinner than Earth’s air.', atmHow: 'LADEE and Apollo measurements.',
})
export const mercuryConditions = (site, date) => airless('mercury', site, date, {
  astro: 'Mercury', tNoon1au: 390, night: 100, spread: 40, extremes: 'Hottest places near 700 K (430 °C); night about 100 K (−173 °C). Polar craters stay below 100 K and hold water ice.',
  dayNote: 'A Mercury solar day lasts 176 Earth days.', dayPlain: 'Mercury turns three times for every two orbits, so the Sun can briefly reverse in the sky.',
  plain: (k) => (k > 500 ? 'Hot enough to melt lead.' : k < 150 ? 'Frozen, with no air to keep any heat.' : 'Between the extremes.'),
  how: 'MESSENGER measured ~700 K at the hottest; this simple model is only good to ±40 K.', atmNote: 'A thin exosphere of sodium and oxygen.', atmHow: 'MESSENGER and ground telescopes.',
})

const SURF = { io: { k: 110, lo: 90, hi: 130, note: 'Io: ~90 K at night, up to ~130 K at noon, with volcanic hot spots above 1,500 K.', how: 'Galileo PPR infrared measurements.' }, europa: { k: 100, lo: 86, hi: 132, note: 'Europa: 86–132 K across a day, Galileo PPR.', how: 'Galileo PPR infrared measurements.' } }
export function jovianMoonConditions(bodyKey, site, date) {
  const s = SURF[bodyKey]
  return [tempReading({ id: 'temp', label: 'Surface temperature', k: s.k, spreadK: 20, tag: 'TYPICAL', note: s.note, plain: 'Hundreds of degrees below freezing; water ice is as hard as rock.', how: s.how })]
}
