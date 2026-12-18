import { describe, expect, it } from 'vitest'
import { activeTab, hasDock, isImmersive, normPath } from './routes.js'

describe('layout routes', () => {
  it('dock on the four tab screens only', () => {
    for (const p of ['/', '/worlds', '/now', '/weather', '/weather/']) expect(hasDock(p)).toBe(true)
    for (const p of ['/station/jupiter', '/view/jezero', '/globe/mars', '/drift', '/perf', '/style']) expect(hasDock(p)).toBe(false)
  })
  it('immersive scenes', () => {
    for (const p of ['/station', '/station/jupiter', '/view/gale', '/globe', '/globe/saturn', '/drift', '/drift-lab']) expect(isImmersive(p)).toBe(true)
    for (const p of ['/', '/worlds', '/now', '/weather', '/perf']) expect(isImmersive(p)).toBe(false)
  })
  it('active tab and normalising', () => {
    expect(activeTab('/now/')).toBe('now')
    expect(activeTab('/globe/mars')).toBe(null)
    expect(normPath('')).toBe('/')
  })
})
