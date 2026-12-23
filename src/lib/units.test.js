import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { formatAltitude, formatDistance, formatGravity, formatPressure, formatReading, formatTemp, formatTempDelta, formatWind, localizeText } from './units.js'

const us = { system: 'us' }
const metric = { system: 'metric' }

describe('units: US formatters', () => {
  it('temperatures', () => {
    expect(formatTemp(0, us)).toBe('32 °F')
    expect(formatTemp(-48, us)).toBe('−54 °F')
    expect(formatTempDelta(10, us)).toBe('18 °F')
    expect(formatTemp(-25, { ...us, spread: 10 })).toBe('−13 ±18 °F')
  })
  it('wind and distances', () => {
    expect(formatWind(105, us)).toBe('235 mph')
    expect(formatWind(3, us)).toBe('6.7 mph')
    expect(formatAltitude(20, us)).toBe('12.4 miles')
    expect(formatDistance(13219, us)).toBe('8,214 miles')
    expect(formatDistance(714e6, us)).toBe('444 million miles')
    expect(formatDistance(0.5, us)).toBe('1,640 feet')
    expect(formatAltitude(5.5, us)).toBe('18,000 feet')
  })
  it('pressure and gravity', () => {
    expect(formatPressure(639, us)).toBe('639 Pa')
    expect(formatPressure(639, { ...us, detail: true })).toBe('639 Pa (0.093 psi)')
    expect(formatPressure(101325, { ...us, context: 'earth' })).toBe('29.92 inHg')
    expect(formatGravity(3.71)).toBe("3.71 m/s² (38% of Earth's)")
  })
  it('readings from the Conditions engine', () => {
    expect(formatReading({ display: '−25 ±10', unit: '°C', k: 248.15, spreadK: 10 }, us)).toEqual({ display: '−13 ±18', unit: '°F' })
    expect(formatReading({ display: '−80 to −20', unit: '°C' }, us)).toEqual({ display: '−112 to −4', unit: '°F' })
    expect(formatReading({ display: '105', unit: 'm/s' }, us)).toEqual({ display: '235', unit: 'mph' })
    expect(formatReading({ display: '639', unit: 'Pa' }, us)).toEqual({ display: '639', unit: 'Pa' })
  })
  it('prose', () => {
    expect(localizeText('The crater is about 45 km (28 mi) across.', us)).toBe('The crater is about 28 miles across.')
    expect(localizeText('Average ≈ −63 °C (−81 °F)', us)).toBe('Average ≈ −81 °F')
    expect(localizeText('swings of about ±10 K', us)).toBe('swings of about ±18 °F')
    expect(localizeText('3.71 m/s² (0.38 g)', us)).toBe('3.71 m/s² (0.38 g)')
    expect(localizeText('24 h 39 min 35 s', us)).toBe('24 h 39 min 35 s')
  })
})

describe('units: Metric option', () => {
  it('keeps SI', () => {
    expect(formatTemp(-25, { ...metric, spread: 10 })).toBe('−25 ±10 °C')
    expect(formatWind(105, metric)).toBe('105 m/s')
    expect(formatDistance(13219, metric)).toBe('13,219 km')
    expect(formatAltitude(20, metric)).toBe('20 km')
    expect(localizeText('about 45 km across', metric)).toBe('about 45 km across')
  })
})

// UI components must not hard-code metric units: everything goes through src/lib/units.js.
function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (p.endsWith('.jsx')) out.push(p)
  }
  return out
}
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1').replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, '')
// A unit shown to the user: after a number, after a JSX expression or tag ("}> km", "> km"), or as its own string ('km').
const METRIC = [/°C/, /(\d|\}|>)\s?(km|Pa)\b(?![/²=])/, /['"`]\s?(km|Pa)['"`]/, /['"`>\s]m\/s(?!²)/, /km\/h/]

describe('units: no hard-coded metric strings in UI components', () => {
  it('finds none outside units.js', () => {
    const root = join(__dirname, '..')
    const hits = []
    for (const file of walk(root)) {
      const lines = stripComments(readFileSync(file, 'utf8')).split('\n')
      lines.forEach((l, i) => { if (METRIC.some((re) => re.test(l))) hits.push(`${file.slice(root.length + 1)}:${i + 1}: ${l.trim().slice(0, 120)}`) })
    }
    expect(hits).toEqual([])
  })
})

// Watch, the worlds and the station spots are written in metric; every number in them must turn into US units.
describe('units: the written texts convert', () => {
  it('leaves no metric amount in US mode', async () => {
    const mods = [await import('../modes/watch/list.js'), await import('../modes/watch/scenes/pleiadesFacts.js'), await import('../modes/globe/worlds.js'), await import('../modes/station/spots.js')]
    const texts = [], seen = new Set()
    const dig = (v) => { if (typeof v === 'string') texts.push(v); else if (v && typeof v === 'object' && !seen.has(v)) { seen.add(v); Object.values(v).forEach(dig) } }
    mods.forEach((m) => dig({ ...m }))
    const left = texts.map((t) => localizeText(t, us)).filter((t) => !/^\/|^https?:/.test(t) && /(\d|\bof|few)\s?(km|kilomet(re|er)s?|metres|meters|m|km\/s|km\/h|°C)\b(?!\/s²)/.test(t))
    expect(texts.length).toBeGreaterThan(50); expect(left).toEqual([])
  })
})
