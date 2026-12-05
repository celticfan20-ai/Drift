import { describe, it, expect } from 'vitest'
import { nextQuickEvents, nextSlowEvents, conjunctions } from './events.js'
import { describeObject, formatSpan } from './objectinfo.js'

const T = new Date('2026-12-05T12:00:00Z')
describe('next events', () => {
  it('finds sunrise, sunset and an Earth event within a couple of sols, in order', () => {
    const ev = nextQuickEvents('jezero', T)
    const ids = ev.map((e) => e.id)
    expect(ids).toContain('sunrise'); expect(ids).toContain('sunset')
    for (let i = 1; i < ev.length; i++) expect(ev[i].at - ev[i - 1].at).toBeGreaterThanOrEqual(0)
    for (const e of ev) { expect(e.at - T).toBeGreaterThan(0); expect(e.at - T).toBeLessThan(3 * 88775244) }
  })
  it('conjunctions are future, sorted and close', () => {
    const c = conjunctions(T)
    for (const x of c) { expect(x.at - T).toBeGreaterThan(0); expect(x.sepDeg).toBeLessThanOrEqual(4) }
    for (let i = 1; i < c.length; i++) expect(c[i].at - c[i - 1].at).toBeGreaterThanOrEqual(0)
  })
  it('slow events return objects with a time', () => {
    for (const e of nextSlowEvents('jezero', T)) expect(e.at instanceof Date).toBe(true)
  })
})
describe('object cards', () => {
  it('a star with a known distance says when its light left', () => {
    const c = describeObject({ kind: 'star', name: 'Vega', data: { mag: 0.03, bv: 0 } }, T)
    expect(c.rows.find((r) => r[0] === 'Light left')[1]).toMatch(/25 years ago, around 2001/)
  })
  it('Venus light time matches distance / c', () => {
    const c = describeObject({ kind: 'planet', id: 'venus', name: 'Venus', data: { distanceKm: 2.4e8, magnitude: -4 } }, T)
    expect(c.rows[1][1]).toBe('13.3 minutes ago')
  })
  it('formats spans', () => { expect(formatSpan(30)).toBe('30 seconds'); expect(formatSpan(3600 * 5)).toBe('5.0 hours') })
})
