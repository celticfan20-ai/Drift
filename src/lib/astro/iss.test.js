import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { parseOem, packTrack, unpackTrack, Track, propagate, stationAt, nextStationSun, geodetic, earthFixedMatrix, apply } from './iss.js'
import { placeAt } from './places.js'

const packed = JSON.parse(readFileSync('public/data/iss-track.json', 'utf8')), full = unpackTrack(packed), T = new Track(full)
const near = (a, b, km) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < km

describe('station track', () => {
  it('reads the NASA file and refuses anything else', () => {
    const row = (t, x) => `${t} ${x} -2832.948711203170 5160.696125018990 3.35779385138080 -6.72872494428021 -1.50064877739446`
    const head = 'CREATION_DATE  = 2026-12-18T16:54:39.482\nOBJECT_NAME          = ISS\nREF_FRAME            = EME2000\n'
    const body = Array.from({ length: 12 }, (_, i) => row(`2026-12-18T12:${String(i * 4).padStart(2, '0')}:00.000`, '-3372.1')).join('\n')
    const o = parseOem(head + body)
    expect(o.rows.length).toBe(12); expect(o.rows[0][0]).toBe(Date.parse('2026-12-18T12:00:00Z')); expect(o.created).toContain('2026-12-18')
    expect(() => parseOem('<html>nope</html>')).toThrow()
  })
  it('packs without losing more than a metre', () => { const u = unpackTrack(packTrack(full)); expect(near(u.rows[5].slice(1), full.rows[5].slice(1), 0.002)).toBe(true) })
  it('interpolates to within 200 m of the integrated orbit', () => {
    const a = full.rows[100]
    for (const s of [60, 120, 200]) expect(near(T.at(a[0] + s * 1000).p, propagate(a.slice(1), s), 0.2)).toBe(true)
  })
  it('published points agree with the physics one orbit later', () => { const a = full.rows[100], b = full.rows[123]; expect(near(propagate(a.slice(1), (b[0] - a[0]) / 1000), b.slice(1), 6)).toBe(true) })
  it('carries on smoothly after the end', () => {
    const e = T.end; expect(near(T.at(e).p, T.at(e + 1000).p, 9)).toBe(true)
    let last = T.at(e + 1000).p; for (let s = 2; s < 600; s += 1) { const p = T.at(e + s * 1000).p; const d = Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]); expect(d).toBeGreaterThan(7.4); expect(d).toBeLessThan(7.9); last = p }
    expect(T.hoursOutside(e + 72e5)).toBeCloseTo(2)
  })
  it('stays between 51.7 degrees north and south, 400 to 440 km up', () => {
    let top = 0
    for (let m = 0; m < 200; m += 2) { const s = stationAt(T, new Date(T.begin + m * 6e4)); expect(Math.abs(s.lat)).toBeLessThan(52); expect(s.alt).toBeGreaterThan(400); expect(s.alt).toBeLessThan(445); top = Math.max(top, Math.abs(s.lat)) }
    expect(top).toBeGreaterThan(51)
  })
  it('matches NASA: the ascending node longitude in the file', () => {
    // COMMENT ISS first asc. node: EPOCH = 2026-12-18T13:05:57.696, LAN(DEG) = -176.01277 (measured in the file's own frame and Greenwich)
    const s = stationAt(T, new Date('2026-12-18T13:05:57.696Z')); expect(Math.abs(s.lat)).toBeLessThan(0.2); expect(Math.abs(((s.lon + 176.01 + 540) % 360) - 180)).toBeLessThan(0.5)
  })
  it('finds sunrise and sunset, about 16 a day', () => {
    const r = nextStationSun(T, new Date(T.begin + 36e5)), r2 = nextStationSun(T, new Date(r.getTime() + 6e4))
    expect((r2 - r) / 6e4).toBeGreaterThan(90); expect((r2 - r) / 6e4).toBeLessThan(96)
    const s = stationAt(T, r); expect(Math.abs(s.sunAlt + s.dip + 0.27)).toBeLessThan(0.1)
  })
  it('geodetic and the rotation are right at the pole and equator', () => {
    expect(geodetic([6378.137, 0, 0]).alt).toBeCloseTo(0, 3); expect(geodetic([0, 0, 6356.752]).lat).toBeCloseTo(90, 3); expect(geodetic([0, 0, 6356.752]).alt).toBeCloseTo(0, 1)
    const M = earthFixedMatrix(new Date('2026-12-21T12:00:00Z')); expect(Math.hypot(...apply(M, [1, 2, 3]))).toBeCloseTo(Math.sqrt(14), 6)
  })
})
describe('place names', () => {
  const g = JSON.parse(readFileSync('public/data/places.json', 'utf8'))
  it('names seas, countries and regions', () => {
    expect(placeAt(g, -40, -130).name).toBe('the South Pacific'); expect(placeAt(g, -5, -62)).toEqual({ name: 'Brazil', region: 'the Amazon Basin' })
    expect(placeAt(g, 41, 51).name).toBe('the Caspian Sea'); expect(placeAt(g, 0, 180)).toBeTruthy(); expect(placeAt(g, 0, -180)).toBeTruthy(); expect(placeAt(null, 0, 0)).toBe(null)
  })
  it('covers everywhere the station can be, bar a few coastal cells', () => { let miss = 0, n = 0; for (let la = -52; la <= 52; la += 1) for (let lo = -180; lo < 180; lo += 1) { n++; if (!placeAt(g, la, lo)) miss++ } expect(miss / n).toBeLessThan(0.02) })
})
