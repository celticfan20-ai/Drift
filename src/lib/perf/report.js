import { TESTS } from './session.js'
import { throttleDrop } from './stats.js'

const f1 = (x) => (x == null || Number.isNaN(x) ? 'n/a' : x.toFixed(1))
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
const sign = (n) => (n > 0 ? `+${n}` : `${n}`)

/** The reading taken before / after a test, as "85%→83% (−2) · warmth 2→3". */
export function deltaText(r) {
  const b = r.before, a = r.after
  const bits = []
  if (b?.battery != null || a?.battery != null) {
    bits.push(`battery ${b?.battery ?? '?'}%→${a?.battery ?? '?'}%` + (b?.battery != null && a?.battery != null ? ` (${sign(a.battery - b.battery)})` : ''))
  }
  if (b?.warmth != null || a?.warmth != null) bits.push(`warmth ${b?.warmth ?? '?'}→${a?.warmth ?? '?'} of 5`)
  return bits.join(' · ') || 'no battery/warmth readings'
}

/** Does the run show the phone slowing down? Used to suggest Battery saver. */
export function throttleVerdict(results) {
  const notes = []
  for (const t of TESTS) {
    const r = results[t.id]
    if (!r || !r.frames) continue
    const drop = throttleDrop(r.sliceFps)
    if (drop != null && drop > 0.2) notes.push(`${t.name}: fps fell ${Math.round(drop * 100)}% over the run`)
    else if (['a', 'b', 'c'].includes(t.id) && r.avgFps < 24) notes.push(`${t.name}: averaged only ${f1(r.avgFps)} fps`)
  }
  return notes
}

export function buildReport(cur, meta = {}) {
  const d = cur.device || {}
  const L = []
  L.push(`DRIFT PERFORMANCE REPORT · ${new Date(cur.startedAt).toISOString().replace('T', ' ').slice(0, 16)} UTC`)
  L.push(`build ${meta.commit || 'dev'} (${meta.built || '?'}) · power mode: ${meta.power || '30'}`)
  L.push(`UA: ${d.ua}`)
  L.push(`screen ${d.screen} · viewport ${d.viewport} · devicePixelRatio ${d.dpr} · ${d.standalone ? 'installed app' : 'browser tab'}`)
  L.push(`WebGL: ${d.renderer} · ${d.webgl2 ? 'WebGL2' : 'WebGL1'} · max texture ${d.maxTexture} · GPU timer ${d.gpuTimer ? 'yes' : 'no'}`)
  L.push(`cores ${d.cores ?? '?'} · memory ${d.memoryGb ?? '?'} GB · rAF ${d.rafHz} Hz · Low Power Mode: ${d.lowPowerGuess}`)
  if (d.battery) L.push(`Battery API: ${d.battery.level}% ${d.battery.charging ? 'charging' : 'not charging'}`)
  for (const t of TESTS) {
    const r = cur.results[t.id]
    if (!r) continue
    L.push('')
    L.push(`--- ${t.id}. ${t.name} · ${mmss(r.durationSec)} of ${mmss(r.plannedSec)}${r.reason === 'stopped' ? ' (stopped early)' : r.reason === 'interrupted' ? ' (interrupted: page reloaded)' : ''} ---`)
    L.push(`drawn frames: ${r.frames} (${f1(r.drawsPerSec)} per second over the run) · idle gaps >1s: ${r.gaps}`)
    L.push(`fps avg ${f1(r.avgFps)} · 1% low ${f1(r.low1Fps)} · frame ms p50 ${f1(r.p50Ms)} p95 ${f1(r.p95Ms)} · long frames >50ms: ${r.longFrames} of ${r.frames}`)
    L.push(`GPU ms: ${r.gpuAvgMs == null ? (r.gpuSupported ? 'no samples' : 'timer not available') : `avg ${f1(r.gpuAvgMs)} p95 ${f1(r.gpuP95Ms)}`}`)
    if (r.passes) L.push(`GPU by pass (synced samples, n=${r.passes.n}): clouds ${f1(r.passes.cloudMs)} ms · main sky+particles ${f1(r.passes.mainMs)} ms`)
    const rn = r.render || {}
    if (rn.canvas) L.push(`render: pixelRatio ${rn.pixelRatio} · canvas ${rn.canvas}${rn.cloudBuf ? ` · cloud buffer ${rn.cloudBuf} · tier ${rn.tier} (${rn.steps}/${rn.lightSteps} steps)` : ''}${rn.fpsCap ? ` · fps cap ${rn.fpsCap}` : ''}`)
    if (r.tiers?.length) L.push(`tier/quality changes: ${r.tiers.map((x) => `${mmss(x.t)} ${x.why}${x.tier != null ? ` t${x.tier}` : ''} pr${x.pixelRatio}${x.cloudBuf ? ` buf ${x.cloudBuf}` : ''}`).join(' → ')}`)
    if (r.sliceFps?.length) L.push(`fps per 30s: ${r.sliceFps.map((x) => x.toFixed(0)).join(', ')}`)
    if (r.hiddenSec) L.push(`page hidden for ${r.hiddenSec}s during the run`)
    L.push(deltaText(r))
  }
  const th = throttleVerdict(cur.results)
  L.push('')
  L.push(th.length ? `THROTTLING SIGNS: ${th.join('; ')}` : 'throttling signs: none seen')
  if (cur.notes) L.push(`notes: ${cur.notes}`)
  return L.join('\n')
}
