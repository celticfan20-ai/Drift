import { describe, it, expect } from 'vitest'
import { quietFps, coverScenes, sceneFps, COVERED_FPS } from './power.js'

describe('drawing less when nobody looks closely', () => {
  it('drops under a sheet, but not while a slider in it moves', () => {
    expect(quietFps(30, { covers: [8] })).toBe(8)
    expect(quietFps(30, { covers: [8], sinceTune: 200 })).toBe(30)
    expect(quietFps(30, { covers: [8, 0], sinceTune: 200 })).toBe(0) // asleep wins
  })
  it('rests after a minute without a touch, never in the 60 fps mode', () => {
    expect(quietFps(30, { sinceTouch: 59000 })).toBe(30)
    expect(quietFps(30, { sinceTouch: 61000 })).toBe(20)
    expect(quietFps(60, { sinceTouch: 61000 })).toBe(60)
  })
  it('covers stack and lift', () => {
    const a = coverScenes(), b = coverScenes(0)
    expect(sceneFps()).toBe(0); b(); expect(sceneFps()).toBe(COVERED_FPS); a(); expect(sceneFps()).toBeGreaterThanOrEqual(20)
  })
})
