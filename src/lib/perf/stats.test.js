import { describe, it, expect } from 'vitest'
import { percentile, summarize, throttleDrop } from './stats.js'
import { buildReport, deltaText, throttleVerdict } from './report.js'

describe('perf stats', () => {
  it('percentile', () => {
    expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 50)).toBe(5)
    expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95)).toBe(10)
    expect(percentile([], 50)).toBeNull()
  })
  it('steady 30 fps', () => {
    const s = summarize(Array(300).fill(1000 / 30), { durationSec: 10 })
    expect(s.avgFps).toBeCloseTo(30, 5)
    expect(s.low1Fps).toBeCloseTo(30, 5)
    expect(s.longFrames).toBe(0)
  })
  it('1% low and long frames', () => {
    const dts = [...Array(98).fill(16.7), 60, 80]
    const s = summarize(dts, { durationSec: 2 })
    expect(s.longFrames).toBe(2)
    expect(s.low1Fps).toBeLessThan(20)
    expect(s.p95Ms).toBeCloseTo(16.7, 1)
  })
  it('gaps over 1 s are not frames', () => {
    const s = summarize([16, 16, 5000, 16], { durationSec: 10 })
    expect(s.frames).toBe(3)
    expect(s.gaps).toBe(1)
  })
  it('slice fps', () => {
    const s = summarize([16], { durationSec: 90, sliceSec: 30, slices: [900, 600, 300] })
    expect(s.sliceFps).toEqual([30, 20, 10])
  })
  it('drops a tiny trailing slice', () => {
    const s = summarize([16], { durationSec: 60.0004, sliceSec: 30, slices: [900, 900, 1] })
    expect(s.sliceFps).toEqual([30, 30])
  })
  it('throttle drop', () => {
    expect(throttleDrop([30, 30, 29, 28, 20, 18])).toBeGreaterThan(0.3)
    expect(throttleDrop([30, 30, 30, 30])).toBe(0)
    expect(throttleDrop([30, 20])).toBeNull()
  })
})

describe('report text', () => {
  const cur = {
    startedAt: Date.UTC(2026, 11, 5, 16, 0), device: { ua: 'UA', screen: '430x932', viewport: '430x932', dpr: 3, renderer: 'Apple GPU', webgl2: true, maxTexture: 16384, rafHz: 60, lowPowerGuess: 'probably off' },
    results: { a: { name: 'Drift idle', plannedSec: 300, durationSec: 300, frames: 9000, avgFps: 30, low1Fps: 25, p50Ms: 33.3, p95Ms: 34, longFrames: 2, gpuAvgMs: null, gpuSupported: false, sliceFps: [30, 30, 29, 28, 22, 20, 18, 17, 16, 15], tiers: [{ t: 0, why: 'start', tier: 1, pixelRatio: 1.5 }], render: { pixelRatio: 1.5, canvas: '645x1398', cloudBuf: '400x867', tier: 1, steps: 32, lightSteps: 4 }, before: { battery: 85, warmth: 2 }, after: { battery: 83, warmth: 4 } } },
  }
  it('has every number', () => {
    const t = buildReport(cur, { commit: 'abc1234', power: '30' })
    expect(t).toContain('abc1234')
    expect(t).toContain('a. Drift idle')
    expect(t).toContain('fps avg 30.0')
    expect(t).toContain('fps per 30s: 30, 30, 29')
    expect(t).toContain('battery 85%→83% (-2)')
    expect(t).toContain('THROTTLING SIGNS')
  })
  it('delta text without readings', () => {
    expect(deltaText({})).toMatch(/no battery/)
  })
  it('verdict', () => {
    expect(throttleVerdict(cur.results)[0]).toMatch(/fell/)
  })
})

import { low, sparkline, sparkText } from './stats.js'
describe('metric math', () => {
  const frames = [...Array(990).fill(16.67), ...Array(9).fill(40), 200] // 1000 frames
  it('percentiles, 1% and 0.1% lows, medians, hitches', () => {
    const s = summarize(frames, { durationSec: 17 })
    expect(s.p50Ms).toBeCloseTo(16.67, 1)
    expect(s.p95Ms).toBeCloseTo(16.67, 1)
    expect(s.p99Ms).toBeCloseTo(16.67, 1) // the 990th of 1000 is still a normal frame
    expect(s.medianFps).toBeCloseTo(60, 0)
    expect(s.low01Fps).toBeCloseTo(5, 1) // the single worst frame, 200 ms
    expect(s.low1Fps).toBeCloseTo(1000 / 56, 1) // the slowest 10 frames (1%): 9 x 40 ms and 200 ms
    expect(s.longFrames).toBe(1); expect(s.hitches).toBe(1)
  })
  it('low() is the fps of the slowest fraction, never empty', () => {
    expect(low([10, 20, 30, 40], 0.5)).toBeCloseTo(1000 / 35, 3)
    expect(low([10], 0.001)).toBe(100); expect(low([], 0.01)).toBe(0)
  })
  it('sparkline keeps the worst of each bin and renders text', () => {
    const sp = sparkline([10, 12, 50, 11, 10, 9], 3); expect(sp).toEqual([12, 50, 10])
    expect(sparkText([1, 5, 10])).toBe('▁▄█')
    expect(sparkline([])).toEqual([])
  })
})
