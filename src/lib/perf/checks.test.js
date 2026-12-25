import { describe, expect, it } from 'vitest'
import { drawnStats, speedProblems, frameProblem, frameStats, rankProblems, textProblems, textReport, MAX_LINES } from './checks.js'

const msgs = (t, u) => textProblems(t, u).map((p) => p.msg.split(':')[0])
describe('text checks', () => {
  it('finds metric units only in US mode', () => {
    for (const t of ['13,219 km above', 'Air 12 °C', 'Wind 105 m/s', '40 km/h']) { expect(msgs(t, 'us')).toContain('Metric units showing in US mode'); expect(msgs(t, 'metric')).toEqual([]) }
    expect(msgs('610 Pa · 1.2 bar · 3.72 m/s² · −80 °F · 235 mph · 5 miles', 'us')).toEqual([])
  })
  it('finds negative wind but not negative temperatures or ranges', () => {
    expect(msgs('Wind −12 mph', 'us')).toContain('Negative wind speed')
    expect(msgs('−108 to −4 °F, wind 3 mph, 10-20 mph', 'us')).toEqual([])
  })
  it('finds broken values', () => { expect(msgs('Wind NaN mph', 'us')).toContain('Broken value on screen') })
})
describe('frame checks', () => {
  const img = (top, bottom) => { const a = new Uint8ClampedArray(4 * 4 * 4); for (let i = 0; i < 64; i++) a[i] = i < 32 ? top : bottom; return a }
  it('black, half-drawn, fine', () => {
    expect(frameProblem(img(0, 0), 4, 4)).toBe('black')
    expect(frameProblem(img(120, 0), 4, 4)).toBe('half')
    expect(frameProblem(img(0, 120), 4, 4)).toBe(null)
    expect(frameProblem(img(120, 40), 4, 4)).toBe(null)
  })
  it('fps and worst gap', () => { expect(frameStats([16, 16, 17, 900])).toEqual({ fps: 59, worstMs: 900 }) })
})
describe('report', () => {
  const p = (sev, scene, msg) => ({ sev, scene, msg })
  it('groups repeats and sorts worst first', () => {
    const r = rankProblems([p(1, 'A', 'Slow: 12 fps'), p(3, 'B', 'Black screen'), p(1, 'C', 'Slow: 14 fps')])
    expect(r.map((x) => x.sev)).toEqual([3, 1])
    expect(r[1].scenes).toEqual(['A', 'C'])
  })
  it('says PASS and stays short', () => {
    const base = { version: '1', commit: 'x', title: 'Quick test', phone: 'iPhone', at: 0, done: 1, total: 1, seconds: 1 }
    expect(textReport({ ...base, problems: [] })).toContain('PASS')
    const many = Array.from({ length: 200 }, (_, i) => p(1, `S${i}`, `Problem ${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))}`))
    expect(textReport({ ...base, problems: many }).split('\n').length).toBeLessThanOrEqual(MAX_LINES)
  })
})
describe('speed while looking around', () => {
  const at = (step, n) => Array.from({ length: n }, (_, i) => i * step)
  it('counts the pictures really drawn', () => {
    expect(drawnStats(at(1000 / 30, 90), 30)).toEqual({ fps: 30, late: 0, worstMs: 33 })
    expect(drawnStats(at(66, 40), 30)).toMatchObject({ fps: 15, late: 100 })
    expect(drawnStats([0, 33], 30)).toBe(null)
  })
  it('judges against the power setting, not a fixed number', () => {
    expect(speedProblems({ fps: 20, worstMs: 60, load: 900 }, 20)).toEqual([])
    expect(speedProblems({ fps: 20, worstMs: 400, load: 7000 }, 30)).toHaveLength(3)
  })
  it('lists every view in the copied text of a full run only', () => {
    const r = { version: '1', commit: 'x', title: 'T', phone: 'p', at: 0, done: 1, total: 1, seconds: 1, problems: [], scenes: [{ name: 'A', load: 900, fps: 30, worst: 40 }, { name: 'B', load: 900, fps: 12, worst: 90 }] }
    expect(textReport(r)).not.toContain('Speed')
    const t = textReport({ ...r, mode: 'all' }); expect(t.indexOf('B: ')).toBeLessThan(t.indexOf('A: '))
  })
})
