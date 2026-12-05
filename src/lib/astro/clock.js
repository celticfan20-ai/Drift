// One clock for the whole app. `?at=2026-12-03T23:00:00Z` starts it at that
// moment and lets it run forward in real time, so any moment can be tested.
// A viewer can also nudge it (time slider) with setOffset().
const t0 = typeof performance !== 'undefined' ? performance.now() : 0
let override = null
let offsetMs = 0

if (typeof window !== 'undefined') {
  const at = new URLSearchParams(window.location.search).get('at')
  if (at) {
    const d = new Date(at)
    if (!Number.isNaN(d.getTime())) override = d.getTime()
  }
}

export const isOverridden = () => override !== null
export const setOffset = (ms) => { offsetMs = ms }
export const getOffset = () => offsetMs

/** The moment being shown: real now (or ?at=), plus any slider offset. */
export function now() {
  const base = override === null ? Date.now() : override + (performance.now() - t0)
  return new Date(base + offsetMs)
}
