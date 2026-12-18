// Last 20 errors, kept in memory for the /perf screen and the ErrorBoundary.
import { useSyncExternalStore } from 'react'
let log = []
const subs = new Set()
let ver = 0
export function logError(source, err) {
  const e = err instanceof Error ? err : new Error(String(err?.message ?? err))
  log = [...log, { t: Date.now(), source, name: e.name, message: e.message, stack: (e.stack || '').split('\n').slice(0, 4).join('\n') }].slice(-20)
  ver++
  subs.forEach((f) => f())
  try { console.error(`[drift:${source}]`, e) } catch { /* ignore */ }
}
export const getErrors = () => log
export const clearErrors = () => { log = []; ver++; subs.forEach((f) => f()) }
export const useErrors = () => { useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => ver); return log }

let installed = false
export function installGlobalErrorLog() {
  if (installed || typeof window === 'undefined') return
  installed = true
  window.addEventListener('error', (e) => logError('window', e.error || e.message))
  window.addEventListener('unhandledrejection', (e) => logError('promise', e.reason))
}
