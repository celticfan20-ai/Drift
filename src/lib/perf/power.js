import { useEffect, useSyncExternalStore } from 'react'
import { probe } from './probe.js'

// Power settings and the one frame loop every WebGL scene uses.
//  - mode '30'    : default. Scenes render at 30 fps (nearly everything changes slowly), and at 60 while you move the view (Boost below).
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

// ---------- drawing less when nobody is looking closely ----------
//  - a sheet over the scene: it shows through a dark veil, so a few frames a second are enough
//  - the sleep timer has run out: nothing needs drawing at all (rate 0)
//  - nobody has touched the phone for a minute: from 30 to 20 frames (on a 60 Hz screen nothing in between is steady)
export const COVERED_FPS = 8
const REST_FPS = 20, REST_MS = 60000, TUNE_MS = 800
/** Pure: how many frames a second a scene may draw. `covers`: rates asked for by whatever lies on top. */
export function quietFps(fps, { covers = [], sinceTouch = 0, sinceTune = Infinity, rest = true } = {}) {
  let f = fps
  // while a slider in the sheet is moving, the picture answers at full speed
  for (const c of covers) if (c === 0 || sinceTune > TUNE_MS) f = Math.min(f, c)
  return rest && fps === 30 && sinceTouch > REST_MS ? Math.min(f, REST_FPS) : f
}
const covers = new Map()
let touchedAt = 0, tunedAt = -1e9, movedAt = -1e9
/** Something lies over the scene: draw at most `fps` until the returned function is called. 0 = hold the last picture. */
export function coverScenes(fps = COVERED_FPS) { const k = {}; covers.set(k, fps); return () => covers.delete(k) }
export const useCover = (on, fps = COVERED_FPS) => useEffect(() => (on ? coverScenes(fps) : undefined), [on, fps])
/** The phone itself is being moved: that counts as touching it. */
export const stirred = () => { touchedAt = movedAt = performance.now() }
/** The rate scenes should run at right now. Quality steps must compare frame times with this, not with getFpsCap(). */
export function sceneFps() {
  if (probe.rec) return FPS[mode] // a performance test measures the plain rate
  const t = performance.now()
  return quietFps(FPS[mode], { covers: covers.values(), sinceTouch: t - touchedAt, sinceTune: t - tunedAt })
}
if (typeof window !== 'undefined') {
  const o = { passive: true, capture: true }, touched = () => { touchedAt = performance.now() }
  for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel']) window.addEventListener(e, touched, o)
  // a finger on the screen, or a mouse button held: just moving a mouse across is not moving the view
  const moved = (e) => { if (e.type !== 'pointermove' || e.buttons || e.pointerType === 'touch') movedAt = performance.now() }
  for (const e of ['pointerdown', 'pointermove', 'pointerup', 'wheel']) window.addEventListener(e, moved, o)
  window.addEventListener('input', () => { tunedAt = touchedAt = performance.now() }, o)
}

/** The view is being moved, or still gliding from it. */
export const moving = () => performance.now() - movedAt < 1200

/**
 * 60 frames a second while the view moves, in the standard 30 mode: a still scene looks the same at 30, a turning one does not.
 * A scene that cannot keep it up goes back to an even 30 (uneven frames look worse than fewer), and tries again later.
 */
export class Boost {
  constructor() { this.until = 0; this.wait = 20000; this.n = this.slow = 0; this.last = 0; this.was = false }
  rate(now, base, on) { this.on = on && base === 30 && now >= this.until; return this.on ? 60 : base }
  /** Call for each frame drawn. */
  drew(now) {
    const dt = now - this.last; this.last = now
    if (this.on && this.was && dt < 250) {
      this.n++; if (dt > 21) this.slow++
      if (this.n >= 24) { if (this.slow > 6) { this.until = now + this.wait; this.wait = Math.min(this.wait * 2, 300000) } this.n = this.slow = 0 }
    } else if (!this.on) this.n = this.slow = 0
    this.was = this.on
  }
}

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
 * A loop with neither gl nor fps places labels over a scene: it runs right after each picture the scene draws, so they move as one.
 */
let drewAt = -1e9
export function startLoop(render, opts = {}) {
  let raf = 0
  let last = -1e9
  let running = false
  let dead = false
  const boost = new Boost(), overlay = !opts.gl && !opts.fps
  const tick = (now) => {
    raf = requestAnimationFrame(tick)
    if (overlay && now - drewAt < 200) { if (drewAt > last) { last = now; render(now) } return }
    const cap = Math.min(boost.rate(now, sceneFps(), !!opts.gl && moving()), opts.fps?.() ?? 1e9)
    if (cap <= 0 || now - last < 1000 / cap - 3) return
    last = now
    if (opts.skip?.()) return // nothing on screen changed: no draw, no recorded frame
    if (opts.gl) { drewAt = now; boost.drew(now) }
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
