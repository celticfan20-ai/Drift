// Shared helpers for the Conditions engine. Pure functions; no DOM, no network, no clock (the date is always passed in).
import { sunDirection, toVec3, fromVec3, localSolarHours, R2D, D2R, mod, clamp } from '../../modes/globe/geo.js'

export { clamp, mod, D2R, R2D }

/** Piecewise-linear lookup in [[x, y], ...] sorted by x; clamps at the ends. */
export function lerpTable(table, x) {
  if (x <= table[0][0]) return table[0][1]
  for (let i = 0; i < table.length - 1; i++) {
    const [a, ya] = table[i], [b, yb] = table[i + 1]
    if (x <= b) return ya + ((yb - ya) * (x - a)) / (b - a)
  }
  return table[table.length - 1][1]
}
/** Cyclic lookup over 0..360 (table must start at 0 and end at 360). */
export const cyclic = (table, deg) => lerpTable(table, mod(deg, 360))

/** Sun elevation (deg) and local true solar time (hours 0..24 of that world's day) at a place on a body. */
export function sunAt(bodyKey, lat, lonE, date) {
  const s = sunDirection(bodyKey, date)
  if (!s) return null
  const up = toVec3(lat, lonE)
  const el = Math.asin(clamp(s[0] * up[0] + s[1] * up[1] + s[2] * up[2], -1, 1)) * R2D
  const sub = fromVec3(s)
  return { el, solarHours: localSolarHours(lonE, sub.lon), subLat: sub.lat, subLon: sub.lon }
}

export const K = (c) => c + 273.15
export const C = (k) => k - 273.15

/** Hours 0..24 as "h:mm AM/PM". */
export function clock12(h) {
  const t = mod(h, 24)
  let hh = Math.floor(t), mm = Math.round((t - hh) * 60)
  if (mm === 60) { mm = 0; hh = (hh + 1) % 24 }
  return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`
}

const r0 = (x) => Math.round(x)
export const fmtNum = (x, d = 0) => (Math.abs(x) >= 100 || d === 0 ? String(r0(x)) : x.toFixed(d)).replace('-', '−')

/** A temperature reading. Shown in °C unless it is cryogenic (then kelvin, which is what the science uses). */
export function tempReading({ id = 'temp', label = 'Air temperature', k, spreadK = 0, tag, note, plain, how, date }) {
  const useK = k < 120
  const v = useK ? k : C(k)
  const unit = useK ? 'K' : '°C'
  const range = spreadK ? [v - spreadK, v + spreadK] : undefined
  return {
    id, label, value: Math.round(v), unit, tag, note, plain, how, date, range,
    display: `${fmtNum(v)}${range ? ` ±${r0(spreadK)}` : ''}`, k, spreadK,
    earth: earthTemp(k),
  }
}

export function earthTemp(k) {
  const c = C(k)
  if (c > 400) return 'Hot enough to melt lead and keep going.'
  if (c > 200) return 'Far hotter than any oven on Earth.'
  if (c > 90) return 'Hotter than boiling water.'
  if (c > 40) return 'Hotter than any natural air temperature on Earth outside deserts.'
  if (c > 20) return 'Like a warm room.'
  if (c > 0) return 'Like a chilly day on Earth.'
  if (c > -25) return 'Like a freezing winter day on Earth.'
  if (c > -60) return 'Like a bitter Arctic winter night.'
  if (c > -90) return 'Colder than anywhere has ever been on Earth’s surface, close to Antarctic record lows.'
  if (c > -150) return 'Colder than anything on Earth’s surface; carbon dioxide freezes into dry ice.'
  if (c > -200) return 'Liquid-nitrogen cold. Air itself would be a liquid or ice on Earth.'
  return 'Close to absolute zero: colder than any natural place on Earth.'
}

/** A wind along the planet's spin axis lines: never a minus sign, always which way it blows. ms > 0 is eastward. */
export const windDir = (ms) => (Math.round(Math.abs(ms)) === 0 ? '' : ms > 0 ? 'eastward' : 'westward')
export const dirWind = (ms) => ({ value: Math.round(Math.abs(ms)), signedMs: ms, display: fmtNum(Math.abs(ms)), unit: 'm/s', suffix: windDir(ms) })
/** "91 times Earth's": a pressure in pascal against sea level. */
export const timesEarth = (pa) => { const x = pa / 101325; return `${x >= 10 ? Math.round(x) : x.toFixed(1)} times Earth’s` }

/** Earth comparison of a pressure in pascal. */
export function earthPressure(pa) {
  const frac = pa / 101325
  if (frac < 1e-6) return 'Effectively a vacuum.'
  if (frac < 0.02) return `About ${frac < 0.001 ? 'a thousandth' : `${(frac * 100).toFixed(1)}%`} of Earth’s sea-level pressure, like the edge of space above Earth.`
  if (frac < 0.5) return `About ${Math.round(frac * 100)}% of Earth’s sea-level pressure, like very high on a mountain.`
  if (frac < 1.5) return 'About the same as sea level on Earth.'
  if (frac < 20) return `About ${frac.toFixed(frac < 5 ? 1 : 0)} times Earth’s sea-level pressure, like diving ${Math.round((frac - 1) * 10)} m underwater.`
  return `About ${Math.round(frac)} times Earth’s sea-level pressure, like ${Math.round((frac - 1) * 10)} m deep in the ocean.`
}

export function earthWind(ms, thin = 1) {
  const beaufort = ms < 1 ? 'dead calm' : ms < 6 ? 'a light breeze' : ms < 12 ? 'a fresh breeze' : ms < 20 ? 'a gale' : ms < 33 ? 'a storm' : ms < 60 ? 'a hurricane' : 'faster than any hurricane'
  return thin < 0.05 ? `On Earth that speed would be ${beaufort}; here the thin air pushes far less, so it feels much gentler.` : `On Earth that speed would be ${beaufort}.`
}
