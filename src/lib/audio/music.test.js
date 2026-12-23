import { describe, it, expect } from 'vitest'
import { MODES, makeRng, scalePitchClasses, scaleNotes, inKey, chordFromDegree, hasPerfectFifth, padVoicing, foldInto, clashes, nextDegree, pickNote, equalPower, crossfadePlan, midiToFreq, mod12, gap } from './theory.js'
import { MOODS, MOOD_IDS, TIMES, TIME_IDS, TIME_SHAPES, mixTimes } from './moods.js'
import { MusicEngine } from './music.js'
import { INSTRUMENTS } from './notes.js'
import { musicMul, soundMul, duckFor } from './musicStore.js'

describe('scales and keys', () => {
  it('every mode has seven distinct notes starting on the root', () => {
    for (const [name, iv] of Object.entries(MODES)) { expect(iv.length, name).toBe(7); expect(new Set(iv).size).toBe(7); expect(iv[0]).toBe(0) }
  })
  it('Lydian has the raised fourth, Dorian the natural sixth and flat third', () => {
    expect(MODES.lydian[3]).toBe(6)
    expect(MODES.dorian[5]).toBe(9); expect(MODES.dorian[2]).toBe(3)
    expect(MODES.phrygian[1]).toBe(1)
  })
  it('scaleNotes only returns in-key notes inside the range', () => {
    const ns = scaleNotes(50, 'lydian', 60, 84)
    expect(ns.length).toBeGreaterThan(10)
    for (const n of ns) { expect(n).toBeGreaterThanOrEqual(60); expect(n).toBeLessThanOrEqual(84); expect(inKey(n, 50, 'lydian')).toBe(true) }
  })
  it('inKey rejects out-of-scale notes', () => { expect(inKey(51, 50, 'lydian')).toBe(false); expect(inKey(56, 50, 'lydian')).toBe(true) /* the Lydian fourth */ })
  it('A4 is 440 Hz and octaves double', () => { expect(midiToFreq(69)).toBeCloseTo(440, 6); expect(midiToFreq(81) / midiToFreq(69)).toBeCloseTo(2, 9) })
})

describe('chords', () => {
  it('chords are built from the mode, so every chord note is in key (all moods, all degrees, all shapes)', () => {
    for (const id of MOOD_IDS) {
      const m = MOODS[id]
      for (let d = 0; d < 7; d++) for (const shape of [...m.shapes, ...TIME_SHAPES.sunrise, ...TIME_SHAPES.sunset]) {
        for (const n of chordFromDegree(m.root, m.mode, d, shape)) expect(inKey(n, m.root, m.mode), `${id} d${d} ${shape}`).toBe(true)
        for (const n of padVoicing(m.root, m.mode, d, shape, m.voices, m.padLo, m.padHi)) {
          expect(inKey(n, m.root, m.mode)).toBe(true)
          expect(n).toBeGreaterThanOrEqual(m.padLo); expect(n).toBeLessThanOrEqual(m.padHi)
        }
      }
    }
  })
  it('a voicing has the asked number of voices (3 to 5) and a bass note below the rest', () => {
    const v = padVoicing(50, 'lydian', 0, 'seventh', 4, 50, 76)
    expect(v.length).toBe(4)
    expect(v[0]).toBeLessThanOrEqual(61)
    expect([...v].sort((a, b) => a - b)).toEqual(v)
  })
  it('foldInto keeps the pitch class', () => { for (const n of [20, 47, 99]) expect(mod12(foldInto([n], 50, 61)[0])).toBe(mod12(n)) })
  it('progressions never repeat a chord and always stay on the seven degrees', () => {
    const rng = makeRng(7)
    for (const id of MOOD_IDS) {
      let d = 0
      for (let i = 0; i < 200; i++) { const n = nextDegree(d, MOODS[id].moves, rng, (x) => hasPerfectFifth(MOODS[id].root, MOODS[id].mode, x)); expect(hasPerfectFifth(MOODS[id].root, MOODS[id].mode, n)).toBe(true); expect(n).not.toBe(d); expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThan(7); d = n }
    }
  })
})

describe('melody', () => {
  it('climbs or falls when asked, and stops at the edge of its range', () => {
    const rng = makeRng(4); let p = null
    for (let i = 0; i < 30; i++) { const n = pickNote(50, 'ionian', [50, 57, 66], 62, 81, rng, p, 1); if (n == null) break; if (p != null) expect(n).toBeGreaterThan(p); expect(n).toBeLessThanOrEqual(81); p = n }
    expect(pickNote(50, 'ionian', [50], 62, 81, rng, 81, 1)).toBe(null)
    expect(pickNote(50, 'ionian', [50], 62, 81, rng, 74, -1)).toBeLessThan(74)
  })
  it('clashes flags semitones only', () => { expect(clashes(61, [60])).toBe(true); expect(clashes(62, [60])).toBe(false); expect(clashes(71, [60])).toBe(true) })
  it('is deterministic for a given seed', () => {
    const a = makeRng(42), b = makeRng(42)
    for (let i = 0; i < 20; i++) expect(a()).toBe(b())
  })
})

describe('moods', () => {
  it('each world is sane: gaps never busy, 2-5 pad notes, nothing shrill, real instruments', () => {
    for (const id of MOOD_IDS) {
      const m = MOODS[id]
      expect(m.chordEvery[0], id).toBeGreaterThanOrEqual(30); expect(m.chordEvery[1]).toBeLessThanOrEqual(90)
      expect(m.voices).toBeGreaterThanOrEqual(2); expect(m.voices).toBeLessThanOrEqual(5); expect(m.cutoff).toBeLessThanOrEqual(3200)
      for (const l of m.layers) { expect(INSTRUMENTS).toContain(l.inst); expect(l.hi).toBeLessThanOrEqual(96); expect(l.hi - l.lo).toBeGreaterThanOrEqual(12) }
    }
  })
  it('all fourteen places differ: key, main instrument, noise and brightness', () => {
    expect([...MOOD_IDS].sort()).toEqual(['earth', 'enceladus', 'europa', 'io', 'jupiter', 'mars', 'mercury', 'moon', 'neptune', 'pleiades', 'saturn', 'titan', 'uranus', 'venus'])
    for (const f of [(m) => mod12(m.root) + m.mode, (m) => m.layers[0].inst, (m) => m.cutoff, (m) => m.harm.join()]) expect(new Set(MOOD_IDS.map((id) => f(MOODS[id]))).size).toBe(MOOD_IDS.length)
    const M = MOODS
    expect(M.mercury.padLo).toBeGreaterThan(M.moon.padLo); expect(M.venus.root).toBe(Math.min(...MOOD_IDS.map((i) => M[i].root)))
    expect(M.titan.cutoff).toBeLessThan(M.saturn.cutoff); expect(M.saturn.width).toBe(Math.max(...MOOD_IDS.map((i) => M[i].width)))
    expect(M.moon.air).toBe(null); expect(M.moon.layers[0].gap[0]).toBeGreaterThan(M.earth.layers[0].gap[0])
  })
  it('times of day: day is fullest and brightest, night darkest, quietest and sparsest; sunrise climbs, sunset falls and slows', () => {
    const { sunrise, day, sunset, night } = TIMES, all = Object.values(TIMES)
    for (const k of ['bright', 'high', 'level', 'lead']) { expect(day[k]).toBe(Math.max(...all.map((t) => t[k]))); expect(night[k]).toBe(Math.min(...all.map((t) => t[k]))) }
    expect(night.gap).toBe(Math.max(...all.map((t) => t.gap))); expect(sunrise.contour).toBe(1); expect(sunset.contour).toBe(-1); expect(sunset.step).toBeGreaterThan(day.step)
    const half = mixTimes({ sunrise: 0, day: 0.5, sunset: 0.5, night: 0 }); expect(half.bright).toBeCloseTo((day.bright + sunset.bright) / 2, 9)
  })
})

// a stand-in for Web Audio: nothing sounds, but every note the engine asks for can be looked at
const fakeCtx = () => {
  const param = () => ({ value: 0, setValueAtTime() {}, setTargetAtTime() {}, linearRampToValueAtTime() {} })
  const node = () => new Proxy({}, { get: (o, k) => (k === 'then' ? undefined : (o[k] ??= k === 'connect' ? (x) => x : ['start', 'stop', 'disconnect', 'setPeriodicWave'].includes(k) ? () => {} : param())), set: (o, k, v) => { o[k] = v; return true } })
  return new Proxy({ sampleRate: 100, currentTime: 0, createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }) }, { get: (o, k) => o[k] ?? node })
}
const play = (mood, time, seconds = 600, seed = 3) => {
  const day = Object.fromEntries(TIME_IDS.map((t) => [t, t === time ? 1 : 0])), e = new MusicEngine({ ctx: fakeCtx(), seed, mood, day })
  e.renderSetup(seconds)
  return e
}
describe('what the engine plays', () => {
  it('stays in key and in range and never rubs a semitone against the chord, in every world at every hour', () => {
    for (const id of MOOD_IDS) for (const time of TIME_IDS) {
      const e = play(id, time), m = MOODS[id]
      expect(e.played.length, `${id} ${time}`).toBeGreaterThan(3)
      expect(e.played[0].t0, `${id} is heard early`).toBeLessThan(4)
      for (const p of e.played) {
        const l = m.layers.find((x) => x.inst === p.inst)
        expect(inKey(p.note, m.root, m.mode)).toBe(true); expect(p.note).toBeLessThanOrEqual(96); expect(p.note).toBeGreaterThanOrEqual(l.lo - 4)
        expect(clashes(p.note, e.chords.filter((c) => c.t0 <= p.t0 && c.tEnd > p.t0).flatMap((c) => c.notes)), `${id} ${time} ${p.note}`).toBe(false)
      }
    }
  })
  it('sunrise phrases rise, sunset phrases fall, and night leaves far more silence than day', () => {
    for (const id of MOOD_IDS) {
      const step = (e) => { let up = 0, down = 0; e.played.filter((p) => p.inst === MOODS[id].layers[0].inst).forEach((p, i, a) => { if (i && p.t0 - a[i - 1].t0 < MOODS[id].layers[0].step[1] * 1.6) { if (p.note > a[i - 1].note) up++; else down++ } }); return up - down }
      const S = [1, 2, 3, 4]
      const sum = (t) => S.reduce((n, s) => n + step(play(id, t, 600, s)), 0)
      if (MOODS[id].layers[0].phrase[1] > 2) { expect(sum('sunrise'), id).toBeGreaterThan(4); expect(sum('sunset'), id).toBeLessThan(-4) }
      expect(play(id, 'night').played.length, id).toBeLessThan(play(id, 'day').played.length * 0.6)
    }
  })
  it('a new time of day slides in; a new world crossfades without stopping', () => {
    const e = play('mars', 'day', 20); e._tick = () => {}
    const night = { sunrise: 0, day: 0, sunset: 0, night: 1 }
    e.setPlace('mars', night); expect(e.day.day).toBe(1) // nothing jumps
    e._slide(10); e._slide(11); expect(e.day.day).toBeGreaterThan(0.7); expect(e.day.day).toBeLessThan(0.8)
    for (let t = 12; t < 40; t++) e._slide(t)
    expect(e.day.night).toBeGreaterThan(0.99); expect(e.turned).toBe('night')
    e.setPlace('venus', night); expect(e.running).toBe(true); expect(e.moodId).toBe('venus'); expect(e.chords.at(-1).root).toBe(MOODS.venus.root)
  })
})

describe('crossfades', () => {
  it('equal-power gains keep constant power and start/finish exactly', () => {
    expect(equalPower(0)[0]).toBeCloseTo(1, 9); expect(equalPower(1)[1]).toBeCloseTo(1, 9)
    for (let t = 0; t <= 1; t += 0.1) { const [o, i] = equalPower(t); expect(o * o + i * i).toBeCloseTo(1, 9) }
  })
  it('a plan starts now, ends after the duration, and the outgoing sound is silent soon after the incoming is full', () => {
    const p = crossfadePlan(10, 6.5)
    expect(p.start).toBe(10); expect(p.end).toBeCloseTo(16.5, 9)
    expect(p.in.fullAt).toBeCloseTo(p.end, 9)
    expect(p.out.silentAt).toBeGreaterThan(p.end)
    expect(p.out.tau).toBeGreaterThan(0)
  })
  it('never shorter than half a second (no abrupt change)', () => { expect(crossfadePlan(0, 0).end).toBeGreaterThanOrEqual(0.5) })
  it('gaps stretch with the sleep timer', () => {
    const a = makeRng(3), b = makeRng(3)
    expect(gap([10, 20], b, 3.5)).toBeCloseTo(gap([10, 20], a, 1) * 3.5, 9)
  })
})

describe('music / sound balance', () => {
  it('centre keeps both, the ends silence one side', () => {
    expect(musicMul(0.5)).toBe(1); expect(soundMul(0.5)).toBe(1)
    expect(musicMul(0)).toBe(0); expect(soundMul(1)).toBe(0)
    expect(musicMul(1)).toBe(1); expect(soundMul(0)).toBe(1)
  })
})

describe('room for the world', () => {
  it('the music steps back while a world is sounding, everywhere, and comes back after', () => {
    expect(duckFor(null)).toBe(1)
    for (const w of MOOD_IDS) { expect(duckFor(w)).toBeLessThanOrEqual(0.7); expect(duckFor(w)).toBeGreaterThan(0.15) }
  })
})
