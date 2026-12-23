// The one place that turns numbers into display strings with units.
// Data everywhere in Drift stays in SI (°C or K, m/s, km, Pa); only formatting changes here.
// Unit system: 'us' (default: °F, mph, miles, feet) or 'metric'. Stored in localStorage as drift.units.
import { useSyncExternalStore } from 'react'

const KEY = 'drift.units'
const KM_PER_MI = 1.609344
const FT_PER_KM = 3280.84
const MPH_PER_MS = 2.2369363
const PA_PER_PSI = 6894.757
const PA_PER_INHG = 3386.389
const G_EARTH = 9.80665
const MINUS = '−'

function readPref() {
  try { return localStorage.getItem(KEY) === 'metric' ? 'metric' : 'us' } catch { return 'us' }
}
let system = readPref()
const subs = new Set()
export const getUnits = () => system
export function setUnits(next) {
  system = next === 'metric' ? 'metric' : 'us'
  try { localStorage.setItem(KEY, system) } catch { /* private mode: keep it in memory */ }
  subs.forEach((f) => f())
}
export const subscribeUnits = (f) => { subs.add(f); return () => subs.delete(f) }
/** Re-render when the unit system changes. Returns 'us' | 'metric'. */
export const useUnits = () => useSyncExternalStore(subscribeUnits, getUnits, () => 'us')

// ---------- number helpers ----------
const fmts = new Map()
function nf(d) {
  if (!fmts.has(d)) fmts.set(d, new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }))
  return fmts.get(d)
}
/** "−12", "1,234", "0.5"; never "-0". */
export function num(x, d = 0) {
  let v = Number(x)
  if (!Number.isFinite(v)) return '–'
  const p = 10 ** d
  v = Math.round(v * p) / p
  if (Object.is(v, -0) || v === 0) v = 0
  return nf(d).format(v).replace('-', MINUS)
}
/** Round to s significant figures (used for prose, so "about 300,000 km" doesn't become "186,282 miles"). */
export function roundSig(x, s) {
  if (!x || !s) return x
  const m = 10 ** (Math.floor(Math.log10(Math.abs(x))) + 1 - s)
  return Math.round(x / m) * m
}
const sysOf = (o) => (o && o.system) || system
const withUnit = ([v, u]) => (u ? `${v}${u.startsWith('°') ? ' ' : ' '}${u}` : v)

// ---------- temperature ----------
/** [value, unit] for a temperature in °C, with an optional ± spread (also °C). A spread is a difference, so it converts by 1.8 only. */
export function tempParts(c, { spread, system: s } = {}) {
  const us = (s || system) === 'us'
  const v = us ? c * 1.8 + 32 : c
  const sp = spread ? ` ±${num(us ? spread * 1.8 : spread)}` : ''
  return [`${num(v)}${sp}`, us ? '°F' : '°C']
}
export const formatTemp = (c, o) => withUnit(tempParts(c, o))
/** A temperature difference (e.g. "swings of 10 °C"): no +32. */
export const formatTempDelta = (dc, o) => withUnit([num(sysOf(o) === 'us' ? dc * 1.8 : dc), sysOf(o) === 'us' ? '°F' : '°C'])

// ---------- wind and speed ----------
/** [value, unit] for a speed in m/s: mph (US) or m/s (metric), one decimal only below 10. */
export function windParts(ms, o = {}) {
  const us = sysOf(o) === 'us'
  let v = us ? ms * MPH_PER_MS : ms
  if (o.sig) v = roundSig(v, o.sig)
  return [num(v, Math.abs(v) < 10 && Math.round(Math.abs(v) * 10) % 10 !== 0 ? 1 : 0), us ? 'mph' : 'm/s']
}
export const formatWind = (ms, o) => withUnit(windParts(ms, o))
export const formatSpeed = formatWind

// ---------- distance and altitude ----------
const BIG = [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']]
function bigParts(v, unit) {
  for (const [n, w] of BIG) if (Math.abs(v) >= n) {
    const x = v / n
    return [num(x, Math.abs(x) < 10 ? 1 : 0).replace(/\.0$/, ''), `${w} ${unit}`]
  }
  return null
}
const plural = (v, one, many) => (v === '1' ? one : many)
/** [value, unit] for a distance or size in km: miles (feet below 1 mile) or km (m below 1 km). Big ones shortened: "444 million miles". */
export function distanceParts(km, o = {}) {
  const us = sysOf(o) === 'us'
  if (us) {
    let mi = km / KM_PER_MI
    if (Math.abs(mi) < 1 && mi !== 0) return feetParts(km, o)
    if (o.sig) mi = roundSig(mi, o.sig)
    const big = bigParts(mi, 'miles')
    if (big) return big
    const v = num(mi, Math.abs(mi) < 10 ? 1 : 0).replace(/\.0$/, '')
    return [v, o.short ? 'mi' : plural(v, 'mile', 'miles')]
  }
  let v = km
  if (Math.abs(v) < 1 && v !== 0) { const m = o.sig ? roundSig(v * 1000, o.sig) : v * 1000; return [num(m), 'm'] }
  if (o.sig) v = roundSig(v, o.sig)
  const big = bigParts(v, 'km')
  if (big) return big
  return [num(v, Math.abs(v) < 10 ? 1 : 0).replace(/\.0$/, ''), 'km']
}
function feetParts(km, o) {
  let ft = km * FT_PER_KM
  ft = o.sig ? roundSig(ft, o.sig) : Math.abs(ft) >= 1000 ? Math.round(ft / 10) * 10 : Math.round(ft)
  return [num(ft), o.short ? 'ft' : plural(num(ft), 'foot', 'feet')]
}
export const formatDistance = (km, o) => withUnit(distanceParts(km, o))
/** [value, unit] for a height or depth in km: feet below 5 miles, otherwise miles (US); m below 1 km, otherwise km (metric). */
export function altitudeParts(km, o = {}) {
  const us = sysOf(o) === 'us'
  if (us) {
    if (Math.abs(km / KM_PER_MI) < 5) {
      let ft = km * FT_PER_KM
      ft = o.sig ? roundSig(ft, o.sig) : Math.abs(ft) >= 1000 ? Math.round(ft / 100) * 100 : Math.round(ft)
      return [num(ft), o.short ? 'ft' : plural(num(ft), 'foot', 'feet')]
    }
    let mi = km / KM_PER_MI
    if (o.sig) mi = roundSig(mi, o.sig)
    const v = num(mi, Math.abs(mi) < 20 ? 1 : 0).replace(/\.0$/, '')
    return [v, o.short ? 'mi' : plural(v, 'mile', 'miles')]
  }
  if (Math.abs(km) < 1) return [num(o.sig ? roundSig(km * 1000, o.sig) : km * 1000), 'm']
  const v = o.sig ? roundSig(km, o.sig) : km
  return [num(v, Math.abs(v) < 10 ? 1 : 0).replace(/\.0$/, ''), 'km']
}
export const formatAltitude = (km, o) => withUnit(altitudeParts(km, o))

// ---------- pressure and gravity ----------
/**
 * Pressure in Pa. Other worlds keep Pa (thin air) or bar (thick air); `detail: true` adds psi in US mode.
 * `context: 'earth'` uses inHg (US) or hPa (metric).
 */
export function formatPressure(pa, o = {}) {
  const us = sysOf(o) === 'us'
  if (o.context === 'earth') return us ? `${num(pa / PA_PER_INHG, 2)} inHg` : `${num(pa / 100)} hPa`
  const base = pa >= 10000 ? `${num(pa / 1e5, pa >= 1e6 ? 0 : 2)} bar` : `${num(pa)} Pa`
  if (!us || !o.detail) return base
  const psi = pa / PA_PER_PSI
  return `${base} (${num(psi, psi < 1 ? 3 : psi < 10 ? 2 : 0)} psi)`
}
/** Gravity stays m/s², with the share of Earth's. */
export function formatGravity(ms2) {
  return `${num(ms2, 2)} m/s² (${num((ms2 / G_EARTH) * 100)}% of Earth's)`
}

// ---------- readings from the Conditions engine ----------
const NUM_RE = /(±\s?)?([−-])?(\d[\d,]*(?:\.\d+)?)/g
const toNum = (neg, n) => parseFloat(n.replace(/,/g, '')) * (neg ? -1 : 1)
/**
 * {display, unit} for a Conditions reading ({ display, unit, k?, spreadK? }), in the chosen system.
 * Readings are produced in SI-ish units (°C, K, m/s, Pa, bar); this converts at display time only.
 */
export function formatReading(r, o = {}) {
  const us = sysOf(o) === 'us'
  if (!r || !us || typeof r.display !== 'string') return { display: r?.display, unit: r?.unit }
  if (r.unit === '°C' || r.unit === 'K') {
    if (typeof r.k === 'number' && /^[−-]?\d+(\s±\d+)?$/.test(r.display)) {
      const [display, unit] = tempParts(r.k - 273.15, { spread: r.spreadK, system: 'us' })
      return { display, unit }
    }
    const toC = r.unit === 'K' ? (x) => x - 273.15 : (x) => x
    const display = r.display.replace(NUM_RE, (m, pm, neg, n) => (pm ? `±${num(toNum(neg, n) * 1.8)}` : num(toC(toNum(neg, n)) * 1.8 + 32)))
    return { display, unit: '°F' }
  }
  if (r.unit === 'm/s' || r.unit === 'km/h') {
    const f = r.unit === 'km/h' ? 1 / 3.6 : 1
    return { display: r.display.replace(NUM_RE, (m, pm, neg, n) => `${pm ? '±' : ''}${windParts(toNum(neg, n) * f, { system: 'us' })[0]}`), unit: 'mph' }
  }
  if (r.unit === 'km') {
    const parts = distanceParts(toNum(null, r.display.replace(/[−-]/, '')), { system: 'us' })
    return { display: parts[0], unit: parts[1] }
  }
  return { display: r.display, unit: r.unit }
}
/** What follows the unit: which way a wind blows (" westward"), or how a pressure compares (", 91 times Earth's"). */
export const suffixText = (r) => (!r.suffix ? '' : r.id === 'wind' ? ` ${r.suffix}` : `, ${r.suffix}`)
/** "12 °F", "235 mph", "−", for a reading. */
export function readingText(r, o) {
  const { display, unit } = formatReading(r, o)
  return `${display ?? ''}${unit ? (unit === '°' ? '' : ' ') + unit : ''}${suffixText(r)}`
}

// ---------- prose ----------
const N = '(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?'
const S = '[−\\-+]?'
const sigOf = (s) => {
  const d = s.replace(/[,−\-+]/g, '')
  const [i, f = ''] = d.split('.')
  const core = (f ? i.replace(/^0+/, '') + f : i.replace(/^0+/, '').replace(/0+$/, ''))
  return Math.max(3, core.length || 1)
}
const pn = (sgn, s) => parseFloat(s.replace(/,/g, '')) * (sgn === '−' || sgn === '-' ? -1 : 1)
const MULT = { thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12 }
const VERTICAL = /^[^.;]{0,14}\b(high|deep|tall|up|above|below|down|thick|overhead)\b/
const VERTICAL_BEFORE = /\b(rises?|rising|tall|high|height|heights|deep|depth|elevation|altitude)\b[^.;]{0,16}$/

const RULES = [
  // speeds first (so "m/s" is not read as metres)
  [new RegExp(`(${S})(${N})(?:\\s*(to|–|-)\\s*(${S})(${N}))?\\s?(m/s|km/h|km/s)(?!²)(?:\\s*\\([^)]*\\bmph\\))?`, 'g'), (m, s1, a, sep, s2, b, u) => {
    if (u === 'km/s') {
      const mi = (x) => num(roundSig(x / KM_PER_MI, sigOf(a)), x / KM_PER_MI < 10 ? 1 : 0)
      return `${s1 === '+' ? '+' : ''}${mi(pn(s1, a))}${b ? `${sep === '-' ? '–' : sep}${mi(pn(s2, b))}` : ''} miles per second`
    }
    const f = u === 'km/h' ? 1 / 3.6 : 1
    const one = (sg, x) => windParts(pn(sg, x) * f, { system: 'us', sig: sigOf(x) })[0]
    return `${s1 === '+' ? '+' : ''}${one(s1, a)}${b ? `${sep === ' to ' || sep === 'to' ? ' to ' : '–'}${one(s2, b)}` : ''} mph`
  }],
  // a ± spread is a difference: ×1.8, no +32
  [new RegExp(`±\\s?(${N})\\s?(°C|K\\b)`, 'g'), (m, a) => `±${num(roundSig(pn('', a) * 1.8, 2))} °F`],
  // kelvin and Celsius temperatures, with any "(… °F)" or "(… °C)" already beside them
  [new RegExp(`(${S})(${N})(?:\\s*(to|–)\\s*(${S})(${N}))?\\s?(°C|K\\b)(?:\\s*\\([^)]*(?:°F|°C)\\))?`, 'g'), (m, s1, a, sep, s2, b, u) => {
    const f = (sg, x) => { const c = pn(sg, x) - (u === 'K' ? 273.15 : 0); return num(roundSig(c * 1.8 + 32, u === 'K' ? Math.max(2, sigOf(x) - 1) : sigOf(x))) }
    const lead = s1 === '+' ? '+' : ''
    const fb = b ? f(s2, b) : ''
    return `${lead}${f(s1, a)}${b ? `${sep === 'to' || fb.startsWith(MINUS) ? ' to ' : '–'}${s2 === '+' ? '+' : ''}${fb}` : ''} °F`
  }],
  // kilometres, with an optional "million"/"billion" and any "(… mi)" or "(… ft)" already beside them
  [new RegExp(`(${S})(${N})(?:\\s*(to|–|-|and)\\s*(${N}))?(?:\\s+(thousand|million|billion|trillion))?\\s?(?:km|kilometres|kilometers)\\b(?![/²])(?:\\s*\\([^)]*\\b(?:mi|miles|ft|feet)\\))?`, 'g'), (m, s1, a, sep, b, mult, off, str) => {
    const k = MULT[mult] || 1
    const after = str.slice(off + m.length), before = str.slice(0, off)
    const parts = !mult && (VERTICAL.test(after) || VERTICAL_BEFORE.test(before)) ? altitudeParts : distanceParts
    const sig = sigOf(b && b.length > a.length ? b : a)
    const pa = parts(pn(s1, a) * k, { system: 'us', sig })
    if (!b) return `${s1 === '+' ? '+' : ''}${pa[0]} ${pa[1]}`
    const pb = parts(pn('', b) * k, { system: 'us', sig })
    const join = sep === 'and' ? ' and ' : sep === 'to' ? ' to ' : '–'
    return pa[1] === pb[1] ? `${pa[0]}${join}${pb[0]} ${pb[1]}` : `${pa.join(' ')}${join}${pb.join(' ')}`
  }],
  // loose amounts in words: "tens of kilometres", "a few kilometres"
  [/\b((?:tens|hundreds|thousands) of|a few) kilomet(?:re|er)s\b/g, (m, a) => `${a} miles`],
  // metres (heights, depths, sizes)
  [new RegExp(`(${S})(${N})(?:\\s*(to|–)\\s*(${N}))?\\s?(?:m|metres|meters)\\b(?![/²])(?:\\s*\\([^)]*\\b(?:ft|feet)\\))?`, 'g'), (m, s1, a, sep, b) => {
    const one = (sg, x) => altitudeParts(pn(sg, x) / 1000, { system: 'us', sig: sigOf(x) })
    const pa = one(s1, a)
    if (!b) return `${pa[0]} ${pa[1]}`
    const pb = one('', b)
    return `${pa[0]}${sep === 'to' ? ' to ' : '–'}${pb[0]} ${pb[1]}`
  }],
]
/** Convert metric quantities written inside prose ("about 45 km across", "−63 °C") to the chosen system. */
export function localizeText(text, o = {}) {
  if (typeof text !== 'string' || sysOf(o) !== 'us') return text
  let out = text
  for (const [re, fn] of RULES) out = out.replace(re, fn)
  return out
}
/** "3.71 m/s² (0.38 g)" → "3.71 m/s² (38% of Earth's)": gravity stays m/s², with its share of Earth's. */
export function gravityText(text) {
  if (typeof text !== 'string') return text
  return text.replace(/(\d+(?:\.\d+)?)\s?m\/s²(?:\s*\(\s*\d+(?:\.\d+)?\s?g\s*\))?/g, (m, a) => formatGravity(parseFloat(a)))
}

/** True for a reading in pascal (thin air), which also gets psi in the US detail line. */
export const isPascal = (u) => u === 'Pa'

/** What each system shows, for the Settings row. */
export const UNIT_LABELS = { us: '°F, mph, miles and feet', metric: '°C, m/s, kilometres and metres' }

/** Short alias for components: L(text). */
export const L = localizeText
