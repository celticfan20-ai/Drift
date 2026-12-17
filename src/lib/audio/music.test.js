import { describe, it, expect } from 'vitest'
import { MODES, makeRng, scalePitchClasses, scaleNotes, inKey, chordFromDegree, hasPerfectFifth, padVoicing, foldInto, clashes, nextDegree, pickBell, equalPower, crossfadePlan, midiToFreq, mod12, gap } from './theory.js'
import { MOODS, MOOD_IDS, moodForPath } from './moods.js'
import { musicMul, soundMul } from './musicStore.js'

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
      for (let d = 0; d < 7; d++) for (const shape of m.shapes) {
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

describe('bells (melody)', () => {
  it('are in key, in range and never a semitone against the sounding chord (all moods, many seeds)', () => {
    for (const id of MOOD_IDS) {
      const m = MOODS[id]
      for (let seed = 1; seed <= 25; seed++) {
        const rng = makeRng(seed)
        let d = 0, prev = null
        for (let k = 0; k < 20; k++) {
          d = nextDegree(d, m.moves, rng, (x) => hasPerfectFifth(m.root, m.mode, x))
          const chord = padVoicing(m.root, m.mode, d, rng.pick(m.shapes), m.voices, m.padLo, m.padHi)
          const b = pickBell(m.root, m.mode, chord, m.bellLo, m.bellHi, rng, prev)
          if (b == null) continue
          expect(inKey(b, m.root, m.mode), `${id}`).toBe(true)
          expect(clashes(b, chord), `${id} bell ${b} vs ${chord}`).toBe(false)
          expect(b).toBeGreaterThanOrEqual(m.bellLo); expect(b).toBeLessThanOrEqual(m.bellHi)
          prev = b
        }
      }
    }
  })
  it('clashes flags semitones only', () => { expect(clashes(61, [60])).toBe(true); expect(clashes(62, [60])).toBe(false); expect(clashes(71, [60])).toBe(true) })
  it('is deterministic for a given seed', () => {
    const a = makeRng(42), b = makeRng(42)
    for (let i = 0; i < 20; i++) expect(a()).toBe(b())
  })
})

describe('moods', () => {
  it('each mood is sane: key, gaps, long chord changes (40-90 s), 3-5 pad voices', () => {
    for (const id of MOOD_IDS) {
      const m = MOODS[id]
      expect(scalePitchClasses(m.root, m.mode).length).toBe(7)
      expect(m.chordEvery[0]).toBeGreaterThanOrEqual(40); expect(m.chordEvery[1]).toBeLessThanOrEqual(90)
      expect(m.voices).toBeGreaterThanOrEqual(3); expect(m.voices).toBeLessThanOrEqual(5)
      expect(m.bellGap[0]).toBeGreaterThanOrEqual(7) // never busy
      expect(m.bellHi).toBeLessThanOrEqual(92) // nothing shrill
    }
  })
  it('the character differs as briefed: the Moon is sparsest and highest, Mars is low, Saturn is the airiest', () => {
    expect(MOODS.moon.bellLo).toBeGreaterThan(MOODS.mars.bellLo)
    expect(MOODS.moon.bellGap[0]).toBeGreaterThan(MOODS.home.bellGap[0])
    expect(MOODS.mars.root).toBeLessThan(MOODS.home.root)
    expect(MOODS.saturn.cutoff).toBeGreaterThan(MOODS.venus.cutoff)
    expect(MOODS.jupiter.swell).toBeTruthy()
    expect(MOODS.mars.mode).toBe('dorian'); expect(MOODS.home.mode).toBe('lydian')
  })
  it('routes map to moods', () => {
    expect(moodForPath('/')).toBe('home')
    expect(moodForPath('/now')).toBe('home')
    expect(moodForPath('/globe/moon')).toBe('moon')
    expect(moodForPath('/globe/titan')).toBe('saturn')
    expect(moodForPath('/globe')).toBe('mars')
    expect(moodForPath('/drift')).toBe('jupiter')
    expect(moodForPath('/view/jupiter')).toBe('jupiter')
    expect(moodForPath('/view/jezero')).toBe('mars')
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
