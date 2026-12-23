import { describe, it, expect } from 'vitest'
import * as A from 'astronomy-engine'
import { bodyMatrix, toBody, fromBody, sunFrom } from '../../lib/astro/bodyframe.js'
import { shadowsNow, eclipsedNow, nextShadow, nextMoonEvent, eventPath, LEAD } from '../../lib/astro/moonshadows.js'
import { sky, nextBacklit, SATURN_AT, SATURN_R } from '../../lib/astro/enceladus.js'
import { jets } from './scenes/enceladus.js'
import { along, pickStrike } from './scenes/jupiter.js'
import { WATCH } from './list.js'

const at = (s) => new Date(s), deg = Math.PI / 180
describe('Jupiter up close', () => {
  it('turns once in 9 h 55 min 30 s and keeps directions', () => {
    const t = at('2026-12-23T00:00:00Z'), a = bodyMatrix('Jupiter', t), b = bodyMatrix('Jupiter', new Date(t.getTime() + 35729.71 * 1000))
    for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) expect(a[i][k]).toBeCloseTo(b[i][k], 3)
    const v = [0.6, 0, 0.8]; fromBody(a, toBody(a, v)).forEach((x, i) => expect(x).toBeCloseTo(v[i], 9))
  })
  it('keeps the Sun near its equator (it leans only 3 degrees)', () => { const t = at('2026-12-23T00:00:00Z'); expect(Math.abs(toBody(bodyMatrix('Jupiter', t), sunFrom('Jupiter', t).dir)[2])).toBeLessThan(0.056) })
  it('finds a real shadow: there inside the times it gives, gone outside them', () => {
    const s = nextShadow(at('2026-12-23T03:00:00Z')), on = (ms) => shadowsNow(new Date(ms)).some((x) => x.moon === s.moon)
    expect(on((s.start.getTime() + s.end.getTime()) / 2)).toBe(true); expect(on(s.start.getTime() - 180000)).toBe(false); expect(on(s.end.getTime() + 180000)).toBe(false)
  })
  it('flies along a great circle', () => { const o = along([1, 0, 0], 90, 30); expect(o.p[1]).toBeCloseTo(0.5, 6); expect(o.p[0] * o.h[0] + o.p[1] * o.h[1] + o.p[2] * o.h[2]).toBeCloseTo(0, 9) })
})
describe('Enceladus', () => {
  const t = at('2026-12-23T00:00:00Z')
  it('keeps one face to Saturn: one turn per orbit of 32.9 hours', () => {
    const a = sky(t), b = sky(new Date(t.getTime() + 1.370218 * 86400000)); expect(Math.abs(((a.lon - b.lon + 540) % 360) - 180)).toBeLessThan(0.3)
    const p = A.RotationAxis('Saturn', t).north; expect(a.M[2][0] * p.x + a.M[2][1] * p.y + a.M[2][2] * p.z).toBeGreaterThan(0.9999)
  })
  it('sees Saturn about 29 degrees wide', () => { expect(2 * Math.asin(SATURN_R / SATURN_AT) / deg).toBeCloseTo(29.3, 0) })
  it('goes to a moment when the Sun is out, just beside Saturn', () => { const n = nextBacklit(t), s = sky(n.at); expect(s.lit).toBe(1); expect(Math.acos(s.sun[0]) / deg).toBeLessThan(43); expect(n.at - t).toBeLessThan(1.38 * 86400000) })
  it('is in Saturn’s shadow a little before that', () => { const n = nextBacklit(t); expect(sky(new Date(n.at.getTime() - 86400000 * (n.active ? 0 : 14 / 262.7))).lit).toBe(0) })
  it('has its jets on the ice near the south pole, blowing outward', () => { for (const j of jets()) { expect(j.base[2]).toBeLessThan(-0.93); expect(j.base[0] * j.dir[0] + j.base[1] * j.dir[1] + j.base[2] * j.dir[2]).toBeGreaterThan(0.85) } })
})
describe('view choices', () => { it('have ids and labels', () => { for (const w of WATCH) for (const v of w.views || []) { expect(v.id).toBeTruthy(); expect(v.label.length).toBeLessThan(15) } }) })
describe('events you can go and see', () => {
  const D0 = at('2026-12-23T03:00:00Z'), H = 3600000
  it('starts at first touch and ends at last touch, for every moon that has one', () => {
    for (const kind of ['shadow', 'eclipse']) for (const moon of ['io', 'europa', 'ganymede']) {
      const e = nextMoonEvent(kind, D0, { hours: 24 * 8, moon }), on = (t) => (kind === 'shadow' ? shadowsNow : eclipsedNow)(new Date(t)).some((x) => x.moon === moon)
      expect(e?.moon).toBe(moon); expect(on(e.start.getTime() + 5000)).toBe(true); expect(on(e.start.getTime() - 5000)).toBe(false); expect(on(e.end.getTime() + 5000)).toBe(false)
    }
  })
  it('the link opens 45 s before the start and leads back to the same event', () => {
    for (const kind of ['shadow', 'eclipse']) { const e = nextMoonEvent(kind, D0), q = new URL(eventPath(e), 'http://x').searchParams, t = at(q.get('t')); expect(e.start - t).toBe(LEAD); const f = nextMoonEvent(q.get('view'), t, { hours: 1, moon: q.get('moon') }); expect(f.active).toBe(false); expect(Math.abs(f.start - e.start)).toBeLessThan(3000) }
  })
  it('a moon darkens bit by bit: partly in shadow at first, fully later', () => { const e = nextMoonEvent('eclipse', D0, { moon: 'io' }), f = (s) => eclipsedNow(new Date(e.start.getTime() + s * 1000)).find((x) => x.moon === 'io').full; expect(f(30)).toBe(false); expect(f(400)).toBe(true) })
  it('passes over events nobody could see', () => { for (let d = 0; d < 60; d += 6) for (const kind of ['shadow', 'eclipse']) { const e = nextMoonEvent(kind, new Date(D0.getTime() + d * 24 * H)); if (!e) continue; const mid = (kind === 'shadow' ? shadowsNow : eclipsedNow)(new Date((e.start.getTime() + e.end.getTime()) / 2)).find((x) => x.moon === e.moon); expect(mid.miss).toBeLessThan(kind === 'shadow' ? 0.97 : 1.01) } })
})
describe('lightning', () => {
  const s = Math.sin(0.6), c = Math.cos(0.6), view = { p: [1.2, 0, 0], f: [-s, 0, c], u: [c, 0, s], r: [0, 1, 0], tan: [0.27, 0.577] } // looking north and down
  it('strikes in the dark, inside the picture', () => {
    for (let i = 0; i < 200; i++) { const k = pickStrike(view, [-1, 0, 0]); expect(k).toBeTruthy(); expect(k.p[0]).toBeGreaterThan(0.09); const q = [k.p[0], k.p[1], k.p[2] * 0.93513].map((v, j) => v - view.p[j]), z = q[0] * view.f[0] + q[2] * view.f[2]; expect(z).toBeGreaterThan(0); expect(Math.abs(q[1] / z)).toBeLessThan(view.tan[0]); expect(Math.abs((q[0] * view.u[0] + q[2] * view.u[2]) / z)).toBeLessThan(view.tan[1]) }
  })
  it('never strikes in daylight', () => { for (let i = 0; i < 50; i++) expect(pickStrike(view, [1, 0, 0])).toBe(null) })
})
