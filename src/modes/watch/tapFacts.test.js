import { describe, it, expect } from 'vitest'
import { hitBall, rayGap, apart, tapFacts } from './scenes/tapFacts.js'
describe('tap for facts', () => {
  it('finds a ball ahead, not one behind or beside', () => {
    expect(hitBall([-3, 0, 0], [1, 0, 0], 1)).toBeCloseTo(2); expect(hitBall([-3, 0, 0], [-1, 0, 0], 1)).toBe(null); expect(hitBall([-3, 0, 0], [0, 1, 0], 1)).toBe(null)
    expect(hitBall([0, 0, 3], [0, 0, -1], 1, 1.25)).toBeCloseTo(3 - 1 / 1.25) // flattened at the poles
  })
  it('measures how far a line of sight passes from a jet', () => { expect(rayGap([0, 0, 0], [1, 0, 0], [5, 0.1, 0], [0, 1, 0], 1)).toBeCloseTo(0.1); expect(apart([1, 0, 0], [0, 1, 0])).toBeCloseTo(90) })
  it('turns the middle of the picture into the way you look, and puts a card away on a second tap', () => {
    const v = (...a) => ({ value: { toArray: () => a } }), seen = [], scene = { ready: true, u: { uTan: { value: { x: 0.5, y: 1 } }, uR: v(1, 0, 0), uU: v(0, 0, 1), uF: v(0, 1, 0) }, stage: { renderer: { domElement: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 800 }) } } }, readout: () => ({ title: 'x' }) }
    tapFacts(scene, (d) => { seen.push(d); return { name: 'A', fact: 'b' } }); scene.stage.onTap({ clientX: 200, clientY: 400 })
    expect(seen[0]).toEqual([0, 1, 0]); expect(scene.readout()).toEqual({ title: 'x', card: { name: 'A', fact: 'b' } }); scene.stage.onTap({ clientX: 200, clientY: 400 }); expect(scene.readout().card).toBe(null)
  })
})
