import { describe, expect, it } from 'vitest'
import { AB_VARIANTS, buildSteps, byWorst, compactRun, diffRuns, heatRisk, heaviest, mmss, planSeconds, soakDrop, timeLeft, verdict } from './plan.js'

const T = [
  { id: 'a', route: '/drift', params: 'x', quick: true, heavy: 5 },
  { id: 'b', route: '/drift', params: 'x', pan: true, heavy: 5 },
  { id: 'c', route: '/view/jezero', params: '', heavy: 1, leak: true },
  { id: 'd', route: '/now', params: '', quick: true, heavy: 0 },
]
describe('buildSteps', () => {
  it('quick = flagged tests at 8 s', () => {
    const s = buildSteps('quick', T)
    expect(s.map((x) => x.testId)).toEqual(['a', 'd'])
    expect(s[0].sec).toBe(8)
  })
  it('smoke visits each distinct scene once at 5 s', () => {
    const s = buildSteps('smoke', T)
    expect(s.map((x) => x.testId)).toEqual(['a', 'c', 'd'])
    expect(s.every((x) => x.sec === 5)).toBe(true)
  })
  it('full has every test plus leak steps', () => {
    const s = buildSteps('full', T)
    expect(s.filter((x) => x.kind === 'perf')).toHaveLength(4)
    expect(s.filter((x) => x.kind === 'leak').map((x) => x.testId)).toEqual(['c'])
  })
  it('everything chains smoke, full, heat and 4 A/B variants on the heaviest scene', () => {
    const s = buildSteps('everything', T)
    expect(s.filter((x) => x.kind === 'heat').length).toBeGreaterThanOrEqual(1) // heaviest + Station idle + live Jupiter globe when present
    expect(s.filter((x) => x.kind === 'ab').map((x) => x.variant)).toEqual(AB_VARIANTS.map((v) => v.id))
    expect(s.find((x) => x.kind === 'heat').testId).toBe('a')
    expect(planSeconds(s) / 60).toBeGreaterThan(8)
  })
  it('ci shortens', () => {
    expect(planSeconds(buildSteps('smoke', T, { ci: true }))).toBeLessThan(planSeconds(buildSteps('smoke', T)))
  })
  it('heat length is configurable', () => {
    expect(buildSteps('heat', T, { heatMin: 5 })[0].sec).toBe(300)
    expect(buildSteps('heat', T, { heatTest: 'a' })).toHaveLength(1)
    expect(buildSteps('heat', T)[0].sec).toBe(600)
  })
})
describe('heaviest / time', () => {
  it('skips panning tests', () => expect(heaviest(T).id).toBe('a'))
  it('timeLeft shrinks as the plan advances', () => {
    const s = buildSteps('quick', T)
    expect(timeLeft(s, 1)).toBeLessThan(timeLeft(s, 0))
    expect(timeLeft(s, 0, 5)).toBe(timeLeft(s, 0) - 5)
    expect(timeLeft(s, 2)).toBe(0)
  })
  it('mmss', () => expect(mmss(125)).toBe('2:05'))
})
describe('verdict', () => {
  const ok = { frames: 600, avgFps: 30, low1Fps: 20, hitches: 0, lab: { errors: [], gl: { lost: 0, restored: 0, shaderErrors: [] }, net: [] }, visual: [{ name: 'Blank', pass: true }] }
  it('green', () => expect(verdict(ok).level).toBe('green'))
  it('amber below budget', () => expect(verdict({ ...ok, avgFps: 20 }).level).toBe('amber'))
  it('amber low 1%', () => expect(verdict({ ...ok, low1Fps: 9 }).level).toBe('amber'))
  it('red far below budget', () => expect(verdict({ ...ok, avgFps: 10 }).level).toBe('red'))
  it('red on JS error, amber on warn', () => {
    expect(verdict({ ...ok, lab: { ...ok.lab, errors: [{ kind: 'error', msg: 'boom' }] } }).level).toBe('red')
    expect(verdict({ ...ok, lab: { ...ok.lab, errors: [{ kind: 'console.warn', msg: 'hm' }] } }).level).toBe('amber')
  })
  it('red on visual fail', () => {
    const v = verdict({ ...ok, visual: [{ name: 'Blank canvas', pass: false, detail: 'all black' }] })
    expect(v.level).toBe('red'); expect(v.reasons[0]).toContain('all black')
  })
  it('budget fps 0 ignores fps', () => expect(verdict({ ...ok, avgFps: 2, low1Fps: 1 }, { fps: 0, low1: 0 }).level).toBe('green'))
  it('sorts failures first', () => expect([{ level: 'green' }, { level: 'red' }, { level: 'amber' }].sort(byWorst).map((x) => x.level)).toEqual(['red', 'amber', 'green']))
})
describe('runs diff', () => {
  const plan = (avg) => ({ id: 1, startedAt: 1, suite: 'quick', results: { a: { name: 'Jupiter float', avgFps: avg, low1Fps: 10, p95Ms: 40, verdict: { level: 'green' } }, 'a:heat': {} } })
  const meta = { commit: 'abc', built: '', deviceShort: 'x' }
  it('compacts, ignoring extras', () => expect(Object.keys(compactRun(plan(31), meta).tests)).toEqual(['a']))
  it('reports worse and better beyond 10%', () => {
    const d = diffRuns(compactRun(plan(31), meta), compactRun(plan(24), meta))
    expect(d[0].text).toBe('Jupiter float: 31 -> 24 fps, worse')
    expect(diffRuns(compactRun(plan(24), meta), compactRun(plan(31), meta))[0].better).toBe(true)
    expect(diffRuns(compactRun(plan(30), meta), compactRun(plan(31), meta))).toEqual([])
    expect(diffRuns(null, compactRun(plan(1), meta))).toEqual([])
  })
})
describe('soak', () => {
  it('first vs last minute', () => {
    const f = [...Array(12).fill(30), ...Array(12).fill(24), ...Array(12).fill(18)]
    const d = soakDrop(f, 5)
    expect(d.first).toBe(30); expect(d.last).toBe(18); expect(d.dropPct).toBe(40)
  })
  it('null when too short', () => expect(soakDrop([30, 30], 5)).toBe(null))
  it('heat risk scales to the hottest', () => expect(heatRisk([{ drawsPerSec: 60, pixels: 100 }, { drawsPerSec: 30, pixels: 100 }, { drawsPerSec: 20, pixels: 50 }])).toEqual([100, 50, 17]))
})
describe('verdict classes', () => {
  const base = { frames: 100, avgFps: 30, low1Fps: 20, hitches: 0, lab: { errors: [] }, visual: [] }
  it('tap-target / legibility failures are amber, blank is red', () => {
    expect(verdict({ ...base, visual: [{ name: 'Layout (overflow, 44 px taps, notch/home bar)', pass: false, detail: 'x' }] }).level).toBe('amber')
    expect(verdict({ ...base, visual: [{ name: 'Text legibility (WCAG AA)', pass: false, detail: 'x' }] }).level).toBe('amber')
    expect(verdict({ ...base, visual: [{ name: 'Leak check (leave and re-enter twice)', pass: false, detail: 'x' }] }).level).toBe('red')
  })
  it('ci ignores software-renderer fps', () => expect(verdict({ ...base, avgFps: 2 }, { fps: 24, low1: 15 }, { ci: true }).level).toBe('green'))
  it('leak suite is only leak steps', () => expect(buildSteps('leak', T).map((x) => x.kind)).toEqual(['leak']))
})
