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

export const TESTS = [
  { id: 'a', name: 'Drift idle', sec: 300, route: '/drift', params: 'autostart&station=1', what: 'Floating at the ammonia station. Don’t touch the screen.' },
  { id: 'b', name: 'Drift looking around', sec: 300, route: '/drift', params: 'autostart&station=1', pan: true, what: 'Same scene with a slow automatic look-around (a simulated drag).' },
  { id: 'c', name: 'Drift deep, lightning', sec: 300, route: '/drift', params: 'autostart&station=3', what: 'Down in the water clouds, where the lightning is.' },
  { id: 'd', name: 'Jupiter still view', sec: 180, route: '/view/jupiter', params: '', what: 'The rendered panorama with flashes and the live overlay.' },
  { id: 'e', name: 'Mars sky at night', sec: 180, route: '/view/jezero', params: '', night: true, what: 'Jezero at night with the Milky Way, stars and moons.' },
  { id: 'g', name: 'Globe Jupiter live', sec: 180, route: '/globe/jupiter', params: 'live=1&speed=60', what: 'The live Jupiter globe: planet turning, moons, lightning and auroras at 60× so everything moves.' },
  { id: 'h', name: 'Globe Jupiter close', sec: 180, route: '/globe/jupiter', params: 'lat=-21&lon=-47.5&L=0.03&sunlon=28', pan: true, what: 'Skimming the cloud tops about 2,000 km up, with a slow simulated drag and tilt (the volume cloud layer is on).' },
  { id: 'j', name: 'Station idle', sec: 180, route: '/station/jupiter', params: 'station=1', what: 'The fixed viewpoint in Jupiter’s clouds, in daylight, left alone. Don’t touch the screen.' },
  { id: 'k', name: 'Station night with lightning', sec: 180, route: '/station/jupiter', params: 'station=1', stationNight: true, what: 'The same place at night, with storm flashes and moonlight.' },
  { id: 'f', name: 'Home screen idle', sec: 120, route: '/', params: '', what: 'Just the Home screen, left alone.' },
]
export const testById = (id) => TESTS.find((t) => t.id === id)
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
