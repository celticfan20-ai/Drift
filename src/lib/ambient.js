// Ambient mode: only the picture, no controls, and the screen stays awake. For a phone on a stand.
import { useSyncExternalStore } from 'react'

let on = false; const subs = new Set(), emit = () => subs.forEach((f) => f())
export const useAmbient = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => on, () => false)

// ---- keep the screen awake, for as long as anyone asks. The phone drops the lock whenever the app is hidden, so it is taken again on return.
const holders = new Set(); let lock = null, asking = false
async function take() {
  if (lock || asking || !holders.size || document.hidden || !navigator.wakeLock) return
  asking = true
  try { const l = await navigator.wakeLock.request('screen'); if (holders.size) { lock = l; l.addEventListener('release', () => { if (lock === l) lock = null }) } else l.release() } catch { /* low battery: the phone decides */ } finally { asking = false }
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', take)
/** Returns the function that lets the screen sleep again. */
export function keepAwake() {
  const me = {}; holders.add(me); take()
  return () => { holders.delete(me); if (!holders.size && lock) { const l = lock; lock = null; l.release().catch(() => {}) } }
}
export const canKeepAwake = () => typeof navigator !== 'undefined' && !!navigator.wakeLock

let letGo = null
export function setAmbient(v) {
  if (v === on) return
  on = v; document.documentElement.classList.toggle('ambient', v)
  if (v) { letGo = keepAwake(); document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {}) } else { letGo?.(); letGo = null; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}) }
  emit()
}
