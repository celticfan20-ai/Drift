import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { computeViewport } from './viewport.js'

describe('computeViewport', () => {
  it('leaves a Safari tab alone', () => {
    const r = computeViewport({ innerWidth: 440, innerHeight: 800, screenWidth: 440, screenHeight: 956, standalone: false })
    expect(r).toMatchObject({ appH: null, vpShort: 0, fixTop: 0, fixBottom: 0 })
  })
  it('fills the screen in the installed app when the viewport is short and env() reads 0', () => {
    const r = computeViewport({ innerWidth: 440, innerHeight: 894, screenWidth: 440, screenHeight: 956, standalone: true })
    expect(r).toMatchObject({ appH: 956, vpShort: 62, fixTop: 62, fixBottom: 34 })
  })
  it('trusts env() when it reports the insets', () => {
    const r = computeViewport({ innerWidth: 440, innerHeight: 894, screenWidth: 440, screenHeight: 956, standalone: true, envTop: 62, envBottom: 34 })
    expect(r).toMatchObject({ appH: 956, fixTop: 0, fixBottom: 0 })
  })
  it('does nothing when the installed app already has the full height', () => {
    const r = computeViewport({ innerWidth: 393, innerHeight: 852, screenWidth: 393, screenHeight: 852, standalone: true, envTop: 59, envBottom: 34 })
    expect(r).toMatchObject({ appH: 852, vpShort: 0, fixTop: 0, fixBottom: 0 })
  })
  it('uses the short side in landscape and no home-bar guess on a Touch ID phone', () => {
    const land = computeViewport({ innerWidth: 956, innerHeight: 420, screenWidth: 440, screenHeight: 956, standalone: true })
    expect(land.appH).toBe(440)
    expect(land.fixTop).toBe(0)
    expect(land.fixBottom).toBe(21)
    const se = computeViewport({ innerWidth: 375, innerHeight: 647, screenWidth: 375, screenHeight: 667, standalone: true })
    expect(se.fixBottom).toBe(0)
  })
})

// Guard: the bottom inset is applied in exactly one place (the dock), and env() is read only in tokens.css.
describe('safe-area CSS', () => {
  const files = []
  const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (p.endsWith('.css')) files.push(p) } }
  walk(path.resolve('src'))
  const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '')
  it('reads env(safe-area-inset-top/bottom) only in tokens.css', () => {
    const hits = files.filter((f) => /env\(safe-area-inset-(top|bottom)/.test(strip(fs.readFileSync(f, 'utf8'))))
    expect(hits.map((f) => path.basename(f))).toEqual(['tokens.css'])
  })
  it('sizes the dock as 56px plus the bottom inset, once', () => {
    const css = strip(fs.readFileSync(path.resolve('src/ui/layout/layout.css'), 'utf8'))
    expect(css).toMatch(/--dock-h:\s*56px/)
    expect(css).toMatch(/--dock-space:\s*calc\(var\(--dock-h\)\s*\+\s*var\(--safe-bottom\)\)/)
  })
  it('never adds the bottom inset again inside a screen that already ends at the dock', () => {
    const now = strip(fs.readFileSync(path.resolve('src/modes/now/now.css'), 'utf8'))
    const scroll = now.match(/\.now-scroll\s*\{[^}]*\}/)?.[0] || ''
    expect(scroll).not.toMatch(/safe-bottom/)
  })
})
