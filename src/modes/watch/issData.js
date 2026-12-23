import { Track, unpackTrack } from '../../lib/astro/iss.js'
const KEY = 'drift.iss'
const FRESH = 3 * 36e5
const ok = (p) => p && Array.isArray(p.rows) && p.rows.length > 5 && Number.isFinite(p.t0)
const covers = (t, ms) => t.covers(ms)

/**
 * The station's track for a moment: NASA's file through our own route, else the copy this phone kept, else the one shipped with the app.
 * `source` is 'nasa' (published track covers the moment) or 'estimate' (we carried an older track forward).
 */
export async function loadTrack(ms, signal) {
  const cand = []
  const add = (p, from) => { if (ok(p)) cand.push({ track: new Track(unpackTrack(p)), from }) }
  // NASA's file changes a few times a week: a copy fetched in the last 3 hours that still covers the next day is as good as a new one
  let kept = null
  try { kept = JSON.parse(localStorage.getItem(KEY)) } catch { /* none */ }
  if (ok(kept) && ms - kept.at < FRESH && ms >= kept.at) { const t = new Track(unpackTrack(kept)); if (covers(t, ms) && covers(t, ms + 864e5)) return { track: t, from: 'kept', source: 'nasa' } }
  try {
    const r = await fetch('/api/iss', { signal: signal ?? AbortSignal.timeout(9000) }); const j = await r.json()
    if (j.ok) { add(j, 'route'); try { localStorage.setItem(KEY, JSON.stringify({ ...j, at: Date.now() })) } catch { /* private mode */ } }
  } catch { /* offline, or no route in development */ }
  if (!cand.some((c) => covers(c.track, ms))) { try { add(kept, 'kept') } catch { /* damaged */ } }
  if (!cand.some((c) => covers(c.track, ms))) { try { add(await (await fetch('/data/iss-track.json', { signal })).json(), 'shipped') } catch { /* gone */ } }
  if (!cand.length) throw new Error('no station track')
  cand.sort((a, b) => a.track.hoursOutside(ms) - b.track.hoursOutside(ms))
  const best = cand[0]
  return { ...best, source: best.track.covers(ms) ? 'nasa' : 'estimate' }
}
