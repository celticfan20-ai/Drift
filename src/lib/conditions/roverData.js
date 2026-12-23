// Browser side of the real Mars data: asks our /api/mars-latest route (never NASA directly: no CORS, megabyte files).
// Never blocks the UI, never throws; remembers the last good answer, and that a try failed, for 12 hours (the archive grows every few months) so it also works offline.
const TTL = 12 * 3600 * 1000
const inflight = new Map()

/**
 * Returns the best answer quickly: a fresh cached one, else the committed snapshot (public/data, instant, same origin),
 * and in the background asks the live /api/mars-latest (a cold call can take half a minute) and reports a newer sol via onUpdate.
 */
export async function loadRoverLatest(rover, { fetchImpl = globalThis.fetch, storage = globalThis.localStorage, now = Date.now, timeoutMs = 32000, onUpdate, snapshot = true } = {}) {
  if (!rover) return null
  const key = `drift.rover.v1.${rover}`
  let cached = null
  try { cached = JSON.parse(storage?.getItem(key) || 'null') } catch { cached = null }
  if (cached && now() - cached.at < TTL && cached.data?.ok) return cached.data
  if (inflight.has(rover)) return inflight.get(rover)
  const old = () => (cached?.data?.ok ? cached.data : null) // an old answer is still the latest measurement; staleness is judged by the caller
  const fetchApi = async () => {
    let tried = 0
    try { tried = Number(storage?.getItem(`${key}.tried`)) || 0 } catch { /* private mode */ }
    if (tried && now() - tried < TTL && now() >= tried) return old() // it failed a short while ago: do not ask again on every visit
    try {
      const r = await fetchImpl(`/api/mars-latest?rover=${rover}`, { signal: AbortSignal.timeout(timeoutMs) })
      if (!r.ok) throw new Error(String(r.status))
      const data = await r.json()
      if (data?.ok && !data.partial) { try { storage?.setItem(key, JSON.stringify({ at: now(), data })) } catch { /* private mode */ } return data }
    } catch { /* offline, dev server without /api, NASA down: fall through */ }
    try { storage?.setItem(`${key}.tried`, String(now())) } catch { /* private mode */ }
    return old()
  }
  const p = (async () => {
    let snap = null
    if (snapshot) {
      try {
        const r = await fetchImpl(`/data/mars-latest-${rover}.json`, { signal: AbortSignal.timeout(8000) })
        const j = r.ok ? await r.json() : null
        if (j?.ok) snap = j
      } catch { /* no snapshot: fine */ }
    }
    const live = fetchApi()
    if (snap) {
      live.then((d) => { if (d && d.sol > (snap.sol ?? 0)) onUpdate?.(d) })
      const best = cached?.data?.ok && cached.data.sol >= snap.sol ? cached.data : snap
      return best
    }
    return live
  })().finally(() => inflight.delete(rover))
  inflight.set(rover, p)
  return p
}
