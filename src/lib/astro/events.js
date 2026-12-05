import * as Astronomy from 'astronomy-engine'
import { sunEvents, earthFromSite, getSite } from './site.js'
import { findTransits } from './skyobjects.js'
import { vec } from './site.js'

const D2R = Math.PI / 180
const DAY = 86400000

// Rise / set of Earth in a site's sky (centre of the disc crossing the horizon).
export function earthEvents(placeId, date) {
  const s = getSite(placeId)
  const step = (s.daySeconds * 1000) / 144
  const alt = (t) => earthFromSite(placeId, new Date(t)).alt
  const out = { rise: null, set: null }
  let t = date.getTime(), prev = alt(t)
  for (let i = 0; i < 400 && !(out.rise && out.set); i++) {
    const nt = t + step, cur = alt(nt)
    if ((prev < 0) !== (cur < 0)) {
      let lo = t, hi = nt
      for (let k = 0; k < 24; k++) { const mid = (lo + hi) / 2; if ((alt(mid) < 0) === (prev < 0)) lo = mid; else hi = mid }
      const kind = cur >= 0 ? 'rise' : 'set'
      if (!out[kind]) out[kind] = new Date((lo + hi) / 2)
    }
    t = nt; prev = cur
  }
  return out
}

const BODIES = [
  ['Venus', Astronomy.Body.Venus], ['Jupiter', Astronomy.Body.Jupiter], ['Saturn', Astronomy.Body.Saturn], ['Earth', Astronomy.Body.Earth],
]

/**
 * Closest approaches between pairs of planets as seen from Mars (Venus, Jupiter, Saturn, Earth) in the next
 * `days` days, closer than maxDeg. Sky separation does not depend on the site, so no horizon here.
 */
export function conjunctions(date, { days = 700, maxDeg = 4 } = {}) {
  const t0 = date.getTime()
  const step = 2 * DAY
  const n = Math.ceil((days * DAY) / step)
  const sep = (t) => {
    const d = new Date(t)
    const m = vec(Astronomy.HelioVector(Astronomy.Body.Mars, d))
    const vs = BODIES.map(([, b]) => { const h = vec(Astronomy.HelioVector(b, d)); const v = [h[0] - m[0], h[1] - m[1], h[2] - m[2]]; const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l] })
    const out = []
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
      const c = vs[i][0] * vs[j][0] + vs[i][1] * vs[j][1] + vs[i][2] * vs[j][2]
      out.push(Math.acos(Math.min(1, Math.max(-1, c))) / D2R)
    }
    return out
  }
  const pairs = []
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) pairs.push([BODIES[i][0], BODIES[j][0]])
  const s = []
  for (let k = 0; k <= n; k++) s.push(sep(t0 + k * step))
  const found = []
  pairs.forEach((p, idx) => {
    for (let k = 1; k < n; k++) {
      if (s[k][idx] <= s[k - 1][idx] && s[k][idx] < s[k + 1][idx] && s[k][idx] < 12) {
        let lo = t0 + (k - 1) * step, hi = t0 + (k + 1) * step
        for (let it = 0; it < 28; it++) {
          const a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3
          if (sep(a)[idx] < sep(b)[idx]) hi = b; else lo = a
        }
        const at = (lo + hi) / 2
        const d = sep(at)[idx]
        if (d <= maxDeg && at > t0) found.push({ a: p[0], b: p[1], at: new Date(at), sepDeg: d })
      }
    }
  })
  return found.sort((x, y) => x.at - y.at)
}

/** Next sunrise/sunset, Earth rise/set (sky now, cheap) as a sorted list of { id, label, at, detail }. */
export function nextQuickEvents(placeId, date) {
  const ev = sunEvents(placeId, date)
  const er = earthEvents(placeId, date)
  const out = []
  if (ev.sunrise) out.push({ id: 'sunrise', label: 'Sunrise', at: ev.sunrise.date })
  if (ev.sunset) out.push({ id: 'sunset', label: 'Sunset', at: ev.sunset.date })
  if (er.rise) out.push({ id: 'earthrise', label: 'Earthrise', at: er.rise })
  if (er.set) out.push({ id: 'earthset', label: 'Earthset', at: er.set })
  return out.sort((a, b) => a.at - b.at)
}

/** Slower scans: next Phobos transit of the Sun (modelled) and the next conjunctions. */
export function nextSlowEvents(placeId, date) {
  const out = []
  const tr = findTransits(placeId, 'phobos', date, { sols: 120, stepS: 30 })[0]
  if (tr) out.push({ id: 'phobos-transit', label: 'Phobos crosses the Sun', at: tr.at, detail: `${Math.round((tr.end - tr.start) / 1000)} s · modelled` })
  for (const c of conjunctions(date).slice(0, 2)) out.push({ id: `conj-${c.a}-${c.b}`, label: `${c.a} near ${c.b}`, at: c.at, detail: `${c.sepDeg.toFixed(1)}° apart` })
  return out.sort((a, b) => a.at - b.at)
}
