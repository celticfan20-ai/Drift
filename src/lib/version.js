// Build stamp + update watcher. An installed iOS app keeps its JS in memory until it is killed, so the
// app asks /version.json (always no-store) whether a newer build exists and offers / forces a reload.
import { useSyncExternalStore } from 'react'

/* eslint-disable no-undef */
export const BUILD = {
  sha: typeof __COMMIT_FULL__ !== 'undefined' ? __COMMIT_FULL__ : 'dev',
  short: typeof __COMMIT__ !== 'undefined' ? __COMMIT__ : 'dev',
  built: typeof __BUILT__ !== 'undefined' ? __BUILT__ : '',
  version: typeof __VERSION__ !== 'undefined' ? __VERSION__ : '',
}
/* eslint-enable no-undef */

export function buildLabel(b = BUILD) {
  if (b.short === 'dev') return 'Build dev (local)'
  const d = b.built ? new Date(b.built) : null
  const when = d && !Number.isNaN(+d) ? d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: false }) : ''
  return `Build ${b.short}${when ? `, ${when}` : ''}${b.version ? ` (v${b.version})` : ''}`
}

let state = { ready: false, latest: null, checking: false, checkedAt: 0, lastResult: '' }
const subs = new Set()
const set = (p) => { state = { ...state, ...p }; subs.forEach((f) => f()) }
export const getUpdateState = () => state
export const subscribeUpdate = (f) => { subs.add(f); return () => subs.delete(f) }
export const useUpdate = () => useSyncExternalStore(subscribeUpdate, getUpdateState)

// reload-loop guard: at most 2 automatic reloads per minute (sessionStorage survives a reload)
export function reloadAllowed(now = Date.now(), store = typeof sessionStorage !== 'undefined' ? sessionStorage : null) {
  try {
    const arr = JSON.parse(store?.getItem('drift.reloads') || '[]').filter((t) => now - t < 60000)
    if (arr.length >= 2) return false
    arr.push(now)
    store?.setItem('drift.reloads', JSON.stringify(arr))
    return true
  } catch { return true }
}
export function reloadNow(force = false) {
  if (!force && !reloadAllowed()) return false
  try { location.reload() } catch { /* ignore */ }
  return true
}

export function isNewer(remote, local = BUILD) {
  return !!(remote && remote.sha && local.sha !== 'dev' && remote.sha !== local.sha)
}

let inflight = null
export async function checkForUpdate() {
  if (BUILD.sha === 'dev') { set({ lastResult: 'dev' }); return false }
  if (inflight) return inflight
  set({ checking: true })
  inflight = (async () => {
    try {
      const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } })
      if (!r.ok) throw new Error(String(r.status))
      const j = await r.json()
      const newer = isNewer(j)
      set({ ready: newer || state.ready, latest: j, checking: false, checkedAt: Date.now(), lastResult: newer ? 'new' : 'latest' })
      return newer
    } catch {
      set({ checking: false, lastResult: 'offline' })
      return false
    } finally { inflight = null }
  })()
  return inflight
}

let started = false
export function startUpdateWatcher() {
  if (started || typeof window === 'undefined') return
  started = true
  const vis = () => document.visibilityState === 'visible'
  const go = () => { if (vis() && Date.now() - state.checkedAt > 60000) checkForUpdate() } // unlocking the phone fires several of these at once
  go()
  document.addEventListener('visibilitychange', go)
  window.addEventListener('pageshow', go) // includes bfcache restores
  window.addEventListener('focus', go)
  setInterval(go, 5 * 60000)
}

// immersive = a full-screen scene where an automatic reload would interrupt something
export const isImmersive = (path) => /^\/(drift|drift-lab|station|globe|view|stand|perf)(\/|$)|^\/watch\/./.test(path)
