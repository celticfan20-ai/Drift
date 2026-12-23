// Real shadows of Jupiter's four big moons on its clouds: which are there now, and when the next one comes.
import { MOONS, moonPositionsEqj, sunEarthDirs, shadowPoint } from './jovian.js'
/** Shadows on the cloud tops at a moment: [{ moon, name, point }], point a J2000 unit-sphere position. */
export function shadowsNow(date) {
  const { sun } = sunEarthDirs(date), pos = moonPositionsEqj(date)
  return MOONS.map((m, i) => ({ moon: m.id, name: m.name, point: shadowPoint(pos[i], sun) })).filter((s) => s.point)
}
/** Moons inside Jupiter's own shadow at a moment. */
export function eclipsedNow(date) {
  const { sun } = sunEarthDirs(date)
  return moonPositionsEqj(date).map((m, i) => ({ m, moon: MOONS[i].id, name: MOONS[i].name })).filter(({ m }) => { const al = m[0] * sun[0] + m[1] * sun[1] + m[2] * sun[2]; return al < 0 && m[0] ** 2 + m[1] ** 2 + m[2] ** 2 - al * al < 1 })
}
function next(list, date, hours) {
  const t0 = date.getTime(), step = 600000, on = (t, id) => list(new Date(t)).some((s) => s.moon === id)
  const edge = (a, b, id, want) => { for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (on(m, id) === want) b = m; else a = m } return new Date(b) }
  for (let t = t0; t < t0 + hours * 3600000; t += step) {
    const s = list(new Date(t))[0]; if (!s) continue
    const active = t === t0, far = 12 * 3600000; let e = t, b = t; while (on(e, s.moon) && e < t + far) e += step
    if (active) while (on(b, s.moon) && b > t - far) b -= step; else b = t - step
    return { moon: s.moon, name: s.name, active, start: edge(b, b + step, s.moon, true), end: edge(e - step, e, s.moon, false) }
  }
  return null
}
/** The shadow crossing under way or the next one within `hours`: { moon, name, start, end, active }, to under a minute. */
export const nextShadow = (date, hours = 72) => next(shadowsNow, date, hours)
/** The same for a moon going dark in Jupiter's shadow. */
export const nextEclipse = (date, hours = 72) => next(eclipsedNow, date, hours)
