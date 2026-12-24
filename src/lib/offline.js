// The app and the places you have opened keep working without a connection (scripts/sw.template.js).
import { BUILD } from './version.js'

const wanted = () => 'serviceWorker' in navigator && window.isSecureContext && !BUILD_DEV && (!navigator.webdriver || new URLSearchParams(location.search).has('sw'))
const BUILD_DEV = BUILD.sha === 'dev' || import.meta.env?.DEV

export function startOffline() {
  if (!wanted()) return
  const go = () => setTimeout(async () => { // after the first screen has settled
    try {
      const had = !!navigator.serviceWorker.controller
      await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      const reg = await navigator.serviceWorker.ready
      if (!had) reg.active?.postMessage({ keep: performance.getEntriesByType('resource').map((r) => r.name) })
    } catch { /* not allowed here: the app works online as before */ }
  }, 2500)
  if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true })
}
/** What is kept on this phone, or null: { ready, files, mb } */
export async function offlineState() {
  try {
    if (!navigator.serviceWorker?.controller) return { ready: false }
    const files = (await (await caches.open('drift-places-1')).keys()).length, e = await navigator.storage?.estimate?.()
    return { ready: true, files, mb: e?.usage ? Math.round(e.usage / 1e6) : null }
  } catch { return null }
}
