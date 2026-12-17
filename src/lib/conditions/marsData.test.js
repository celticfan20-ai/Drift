import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { summarizeMedaPressure, summarizeMedaAirTemp, summarizeRemsTab, lastDir, solToDate, mergeRoverReadings, isStale, roverSkyInput, lmstHours } from './marsData.js'
import { loadRoverLatest } from './roverData.js'
import { conditions } from './index.js'

const fx = (n) => readFileSync(new URL(`./fixtures/${n}`, import.meta.url), 'utf8')

describe('MEDA parsers (real sol 1900 subsample)', () => {
  it('pressure: real Jezero values (about 714-731 Pa)', () => {
    const s = summarizeMedaPressure(fx('meda_DER_PS_sol1900_subsample.csv'))
    expect(s.n).toBeGreaterThan(50)
    expect(s.minPa).toBeGreaterThan(700); expect(s.maxPa).toBeLessThan(740)
    expect(s.lmstFrom).toBeLessThan(1); expect(s.lmstTo).toBeGreaterThan(10)
  })
  it('air temperature: median of RSM sensors, cold night and warming morning', () => {
    const s = summarizeMedaAirTemp(fx('meda_CAL_ATS_sol1900_subsample.csv'))
    expect(s.minK).toBeGreaterThan(180); expect(s.minK).toBeLessThan(195); expect(s.maxK).toBeGreaterThan(205); expect(s.maxK).toBeLessThan(220)
  })
  it('skips blank and sentinel values and survives garbage', () => {
    const csv = 'SCLK,LMST,LTST,PRESSURE\n1,01900M01:00:00.0,x,\n2,01900M02:00:00.0,x,9999999999\n3,01900M03:00:00.0,x,700\n'
    const s = summarizeMedaPressure(csv); expect(s.n).toBe(1); expect(s.meanPa).toBe(700)
    expect(summarizeMedaPressure('nonsense')).toBeNull()
    expect(summarizeMedaAirTemp('SCLK,LMST\n1,2')).toBeNull()
  })
})

describe('REMS parser (real sol 4967 subsample)', () => {
  it('reads air temperature and pressure; wind is absent (-999)', () => {
    const s = summarizeRemsTab(fx('rems_RMD_sol4967_subsample.tab'))
    expect(s.pressure.n).toBeGreaterThan(50); expect(s.pressure.minPa).toBeGreaterThan(730); expect(s.pressure.maxPa).toBeLessThan(830)
    expect(s.airTemp.minK).toBeGreaterThan(195); expect(s.airTemp.maxK).toBeLessThan(275)
    expect(s.wind).toBeNull()
  })
  it('keeps real wind when present', () => {
    const row = '1,"04967M12:00:00.000","04967 11:00:00",6.5,0,90,"X",1,1,1,"X",220,"1",220,"1",221,"1",0,0,0,0,0,0,0,0,0,0,0,0,"1",1,1,1,1,1,"1","2H",790.5,9.8,"11"'
    const s = summarizeRemsTab(row); expect(s.wind.meanMs).toBe(6.5); expect(s.pressure.meanPa).toBe(790.5)
  })
})

describe('directory listings and dates', () => {
  it('finds the highest sol/block directory', () => {
    const html = '<a href="sol_0000_0089/">a</a><a href="sol_1860_1979/">b</a><a href="sol_1740_1859/">c</a>'
    expect(lastDir(html, /href="(sol_\d+_\d+)\/"/g)).toBe('sol_1860_1979')
    expect(lastDir('<a href="SOL04966/">x</a><a href="SOL04967/">y</a>', /href="(SOL\d+)\/"/g)).toBe('SOL04967')
    expect(lastDir('empty', /href="(x\d+)"/g)).toBeNull()
  })
  it('turns a sol into an approximate date', () => {
    expect(solToDate('perseverance', 1979).toISOString().slice(0, 7)).toBe('2026-09')
    expect(solToDate('curiosity', 4967).toISOString().slice(0, 7)).toBe('2026-07')
    expect(lmstHours('01900M10:46:08.776')).toBeCloseTo(10.77, 1)
  })
})

describe('merging into the Conditions card', () => {
  const site = { key: 'jezero', lat: 18.4446, lon: 77.4509 }
  const now = new Date('2026-12-17T12:00:00Z')
  const summary = { ok: true, rover: 'perseverance', sol: 1979, date: '2026-09-14T06:27:00Z', pressure: { minPa: 672, maxPa: 705, meanPa: 687, n: 9 }, airTemp: { minK: 194.7, maxK: 253, meanK: 218.6, n: 9, lmstFrom: 0, lmstTo: 24 }, wind: null }
  it('adds LATEST rows with a date, after the matching TYPICAL rows, and keeps the TYPICAL ones', () => {
    const base = conditions('mars', site, now)
    const m = mergeRoverReadings(base, summary, now.getTime())
    const ids = m.map((r) => r.id)
    expect(ids.indexOf('rover-temp')).toBe(ids.indexOf('temp') + 1)
    expect(ids).toContain('temp'); expect(ids).toContain('rover-pressure')
    const t = m.find((r) => r.id === 'rover-temp'); expect(t.tag).toBe('LATEST'); expect(t.date).toBe(summary.date)
    expect(m.find((r) => r.id === 'rover-wind').display).toBe('No recent data')
  })
  it('falls back silently to the TYPICAL card when data is stale, missing or failed', () => {
    const base = conditions('mars', site, now)
    const old = { ...summary, date: '2026-01-01T00:00:00Z' }
    expect(isStale(old, now.getTime())).toBe(true)
    expect(mergeRoverReadings(base, old, now.getTime())).toEqual(base)
    expect(mergeRoverReadings(base, null, now.getTime())).toEqual(base)
    expect(mergeRoverReadings(base, { ok: false }, now.getTime())).toEqual(base)
  })
  it('sky link only gets real wind, never invents it', () => {
    expect(roverSkyInput(summary, now.getTime())).toBeNull()
    expect(roverSkyInput({ ...summary, wind: { n: 5, meanMs: 7 } }, now.getTime()).windMs).toBe(7)
  })
})

describe('browser loader fails soft', () => {
  const store = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v } } }
  it('returns the data and caches it for 6 h', async () => {
    const s = store(); let calls = 0
    const f = async () => { calls++; return { ok: true, json: async () => ({ ok: true, sol: 1 }) } }
    expect((await loadRoverLatest('perseverance', { fetchImpl: f, storage: s, snapshot: false })).sol).toBe(1)
    await loadRoverLatest('perseverance', { fetchImpl: f, storage: s, snapshot: false }); expect(calls).toBe(1)
  })
  it('returns null on network failure, a 404 dev server, or {ok:false}', async () => {
    expect(await loadRoverLatest('curiosity', { fetchImpl: async () => { throw new Error('offline') }, storage: store(), snapshot: false })).toBeNull()
    expect(await loadRoverLatest('curiosity', { fetchImpl: async () => ({ ok: false }), storage: store(), snapshot: false })).toBeNull()
    expect(await loadRoverLatest('curiosity', { fetchImpl: async () => ({ ok: true, json: async () => ({ ok: false }) }), storage: store(), snapshot: false })).toBeNull()
  })
  it('answers instantly from the committed snapshot and reports a newer live sol later', async () => {
    const f = async (u) => (u.includes('/data/') ? { ok: true, json: async () => ({ ok: true, sol: 10 }) } : { ok: true, json: async () => ({ ok: true, sol: 12 }) })
    let upd = null
    const r = await loadRoverLatest('perseverance', { fetchImpl: f, storage: store(), onUpdate: (d) => { upd = d } })
    expect(r.sol).toBe(10)
    await new Promise((res) => setTimeout(res, 10)); expect(upd.sol).toBe(12)
  })
  it('serves an old cached answer when offline', async () => {
    const s = store(); let t = 0
    await loadRoverLatest('perseverance', { fetchImpl: async () => ({ ok: true, json: async () => ({ ok: true, sol: 7 }) }), storage: s, now: () => t, snapshot: false })
    t = 7 * 3600 * 1000
    expect((await loadRoverLatest('perseverance', { fetchImpl: async () => { throw new Error('x') }, storage: s, now: () => t, snapshot: false })).sol).toBe(7)
  })
})
