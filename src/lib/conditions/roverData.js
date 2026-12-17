// Browser side of the real Mars data: asks our /api/mars-latest route (never NASA directly: no CORS, megabyte files).
// Never blocks the UI, never throws; remembers the last good answer for 6 hours so it also works offline.
const TTL = 6 * 3600 * 1000
const inflight = new Map()

export async function loadRoverLatest(rover, { fetchImpl = globalThis.fetch, storage = globalThis.localStorage, now = Date.now, timeoutMs = 20000 } = {}) {
  if (!rover) return null
  const key = `drift.rover.v1.${rover}`
  let cached = null
  try { cached = JSON.parse(storage?.getItem(key) || 'null') } catch { cached = null }
  if (cached && now() - cached.at < TTL && cached.data?.ok) return cached.data
  if (inflight.has(rover)) return inflight.get(rover)
  const p = (async () => {
    try {
      const r = await fetchImpl(`/api/mars-latest?rover=${rover}`, { signal: AbortSignal.timeout(timeoutMs) })
      if (!r.ok) throw new Error(String(r.status))
      const data = await r.json()
      if (data?.ok) { try { storage?.setItem(key, JSON.stringify({ at: now(), data })) } catch { /* private mode */ } return data }
    } catch { /* offline, dev server without /api, NASA down: fall through */ }
    return cached?.data?.ok ? cached.data : null // an old answer is still the latest measurement; staleness is judged by the caller
  })().finally(() => inflight.delete(rover))
  inflight.set(rover, p)
  return p
}
