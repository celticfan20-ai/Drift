import { describe, it, expect } from 'vitest'
import { dayPlan } from './dayplan.js'
import { solarAt } from '../conditions/solar.js'
import { siteFor, WEATHER_WORLDS } from '../conditions/sites.js'

describe('preview a day', () => {
  const d = new Date('2026-12-23T12:00:00Z')
  for (const w of WEATHER_WORLDS) it(`${w}: sunrise, day, sunset and night land where they say`, () => {
    const s = siteFor(w), p = dayPlan(w, s.lat, s.lon, d), el = (t) => solarAt(w, s.lat, s.lon, new Date(t)).el, m = p.marks
    expect(p.start).toBeLessThanOrEqual(d.getTime()); expect(p.start + p.dayMs).toBeGreaterThanOrEqual(d.getTime() - 1)
    expect(p.polar).toBe(null)
    expect(m.sunrise).toBeLessThan(m.day); expect(m.day).toBeLessThan(m.sunset)
    expect(el(m.day)).toBeGreaterThan(el(m.sunrise)); expect(el(m.night)).toBeLessThan(-10)
    for (const k of ['sunrise', 'sunset']) { expect(el(m[k]), k).toBeGreaterThan(-0.2); expect(el(m[k]), k).toBeLessThan(9) }
  })
  it('a polar winter has no sunrise', () => { const p = dayPlan('saturn', 85, 0, d); expect(p.polar).toBe('night'); expect(p.marks.sunrise).toBe(null); expect(p.marks.day).toBe(null) })
})
