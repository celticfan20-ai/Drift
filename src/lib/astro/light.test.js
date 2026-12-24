import { describe, it, expect } from 'vitest'
import { FAR, PLACE_LIGHT, THEN, lightLeft } from './light.js'
const at = new Date('2026-12-24T00:00:00Z')
describe('light’s travel time', () => {
  it('finds what was happening when the light left', () => {
    expect(lightLeft('Pleiades', at).text).toMatch(/October 1582/); expect(lightLeft('Aldebaran', at).text).toMatch(/Gagarin/); expect(lightLeft('Andromeda galaxy', at).text).toMatch(/2.5 million.*stone tools/); expect(lightLeft('Crab Nebula', at).text).toMatch(/6,500.*Varna/)
  })
  it('has something for every place it is offered in', () => { for (const n of Object.values(PLACE_LIGHT)) expect(lightLeft(n, at).text, n).toMatch(/around the time/) })
  it('never claims an event far from the date', () => { for (const n of Object.keys(FAR)) { const l = lightLeft(n, at), e = THEN.find((x) => l.text.includes(x[2])); if (e) expect(Math.abs(e[0] - l.year), n).toBeLessThanOrEqual(e[1]) } })
  it('knows nothing about things it was not told', () => expect(lightLeft('HD 23514', at)).toBe(null))
  it('still speaks when no event fits', () => expect(lightLeft('Sirius', new Date('2036-06-01T00:00:00Z')).text).toBe('The light you see left it in 2027.'))
})
