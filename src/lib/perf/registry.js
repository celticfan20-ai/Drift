// The perf-lab test registry. A feature registers a test with one call (see docs/PERF_LAB.md):
//   registerPerfTest({ id, name, route, params, sec, what, ... })
// Each test is a real page load of `route` (a fresh page = clean GPU/memory), recorded by Runner.jsx.
// Optional hooks run inside that page: setup(ctx) after warm-up (e.g. open a sheet), run(ctx) once a second while measuring,
// teardown(ctx) before the page is left. budget: { fps, low1 } the traffic-light thresholds ({ fps: 0 } for stills).
export const TESTS = [] // live array: modules that imported it see registrations (legacy `TESTS` import in session.js)

const DEFAULT_BUDGET = { fps: 24, low1: 15 }

export function registerPerfTest(def) {
  if (!def?.id || !def.name || !def.route) throw new Error('perf test needs id, name and route')
  const t = { params: '', sec: 20, group: 'misc', what: '', quick: false, heavy: 0, ...def, budget: { ...DEFAULT_BUDGET, ...(def.budget || {}) } }
  const i = TESTS.findIndex((x) => x.id === t.id)
  if (i >= 0) TESTS[i] = t
  else TESTS.push(t)
  return t
}
export const testById = (id) => TESTS.find((t) => t.id === id)
export const unregisterPerfTest = (id) => { const i = TESTS.findIndex((t) => t.id === id); if (i >= 0) TESTS.splice(i, 1) }

/** Seconds a test measures for in each suite (after a 3 s warm-up the suite adds itself). */
export const SUITE_SEC = { smoke: 5, quick: 8, full: 20, everything: 20 }
export const WARMUP_SEC = 3
