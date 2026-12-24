import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { STARS7, HOST_P, CENTRE, pleiadesAt, sunAltAt, mySky, nextRise, wellPlaced, magAt, placeOf, horizonAt, dirOf, eastNorth } from './pleiades.js'
import { MEMBERS } from './pleiades.data.js'
import { BOX } from '../../modes/watch/scenes/pleiadesShader.js'
import { happening } from './happening.js'

const NY = { lat: 40.79, lon: -73.13 }, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
describe('the cluster in space', () => {
  it('all seven are there, about 440 light years away and within a few parsecs of the middle', () => {
    for (const n of ['Alcyone', 'Atlas', 'Electra', 'Maia', 'Merope', 'Taygeta', 'Pleione']) { const s = STARS7[n]; expect(s, n).toBeTruthy(); expect(dist(s.p, placeOf(CENTRE)), n).toBeLessThan(8); expect(magAt(s.M, s.pc)).toBeCloseTo(s.mag, 6) }
    expect(CENTRE.pc * 3.2616).toBeGreaterThan(435); expect(CENTRE.pc * 3.2616).toBeLessThan(445)
  })
  it('from HD 23514 they shine like Venus', () => { const d = dist(HOST_P, STARS7.Alcyone.p); expect(d).toBeGreaterThan(3); expect(d).toBeLessThan(10); expect(magAt(STARS7.Alcyone.M, d)).toBeLessThan(-3) })
  it('the star file holds whole rows, members first', () => {
    const b = readFileSync('public/watch/pleiades/stars.bin'), f = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); expect(f.length % 5).toBe(0); expect(f.every(Number.isFinite)).toBe(true)
    for (let i = 0; i < MEMBERS; i++) expect(Math.hypot(f[i * 5], f[i * 5 + 1], f[i * 5 + 2])).toBeGreaterThan(119)
  })
})
describe('the photograph of the dust', () => {
  const onPhoto = (s) => { const [e, n] = eastNorth(CENTRE.ra, CENTRE.dec), c = dirOf(CENTRE.ra, CENTRE.dec), d = (a, b) => a.reduce((t, v, i) => t + v * b[i], 0); return [e, n].map((k) => d(s.p, k) / d(s.p, c) * 180 / Math.PI) }
  it('covers all seven bright stars', () => { for (const [n, s] of Object.entries(STARS7)) { const [x, y] = onPhoto(s); expect(x > BOX[0] && x < BOX[2] && y > BOX[1] && y < BOX[3], n).toBe(true) } })
  it('gives back faint stars inside its edges, none of them one of the bright ones', () => {
    const b = readFileSync('public/watch/pleiades/faint.bin'), f = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); expect(f.length % 4).toBe(0); expect(f.length / 4).toBeGreaterThan(1000); expect(f.every(Number.isFinite)).toBe(true)
    const big = Object.values(STARS7).map(onPhoto)
    for (let i = 0; i < f.length; i += 4) { expect(f[i] > BOX[0] - 0.001 && f[i] < BOX[2] + 0.001 && f[i + 1] > BOX[1] - 0.001 && f[i + 1] < BOX[3] + 0.001).toBe(true); expect(f[i + 2]).toBeGreaterThan(8); expect(Math.min(...big.map(([x, y]) => Math.hypot(x - f[i], y - f[i + 1])))).toBeGreaterThan(0.01) }
  })
})
describe('the cluster in your sky', () => {
  it('passes nearly overhead from New York around 9 pm at Christmas', () => { const a = pleiadesAt(new Date('2026-12-24T02:15:00Z'), NY); expect(a.alt).toBeGreaterThan(70); expect(a.alt).toBeLessThan(74); const h = horizonAt(new Date(), NY); expect(Math.hypot(...h.up)).toBeCloseTo(1, 6) })
  it('by day it shows the coming night; when they are down it says when they rise', () => {
    const noon = mySky(new Date('2026-12-23T17:00:00Z'), NY); expect(noon.live).toBe(false); expect(sunAltAt(noon.date, NY)).toBeLessThan(-11.9); expect(noon.up).toBe(true); expect(noon.visible).toBe(null)
    const aug = new Date('2026-08-10T02:00:00Z'), s = mySky(aug, NY); expect(s.live).toBe(true); expect(s.up).toBe(false); expect(Math.abs(pleiadesAt(s.rise, NY).alt)).toBeLessThan(1); expect(s.rise - aug).toBeGreaterThan(0); expect(+nextRise(aug, NY)).toBe(+s.rise)
  })
  it('in May the Sun hides them for weeks, and in Antarctica they never rise', () => {
    const m = mySky(new Date('2026-05-15T03:00:00Z'), NY); expect(m.visible - m.date).toBeGreaterThan(20 * 864e5)
    expect(mySky(new Date('2026-06-20T12:00:00Z'), { lat: -80, lon: 0 }).rise).toBe(null); expect(wellPlaced(new Date('2026-06-20T12:00:00Z'), { lat: -80, lon: 0 })).toBe(null)
  })
  it('Happening now lists them only while they are high in a dark sky', () => {
    const d = new Date('2026-12-23T17:00:00Z'), e = happening(d, { here: NY }).find((x) => x.id === 'pleiades'); expect(e.start > d).toBe(true); expect(e.end > e.start).toBe(true)
    const mid = new Date((+e.start + +e.end) / 2); expect(pleiadesAt(mid, NY).alt).toBeGreaterThan(35); expect(sunAltAt(mid, NY)).toBeLessThan(-12)
    expect(happening(new Date('2026-05-20T17:00:00Z'), { here: NY }).some((x) => x.id === 'pleiades')).toBe(false); expect(happening(d).some((x) => x.id === 'pleiades')).toBe(false)
  })
})
