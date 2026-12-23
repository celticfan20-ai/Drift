// One shared WebGL context manager. iOS keeps only a few live contexts, so every mode gets its renderer
// here and the app guarantees at most ONE live context:
//  - createRenderer() force-releases any leftover renderer first, retries, and throws GLContextError when it still fails;
//  - release() (the scenes' dispose + forceContextLoss, which we hook) is tracked until the browser reports
//    `webglcontextlost`; whenReleased() resolves when that happened (or after a short timeout) so the app
//    can mount the next mode only after the previous GPU context is really gone;
//  - lost/restored events on the live canvas are surfaced via onGLEvent() so the app can rebuild the scene.
// This file knows nothing about Three.js, so the first screen does not have to load it; createRenderer is in index.js.

export class GLContextError extends Error {
  constructor(msg, cause) { super(msg); this.name = 'GLContextError'; this.cause = cause }
}

export const live = new Set()      // entries with a usable context
const pending = new Set()   // released, waiting for webglcontextlost
const listeners = new Set()
let creations = 0
export const countCreation = () => { creations++ }

export const emit = (type, detail) => listeners.forEach((f) => { try { f(type, detail) } catch { /* ignore */ } })
export const onGLEvent = (f) => { listeners.add(f); return () => listeners.delete(f) }
export const liveContexts = () => live.size
export const stats = () => ({ live: live.size, pending: pending.size, created: creations })
// geometry / texture counts of the live renderer (baseline comparison in the switch-storm test)
export const memory = () => { const en = [...live][0]; const m = en?.renderer.info.memory; return m ? { geometries: m.geometries, textures: m.textures } : null }

export function releaseEntry(en) {
  if (!live.delete(en)) return
  en.released = true
  pending.add(en)
  en.timer = setTimeout(() => finish(en), 250)
}
export function finish(en) {
  clearTimeout(en.timer)
  if (pending.delete(en)) { emit('released'); if (!pending.size) waiters.splice(0).forEach((r) => r()) }
}
const waiters = []

// Resolves once every released context is really lost (or after maxMs). Safe to call any time.
export function whenReleased(maxMs = 400) {
  if (!pending.size) return Promise.resolve()
  return new Promise((res) => {
    const t = setTimeout(res, maxMs)
    waiters.push(() => { clearTimeout(t); res() })
  })
}

// test hook: ?glfail=N makes the first N creations fail (proves the recovery path)
export function injectedFailure() {
  if (typeof window === 'undefined') return false
  const n = window.__glFail | 0
  if (n > 0) { window.__glFail = n - 1; return true }
  return false
}

if (typeof window !== 'undefined') window.__gl = { stats, memory }
