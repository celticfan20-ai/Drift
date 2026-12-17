import { sunAtSite } from '../astro/index.js'
import { stationSky } from '../astro/station.js'
import { STATION_SITES } from '../../modes/station/sites.js'

// State for the in-app performance test. Everything lives in localStorage (guarded), so it
// survives the full page load each test starts with (a fresh page = a clean GPU and memory).
const K_CUR = 'drift.perf.current' // the report being built
const K_RUN = 'drift.perf.run' // the test that is running right now
const K_PAST = 'drift.perf.reports' // finished reports

const get = (k) => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } }
const set = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)) } catch { /* ignore */ } }

export { TESTS, testById } from './index.js'
import { TESTS } from './index.js'
export const totalMinutes = (scale = 1) => Math.round(TESTS.reduce((a, t) => a + t.sec * scale, 0) / 60)

export const loadCurrent = () => get(K_CUR)
export const saveCurrent = (c) => set(K_CUR, c)
export const loadRun = () => get(K_RUN)
export const saveRun = (r) => set(K_RUN, r)
export const loadPast = () => get(K_PAST) || []
export function archiveCurrent(text) {
  const cur = loadCurrent()
  if (!cur) return
  const past = loadPast().filter((p) => p.id !== cur.id) // one entry per report, updated as tests finish
  past.unshift({ id: cur.id, at: Date.now(), text })
  set(K_PAST, past.slice(0, 10))
}
export const deletePast = (id) => set(K_PAST, loadPast().filter((p) => p.id !== id))

/** A moment when the Sun is far below Jezero's horizon (Milky Way weather), ISO string for ?at= */
export function nightMoment(site = 'jezero') {
  const t0 = Date.now()
  for (let m = 0; m < 24 * 60; m += 5) {
    const ok = [0, 10, 20].every((d) => sunAtSite(site, new Date(t0 + (m + d) * 60000)).alt < -28)
    if (ok) return new Date(t0 + m * 60000).toISOString()
  }
  return null
}

/** A moment when the Sun is well below the Station site's horizon, ISO string for ?at= */
export function stationNightMoment() {
  const site = STATION_SITES['neb-ez']
  const t0 = Date.now()
  for (let m = 0; m < 24 * 60; m += 10) {
    if ([0, 10, 20].every((d) => stationSky(site, new Date(t0 + (m + d) * 60000)).sun.el < -25)) return new Date(t0 + m * 60000).toISOString()
  }
  return null
}

export function testUrl(test, { scale = 1 } = {}) {
  const q = new URLSearchParams(test.params || '')
  q.set('perftest', test.id)
  if (test.night) { const at = nightMoment(); if (at) q.set('at', at) }
  if (test.stationNight) { const at = stationNightMoment(); if (at) q.set('at', at) }
  return `${test.route}?${q.toString()}`
}

export function newReport(device) {
  return { id: Date.now(), startedAt: Date.now(), device, readings: [], results: {}, awaiting: null }
}

export function startRun(test, sec, reading) {
  const now = Date.now()
  saveRun({ testId: test.id, sec, startedAt: now, endsAt: now + sec * 1000, status: 'running', recStarted: false, pan: !!test.pan, before: reading })
}
