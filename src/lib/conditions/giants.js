// Jupiter, Saturn, Uranus, Neptune. Nothing here is measured live; wind/temperature are climatology.
import * as Astronomy from 'astronomy-engine'
import { sunDirection } from '../../modes/globe/geo.js'
import { zonalWind, atmosphereAt } from '../astro/station.js'
import { sunAt, lerpTable, clock12, tempReading, earthPressure, earthWind, fmtNum, mod, clamp } from './util.js'

const sunNote = 'Computed from IAU rotation elements and real planetary positions at the real clock time.'

/** Jupiter cloud-layer name from pressure (bar). */
export function jupiterLayer(pBar) {
  if (pBar < 0.3) return 'Upper haze'
  if (pBar < 0.9) return 'Ammonia ice cloud tops'
  if (pBar < 3) return 'Ammonia hydrosulfide cloud'
  if (pBar < 8) return 'Water cloud (the deep storm layer)'
  return 'Deep, hot, clear hydrogen'
}
/** Rough relative lightning rate by latitude (Juno: most flashes poleward of ~±35°, very few at the equator). */
export function jupiterLightning(lat) {
  const a = Math.abs(lat)
  return a < 15 ? 'Rare' : a < 35 ? 'Occasional' : 'Frequent'
}

export function jupiterConditions(site, date) {
  const lat = site.lat ?? 0, lon = site.lon ?? site.lonE ?? 0, alt = site.altKm ?? 0
  const sun = sunAt('jupiter', lat, lon, date)
  const atm = atmosphereAt(alt)
  const wind = zonalWind(lat)
  const typ = 'Typical value: Voyager, Cassini, Galileo and Juno measurements, not today’s weather.'
  const out = []
  out.push({ id: 'time', label: 'Local solar time', value: Math.round(sun.solarHours * 60), display: clock12(sun.solarHours), unit: '', tag: 'LIVE', note: 'A Jupiter day lasts 9 h 56 min.', plain: 'The Sun crosses the sky in under five hours. It is only about 1/27 as bright as at Earth.', how: sunNote })
  out.push({ id: 'sun', label: 'Sun elevation', value: Math.round(sun.el), display: fmtNum(sun.el), unit: '°', tag: 'LIVE', note: sun.el > 0 ? 'above the horizon' : 'below the horizon', plain: sun.el > 0 ? 'The Sun is a tiny bright dot in the sky.' : 'Night. Jupiter makes almost as much heat inside as it gets from the Sun, so it does not cool much.', how: sunNote })
  out.push({ id: 'wind', label: 'Wind (east–west)', value: Math.round(wind), display: fmtNum(wind), unit: 'm/s', tag: 'TYPICAL', note: `${typ} Positive = eastward.`, plain: `The jet at this latitude flows ${wind >= 0 ? 'east' : 'west'} at ${Math.abs(Math.round(wind * 3.6))} km/h, relative to Jupiter’s spin.`, earth: earthWind(Math.abs(wind)), how: 'Cloud-tracking wind profile from Voyager, Cassini and Hubble (Porco et al. 2003). Changes slowly; belts fade and revive.', range: [wind - 15, wind + 15] })
  out.push(tempReading({ id: 'temp', label: 'Air temperature', k: atm.tempK, spreadK: 8, tag: 'TYPICAL', note: typ, plain: atm.tempK < 200 ? 'Colder than Antarctica ever gets.' : 'Warm, but under crushing pressure.', how: 'Galileo probe and radio occultations; the 1-bar level is about 165 K, and deeper air is warmer.' }))
  out.push({ id: 'pressure', label: 'Pressure', value: Math.round(atm.pressureBar * 100) / 100, display: atm.pressureBar >= 10 ? atm.pressureBar.toFixed(0) : atm.pressureBar.toFixed(2), unit: 'bar', tag: 'TYPICAL', note: `${typ} The scale is height above the 1-bar level (0 km).`, plain: 'There is no ground; pressure just rises as you fall.', earth: earthPressure(atm.pressureBar * 1e5), how: 'Hydrostatic estimate from a ~27 km scale height; Galileo probe measured to 22 bar.' })
  out.push({ id: 'layer', label: 'Cloud layer', value: jupiterLayer(atm.pressureBar), display: jupiterLayer(atm.pressureBar), unit: '', tag: 'TYPICAL', note: 'Layers are set by temperature and pressure.', plain: 'The famous coloured bands are only the top layer of cloud.', how: 'Equilibrium condensation models checked against Galileo and Juno.' })
  const lit = jupiterLightning(lat)
  out.push({ id: 'lightning', label: 'Lightning', value: lit, display: lit, unit: '', tag: 'TYPICAL', note: 'Juno sees most flashes at high latitudes, few near the equator.', plain: 'Flashes are far brighter than Earth’s, and happen in water-cloud storms deep below.', how: 'Juno’s Stellar Reference Unit and microwave radiometer observations (Becker et al. 2020).' })
  return out
}

// Saturn zonal wind (m/s eastward) at cloud level: rough symmetric profile from Voyager/Cassini. Low confidence, shown wide.
const SAT_WIND = [[0, 380], [10, 340], [18, 120], [28, 30], [38, 140], [48, 60], [60, 0], [75, 100], [90, 0]]
export const saturnWind = (lat) => lerpTable(SAT_WIND, Math.abs(lat))

/** Orbital season (Ls) from the Sun's latitude on the planet and whether it is rising. */
function seasonFromSun(bodyKey, date, tiltDeg) {
  const lat = (d) => Math.asin(clamp(sunDirection(bodyKey, d)[1], -1, 1))
  const a = lat(date), b = lat(new Date(date.getTime() + 86400e3 * 30))
  const s = Math.asin(clamp(Math.sin(a) / Math.sin((tiltDeg * Math.PI) / 180), -1, 1)) * 180 / Math.PI
  return mod(b >= a ? s : 180 - s, 360)
}
export const saturnLs = (date) => seasonFromSun('saturn', date, 26.73)
export const saturnSeasonName = (ls) => ['Northern spring', 'Northern summer', 'Northern autumn', 'Northern winter'][Math.floor(mod(ls, 360) / 90)]

export function saturnConditions(site, date) {
  const lat = site.lat ?? 0, lon = site.lon ?? site.lonE ?? 0, alt = site.altKm ?? 0
  const sun = sunAt('saturn', lat, lon, date)
  const ls = saturnLs(date)
  const w = saturnWind(lat)
  const tK = clamp(134 - alt * 0.9, 80, 220) // ~134 K at 1 bar, ~82 K at the 0.1 bar tropopause (about 55 km up)
  const pBar = Math.exp(-alt / 60)
  const typ = 'Typical value from Voyager and Cassini; not today’s weather.'
  const out = []
  out.push({ id: 'time', label: 'Local solar time', value: Math.round(sun.solarHours * 60), display: clock12(sun.solarHours), unit: '', tag: 'LIVE', note: 'A Saturn day lasts about 10 h 33 min.', plain: 'Saturn spins fast, so the Sun crosses the sky in about five hours. It is about 1/90 as bright as on Earth.', how: sunNote })
  out.push({ id: 'ls', label: 'Season', value: Math.round(ls), display: `Ls ${Math.round(ls)}°`, unit: '', tag: 'LIVE', note: saturnSeasonName(ls), plain: 'A Saturn year lasts 29.5 Earth years, so each season lasts about seven. The tilt is 27°, like Earth’s.', how: 'Season from the Sun’s latitude on Saturn, from real planetary positions. A calculation. Northern autumn began May 2025.' })
  out.push({ id: 'sun', label: 'Sun elevation', value: Math.round(sun.el), display: fmtNum(sun.el), unit: '°', tag: 'LIVE', note: sun.el > 0 ? 'above the horizon' : 'below the horizon', plain: 'The rings cast a shadow on the planet that moves with the seasons.', how: sunNote })
  out.push({ id: 'wind', label: 'Wind (east–west)', value: Math.round(w), display: fmtNum(w), unit: 'm/s', tag: 'TYPICAL', note: `${typ} Eastward.`, plain: Math.abs(lat) < 15 ? 'The equatorial jet is the fastest steady wind on Saturn, about three times a hurricane.' : 'Jets alternate east and west with latitude.', earth: earthWind(w), how: 'Cassini cloud-tracking wind profile. Treat as ±100 m/s; it changes with altitude and season.', range: [w - 100, w + 100] })
  out.push(tempReading({ id: 'temp', label: 'Air temperature', k: tK, spreadK: 8, tag: 'TYPICAL', note: typ, plain: 'Colder than a freezer by hundreds of degrees.', how: 'Cassini infrared and radio occultation; about 134 K at 1 bar.' }))
  out.push({ id: 'pressure', label: 'Pressure', value: Math.round(pBar * 100) / 100, display: pBar.toFixed(2), unit: 'bar', tag: 'TYPICAL', note: `${typ} Height above the 1-bar level.`, plain: 'There is no ground to stand on.', earth: earthPressure(pBar * 1e5), how: 'Hydrostatic estimate, ~60 km scale height.' })
  const hex = lat >= 60
  out.push({ id: 'hexagon', label: 'North polar hexagon', value: hex ? 'You are inside it' : 'Over the pole', display: hex ? 'Inside it' : 'At 78°N', unit: '', tag: 'TYPICAL', note: 'A six-sided jet stream around the north pole, ~29,000 km across, seen since Voyager (1980) and still there.', plain: 'It is a standing wave in a 100 m/s jet that has not changed shape for over 40 years.', how: 'Voyager 1 and 2, Cassini 2004–2017. Observed, but its internal cause is still modelled.' })
  return out
}

// Ice giants: single-flyby (Voyager 2) data plus Hubble/Keck. Values are wide.
const UR_EQUINOX = Date.UTC(2007, 11, 7), UR_YEAR = 84.01 * 365.25 * 86400e3
const NE_SOLSTICE = Date.UTC(2005, 5, 1), NE_YEAR = 164.8 * 365.25 * 86400e3 // southern summer solstice ~2005 (Ls 270)
export const uranusLs = (date) => mod(((date.getTime() - UR_EQUINOX) / UR_YEAR) * 360, 360)
export const neptuneLs = (date) => mod(270 + ((date.getTime() - NE_SOLSTICE) / NE_YEAR) * 360, 360)

export function iceGiantConditions(bodyKey, site, date) {
  const lat = site.lat ?? 0, lon = site.lon ?? site.lonE ?? 0, alt = site.altKm ?? 0
  const u = bodyKey === 'uranus'
  const ls = u ? uranusLs(date) : neptuneLs(date)
  const t1bar = u ? 76 : 72
  const tK = clamp(t1bar - alt * (u ? 0.55 : 0.55), 45, 200)
  const wind = u ? (Math.abs(lat) < 20 ? -50 : 100 * clamp((Math.abs(lat) - 20) / 30, 0, 1)) : (Math.abs(lat) < 40 ? -300 + (Math.abs(lat) / 40) * 200 : 100)
  const typ = 'Typical value from Voyager 2 (flyby 1986/1989) and telescopes; large uncertainty.'
  const season = (u ? ['Northern spring', 'Northern summer', 'Northern autumn', 'Northern winter'] : ['Northern spring', 'Northern summer', 'Northern autumn', 'Northern winter'])[Math.floor(ls / 90)]
  return [
    { id: 'ls', label: 'Season', value: Math.round(ls), display: `Ls ${Math.round(ls)}°`, unit: '', tag: 'LIVE', note: `${season} (approximate)`, plain: u ? 'Uranus lies on its side, so each pole gets 42 years of sunlight, then 42 of darkness.' : 'A season lasts about 41 years.', how: 'Orbital phase from the real clock and published equinox date. Approximate (± a few degrees).' },
    tempReading({ id: 'temp', label: 'Air temperature', k: tK, spreadK: 10, tag: 'TYPICAL', note: typ, plain: 'The coldest planetary atmosphere in the Solar System is Uranus’s.', how: u ? 'Voyager 2 radio occultation: 76 K at 1 bar, ~53 K near the tropopause.' : 'Voyager 2: ~72 K at 1 bar.' }),
    { id: 'wind', label: 'Wind (east–west)', value: Math.round(wind), display: fmtNum(wind), unit: 'm/s', tag: 'TYPICAL', note: `${typ} Positive = eastward.`, plain: u ? 'Winds blow against the spin near the equator and with it near the poles.' : 'Neptune has the fastest winds known on any planet, up to ~2,000 km/h.', earth: earthWind(Math.abs(wind)), how: 'Cloud tracking from Voyager 2 and Hubble. Treat as ±100 m/s.', range: [wind - 100, wind + 100] },
  ]
}
