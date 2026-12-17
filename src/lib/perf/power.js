import { useSyncExternalStore } from 'react'
import { probe } from './probe.js'

// Power settings and the one frame loop every WebGL scene uses.
//  - mode '30'    : default. Scenes render at 30 fps (nearly everything changes slowly).
//  - mode '60'    : "Smooth 60", for when the phone is plugged in.
//  - mode 'low'   : 24 fps, pixel ratio capped at 1.15, scenes start on their lower cloud tiers (about 0.7x the GPU work of '30').
//  - mode 'saver' : battery saver. 20 fps, lower cloud resolution/steps, lower pixel ratio.
const KEY = 'drift.power'
const FPS = { saver: 20, low: 24, 30: 30, 60: 60 }
// Default is '30' (Medium). '60' is opt-in only: nothing in the app ever switches to it on its own.
let mode = '30'
try { const v = localStorage.getItem(KEY); if (v && FPS[v]) mode = v } catch { /* private mode */ }
// ?power=60|30|saver for tests and debugging (not stored)
try { const q = new URLSearchParams(location.search).get('power'); if (q && FPS[q]) mode = q } catch { /* ignore */ }
const subs = new Set()

export const getPowerMode = () => mode
export const isSaver = () => mode === 'saver'
export const isLow = () => mode === 'low'
export const getFpsCap = () => FPS[mode]
export function setPowerMode(m) {
  if (!FPS[m]) return
  mode = m
  try { localStorage.setItem(KEY, m) } catch { /* ignore */ }
  subs.forEach((f) => f())
}
export const usePowerMode = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, getPowerMode, getPowerMode)

/** Max device-pixel ratio for a 3D canvas: about 1.5-2x is plenty; the UI around it stays sharp. */
export const pixelCap = (base = 1.5) => Math.min(window.devicePixelRatio || 1, isSaver() ? Math.min(base, 1.1) : isLow() ? Math.min(base, 1.15) : base)

const hiddenSubs = new Set()
/** cb(hidden:boolean) on visibilitychange / pagehide / pageshow. Returns an unsubscribe. */
export function onVisibility(cb) {
  hiddenSubs.add(cb)
  return () => hiddenSubs.delete(cb)
}
if (typeof document !== 'undefined') {
  const fire = () => hiddenSubs.forEach((f) => f(document.hidden))
  document.addEventListener('visibilitychange', fire)
  addEventListener('pagehide', () => hiddenSubs.forEach((f) => f(true)))
  addEventListener('pageshow', fire)
}

/**
 * requestAnimationFrame with the power rules built in: capped to the power mode's rate (and to
 * opts.fps() if the scene wants slower, e.g. while the sleep timer winds down), fully stopped
 * while the page is hidden or the screen is locked, resumed cleanly. render(now) is called only
 * for frames that are actually drawn (opts.skip() can veto a frame when nothing changed). Returns stop().
 */
export function startLoop(render, opts = {}) {
  let raf = 0
  let last = -1e9
  let running = false
  let dead = false
  const tick = (now) => {
    raf = requestAnimationFrame(tick)
    const cap = Math.min(getFpsCap(), opts.fps?.() ?? 1e9)
    if (now - last < 1000 / cap - 3) return
    last = now
    if (opts.skip?.()) return // nothing on screen changed: no draw, no recorded frame
    if (opts.gl) probe.frameBegin(now, opts.gl) // only scene loops are recorded, not overlay loops
    render(now)
    if (opts.gl) probe.frameEnd()
  }
  const start = () => {
    if (running || dead) return
    running = true
    last = -1e9
    raf = requestAnimationFrame(tick)
  }
  const stop = () => { running = false; cancelAnimationFrame(raf) }
  const unsub = onVisibility((hidden) => {
    if (hidden) stop()
    else if (!dead) { opts.onResume?.(); start() }
  })
  if (!document.hidden) start()
  return () => { dead = true; stop(); unsub() }
}
