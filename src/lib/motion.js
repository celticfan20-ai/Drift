// "Motion: Real / Lively". Lively (the default) speeds clouds, haze and dust up so you can see them move; Real runs them
// at about the speed they would really have, which is almost still. Remembered; someone who asked their device for less
// motion starts on Real.
import { useSyncExternalStore } from 'react'

const KEY = 'drift.motion'
/** How fast things drift compared with Lively. Estimated: winds differ by some 20 m/s between layers tens of km away. */
export const REAL_RATE = 0.06
const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false } }
const read = () => { try { return localStorage.getItem(KEY) } catch { return null } }
let mode = read()
const subs = new Set()

export const getMotion = () => (mode === 'real' || mode === 'lively' ? mode : calm() ? 'real' : 'lively')
export function setMotion(m) { mode = m; try { localStorage.setItem(KEY, m) } catch { /* not remembered */ } subs.forEach((f) => f()) }
export const useMotion = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, getMotion, getMotion)

let rate = null
/** The speed to run at now. It glides over a couple of seconds after a change, so nothing lurches. Call once a frame. */
export function motionRate(dt = 0) {
  const want = getMotion() === 'real' ? REAL_RATE : 1
  rate = rate === null ? want : rate + (want - rate) * (1 - Math.exp(-dt * 1.6))
  return rate
}
