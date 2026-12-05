import { useEffect, useSyncExternalStore } from 'react'

// Night ("red light") mode. pref: 'auto' | 'on' | 'off'. Auto = on after 9 pm local
// until 5 am. Toggling sets an explicit override; 'auto' clears it. Persisted.
const K_PREF = 'drift.night'
const K_STR = 'drift.night.strength'

const get = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const set = (k, v) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } }

let pref = ['on', 'off'].includes(get(K_PREF)) ? get(K_PREF) : 'auto'
let strength = Math.min(1, Math.max(0, Number(get(K_STR) ?? 0.4) || 0.4))
const subs = new Set()
let snap = { pref, strength, on: false }

const autoOn = () => { const h = new Date().getHours(); return h >= 21 || h < 5 }
function recompute() {
  const on = pref === 'auto' ? autoOn() : pref === 'on'
  if (snap.pref !== pref || snap.strength !== strength || snap.on !== on) snap = { pref, strength, on }
  if (typeof document !== 'undefined') {
    const r = document.documentElement
    r.dataset.night = on ? 'on' : 'off'
    r.style.setProperty('--night-strength', String(strength))
    const m = document.querySelector('meta[name="theme-color"]')
    if (m) m.setAttribute('content', on ? '#060507' : '#07080c')
  }
  subs.forEach((f) => f())
}
export function initTheme() {
  recompute()
  setInterval(recompute, 60000)
}
export const setNightPref = (p) => { pref = p; if (p === 'auto') { try { localStorage.removeItem(K_PREF) } catch {} } else set(K_PREF, p); recompute() }
export const toggleNight = () => setNightPref(snap.on ? 'off' : 'on')
export const setNightStrength = (s) => { strength = s; set(K_STR, String(s)); recompute() }

export function useNight() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => snap, () => snap)
}

export function NightVeil() {
  useEffect(() => { recompute() }, [])
  return <div className="night-veil" aria-hidden="true" />
}
