import { describe, expect, it } from 'vitest'
import { activeTab, hasDock, isImmersive, normPath, weatherRoute, WEATHER_WORLDS } from './routes.js'

describe('layout routes', () => {
  it('dock on the four tab screens only', () => {
    for (const p of ['/', '/worlds', '/now', '/weather', '/weather/']) expect(hasDock(p)).toBe(true)
    for (const p of ['/station/jupiter', '/view/jezero', '/globe/mars', '/drift', '/perf', '/style']) expect(hasDock(p)).toBe(false)
  })
  it('immersive scenes', () => {
    for (const p of ['/station', '/station/jupiter', '/view/gale', '/globe', '/globe/saturn', '/drift', '/drift-lab', '/watch/iss']) expect(isImmersive(p)).toBe(true)
    expect(isImmersive('/watch')).toBe(false)
    for (const p of ['/', '/worlds', '/now', '/weather', '/perf']) expect(isImmersive(p)).toBe(false)
  })
  it('active tab and normalising', () => {
    expect(activeTab('/now/')).toBe('now')
    expect(activeTab('/globe/mars')).toBe(null)
    expect(normPath('')).toBe('/')
  })
})

describe('weather world pages', () => {
  const worlds = ['moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'titan', 'io', 'europa', 'uranus', 'neptune']
  it('every /weather/<world> resolves, with the dock and the Weather tab', () => {
    expect(WEATHER_WORLDS).toEqual(worlds)
    for (const w of worlds) {
      expect(weatherRoute(`/weather/${w}`)).toEqual({ world: w })
      expect(weatherRoute(`/weather/${w}/`)).toEqual({ world: w })
      expect(hasDock(`/weather/${w}`)).toBe(true)
      expect(activeTab(`/weather/${w}`)).toBe('weather')
      expect(isImmersive(`/weather/${w}`)).toBe(false)
    }
  })
  it('an unknown world redirects to /weather', () => {
    for (const p of ['/weather/pluto', '/weather/earth', '/weather/%20']) expect(weatherRoute(p)).toEqual({ redirect: '/weather' })
    expect(hasDock('/weather/pluto')).toBe(false)
  })
  it('other paths are not weather pages', () => {
    for (const p of ['/weather', '/', '/globe/mars', '/weather/mars/gale']) expect(weatherRoute(p)).toBe(null)
  })
})
