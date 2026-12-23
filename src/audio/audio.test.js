import { describe, it, expect } from 'vitest'
import { audioDirFromAzAlt, listenerFromLook, noiseLoop, smoothstep } from './synth.js'
import { SOUND_WORLDS, isAirless, windSound, thunderDelay, titanRainSeason } from './worlds.js'
import { claimPlayback } from './engine.js'
import { WEATHER_WORLDS } from '../lib/conditions/sites.js'
import { sleepFade, SLEEP_FADE_MS } from './sleep.jsx'

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

describe('direction -> Web Audio frame (right-handed, listener forward is -z)', () => {
  it('north is straight ahead of a listener facing north; east is on the right', () => {
    const { fwd, up } = listenerFromLook(0, 0)
    expect(fwd[2]).toBeCloseTo(-1, 6)
    const right = cross(fwd, up)
    expect(dot(audioDirFromAzAlt(0, 0), fwd)).toBeCloseTo(1, 6)
    expect(dot(audioDirFromAzAlt(90, 0), right)).toBeCloseTo(1, 6)
    expect(dot(audioDirFromAzAlt(270, 0), right)).toBeCloseTo(-1, 6)
  })
  it('turning to face east puts north on the left and south on the right: sounds stay fixed in the world', () => {
    const { fwd, up } = listenerFromLook(90, 0)
    const right = cross(fwd, up)
    expect(dot(audioDirFromAzAlt(0, 0), right)).toBeCloseTo(-1, 6)
    expect(dot(audioDirFromAzAlt(180, 0), right)).toBeCloseTo(1, 6)
    expect(dot(audioDirFromAzAlt(90, 0), fwd)).toBeCloseTo(1, 6)
  })
  it('up stays up, and altitude lifts the source', () => {
    expect(audioDirFromAzAlt(123, 90, 2)[1]).toBeCloseTo(2, 6)
    expect(listenerFromLook(10, 30).up[1]).toBeGreaterThan(0)
  })
  it('the Panorama viewer frame (x forward, z right) maps to the same audio frame', () => {
    const toAudio = (v) => [v[2], v[1], -v[0]]
    const near = (a, b) => a.forEach((x, i) => expect(x).toBeCloseTo(b[i], 9))
    near(toAudio([1, 0, 0]), [0, 0, -1]) // forward -> -z
    near(toAudio([0, 0, 1]), [1, 0, 0]) // right -> +x
  })
})

describe('soundscapes', () => {
  it('every world has one, with a description and safe levels', () => {
    for (const w of WEATHER_WORLDS) {
      const S = SOUND_WORLDS[w]
      expect(S, w).toBeTruthy(); expect(S.menu.length, w).toBeGreaterThan(10); expect(S.about.length, w).toBeGreaterThan(60)
      expect(S.level * S.beds.reduce((n, b) => n + b[4], 0), w).toBeLessThan(1)
    }
  })
  it('worlds without air are silent apart from the suit hum: no wind, gusts or thunder', () => {
    for (const w of ['moon', 'mercury', 'io', 'europa']) { expect(isAirless(w)).toBe(true); expect(SOUND_WORLDS[w].gust).toBeUndefined(); expect(SOUND_WORLDS[w].thunder).toBeUndefined(); expect(SOUND_WORLDS[w].about).toMatch(/silence/) }
  })
  it('thunder only where flashes are drawn, after the time sound takes', () => {
    expect(Object.keys(SOUND_WORLDS).filter((w) => SOUND_WORLDS[w].thunder)).toEqual(['jupiter', 'saturn'])
    expect(thunderDelay('jupiter', 9.3)).toBeCloseTo(10, 3)
    for (const w of ['jupiter', 'saturn']) expect(thunderDelay(w, 12)).toBeLessThan(15)
  })
  it('Mars gets louder, gustier and dustier as the wind on screen rises, without jumps; no dust when calm', () => {
    const S = SOUND_WORLDS.mars; let p = windSound(S, 0)
    expect(p.grains).toBe(0)
    for (let v = 0.5; v <= 25; v += 0.5) { const n = windSound(S, v); expect(n.gain).toBeGreaterThanOrEqual(p.gain); expect(n.gain - p.gain).toBeLessThan(0.15); expect(n.every).toBeLessThanOrEqual(p.every); p = n }
    expect(p.gain).toBeLessThanOrEqual(1.7)
    expect(windSound(S, null).gain).toBe(1)
  })
  it('Neptune has the strongest wind', () => { const k = (w) => SOUND_WORLDS[w].level * (SOUND_WORLDS[w].gust.level + SOUND_WORLDS[w].beds[1][4]); for (const w of ['jupiter', 'saturn', 'uranus']) expect(k('neptune')).toBeGreaterThan(k(w)) })
  it('rain near Titan’s equator only in the two years after an equinox', () => {
    expect(titanRainSeason(new Date('2010-09-27'))).toBe(true); expect(titanRainSeason(new Date('2026-12-23'))).toBe(true); expect(titanRainSeason(new Date('2030-01-01'))).toBe(false)
  })
  it('noise loops join without a click and are not silent', () => {
    for (const c of ['brown', 'pink', 'white']) { const x = noiseLoop(20000, c); let step = 0, max = 0; for (let i = 1; i < x.length; i++) { step = Math.max(step, Math.abs(x[i] - x[i - 1])); max = Math.max(max, Math.abs(x[i])) }
      expect(Math.abs(x[0] - x[x.length - 1]), c).toBeLessThanOrEqual(step * 1.1); expect(max, c).toBeGreaterThan(0.05) }
  })
  it('asks iPhones to play through the silent switch, and copes when it cannot', () => {
    const nav = { audioSession: { type: 'auto' } }
    expect(claimPlayback(nav)).toBe(true); expect(nav.audioSession.type).toBe('playback'); expect(claimPlayback({})).toBe(false)
  })
  it('smoothstep sanity', () => { expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5, 6) })
})

describe('sleep timer fade', () => {
  const total = 30 * 60 * 1000
  it('is 0 until the last four minutes, 1 at the end', () => {
    expect(sleepFade(total, total)).toBe(0)
    expect(sleepFade(SLEEP_FADE_MS + 1, total)).toBe(0)
    expect(sleepFade(0, total)).toBe(1)
  })
  it('rises monotonically and smoothly (small steps at 250 ms), with no pop at the start or end', () => {
    let prev = 0, maxStep = 0
    for (let r = SLEEP_FADE_MS; r >= 0; r -= 250) {
      const f = sleepFade(r, total)
      expect(f).toBeGreaterThanOrEqual(prev - 1e-12)
      maxStep = Math.max(maxStep, f - prev)
      prev = f
    }
    expect(maxStep).toBeLessThan(0.01) // largest change per 250 ms tick
    expect(sleepFade(SLEEP_FADE_MS - 250, total)).toBeLessThan(1e-4) // eases in
    expect(1 - sleepFade(250, total)).toBeLessThan(1e-4) // eases out
  })
  it('a 15-minute timer still fades over four minutes', () => {
    const t15 = 15 * 60 * 1000
    expect(sleepFade(5 * 60 * 1000, t15)).toBe(0)
    expect(sleepFade(2 * 60 * 1000, t15)).toBeCloseTo(0.5, 1)
  })
})
