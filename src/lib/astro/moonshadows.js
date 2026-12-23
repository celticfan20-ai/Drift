// Real shadows of Jupiter's four big moons on its clouds, and those moons going dark in Jupiter's own shadow: what is there now, and when the next one comes.
// Jupiter is taken as it is, flattened at the poles. An event runs from first touch to last touch, so it includes the partial parts.
import { MOONS, moonPositionsEqj, sunEarthDirs, JUP_R_KM } from './jovian.js'
import { bodyMatrix } from './bodyframe.js'
const RE = 71492, PO = 0.93513, K = JUP_R_KM / RE // positions come in mean radii; here in equatorial radii
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
let pole = null // its pole moves by a hundredth of a degree in years
/** How each moon stands to the line of the Sun: miss = how far the line through moon and Sun passes from Jupiter's centre (1 = its edge), front = the moon is on the Sun's side. */
function lineUp(date) {
  pole ||= bodyMatrix('Jupiter', date)[2]
  const { sun } = sunEarthDirs(date), flat = (v) => { const h = dot(v, pole) * (1 / PO - 1); return v.map((x, i) => x + pole[i] * h) }, b = flat(sun), bb = dot(b, b)
  return moonPositionsEqj(date).map((p, i) => {
    const m = p.map((x) => x * K), a = flat(m), t = dot(a, b) / bb, c = a.map((x, k) => x - b[k] * t), miss = Math.hypot(...c), r = MOONS[i].radiusKm / RE
    const s = t - Math.sqrt(Math.max(0, 1 - miss * miss) / bb)
    return { moon: MOONS[i].id, name: MOONS[i].name, m, miss, r, front: t > 0, point: m.map((x, k) => (x - sun[k] * s) / K) }
  })
}
/** Shadows on the cloud tops at a moment: [{ moon, name, miss, point }], point a J2000 position in Jupiter mean radii (the middle of the shadow, or the edge it is touching). */
export const shadowsNow = (date) => lineUp(date).filter((x) => x.front && x.miss < 1 + x.r)
/** Moons at least partly inside Jupiter's own shadow at a moment. full: all of it. */
export const eclipsedNow = (date) => lineUp(date).filter((x) => !x.front && x.miss < 1 + x.r).map((x) => ({ ...x, full: x.miss < 1 - x.r, part: Math.min(1, (1 + x.r - x.miss) / (2 * x.r)) })) // part: about how much of its face is dark, 0..1
const LIST = { shadow: shadowsNow, eclipse: eclipsedNow }

/**
 * The event under way or the next one within `hours`: { kind, moon, name, start, end, active }, to a few seconds.
 * Grazes that nobody could see (a shadow slipping past the very edge, a moon losing less than half its face) are passed over.
 */
export function nextMoonEvent(kind, date, { hours = 72, moon = null } = {}) {
  const list = LIST[kind], t0 = date.getTime(), step = 600000, far = 12 * 3600000, at = (t, id) => list(new Date(t)).find((s) => s.moon === id)
  const edge = (a, b, id, want) => { for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (!!at(m, id) === want) b = m; else a = m } return b }
  const weak = new Map()
  for (let t = t0; t < t0 + hours * 3600000; t += step) {
    for (const s of list(new Date(t))) {
      const id = s.moon; if ((moon && id !== moon) || weak.get(id) > t) continue
      const active = t === t0; let e = t, b = t, best = s.miss
      for (let x; e < t + far && (x = at(e, id)); e += step) best = Math.min(best, x.miss)
      if (active) for (let x; b > t - far && (x = at(b, id)); b -= step) best = Math.min(best, x.miss); else b = t - step
      if (best > (kind === 'shadow' ? 0.96 : 1)) { weak.set(id, e); continue }
      return { kind, moon: id, name: s.name, active, start: new Date(edge(b, b + step, id, true)), end: new Date(edge(e - step, e, id, false)) }
    }
  }
  return null
}
/** When a moon in eclipse is wholly inside the shadow: { from, to }, or null if it only dips in. */
export function fullShadow(e) {
  const full = (t) => !!eclipsedNow(new Date(t)).find((x) => x.moon === e.moon)?.full, a = e.start.getTime(), b = e.end.getTime(), mid = (a + b) / 2
  if (!full(mid)) return null
  const edge = (out, inn) => { for (let i = 0; i < 18; i++) { const m = (out + inn) / 2; if (full(m)) inn = m; else out = m } return new Date(inn) }
  return { from: edge(a, mid), to: edge(b, mid) }
}
export const nextShadow = (date, hours = 72) => nextMoonEvent('shadow', date, { hours })
export const nextEclipse = (date, hours = 72) => nextMoonEvent('eclipse', date, { hours })

/** The view opens this long before the event begins (ms). */
export const LEAD = 45000
export const eventPath = (e) => `/watch/jupiter?view=${e.kind}&moon=${e.moon}&t=${new Date(e.start.getTime() - LEAD).toISOString()}`
