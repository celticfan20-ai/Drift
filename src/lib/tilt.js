// Tilt to look: the phone's own motion sensors as a window you turn. One shared listener for the whole app; every viewer reads its own TiltView.
//  relative  any scene: how far you have turned the phone since this view opened, added to where your finger left it. Works in any position, also lying on your side.
//  absolute  sky views: where the back of the phone really points, from the compass and your place on Earth.
import { useSyncExternalStore } from 'react'
import { onVisibility, stirred } from './perf/power.js'

const D = Math.PI / 180, KEY = 'drift.tilt'
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l) }, mul = (a, k) => a.map((x) => x * k), add = (a, b) => a.map((x, i) => x + b[i])
const wrap = (d) => ((d + 180) % 360 + 360) % 360 - 180, step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/** Where the phone points, from the three sensor angles (W3C order) and how the screen is turned: r right, u up the screen, f out of the back. World: x east, y north, z up. */
export function axesFrom(alpha, beta, gamma, screen = 0) {
  const a = alpha * D, b = beta * D, g = gamma * D, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g)
  const X = [ca * cg - sa * sb * sg, sa * cg + ca * sb * sg, -cb * sg], Y = [-sa * cb, ca * cb, sb], Z = [ca * sg + sa * sb * cg, sa * sg - ca * sb * cg, cb * cg]
  const s = screen * D, c = Math.cos(s), n = Math.sin(s)
  return { r: add(mul(X, c), mul(Y, n)), u: add(mul(X, -n), mul(Y, c)), f: mul(Z, -1) }
}
/** Heading that stays steady through flat, upright and overhead: the way the back faces, blended with the way the top points. */
const level = (A, V) => { const k = dot(A.f, V); return add(add(A.f, mul(V, -k)), mul(add(A.u, mul(V, -dot(A.u, V))), -k)) }
export const headingOf = (A) => { const h = level(A, [0, 0, 1]); return (Math.atan2(h[0], h[1]) / D + 360) % 360 }

// ---- the shared sensor
let on = false, axes = null, soft = null, softAt = 0, offset = null, offsetW = 0, real = false, seen = 0, pref = 'off'
try { pref = localStorage.getItem(KEY) || 'off' } catch { /* private mode */ }
const subs = new Set(); let snap = { on: false, pref, denied: false, compass: false, needle: false }
const emit = (p) => { snap = { ...snap, ...p }; subs.forEach((f) => f()) }
export const useTilt = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => snap, () => snap)
export const getTilt = () => snap
export const tiltSupported = () => typeof window !== 'undefined' && 'DeviceOrientationEvent' in window && matchMedia('(pointer: coarse)').matches

const screenTurn = () => globalThis.window?.screen?.orientation?.angle ?? globalThis.window?.orientation ?? 0
const event = (e) => {
  if (e.alpha == null || e.beta == null || (real && !e.absolute && e.webkitCompassHeading == null)) return
  seen = performance.now(); axes = axesFrom(e.alpha, e.beta, e.gamma || 0, screenTurn())
  // iPhone: the angles start from any direction, and the compass comes beside them. The difference is steady, so it is averaged and the needle's jitter never shows
  let north = null, w = 1
  if (!snap.needle && (e.absolute || e.webkitCompassHeading >= 0)) emit({ needle: true })
  if (e.webkitCompassHeading >= 0 && e.webkitCompassAccuracy >= 0) { const raw = axesFrom(e.alpha, e.beta, e.gamma || 0); if (raw.f[2] < 0.35) { north = wrap(e.webkitCompassHeading - headingOf(raw)); w = 1 / (1 + e.webkitCompassAccuracy / 15) } } else if (e.absolute) { real = true; north = 0 }
  if (north != null) { if (offset == null) { offset = north; offsetW = 1 } else { offsetW = Math.min(400, offsetW + w); offset = wrap(offset + wrap(north - offset) * Math.max(w / offsetW, 0.004)) } if (!snap.compass) emit({ compass: true }) }
}
function listen(yes) {
  for (const n of ['deviceorientation', 'deviceorientationabsolute']) window[yes ? 'addEventListener' : 'removeEventListener'](n, event)
}
/** Must be called from a tap: iPhones ask permission. Resolves true once the sensors speak. `remember`: the choice is kept for next time. */
export async function startTilt(remember = true) {
  if (on) return true
  const E = window.DeviceOrientationEvent
  if (!E) return false
  if (typeof E.requestPermission === 'function') {
    let ok = false; try { ok = (await E.requestPermission()) !== 'denied' } catch { ok = false }
    if (!ok) { emit({ denied: true }); return false }
  }
  on = true; axes = soft = null; seen = 0; listen(true)
  for (let i = 0; i < 15 && !seen; i++) await new Promise((r) => setTimeout(r, 100))
  if (!seen) { on = false; listen(false); emit({ denied: true }); return false }
  if (remember) { try { localStorage.setItem(KEY, 'on') } catch { /* not kept */ } pref = 'on' }
  emit({ on: true, denied: false, pref }); return true
}
export function stopTilt(remember = true) {
  if (on) { on = false; listen(false); axes = soft = null }
  if (remember) { try { localStorage.setItem(KEY, 'off') } catch { /* not kept */ } pref = 'off' }
  emit({ on: false, pref })
}
export const toggleTilt = () => (on ? (stopTilt(), Promise.resolve(false)) : startTilt())
// switched on last time: an iPhone wants a fresh tap in each session, so the first tap anywhere brings it back
if (typeof window !== 'undefined' && pref === 'on') { const go = () => { window.removeEventListener('pointerup', go); if (pref === 'on') startTilt(false) }; window.addEventListener('pointerup', go) }
if (typeof document !== 'undefined') onVisibility((hidden) => { if (!hidden) soft = null })

/** The phone's axes, smoothed: hand tremor is taken out, a real turn follows at once. */
function smooth(now) {
  if (!on || !axes) return null
  if (!soft) { soft = axes; softAt = now; return soft }
  const dt = Math.min(0.1, Math.max(0, (now - softAt) / 1000)); if (dt < 0.004) return soft
  softAt = now; const off = Math.acos(Math.min(1, dot(soft.f, axes.f))) / D + Math.acos(Math.min(1, dot(soft.u, axes.u))) / D
  if (off < 0.04) return soft // resting on a table: nothing moves, so nothing is redrawn
  if (off > 0.5) stirred()
  const k = 1 - Math.exp(-dt / (0.05 + 0.16 / (1 + off * 1.6))), f = norm(add(mul(soft.f, 1 - k), mul(axes.f, k))), u0 = add(mul(soft.u, 1 - k), mul(axes.u, k)), r = norm(cross(f, u0))
  return (soft = { f, r, u: cross(r, f) })
}

/** One viewer's window: read() gives { yaw, pitch, roll } in degrees since rebase(), or null while tilt is off. */
export class TiltView {
  constructor() { this.base = null }
  rebase() { this.base = null }
  read(now = performance.now()) {
    const A = smooth(now); if (!A) { this.base = null; return null }
    return this.from(A, now)
  }
  /** Pure, given axes. */
  from(A, now) {
    if (!this.base) {
      // "up" is the sky's when the phone is held more or less upright, and the phone's own when you lie on your side
      const lean = Math.abs(Math.atan2(-A.r[2], A.u[2]) / D), V = lean < 40 || Math.abs(A.f[2]) > 0.8 ? [0, 0, 1] : norm(add(A.u, mul(A.f, 0)))
      const e = norm(level(A, V)); this.base = { V, e, s: cross(e, V), alt: Math.asin(Math.min(1, Math.max(-1, dot(A.f, V)))) / D, roll: 0, yaw: 0, turns: 0, at: now }
    }
    const B = this.base, h = level(A, B.V), alt = Math.asin(Math.min(1, Math.max(-1, dot(A.f, B.V)))) / D, a = Math.atan2(dot(h, B.s), dot(h, B.e)) / D
    B.turns += wrap(a - B.yaw); B.yaw = a
    const flat = Math.hypot(dot(A.r, B.V), dot(A.u, B.V)), lean = Math.atan2(-dot(A.r, B.V), dot(A.u, B.V)) / D, dt = Math.min(0.1, Math.max(0, (now - B.at) / 1000)); B.at = now
    B.roll += (lean - B.roll) * (B.seen ? 1 - Math.exp(-dt / 7) : 1); B.seen = true // the horizon stays level through a quick lean, then settles to how you hold it
    return { yaw: B.turns, pitch: alt - B.alt, roll: wrap(lean - B.roll) * step(0.25, 0.6, flat) }
  }
}
/** Sky views: the phone's axes with x east, y true north, z up; null without a compass. `decl`: how far the needle is off (declination.js). `nudge`: your own correction. */
export function skyAxes(decl = 0, nudge = 0, now = performance.now()) {
  const A = smooth(now); if (!A || offset == null) return null
  const t = (offset + decl + nudge) * D, c = Math.cos(t), s = Math.sin(t), turn = (v) => [v[0] * c + v[1] * s, -v[0] * s + v[1] * c, v[2]] // clockwise from above, the way headings run
  return { r: turn(A.r), u: turn(A.u), f: turn(A.f) }
}
/** For the older viewers, which keep their own yaw and pitch in radians. Call once a frame. */
export function tiltInto(viewer) {
  const v = (viewer._tiltView ||= new TiltView()), t = v.read()
  viewer.tiltOn = !!t; viewer.tiltYaw = t ? t.yaw * D : 0; viewer.tiltPitch = t ? t.pitch * D : 0
  if (!t && viewer._tiltWas) { viewer.dragYaw += viewer._tiltWas[0]; viewer.dragPitch += viewer._tiltWas[1] } // switched off: the view stays where it is
  viewer._tiltWas = t ? [viewer.tiltYaw, viewer.tiltPitch] : null
}
/** Tests feed the sensor by hand. */
export const _feed = (e) => { on = true; event(e) }
export const _reset = () => { on = false; axes = soft = null; offset = null; offsetW = 0; real = false }
