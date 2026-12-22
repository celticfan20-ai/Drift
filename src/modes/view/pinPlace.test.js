import { describe, it, expect } from 'vitest'
import { placeLabel } from './pinPlace.js'

const size = { w: 40, h: 14 }, title = { l: 120, r: 270, t: 10, b: 130 }
const at = (x, y) => placeLabel({ x, y }, size, { gap: 10, dot: 3, width: 393, blocks: [title] })
describe('sky label placement', () => {
  it('sits right of its dot in open sky', () => expect(at(200, 400)).toBe('right'))
  it('moves left when the title is on its right', () => expect(at(90, 60)).toBe('left'))
  it('moves left at the screen edge', () => expect(at(370, 400)).toBe('left'))
  it('stays right when the title is on its left', () => expect(at(290, 60)).toBe('right'))
  it('hides when the dot is behind the title, or neither side is free', () => {
    expect(at(200, 60)).toBe(null)
    expect(at(30, 60)).toBe('right')
    expect(placeLabel({ x: 30, y: 60 }, { w: 90, h: 14 }, { gap: 10, dot: 3, width: 393, blocks: [title] })).toBe(null)
  })
})
