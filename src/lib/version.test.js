import { describe, it, expect } from 'vitest'
import { isNewer, reloadAllowed, buildLabel } from './version.js'

const mem = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v } } }
describe('version', () => {
  it('detects a different sha but never in dev', () => {
    expect(isNewer({ sha: 'b' }, { sha: 'a' })).toBe(true)
    expect(isNewer({ sha: 'a' }, { sha: 'a' })).toBe(false)
    expect(isNewer({ sha: 'b' }, { sha: 'dev' })).toBe(false)
    expect(isNewer(null, { sha: 'a' })).toBe(false)
  })
  it('stops a reload loop', () => {
    const s = mem()
    expect(reloadAllowed(1000, s)).toBe(true)
    expect(reloadAllowed(2000, s)).toBe(true)
    expect(reloadAllowed(3000, s)).toBe(false)
    expect(reloadAllowed(70000, s)).toBe(true)
  })
  it('labels', () => {
    expect(buildLabel({ short: 'abc1234', built: '2026-12-18T12:04:00Z' })).toMatch(/^Build abc1234, /)
    expect(buildLabel({ short: 'abc1234', built: '2026-12-18T12:04:00Z', version: '0.2.0' })).toMatch(/^Build abc1234, .*\(v0\.2\.0\)$/)
  })
})
