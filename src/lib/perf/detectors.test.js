import { describe, it, expect } from 'vitest'
import { thumbStats, blankCanvas, viewportCoverage, frameDiff, grain, contrastRatio, parseColor, over, aaLimit, legibility, readouts, layout, leakCheck } from './detectors.js'

const fill = (r, g, b) => { const a = new Uint8ClampedArray(32 * 32 * 4); for (let i = 0; i < a.length; i += 4) { a[i] = r; a[i + 1] = g; a[i + 2] = b; a[i + 3] = 255 } return a }

describe('blank canvas', () => {
  it('fails on all black and on near-uniform, passes on a gradient', () => {
    expect(blankCanvas(fill(0, 0, 0))).toMatchObject({ pass: false }); expect(blankCanvas(fill(0, 0, 0)).detail).toMatch(/all black/)
    expect(blankCanvas(fill(120, 90, 80)).pass).toBe(false)
    const g = fill(10, 10, 10); for (let i = 0; i < 32 * 32; i++) g[i * 4] = i / 4
    expect(blankCanvas(g).pass).toBe(true)
    expect(blankCanvas(null).skipped).toBe(true)
    expect(thumbStats(fill(100, 100, 100)).range).toBe(0)
  })
})
describe('viewport coverage (black bar)', () => {
  it('passes when covered, names the gap otherwise', () => {
    expect(viewportCoverage({ left: 0, top: 0, right: 393, bottom: 852, width: 393, height: 852 }, 393, 852).pass).toBe(true)
    const r = viewportCoverage({ left: 0, top: 0, right: 393, bottom: 700, width: 393, height: 700 }, 393, 852)
    expect(r.pass).toBe(false); expect(r.detail).toMatch(/bottom 152px/)
    expect(viewportCoverage({ left: -1, top: -1, right: 394, bottom: 853, width: 395, height: 854 }, 393, 852).pass).toBe(true) // bleed is fine
  })
})
describe('grain / flicker', () => {
  it('identical frames pass; salt noise fails; reports the number', () => {
    expect(frameDiff(fill(50, 50, 50), fill(50, 50, 50))).toBe(0)
    const noisy = fill(50, 50, 50); for (let i = 0; i < noisy.length; i += 16) noisy[i] = 250
    const g = grain(fill(50, 50, 50), noisy); expect(g.pass).toBe(false); expect(g.value).toBeGreaterThan(4)
    expect(grain(fill(50, 50, 50), fill(52, 51, 50)).pass).toBe(true)
    expect(grain(null, null).skipped).toBe(true)
  })
})
describe('contrast', () => {
  it('matches WCAG reference values', () => {
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 0)
    expect(contrastRatio([119, 119, 119], [255, 255, 255])).toBeCloseTo(4.48, 1) // #777 on white
    expect(contrastRatio([255, 255, 255], [255, 255, 255])).toBe(1)
  })
  it('parses colours and composites alpha', () => {
    expect(parseColor('rgba(10, 20, 30, 0.5)')).toEqual([10, 20, 30, 0.5]); expect(parseColor('rgb(1 2 3 / 50%)')).toEqual([1, 2, 3, 0.5]); expect(parseColor('nope')).toBeNull()
    expect(over([255, 255, 255, 0.5], [0, 0, 0, 1])).toEqual([127.5, 127.5, 127.5, 1])
  })
  it('AA limits by size and weight; legibility lists offenders', () => {
    expect(aaLimit(14, 400)).toBe(4.5); expect(aaLimit(24, 400)).toBe(3); expect(aaLimit(19, 700)).toBe(3)
    const r = legibility([{ text: 'fine', ratio: 7, px: 14, weight: 400 }, { text: 'dim grey', ratio: 2.1, px: 14, weight: 400 }, { text: 'big dim', ratio: 3.2, px: 30, weight: 400 }])
    expect(r.pass).toBe(false); expect(r.value).toBe(1); expect(r.detail).toMatch(/dim grey/)
    expect(legibility([]).pass).toBe(true)
  })
})
describe('readouts', () => {
  it('flags NaN, undefined, Infinity, null and empty values', () => {
    expect(readouts(['12:30 PM', '−5 °C']).pass).toBe(true)
    for (const bad of ['NaN °', 'undefined', 'Infinity km', 'null', '  ', '']) expect(readouts(['ok', bad]).pass, bad).toBe(false)
    expect(readouts(['Nana', 'nullable']).pass).toBe(true) // whole words only
  })
})
describe('layout', () => {
  const e = (o) => ({ label: 'x', left: 10, right: 100, top: 100, bottom: 150, w: 90, h: 50, tap: true, fixed: false, ...o })
  it('catches overflow, small taps, notch and home bar', () => {
    expect(layout([e()], 393, 852, { top: 47, bottom: 34 }).pass).toBe(true)
    expect(layout([e({ right: 420 })], 393, 852).detail).toMatch(/overflows/)
    expect(layout([e({ w: 30, h: 30 })], 393, 852).detail).toMatch(/tap target 30x30/)
    expect(layout([e({ top: 10, bottom: 54, fixed: true })], 393, 852, { top: 47, bottom: 34 }).detail).toMatch(/notch/)
    expect(layout([e({ top: 800, bottom: 850, fixed: true })], 393, 852, { top: 47, bottom: 34 }).detail).toMatch(/home bar/)
  })
})
describe('leak check', () => {
  const c = (t, b, l) => ({ live: { Texture: t, Buffer: b, Program: 5, Framebuffer: 2, Renderbuffer: 0, VertexArray: 4 }, listeners: l, texMB: 10 })
  it('passes stable counts, fails growth', () => {
    expect(leakCheck(c(20, 30, 50), c(21, 30, 51)).pass).toBe(true)
    const r = leakCheck(c(20, 30, 50), c(32, 30, 60)); expect(r.pass).toBe(false); expect(r.detail).toMatch(/Texture 20→32/); expect(r.detail).toMatch(/listeners/)
  })
})
