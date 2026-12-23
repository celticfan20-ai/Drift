import { Track, unpackTrack } from '../../lib/astro/iss.js'
const KEY = 'drift.iss'
const ok = (p) => p && Array.isArray(p.rows) && p.rows.length > 5 && Number.isFinite(p.t0)
const covers = (t, ms) => t.covers(ms)

/**
 * The station's track for a moment: NASA's file through our own route, else the copy this phone kept, else the one shipped with the app.
 * `source` is 'nasa' (published track covers the moment) or 'estimate' (we carried an older track forward).
 */
export async function loadTrack(ms, signal) {
  const cand = []
  const add = (p, from) => { if (ok(p)) cand.push({ track: new Track(unpackTrack(p)), from }) }
  try {
    const r = await fetch('/api/iss', { signal: signal ?? AbortSignal.timeout(9000) }); const j = await r.json()
    if (j.ok) { add(j, 'route'); try { localStorage.setItem(KEY, JSON.stringify(j)) } catch { /* private mode */ } }
  } catch { /* offline, or no route in development */ }
  if (!cand.some((c) => covers(c.track, ms))) { try { add(JSON.parse(localStorage.getItem(KEY)), 'kept') } catch { /* none */ } }
  if (!cand.some((c) => covers(c.track, ms))) { try { add(await (await fetch('/data/iss-track.json', { signal })).json(), 'shipped') } catch { /* gone */ } }
  if (!cand.length) throw new Error('no station track')
  cand.sort((a, b) => a.track.hoursOutside(ms) - b.track.hoursOutside(ms))
  const best = cand[0]
  return { ...best, source: best.track.covers(ms) ? 'nasa' : 'estimate' }
}
