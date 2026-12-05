import { describe, it, expect } from 'vitest'
import { audioDirFromAzAlt, listenerFromLook, smoothstep } from './synth.js'
import { marsSoundState } from './scapes.js'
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

describe('Mars sound follows the Sun', () => {
  it('is windier by day than at night, and the night drone only comes up in the dark', () => {
    const noon = marsSoundState(50), dusk = marsSoundState(-7), night = marsSoundState(-40)
    expect(noon.bed).toBeGreaterThan(night.bed * 2.5)
    expect(noon.gustLevel).toBeGreaterThan(night.gustLevel)
    expect(noon.gustEverySec).toBeLessThan(night.gustEverySec)
    expect(noon.drone).toBe(0)
    expect(night.drone).toBeGreaterThan(0.04)
    expect(dusk.drone).toBeGreaterThan(noon.drone)
    expect(dusk.drone).toBeLessThan(night.drone)
  })
  it('changes smoothly with Sun altitude (no jumps) and stays in sensible ranges', () => {
    let prev = marsSoundState(-60)
    for (let a = -59; a <= 60; a += 1) {
      const s = marsSoundState(a)
      expect(Math.abs(s.bed - prev.bed)).toBeLessThan(0.05)
      expect(Math.abs(s.drone - prev.drone)).toBeLessThan(0.01)
      expect(s.bed).toBeGreaterThan(0); expect(s.bed).toBeLessThan(0.5)
      expect(s.hiss).toBeLessThan(0.05)
      prev = s
    }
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
