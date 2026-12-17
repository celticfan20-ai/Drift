import { describe, it, expect } from 'vitest'
import { TESTS, testById, registerPerfTest, unregisterPerfTest } from './index.js'

describe('perf registry', () => {
  it('keeps the original tests a..k with unchanged routes, seconds and flags', () => {
    const want = { a: ['/drift', 300], b: ['/drift', 300], c: ['/drift', 300], d: ['/view/jupiter', 180], e: ['/view/jezero', 180], g: ['/globe/jupiter', 180], h: ['/globe/jupiter', 180], j: ['/station/jupiter', 180], k: ['/station/jupiter', 180], f: ['/', 120] }
    for (const [id, [route, sec]] of Object.entries(want)) { expect(testById(id).route).toBe(route); expect(testById(id).sec).toBe(sec) }
    expect(testById('b').pan).toBe(true); expect(testById('e').night).toBe(true); expect(testById('k').stationNight).toBe(true)
    expect(testById('h').params).toBe('lat=-21&lon=-47.5&L=0.03&sunlon=28')
  })
  it('covers every mode: home, drift stations, lab, views, now, all globes, station, conditions', () => {
    const routes = new Set(TESTS.map((t) => t.route))
    for (const r of ['/', '/drift', '/drift-lab', '/view/jupiter', '/view/jezero', '/view/gale', '/now', '/station/jupiter', ...['mars', 'moon', 'venus', 'mercury', 'jupiter', 'saturn', 'io', 'europa', 'titan'].map((b) => `/globe/${b}`)]) expect(routes.has(r), r).toBe(true)
    for (const n of [0, 1, 2, 3]) expect(TESTS.some((t) => t.route === '/drift' && t.params.includes(`station=${n}`)), `station ${n}`).toBe(true)
    expect(testById('conditions')).toBeTruthy()
  })
  it('registers with one call, replaces by id, validates, fills defaults', () => {
    registerPerfTest({ id: 'x-test', name: 'X', route: '/x' })
    const t = testById('x-test'); expect(t.sec).toBe(20); expect(t.budget).toEqual({ fps: 24, low1: 15 })
    registerPerfTest({ id: 'x-test', name: 'X2', route: '/x' }); expect(TESTS.filter((q) => q.id === 'x-test').length).toBe(1)
    expect(() => registerPerfTest({ id: 'bad' })).toThrow()
    unregisterPerfTest('x-test'); expect(testById('x-test')).toBeUndefined()
  })
})
