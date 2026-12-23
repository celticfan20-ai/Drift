import { solarAt, SOLAR_DAY_H } from '../conditions/solar.js'

/**
 * One local day around a moment, from the darkest time before it to the next: when it starts, how long it is, and a good
 * moment to look for sunrise, day, sunset and night (null when there is none, as in a polar season).
 */
export function dayPlan(world, lat, lon, date, n = 160) {
  const dayMs = SOLAR_DAY_H[world] * 3600e3, t = date.getTime(), el = (x) => solarAt(world, lat, lon, new Date(x)).el
  let start = t, low = Infinity
  for (let i = 0; i < n; i++) { const x = t - (i / n) * dayMs, e = el(x); if (e < low) { low = e; start = x } }
  let noon = start, high = -Infinity, rise = null, set = null, prev = low
  for (let i = 1; i <= n; i++) {
    const x = start + (i / n) * dayMs, e = el(x)
    if (e > high) { high = e; noon = x }
    if (rise === null && prev <= 0 && e > 0) rise = x - (dayMs / n) * (e / (e - prev))
    if (prev > 0 && e <= 0) set = x - (dayMs / n) * (-e / (prev - e))
    prev = e
  }
  // a touch inside daylight, so the Sun itself is on the horizon rather than just under it
  const nudge = Math.min(0.012 * dayMs, rise !== null && set !== null ? (set - rise) * 0.12 : 0)
  return { start, dayMs, polar: high <= 0 ? 'night' : low > 0 ? 'day' : null,
    marks: { sunrise: rise === null ? null : rise + nudge, day: high > 0 ? noon : null, sunset: set === null ? null : set - nudge, night: low <= 0 ? start : null } }
}
