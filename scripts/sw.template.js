/* Drift offline. Built by vite.config.js, which fills in the version and the file list.
   - The page itself always comes from the network first, so an update arrives the moment there is a connection.
   - The app's own code (hashed names) is kept whole, one version at a time.
   - Pictures and data are kept as you open places. After a day they are quietly checked for a newer copy.
   - /api and version.json are never kept. */
const V = '__SHA__', APP = `drift-app-${V}`, PLACES = 'drift-places-1', DAY = 864e5
const FILES = __FILES__

self.addEventListener('install', (e) => {
  e.waitUntil((async () => { const c = await caches.open(APP); await c.addAll(FILES.map((u) => new Request(u, { cache: u.startsWith('/assets/') ? 'default' : 'reload' }))); await self.skipWaiting() })())
})
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('drift-app-') && k !== APP) await caches.delete(k); await self.clients.claim() })())
})

const picture = (p) => /\.(webp|png|jpg|svg|bin|json|webmanifest|woff2?|glb|ktx2)$/.test(p) && p !== '/version.json'
async function keep(cache, req, res) {
  if (!res || res.status !== 200 || res.type !== 'basic' || /text\/html/.test(res.headers.get('content-type') || '')) return
  const h = new Headers(res.headers); h.set('x-kept', String(Date.now())); h.delete('content-encoding'); h.delete('content-length')
  try { await cache.put(req, new Response(await res.blob(), { status: 200, headers: h })) } catch { /* the phone is full: it still works online */ }
}
async function place(e) {
  const c = await caches.open(PLACES), key = new URL(e.request.url).pathname, hit = await c.match(key)
  if (hit) {
    if (Date.now() - Number(hit.headers.get('x-kept') || 0) > DAY) e.waitUntil(fetch(key, { cache: 'no-cache' }).then((r) => keep(c, key, r)).catch(() => {}))
    return hit
  }
  const res = await fetch(e.request); e.waitUntil(keep(c, key, res.clone())); return res
}
async function page(req) {
  const c = await caches.open(APP), old = () => c.match('/index.html')
  const net = fetch(req); net.catch(() => {})
  const slow = new Promise((r) => setTimeout(r, 6000)).then(old)
  try { return (await Promise.race([net, slow])) || (await net) } catch { return (await old()) || Response.error() }
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname === '/version.json' || u.pathname === '/sw.js') return
  if (e.request.mode === 'navigate') return e.respondWith(page(e.request))
  if (u.pathname.startsWith('/assets/')) return e.respondWith(caches.open(APP).then((c) => c.match(u.pathname)).then((r) => r || fetch(e.request)))
  if (picture(u.pathname) && !e.request.headers.has('range')) e.respondWith(place(e))
})
// the first visit loads its pictures before this worker is in charge: the page hands over what it already has
self.addEventListener('message', (e) => {
  if (!Array.isArray(e.data?.keep)) return
  e.waitUntil((async () => { const c = await caches.open(PLACES); for (const u of e.data.keep.slice(0, 200)) { const p = new URL(u, location.origin); if (p.origin !== location.origin || !picture(p.pathname) || p.pathname.startsWith('/assets/') || p.pathname.startsWith('/api/') || (await c.match(p.pathname))) continue; try { await keep(c, p.pathname, await fetch(p.pathname)) } catch { /* next time */ } } })())
})
