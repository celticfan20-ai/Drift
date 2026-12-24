import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { tonight, SHOWERS, daysToPeak, nightOf, stationPasses, phaseName, fists } from './tonight.js'
import { Track, unpackTrack } from './iss.js'

const HOME = { lat: 40.79, lon: -73.13 }
describe('tonight', () => {
  it('puts each shower on the date of the 2027 calendar', () => {
    const at = { Quadrantids: '2027-01-04T03:25Z', Lyrids: '2027-04-23T01:50Z', Ursids: '2027-12-23T04:00Z' }
    for (const [n, t] of Object.entries(at)) expect(Math.abs(daysToPeak(SHOWERS.find((s) => s.name === n), new Date(t)))).toBeLessThan(0.12)
  })
  it('finds the full Moon of December 23, 2026 high in the evening', () => {
    const r = tonight(new Date('2026-12-23T20:00Z'), HOME), m = r.list.find((x) => x.id === 'the-moon')
    expect(phaseName(new Date('2026-12-24T01:28Z'))).toBe('Full Moon'); expect(m.alt).toBeGreaterThan(55); expect(r.night.now).toBe(false)
  })
  it('gives every entry a time inside the night, above the horizon, and in order', () => {
    const r = tonight(new Date('2026-12-14T21:00Z'), HOME); expect(r.list.length).toBeGreaterThan(3); let last = 0
    for (const x of r.list) { expect(+x.when).toBeGreaterThanOrEqual(+r.night.start); expect(+x.when).toBeLessThan(+r.night.end); expect(x.alt).toBeGreaterThan(8); expect(+x.when).toBeGreaterThanOrEqual(last); last = +x.when }
    expect(r.list.some((x) => x.name === 'Geminids meteors')).toBe(true)
  })
  it('says so where it does not get dark', () => { expect(nightOf(new Date('2026-06-21T12:00Z'), { lat: 67.4, lon: 18.5 })).toBeNull(); expect(tonight(new Date('2026-06-21T12:00Z'), { lat: 67.4, lon: 18.5 }).list).toEqual([]) })
  it('finds station passes that last minutes, not hours', () => {
    const t = new Track(unpackTrack(JSON.parse(readFileSync('public/data/iss-track.json', 'utf8')))); let n = 0
    for (let d = 0; d < 6; d++) for (const p of stationPasses(t, new Date(t.begin + 3600e3 + d * 864e5), HOME)) { n++; expect(p.set.t - p.rise.t).toBeLessThan(8 * 6e4); expect(p.top.alt).toBeGreaterThanOrEqual(p.rise.alt); expect(p.top.km).toBeLessThan(1700) }
    expect(n).toBeGreaterThan(0)
  })
  it('counts fists', () => { expect(fists(31)).toBe('3 fists above the horizon'); expect(fists(85)).toBe('almost overhead') })
})
