// Parsers and merge logic for real Mars rover weather, from NASA's PDS Atmospheres node (atmos.nmsu.edu).
// Pure functions: the network lives in api/mars-latest.js (server) and roverData.js (browser). Tested on real file subsamples.
//
// Perseverance MEDA (PDS4 CSV, one sol per file, header row):
//   derived  WE__<sol>___________DER_PS____...P01.CSV  columns SCLK,LMST,LTST,PRESSURE (Pa),PRESSURE_UNCERTAINTY,TRANSDUCER
//   calibrated WE__<sol>___________CAL_ATS___...P01.CSV columns SCLK,LMST,LTST,ATS_LOCAL_TEMP1..5 (K)
// Curiosity REMS MODRDR (PDS3 .TAB, no header, 40 comma columns, text fields quoted; order from LABEL/MODRDR6.FMT):
//   0 TIMESTAMP 1 LMST 2 LTST 3 HORIZONTAL_WIND_SPEED(m/s) ... 11 BOOM1_LOCAL_AIR_TEMP 13 BOOM2_LOCAL_AIR_TEMP 15 AMBIENT_TEMP(K) ... 37 PRESSURE(Pa)
// Missing values: empty, 9999999999 (MEDA) or -999 / UNK / NULL (REMS).

const BAD = (v) => !Number.isFinite(v) || v >= 9e8 || v <= -900

export function stats(values) {
  const v = values.filter((x) => !BAD(x))
  if (!v.length) return null
  let min = Infinity, max = -Infinity, sum = 0
  for (const x of v) { if (x < min) min = x; if (x > max) max = x; sum += x }
  return { n: v.length, min, max, mean: sum / v.length }
}
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] }
/** "01900M10:46:08.776" -> 10.77 (hours). */
export const lmstHours = (s) => { const m = /M(\d\d):(\d\d):(\d\d)/.exec(s || ''); return m ? +m[1] + m[2] / 60 + m[3] / 3600 : NaN }

function splitCsvLine(line) {
  const out = []
  let cur = '', q = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === '"') q = !q
    else if (c === ',' && !q) { out.push(cur.trim()); cur = '' }
    else cur += c
  }
  out.push(cur.trim())
  return out
}

/** MEDA CSV -> array of row objects keyed by header (names upper-cased, spaces to underscores). */
export function parseMedaCsv(text) {
  const lines = text.split(/\r?\n/).filter(Boolean)
  const head = splitCsvLine(lines[0]).map((h) => h.toUpperCase().replace(/\s+/g, '_'))
  return { head, rows: lines.slice(1).map(splitCsvLine) }
}

/** Pressure summary of one MEDA derived pressure file. */
export function summarizeMedaPressure(text) {
  const { head, rows } = parseMedaCsv(text)
  const ip = head.indexOf('PRESSURE'), il = head.indexOf('LMST')
  if (ip < 0) return null
  const vals = rows.map((r) => (r[ip] === '' ? NaN : +r[ip]))
  const st = stats(vals)
  if (!st) return null
  const hrs = rows.map((r, i) => (BAD(vals[i]) ? NaN : lmstHours(r[il]))).filter(Number.isFinite)
  return { minPa: st.min, maxPa: st.max, meanPa: st.mean, n: st.n, lmstFrom: Math.min(...hrs), lmstTo: Math.max(...hrs) }
}

/** Air-temperature summary of one MEDA calibrated ATS file: per row the median of the RSM sensors 1-3 that report. */
export function summarizeMedaAirTemp(text) {
  const { head, rows } = parseMedaCsv(text)
  const idx = [1, 2, 3].map((k) => head.indexOf(`ATS_LOCAL_TEMP${k}`)).filter((i) => i >= 0)
  const il = head.indexOf('LMST')
  if (!idx.length) return null
  const vals = [], hrs = []
  for (const r of rows) {
    const v = idx.map((i) => (r[i] === '' ? NaN : +r[i])).filter((x) => !BAD(x) && x > 100 && x < 400)
    if (v.length) { vals.push(median(v)); hrs.push(lmstHours(r[il])) }
  }
  const st = stats(vals)
  if (!st) return null
  const h = hrs.filter(Number.isFinite)
  return { minK: st.min, maxK: st.max, meanK: st.mean, n: st.n, lmstFrom: Math.min(...h), lmstTo: Math.max(...h) }
}

/** REMS MODRDR .TAB -> pressure, air temperature and (if any) wind summary. */
export function summarizeRemsTab(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim())
  const air = [], press = [], wind = []
  const hrs = []
  for (const l of lines) {
    const c = splitCsvLine(l)
    if (c.length < 38) continue
    const t = +c[15], p = +c[37], w = +c[3]
    air.push(BAD(t) ? +c[11] : t); press.push(p); wind.push(w); hrs.push(lmstHours(c[1]))
  }
  const A = stats(air), P = stats(press), W = stats(wind)
  const h = hrs.filter(Number.isFinite)
  return {
    airTemp: A && { minK: A.min, maxK: A.max, meanK: A.mean, n: A.n },
    pressure: P && { minPa: P.min, maxPa: P.max, meanPa: P.mean, n: P.n },
    wind: W && { minMs: W.min, maxMs: W.max, meanMs: W.mean, n: W.n },
    lmstFrom: h.length ? Math.min(...h) : null, lmstTo: h.length ? Math.max(...h) : null,
  }
}

/** Highest-numbered "sol_NNNN/" or "SOLNNNNN/" or block directory name in an Apache index page. */
export function lastDir(html, re) {
  const all = [...html.matchAll(re)].map((m) => m[1])
  if (!all.length) return null
  return all.sort((a, b) => (parseInt(a.match(/\d+/)[0], 10) - parseInt(b.match(/\d+/)[0], 10)) || a.localeCompare(b)).pop()
}

const SOL_MS = 88775244
const LANDING = { perseverance: Date.UTC(2021, 1, 18, 20, 43, 38), curiosity: Date.UTC(2012, 7, 6, 5, 17, 57) }
/** Approximate UTC date of a mission sol (± about a day: a sol is not a UTC day). */
export const solToDate = (rover, sol) => new Date(LANDING[rover] + sol * SOL_MS)

const MAX_AGE_DAYS = 240 // PDS releases lag 3-5 months; beyond this we say "no recent rover data"
export const roverAgeDays = (s, nowMs) => (nowMs - new Date(s.date).getTime()) / 86400000
export const isStale = (s, nowMs) => !s || !s.ok || roverAgeDays(s, nowMs) > MAX_AGE_DAYS

const ROVER_FOR = { jezero: 'perseverance', gale: 'curiosity' }
export const roverForSite = (key) => ROVER_FOR[key]
const ROVER_NAME = { perseverance: 'Perseverance', curiosity: 'Curiosity' }
const c = (k) => k - 273.15
const dateStr = (d) => new Date(d).toISOString().slice(0, 10)

/**
 * Insert LATEST rover readings after the matching TYPICAL ones. Fresh enough only (see MAX_AGE_DAYS); otherwise the
 * readings are returned unchanged, so the card silently shows TYPICAL values.
 */
export function mergeRoverReadings(base, summary, nowMs = Date.now()) {
  if (isStale(summary, nowMs)) return base
  const who = ROVER_NAME[summary.rover]
  const date = summary.date
  const cov = (a) => (a?.lmstFrom != null ? ` Covers ${Math.floor(a.lmstFrom)}:00 to ${Math.ceil(a.lmstTo)}:00 local time.` : '')
  const out = []
  for (const r of base) {
    out.push(r)
    if (r.id === 'temp' && summary.airTemp) {
      const a = summary.airTemp
      out.push({ id: 'rover-temp', label: `Air temperature, ${who} sol ${summary.sol}`, value: Math.round(c(a.meanK)), display: `${Math.round(c(a.minK))} to ${Math.round(c(a.maxK))}`.replace(/-/g, '−'), unit: '°C', tag: 'LATEST', date, note: `Measured by ${who}.${cov(a)}`, plain: 'A real measurement from the rover’s own thermometers on that sol, over the hours it was listening.', how: `${who} ${summary.rover === 'perseverance' ? 'MEDA' : 'REMS'} air temperature, NASA PDS Atmospheres node. Released in batches, so it is months old. Mars data here is not live.` })
    }
    if (r.id === 'pressure' && summary.pressure) {
      const p = summary.pressure
      out.push({ id: 'rover-pressure', label: `Pressure, ${who} sol ${summary.sol}`, value: Math.round(p.meanPa), display: `${Math.round(p.minPa)} to ${Math.round(p.maxPa)}`, unit: 'Pa', tag: 'LATEST', date, note: `Measured by ${who}.${cov(p)}`, plain: 'The real air pressure at the rover on that sol.', how: `${who} pressure sensor, NASA PDS Atmospheres node. Not live.` })
    }
    if (r.id === 'wind') {
      const w = summary.wind
      out.push(w && w.n > 0
        ? { id: 'rover-wind', label: `Wind, ${who} sol ${summary.sol}`, value: Math.round(w.meanMs * 10) / 10, display: `${w.meanMs.toFixed(1)} (up to ${w.maxMs.toFixed(1)})`, unit: 'm/s', tag: 'LATEST', date, note: `Measured by ${who}.`, plain: 'Real wind at the rover on that sol.', how: `${who} wind sensor, NASA PDS Atmospheres node. Not live.` }
        : { id: 'rover-wind', label: `Wind, ${who}`, value: 'No recent data', display: 'No recent data', unit: '', tag: 'LATEST', note: 'The rover’s wind sensor has no usable recent record in the public archive.', plain: 'So the wind above stays a typical value.', how: 'The latest public files hold no valid wind values.' })
    }
  }
  return out
}

/** Real numbers the sky viewer can use (wind only; no dust opacity is available in the archive's summaries). */
export function roverSkyInput(summary, nowMs = Date.now()) {
  if (isStale(summary, nowMs) || !summary.wind || !(summary.wind.n > 0)) return null
  return { windMs: summary.wind.meanMs, date: summary.date }
}
