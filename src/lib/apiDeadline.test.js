import { describe, it, expect, vi, afterEach } from 'vitest'
import mars from '../../api/mars-latest.js'
import iss from '../../api/iss.js'

// a NASA server that never answers must not hold a function open until the hosting limit
const hang = (u, { signal } = {}) => new Promise((_, no) => { signal?.addEventListener('abort', () => no(signal.reason)) })
const res = () => { const r = { h: {}, setHeader: (k, v) => { r.h[k] = v }, status: (c) => { r.code = c; return r }, json: (b) => { r.body = b; return r } }; return r }
const run = async (fn, req) => { const r = res(), t = Date.now(); await fn(req, r); r.ms = Date.now() - t; return r }
afterEach(() => vi.unstubAllGlobals())

describe('API routes when NASA stalls', () => {
  it('iss gives up before the app does (9 s) and says so in a cacheable answer', async () => {
    vi.stubGlobal('fetch', hang)
    const r = await run(iss, { query: {} })
    expect(r.body.ok).toBe(false); expect(r.ms).toBeLessThan(9000); expect(r.h['Cache-Control']).toContain('s-maxage')
  }, 15000)
  it('mars-latest gives up well under its 30 s limit', async () => {
    vi.stubGlobal('fetch', hang)
    const r = await run(mars, { query: { rover: 'perseverance' } })
    expect(r.body.ok).toBe(false); expect(r.ms).toBeLessThan(26000); expect(r.h['Cache-Control']).toContain('s-maxage')
  }, 32000)
  it('mars-latest answers with what it has when only one data set works', async () => {
    const csv = 'SCLK,LMST,LTST,PRESSURE\n' + Array.from({ length: 20 }, (_, i) => `${i},01900M${String(i).padStart(2, '0')}:00:00.0,x,700`).join('\n')
    vi.stubGlobal('fetch', async (u) => {
      if (u.includes('calibrated')) return { ok: false, status: 404 }
      const body = u.endsWith('.CSV') ? csv : /sol_\d+_\d+\/$/.test(u) ? '<a href="sol_1900/">' : '<a href="sol_1860_1979/">'
      return { ok: true, status: 200, text: async () => body }
    })
    const r = await run(mars, { query: {} })
    expect(r.body).toMatchObject({ ok: true, sol: 1900, partial: true, airTemp: null }); expect(r.body.pressure.meanPa).toBe(700)
    expect(r.h['Cache-Control']).toBe('public, s-maxage=3600')
  })
})
