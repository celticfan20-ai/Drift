import { describe, expect, it } from 'vitest'
import { placeLabels } from './labels.js'

const pin = (x, y, w = 80, flip = false) => ({ x, y, w, flip })
describe('globe labels', () => {
  it('goes to the right on the left half and to the left near the right edge', () => {
    const p = [pin(100, 100), pin(400, 300)]
    placeLabels(p, 440)
    expect(p.map((x) => x.flip)).toEqual([false, true])
  })
  it('moves away from a neighbouring pin, and stays there', () => {
    const p = [pin(180, 200), pin(230, 204)]
    placeLabels(p, 440)
    expect(p.map((x) => x.flip)).toEqual([true, false])
    placeLabels(p, 440)
    expect(p.map((x) => x.flip)).toEqual([true, false])
  })
  it('does not swap back and forth around the middle', () => {
    const p = [pin(254, 200)]
    placeLabels(p, 440)
    p[0].x = 257
    placeLabels(p, 440)
    expect(p[0].flip).toBe(false)
  })
})
