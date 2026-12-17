import { describe, expect, it } from 'vitest'
import { abTable, buildLabJson, buildLabReport, counts, rows } from './labReport.js'

const res = (name, level, extra = {}) => ({ name, kind: 'perf', avgFps: 30, low1Fps: 20, p95Ms: 40, verdict: { level, reasons: level === 'green' ? [] : [`${name} reason`] }, visual: [], lab: { errors: [] }, ...extra })
const plan = {
  suite: 'quick', startedAt: 1700000000000, finishedAt: 1700000100000, idx: 3, steps: [1, 2, 3, 4], stopped: true, device: { ua: 'UA', dpr: 3, viewport: '393x852', ios: true },
  results: {
    ok: res('Fine scene', 'green'),
    bad: res('Broken scene', 'red', { visual: [{ name: 'Blank canvas', pass: false, detail: 'all black' }], lab: { errors: [{ kind: 'error', msg: 'boom', count: 2 }] } }),
    mid: res('Slow scene', 'amber'),
    'a:ab:high': res('Drift [high]', 'green', { kind: 'ab', avgFps: 55, drawsPerSec: 60, pixels: 1000 }),
    'a:ab:saver': res('Drift [saver]', 'green', { kind: 'ab', avgFps: 20, drawsPerSec: 20, pixels: 500 }),
  },
}
describe('lab report', () => {
  it('sorts failures first and counts', () => {
    expect(rows(plan)[0].name).toBe('Broken scene')
    expect(counts(rows(plan))).toEqual({ red: 1, amber: 1, green: 3 })
  })
  const text = buildLabReport(plan, { commit: 'abc1234' })
  it('puts failures before the full table, shows reasons, errors, partial flag', () => {
    expect(text.indexOf('FAILURES')).toBeLessThan(text.indexOf('ALL CHECKS'))
    expect(text).toContain('STOPPED EARLY')
    expect(text).toContain('Broken scene reason')
    expect(text).toContain('error x2: boom')
    expect(text).toContain('build abc1234')
  })
  it('A/B table scales heat risk', () => {
    const t = abTable(plan)
    expect(t[0].risk).toBe(100)
    expect(t[1].risk).toBe(17)
    expect(text).toContain('TIER A/B')
  })
  it('says what it cannot measure and handles missing battery', () => {
    expect(text).toContain('not available')
    expect(text).toContain('not measured on iPhone')
  })
  it('json parses', () => expect(JSON.parse(buildLabJson(plan, { commit: 'x' })).results.ok.name).toBe('Fine scene'))
})
