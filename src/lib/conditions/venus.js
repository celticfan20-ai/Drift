import { sunAt, lerpTable, clock12, tempReading, earthPressure, timesEarth, earthWind, fmtNum } from './util.js'
import { solarHours } from './solar.js'

// VIRA-style profile (Seiff 1985): [altitude km, temperature K, log10 pressure bar]
const PROFILE = [[0, 737, Math.log10(92)], [10, 657, Math.log10(47)], [20, 575, Math.log10(22)], [30, 499, Math.log10(8.7)], [40, 425, Math.log10(3.1)], [50, 350, Math.log10(1.07)], [55, 300, Math.log10(0.53)], [60, 263, Math.log10(0.2)], [70, 230, Math.log10(0.04)], [100, 175, Math.log10(0.0002)]]
const WIND = [[0, 1], [10, 2], [20, 5], [30, 10], [40, 30], [50, 60], [60, 95], [70, 100], [100, 90]]
export const venusAt = (alt) => ({
  tempK: lerpTable(PROFILE.map(([a, t]) => [a, t]), alt),
  pressureBar: 10 ** lerpTable(PROFILE.map(([a, , p]) => [a, p]), alt),
  windMs: lerpTable(WIND, alt),
})
export function venusLayer(alt) {
  if (alt < 48) return 'Clear, dense carbon dioxide below the clouds'
  if (alt < 51) return 'Lower cloud deck (sulfuric acid droplets)'
  if (alt < 57) return 'Middle cloud deck'
  if (alt < 70) return 'Upper cloud deck and haze'
  return 'Thin haze above the cloud tops'
}
export function venusConditions(site, date) {
  const alt = site.altKm ?? 0
  const lat = site.lat ?? 0, lon = site.lon ?? site.lonE ?? 0
  const sun = sunAt('venus', lat, lon, date)
  const a = venusAt(alt)
  const hours = solarHours('venus', lon, sun.subLon) // Venus spins backwards: the Sun rises in the west
  const typ = 'Typical value from Venus probes; Venus has no working weather station today.'
  const out = []
  out.push({ id: 'time', label: 'Local solar time', value: Math.round(hours * 60), display: clock12(hours), unit: '', tag: 'LIVE', note: 'Local true solar time here. A Venus sunrise-to-sunrise day is 117 Earth days.', plain: 'Day and night barely change the weather, because the thick air spreads the heat evenly.', how: 'Computed from IAU rotation elements and real planetary positions.' })
  out.push({ id: 'sun', label: 'Sun elevation', value: Math.round(sun.el), display: fmtNum(sun.el), unit: '°', tag: 'LIVE', note: sun.el > 0 ? 'above the horizon, but hidden behind cloud' : 'below the horizon', plain: 'You would never see the Sun from the ground: only about 2–3% of sunlight reaches the surface as a dim orange glow.', how: 'Computed from real positions; geometric elevation only (no cloud or refraction).' })
  out.push(tempReading({ id: 'temp', label: 'Air temperature', k: a.tempK, spreadK: alt < 40 ? 5 : 12, tag: 'TYPICAL', note: typ, plain: alt < 45 ? 'It never cools, day or night, summer or winter.' : alt < 62 ? 'Around 50–55 km it is as warm as a spring day, with air pressure like Earth’s: the most Earth-like spot in the Solar System.' : 'Cold, thin cloud tops.', how: 'Venus International Reference Atmosphere (Seiff 1985) from Venera, Pioneer Venus and Magellan. Ground temperature barely changes day to night.' }))
  out.push({ id: 'pressure', label: 'Pressure', value: a.pressureBar >= 1 ? Math.round(a.pressureBar * 10) / 10 : Math.round(a.pressureBar * 1000) / 1000, display: a.pressureBar >= 1 ? a.pressureBar.toFixed(a.pressureBar >= 10 ? 0 : 1) : a.pressureBar.toFixed(2), unit: 'bar', suffix: a.pressureBar > 1.05 ? timesEarth(a.pressureBar * 1e5) : undefined, tag: 'TYPICAL', note: typ, plain: a.pressureBar > 1.5 ? `Like being ${Math.round((a.pressureBar - 1) * 10)} m deep in Earth’s ocean.` : 'Close to Earth’s air pressure.', earth: earthPressure(a.pressureBar * 1e5), how: 'Same Venus reference profile, measured by descent probes.' })
  out.push({ id: 'wind', label: 'Wind', value: Math.round(a.windMs), display: String(Math.round(a.windMs)), unit: 'm/s', suffix: alt >= 45 ? 'westward' : undefined, tag: 'TYPICAL', note: alt >= 55 ? 'Cloud-top winds circle the whole planet in about 4 Earth days (superrotation).' : 'Slow at the ground, fast in the clouds.', plain: a.windMs < 5 ? 'Nearly still, but the air is so dense that a gentle breeze pushes like a slow river.' : 'A planet-wide jet that is far faster than the planet itself turns.', earth: earthWind(a.windMs), how: 'Venera landers (surface), descent probes and Venus Express/Akatsuki cloud tracking. Varies by ±10–20 m/s over years.', range: [a.windMs * 0.8, a.windMs * 1.2] })
  out.push({ id: 'layer', label: 'Layer', value: venusLayer(alt), display: venusLayer(alt), unit: '', tag: 'TYPICAL', note: 'Clouds of sulfuric acid sit roughly 48–70 km up.', plain: 'The cloud deck never clears; there is no weather like rain reaching the ground.', how: 'Cloud layering from Pioneer Venus and Venus Express.' })
  return out
}
