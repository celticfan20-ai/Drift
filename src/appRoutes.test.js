import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { APP_ROUTES, matchRoute, scenes } from './appRoutes.js'

describe('app route list', () => {
  it('every sample matches its own route', () => {
    for (const r of APP_ROUTES) for (const s of r.samples()) expect(matchRoute(s.path.split('?')[0])?.id).toBe(r.id)
  })
  it('App.jsx has a screen for every route', () => {
    const app = readFileSync(new URL('./App.jsx', import.meta.url), 'utf8')
    for (const r of APP_ROUTES) expect(app, r.id).toMatch(new RegExp(`\\n  ${r.id}: `))
  })
  it('lists each screen once and keeps slow ones out of Quick', () => {
    const paths = scenes('quick').map((s) => `${s.path}|${s.name}`)
    expect(new Set(paths).size).toBe(paths.length)
    expect(scenes('quick').some((s) => s.name === 'Drift lab')).toBe(false)
    expect(scenes('full').some((s) => s.name === 'Drift lab')).toBe(true)
  })
})
