import { describe, expect, it } from 'vitest'
import { veilAllowed } from './theme.jsx'

describe('night filter', () => {
  it('never tints a scene unless asked', () => {
    for (const p of ['/station/jupiter', '/view/jezero', '/view/gale', '/view/jupiter', '/stand/moon', '/globe/mars', '/globe', '/watch/anything', '/drift', '/drift-lab']) {
      expect(veilAllowed(p, false), p).toBe(false)
      expect(veilAllowed(p, true), p).toBe(true)
    }
  })
  it('still warms menus and text screens', () => {
    for (const p of ['/', '/worlds', '/now', '/weather', '/weather/mars', '/watch', '/perf']) expect(veilAllowed(p, false), p).toBe(true)
  })
})
