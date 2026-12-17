// Mars conditions. LIVE: local time, Ls, Sun elevation. TYPICAL: climatology by Ls and local time (see docs/conditions/RESEARCH.md).
import { marsLs, marsSolDate } from '../astro/mars.js'
import { sunAt, cyclic, lerpTable, clock12, tempReading, earthPressure, earthWind, fmtNum, mod, K } from './util.js'

export const MARS_SEASONS = [
  [0, 'Northern spring'], [90, 'Northern summer'], [180, 'Northern autumn'], [270, 'Northern winter'],
]
export const marsSeasonName = (ls) => MARS_SEASONS[Math.floor(mod(ls, 360) / 90)][1]

/** Per-site mean surface pressure (Pa), the seasonal curve multiplies this. Gale ~ 760, Jezero ~ 695: calibrated against the real MEDA sol 1900 and REMS sol 4967 files (research doc). */
const MEAN_P = { jezero: 695, gale: 760 }
// Seasonal pressure relative to the annual mean: minimum near Ls 150, main maximum near Ls 260, secondary near 340.
const P_SEASON = [[0, 0.99], [45, 0.95], [90, 0.92], [135, 0.90], [150, 0.90], [180, 0.93], [210, 0.99], [240, 1.06], [262, 1.09], [290, 1.07], [320, 1.03], [345, 1.02], [360, 0.99]]
// Column dust optical depth (visible) in an ordinary year: clear aphelion season, dustier southern spring/summer.
const TAU_SEASON = [[0, 0.6], [60, 0.45], [140, 0.45], [180, 0.6], [220, 0.85], [270, 0.9], [320, 0.8], [345, 0.7], [360, 0.6]]
// Warm-season weight 1 near Ls 260, -1 near Ls 80.
const warmth = (ls) => Math.cos(((ls - 260) * Math.PI) / 180)

/** Typical 1.5 m air temperature (K) at Ls and local mean solar hour: minimum ~05 h, maximum ~14 h. */
export function marsAirTempK(ls, hours, lat = 0) {
  const latLoss = Math.max(0, Math.abs(lat) - 20) * 0.5
  const tmax = 262 + 14 * warmth(ls) - latLoss
  const tmin = 187 + 8 * warmth(ls) - latLoss * 0.5
  const h = mod(hours, 24)
  let s
  if (h >= 5 && h <= 14) s = (1 - Math.cos(Math.PI * ((h - 5) / 9))) / 2 // morning warm-up
  else { const d = h > 14 ? h - 14 : h + 10; s = (1 + Math.cos(Math.PI * (d / 15))) / 2 } // 15 h cool-down
  return tmin + (tmax - tmin) * s
}
/** Typical surface pressure (Pa). */
export function marsPressurePa(ls, hours, meanPa = 740) {
  return meanPa * cyclic(P_SEASON, ls) * (1 - 0.04 * Math.cos(((mod(hours, 24) - 15) / 24) * 2 * Math.PI))
}
/** Typical hourly-mean wind (m/s): calm nights, afternoon peak, a bit livelier in dust season. */
export function marsWindMs(ls, hours) {
  const h = mod(hours, 24)
  const day = h > 7 && h < 19 ? Math.sin((Math.PI * (h - 7)) / 12) ** 1.5 : 0
  return 2 + 5 * day + (ls >= 180 ? 1 : 0)
}
export const marsDustTau = (ls) => cyclic(TAU_SEASON, ls)
export const marsDustSeason = (ls) => mod(ls, 360) >= 180
/** 0..1 chance of dust devils being active: afternoon heat, warm dusty season. */
export function marsDevilChance(ls, hours, sunEl) {
  if (sunEl < 20) return 0.02
  const day = Math.exp(-(((mod(hours, 24) - 12.5) / 2.8) ** 2))
  return Math.max(0.03, Math.min(0.95, day * (0.55 + 0.35 * warmth(ls))))
}

/** Everything the sky viewer needs, as plain numbers. */
export function marsClimate(ls, hours, site = { lat: 18.4, key: 'jezero' }, sunEl = 45) {
  return { ls, tau: marsDustTau(ls), windMs: marsWindMs(ls, hours), devil: marsDevilChance(ls, hours, sunEl), dustSeason: marsDustSeason(ls) }
}

const dustWord = (tau) => (tau < 0.5 ? 'clear' : tau < 0.8 ? 'a little hazy' : tau < 1.5 ? 'dusty' : 'very dusty')

export function marsConditions(site, date) {
  const key = site.key ?? site.id
  const lat = site.lat ?? 0, lon = site.lon ?? site.lonE ?? 0
  const sun = sunAt('mars', lat, lon, date)
  const ls = marsLs(date)
  const sd = marsSolDate(date) + lon / 360
  const lmst = (sd - Math.floor(sd)) * 24
  const T = marsAirTempK(ls, lmst, lat)
  const P = marsPressurePa(ls, lmst, MEAN_P[key] ?? 720)
  const W = marsWindMs(ls, lmst)
  const tau = marsDustTau(ls)
  const devil = marsDevilChance(ls, lmst, sun.el)
  const dustSeason = marsDustSeason(ls)
  const typ = 'Climatology for this season and hour from decades of Mars landers and rovers; not today’s weather.'
  const out = []
  out.push({ id: 'time', label: 'Local time', value: Math.round(lmst * 60), display: clock12(lmst), unit: '', tag: 'LIVE', note: 'Local mean solar time at this spot', plain: lmst >= 6 && lmst < 18 ? 'Daytime here. A Mars day is 24 h 40 min.' : 'Night here. A Mars day is 24 h 40 min.', how: 'Computed from the real clock with the Mars24 algorithm. A calculation, not a measurement.' })
  out.push({ id: 'ls', label: 'Season', value: Math.round(ls), display: `Ls ${Math.round(ls)}°`, unit: '', tag: 'LIVE', note: marsSeasonName(ls), plain: `Mars’s year lasts 687 Earth days. Ls ${Math.round(ls)}° is ${marsSeasonName(ls).toLowerCase()} in the north, ${ls >= 90 && ls < 270 ? 'and the south is' : 'and the south is'} the opposite season.`, how: 'Solar longitude from the Mars24 algorithm and the real clock. A calculation.' })
  out.push({ id: 'sun', label: 'Sun elevation', value: Math.round(sun.el), display: fmtNum(sun.el), unit: '°', tag: 'LIVE', note: sun.el > 0 ? 'above the horizon' : 'below the horizon', plain: sun.el > 30 ? 'The small, pale Sun is high. About 43% of Earth’s sunlight reaches Mars.' : sun.el > 0 ? 'The Sun is low, light is dim and golden-blue.' : 'The Sun has set; the sky is dark apart from twilight glow.', how: 'Computed from IAU rotation elements and planetary positions at the real clock time.' })
  out.push(tempReading({ id: 'temp', label: 'Air temperature', k: T, spreadK: 10, tag: 'TYPICAL', note: `${typ} Day to day swings are about ±10 K.`, plain: T < K(-60) ? 'Cold even by Antarctic standards, though the air is so thin that it holds almost no heat.' : 'The warmest part of a Mars day; the ground can be a lot warmer than the air.', how: 'Typical 1.5 m air temperature curve fitted to published Curiosity (REMS) and Perseverance (MEDA) ranges. Not a forecast.' }))
  out.push({ id: 'pressure', label: 'Pressure', value: Math.round(P), display: String(Math.round(P)), unit: 'Pa', tag: 'TYPICAL', note: `${typ} Carbon dioxide freezes at the poles each winter, so pressure rises and falls ~10% through the year.`, plain: 'The air is very thin.', earth: earthPressure(P), how: 'Seasonal pressure cycle from Viking, Curiosity and Perseverance records, scaled to this crater’s elevation.', range: [P * 0.93, P * 1.07] })
  out.push({ id: 'wind', label: 'Wind', value: Math.round(W * 10) / 10, display: W.toFixed(1), unit: 'm/s', tag: 'TYPICAL', note: `${typ} Gusts reach about twice this.`, plain: W < 3 ? 'Nearly still.' : 'A steady afternoon breeze that lifts dust.', earth: earthWind(W, 0.01), how: 'Typical hourly-mean wind from rover wind sensors; strongly affected by local terrain.', range: [W * 0.5, W * 2] })
  out.push({ id: 'dust', label: 'Dust opacity', value: Math.round(tau * 100) / 100, display: tau.toFixed(2), unit: 'τ', tag: 'TYPICAL', note: `${typ} Dust storms can push this above 2.`, plain: `The air is ${dustWord(tau)}. Opacity 1 means about a third of direct sunlight gets through.`, earth: 'Earth’s clear sky is about τ 0.1. Mars is hazier even on a good day.', how: 'Typical column dust optical depth by season from orbiter and rover records.', range: [Math.max(0.2, tau - 0.25), tau + 0.45] })
  out.push({ id: 'storm', label: dustSeason ? 'Dust storm season' : 'Quiet season', value: dustSeason ? 'Dust storm season' : 'Quiet season', display: dustSeason ? 'Dust storm season' : 'Quiet season', unit: '', tag: 'TYPICAL', note: 'Mars has no way to forecast storms; this is the usual risk by season.', plain: dustSeason ? 'Southern spring and summer, when Mars is closest to the Sun, is when storms can grow, sometimes wrapping the planet.' : 'Storms are rare in this half of the Mars year.', how: 'Regional storms cluster in Ls 180–360; global storms (1971, 1977, 1982, 1994, 2001, 2007, 2018) all began in that window. Not predictable.' })
  out.push({ id: 'devils', label: 'Dust devils', value: devil < 0.15 ? 'Unlikely' : devil < 0.45 ? 'Possible' : 'Likely', display: devil < 0.15 ? 'Unlikely' : devil < 0.45 ? 'Possible' : 'Likely', unit: '', tag: 'TYPICAL', note: 'Peaks around local noon in the warm season.', plain: 'Heated ground spins up small whirlwinds that rovers photograph all the time.', how: 'Perseverance and Curiosity dust-devil surveys: most are seen between 10:00 and 15:00 local time.' })
  return out
}

/**
 * What the sky viewer needs for a place and moment: dust optical depth, wind, dust-devil chance, and where they came from.
 * `real` is an optional recent rover summary ({ windMs?, tau?, date }): real numbers win and the source becomes LATEST.
 */
export function marsSkyClimate(site, date, real) {
  const lat = site.lat ?? 0, lon = site.lon ?? site.lonE ?? 0
  const sun = sunAt('mars', lat, lon, date)
  const ls = marsLs(date)
  const sd = marsSolDate(date) + lon / 360
  const lmst = (sd - Math.floor(sd)) * 24
  const c = marsClimate(ls, lmst, site, sun.el)
  const tauReal = real && Number.isFinite(real.tau)
  const windReal = real && Number.isFinite(real.windMs)
  return {
    ...c,
    tau: tauReal ? real.tau : c.tau,
    windMs: windReal ? real.windMs : c.windMs,
    source: tauReal || windReal ? 'LATEST' : 'TYPICAL',
  }
}
