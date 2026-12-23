import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { happening, earthPhase, until } from './happening.js'
import { shadowsNow, eclipsedNow } from './moonshadows.js'
import { sunAtSite } from './site.js'
import { Track, unpackTrack, stationAt } from './iss.js'

const track = new Track(unpackTrack(JSON.parse(readFileSync('public/data/iss-track.json', 'utf8')))), H = 3600000
describe('Happening now', () => {
  it('every Jupiter row takes you to that very event', () => { let n = 0; for (let i = 0; i < 6; i++) for (const e of happening(new Date(Date.UTC(2026, 11, 23 + i)))) if (e.kind === 'Jupiter') { n++; expect(e.action).toBe('Take me there'); expect(e.path).toContain(`view=${e.id}&moon=${e.title.split(/[’ ]/)[0].toLowerCase()}&t=`) } expect(n).toBeGreaterThan(5) })
  const days = Array.from({ length: 8 }, (_, i) => new Date(Date.UTC(2026, 11, 23 + i * 5, i * 3)))
  it('only lists things that really happen when it says', () => {
    for (const d of days) for (const e of happening(d)) {
      const mid = e.end && new Date((e.start.getTime() + e.end.getTime()) / 2), id = e.title.split(/[’ ]/)[0].toLowerCase()
      if (e.id === 'shadow') { expect(shadowsNow(mid).some((s) => s.moon === id)).toBe(true); expect(shadowsNow(new Date(e.start - 120000)).some((s) => s.moon === id)).toBe(false) }
      if (e.id === 'eclipse') { expect(eclipsedNow(mid).some((s) => s.moon === id)).toBe(true); expect(eclipsedNow(new Date(e.end.getTime() + 120000)).some((s) => s.moon === id)).toBe(false) }
      if (e.id.startsWith('sunset')) { const a = sunAtSite(e.id.slice(7), e.start).alt; expect(Math.abs(a)).toBeLessThan(0.5); expect(sunAtSite(e.id.slice(7), new Date(e.start.getTime() + 20 * 60000)).alt).toBeLessThan(a); expect(e.start - d).toBeLessThan(25 * H) }
    }
  })
  it('leaves an event out when there is none in reach', () => { expect(days.some((d) => !happening(d, { hours: 2 }).some((e) => e.id === 'shadow'))).toBe(true); expect(happening(days[0]).some((e) => e.id === 'iss')).toBe(false) })
  it('puts what is under way first, then by time, and never lists the past', () => { for (const d of days) { const l = happening(d).filter((e) => !e.always); l.forEach((e, i) => { if (!e.active) { expect(e.start - d).toBeGreaterThanOrEqual(-60000); if (l[i + 1]) expect(l[i + 1].active).toBe(false) } }) } })
  it('finds the station’s next sunrise, with the Sun on the edge of Earth', () => { const d = new Date(track.begin + 5 * H), e = happening(d, { track }).find((x) => x.id === 'iss'), s = stationAt(track, e.start); expect(e.start - d).toBeLessThan(1.6 * H); expect(Math.abs(s.sunAlt + s.dip + 0.27)).toBeLessThan(0.1) })
  it('shows Earth’s phase opposite to the Moon’s: full Moon on 24 December 2026, new Moon on 7 January 2027', () => { expect(earthPhase(new Date('2026-12-24T01:28Z')).lit).toBeLessThan(0.01); const f = earthPhase(new Date('2027-01-07T20:24Z')); expect(f.lit).toBeGreaterThan(0.99); expect(f.name).toBe('Full Earth') })
  it('says how long', () => { expect(until(25 * 60000)).toBe('in 25 min'); expect(until(190 * 60000)).toBe('in 3 h 10 min'); expect(until(18.2 * H)).toBe('in 18 h'); expect(until(2 * H)).toBe('in 2 h'); expect(until(5000)).toBe('now') })
})
