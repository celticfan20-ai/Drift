// Pure checks and the report for the Quick test (unit-tested in checks.test.js).

/** Metric units that should never be on screen in US mode. Pa, bar and m/s² are kept on purpose (units.js). */
const METRIC = /\d\s?(?:°\s?C\b|m\/s(?![²2\w])|km\/h\b|km\b|kilomet(?:er|re)s?\b|met(?:er|re)s\b|kg\b)/
const NEG_WIND = /(?:^|[^\d\s]\s*)[−-]\s?\d+(?:\.\d+)?\s?(?:mph|m\/s(?![²2])|km\/h)/
const BAD = /\b(NaN|undefined|Infinity)\b|\[object /
const around = (t, m) => t.slice(Math.max(0, m.index - 20), m.index + m[0].length + 10).replace(/\s+/g, ' ').trim()

export function textProblems(text, units = 'us') {
  const out = []
  const hit = (re, sev, msg) => { const m = re.exec(text); if (m) out.push({ sev, msg: `${msg}: "${around(text, m)}"` }) }
  if (units === 'us') hit(METRIC, 2, 'Metric units showing in US mode')
  hit(NEG_WIND, 2, 'Negative wind speed')
  hit(BAD, 2, 'Broken value on screen')
  return out
}

/** rgba of a w×h thumbnail → 'black', 'half' (bottom half pure black, top not) or null. */
export function frameProblem(rgba, w, h) {
  const stat = (y0, y1) => {
    let lo = 255, hi = 0, sum = 0
    for (let i = y0 * w * 4; i < y1 * w * 4; i += 4) { const l = (rgba[i] + rgba[i + 1] + rgba[i + 2]) / 3; if (l < lo) lo = l; if (l > hi) hi = l; sum += l }
    return { range: hi - lo, mean: sum / ((y1 - y0) * w), hi }
  }
  const all = stat(0, h)
  if (all.hi < 6) return 'black'
  const top = stat(0, h >> 1), bot = stat(h >> 1, h)
  const dead = (s) => s.hi < 3
  if (dead(bot) && top.mean > 25) return 'half' // a black TOP is just an airless sky
  return null
}

/** fps (median) and the longest gap, from frame intervals in ms. */
export function frameStats(dts) {
  if (!dts.length) return { fps: 0, worstMs: 0 }
  const s = [...dts].sort((a, b) => a - b)
  return { fps: Math.round(1000 / s[s.length >> 1]), worstMs: Math.round(s.at(-1)) }
}

/** How a scene ran while the view was moving. times: when each picture was drawn (ms); cap: how many a second it aims for. */
export function drawnStats(times, cap) {
  const d = times.slice(1).map((t, i) => t - times[i])
  if (d.length < 5) return null
  const span = times.at(-1) - times[0]
  return { fps: Math.round((1000 * d.length) / span), late: Math.round((100 * d.filter((x) => x > 1500 / cap).length) / d.length), worstMs: Math.round(Math.max(...d)) }
}
/** What is wrong with those numbers, in words. */
export function speedProblems({ fps, worstMs, load }, cap) {
  const out = []
  if (fps && fps < cap * 0.8) out.push(`Slow: ${fps} frames a second (should be ${cap})`)
  if (worstMs > 300) out.push(`Hitched for ${(worstMs / 1000).toFixed(1)} s while looking around`)
  if (load > 6000) out.push(`Slow to open: ${(load / 1000).toFixed(1)} s`)
  return out
}
export const slowestFirst = (scenes) => [...scenes].sort((a, b) => a.fps - b.fps || b.worst - a.worst || (b.load || 0) - (a.load || 0))
export const speedText = (s) => `${s.load ? `opens ${(s.load / 1000).toFixed(1)} s · ` : ''}${s.fps} fps · longest pause ${(s.worst / 1000).toFixed(2)} s${s.late > 5 ? ` · ${s.late}% late` : ''}${s.soft ? ` · picture ${s.soft}` : ''}${s.still ? ' · hardly redraws' : ''}`

const SEV = { 3: 'BROKEN', 2: 'WRONG', 1: 'ROUGH' }
/** Worst first; the same message from several scenes is one line. */
export function rankProblems(problems) {
  const by = new Map()
  for (const p of problems) {
    const k = `${p.sev}|${p.msg.replace(/: ".*"$/, '').replace(/\d+(\.\d+)?/g, '#')}`
    const g = by.get(k)
    if (!g) by.set(k, { ...p, scenes: [p.scene] })
    else { if (!g.scenes.includes(p.scene)) g.scenes.push(p.scene); g.shot ||= p.shot }
  }
  return [...by.values()].sort((a, b) => b.sev - a.sev || b.scenes.length - a.scenes.length)
}
export const headline = (ranked) => (ranked.length ? `${ranked.length} problem${ranked.length > 1 ? 's' : ''}` : 'PASS')
const where = (g) => (g.scenes.length > 3 ? `${g.scenes.slice(0, 3).join(', ')} +${g.scenes.length - 3} more` : g.scenes.join(', '))
export const problemText = (g) => `[${SEV[g.sev]}] ${where(g)}: ${g.msg}`.slice(0, 220)

export const MAX_LINES = 60
/** The text for "Copy report". */
export function textReport(r) {
  const ranked = rankProblems(r.problems || [])
  const head = [
    `Drift ${r.version} (${r.commit}) · ${r.title}${r.stopped ? ' · STOPPED EARLY' : ''}`,
    r.phone,
    `${new Date(r.at).toISOString().slice(0, 16).replace('T', ' ')} UTC · ${r.done}/${r.total} screens in ${r.seconds}s`,
    headline(ranked),
    ...(r.notes || []),
  ]
  const room = MAX_LINES - head.length - 1
  const body = ranked.slice(0, room).map((g, i) => `${i + 1}. ${problemText(g)}`)
  if (ranked.length > room) body.push(`… and ${ranked.length - room} smaller ones`)
  const speed = r.mode === 'all' && r.scenes?.length ? ['', 'Speed, slowest first:', ...slowestFirst(r.scenes).map((s) => `${s.name}: ${speedText(s)}`)] : []
  return [...head, ...body, ...speed].join('\n')
}
