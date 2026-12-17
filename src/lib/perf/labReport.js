import { AB_VARIANTS, byWorst, diffRuns, heatRisk, mmss, riskLabel, soakDrop } from './plan.js'
import { sparkText } from './stats.js'

// The paste-able report for a finished (or stopped) plan. Plain text, failures first.
const f1 = (x) => (x == null || Number.isNaN(x) ? 'n/a' : x.toFixed(1))
const ICON = { red: 'RED  ', amber: 'AMBER', green: 'ok   ' }

/** Results of a plan as rows sorted failures first. Extras (heat/ab/leak) are included as rows too. */
export function rows(plan) {
  return Object.entries(plan.results || {}).map(([key, r]) => ({ key, ...r, level: r.verdict?.level || 'green', reasons: r.verdict?.reasons || [] })).sort(byWorst)
}
export const counts = (rs) => ({ red: rs.filter((r) => r.level === 'red').length, amber: rs.filter((r) => r.level === 'amber').length, green: rs.filter((r) => r.level === 'green').length })

export function abTable(plan) {
  const rs = AB_VARIANTS.map((v) => ({ v, r: Object.entries(plan.results || {}).find(([k]) => k.endsWith(`:ab:${v.id}`))?.[1] })).filter((x) => x.r)
  if (!rs.length) return null
  const risk = heatRisk(rs.map((x) => ({ drawsPerSec: x.r.drawsPerSec, pixels: x.r.pixels })))
  return rs.map((x, i) => ({ id: x.v.id, label: x.v.label, avg: x.r.avgFps, low1: x.r.low1Fps, p95: x.r.p95Ms, draws: x.r.drawsPerSec, pixels: x.r.pixels, gpuMs: x.r.gpuAvgMs, risk: risk[i], riskLabel: riskLabel(risk[i]) }))
}

export function buildLabReport(plan, meta = {}, { prevRun = null, curRun = null } = {}) {
  const d = plan.device || {}
  const rs = rows(plan)
  const c = counts(rs)
  const L = []
  const when = new Date(plan.startedAt).toISOString().replace('T', ' ').slice(0, 16)
  const dur = plan.finishedAt ? Math.round((plan.finishedAt - plan.startedAt) / 1000) : null
  L.push(`DRIFT PERF LAB · ${plan.suite} · ${when} UTC${dur ? ` · ${mmss(dur)}` : ''}${plan.stopped ? ' · STOPPED EARLY (partial)' : ''}`)
  L.push(`${c.red} red · ${c.amber} amber · ${c.green} ok of ${rs.length} checks (${plan.idx}/${plan.steps.length} steps run)`)
  L.push(`build ${meta.commit || 'dev'} (${meta.built || '?'}) · ${d.standalone ? 'installed app (PWA)' : 'Safari/browser tab'} · ${d.ios ? 'iOS' : 'not iOS'} · ${meta.deviceShort || ''}`)
  L.push(`UA: ${d.ua}`)
  L.push(`screen ${d.screen} · viewport ${d.viewport} · DPR ${d.dpr} · cores ${d.cores ?? '?'} · mem ${d.memoryGb ?? '?'} GB · rAF ${d.rafHz} Hz · Low Power Mode: ${d.lowPowerGuess}`)
  L.push(`GPU: ${d.renderer} · ${d.webgl2 ? 'WebGL2' : 'WebGL1'} · max texture ${d.maxTexture} · GPU timer ${d.gpuTimer ? 'yes' : 'no'}`)
  const b0 = d.battery, b1 = plan.batteryEnd
  L.push(b0 || b1 ? `battery: ${b0 ? `${b0.level}%${b0.charging ? ' charging' : ''}` : '?'} -> ${b1 ? `${b1.level}%${b1.charging ? ' charging' : ''}` : '?'}` : 'battery/thermal: not available in this browser (iOS Safari has no Battery or thermal API)')

  const bad = rs.filter((r) => r.level !== 'green')
  L.push('')
  if (bad.length) {
    L.push('== FAILURES AND WARNINGS ==')
    for (const r of bad) {
      L.push(`${ICON[r.level]} ${r.name}`)
      for (const x of r.reasons) L.push(`        - ${x}`)
    }
  } else L.push('== no failures or warnings ==')

  const heat = rs.find((r) => r.kind === 'heat')
  if (heat) {
    const s = heat.soak || soakDrop(heat.sliceFps, 5)
    L.push('')
    L.push(`== HEAT SOAK · ${heat.name} · ${mmss(heat.durationSec || 0)} ==`)
    L.push(s ? `fps minute 1: ${f1(s.first)} -> last minute: ${f1(s.last)} (${s.dropPct > 0 ? '-' : '+'}${Math.abs(s.dropPct)}%)${s.dropPct > 20 ? '  THROTTLING' : ''}` : 'too short for a minute-1 vs last-minute comparison')
    if (heat.sliceFps?.length) L.push(`fps every 5 s: ${sparkText(heat.sliceFps)}  (${f1(Math.min(...heat.sliceFps))}..${f1(Math.max(...heat.sliceFps))})`)
    L.push(`tier changes: ${heat.tiers?.length ? heat.tiers.map((x) => `${mmss(x.t)} ${x.why}${x.tier != null ? ` t${x.tier}` : ''}`).join(' -> ') : 'none'}`)
    L.push(`GPU frame cost: ${heat.gpuAvgMs != null ? `avg ${f1(heat.gpuAvgMs)} ms (p95 ${f1(heat.gpuP95Ms)})` : 'not available (no EXT_disjoint_timer_query)'}`)
  }
  const ab = abTable(plan)
  if (ab) {
    L.push('')
    L.push(`== TIER A/B · ${rs.find((r) => r.kind === 'ab')?.name?.replace(/ \[.*/, '')} · 60 s each ==`)
    L.push('tier                          fps    1%low  draws/s  heat risk (estimate)')
    for (const r of ab) L.push(`${r.label.padEnd(30)}${f1(r.avg).padStart(5)}  ${f1(r.low1).padStart(6)}  ${f1(r.draws).padStart(7)}  ${r.riskLabel} (${r.risk})`)
    L.push('heat risk = draws per second x canvas pixels, relative to the hottest tier. It is a proxy, not a temperature.')
  }

  const diffs = diffRuns(prevRun, curRun)
  if (diffs.length) { L.push(''); L.push('== CHANGES SINCE LAST RUN =='); for (const x of diffs) L.push(x.text) }

  L.push('')
  L.push('== ALL CHECKS ==  (fps avg / 1% low / 0.1% low / p50 / p95 / p99 ms / long>50 / hitch>100)')
  for (const r of rs.filter((x) => x.kind === 'perf' || x.kind == null)) {
    if (r.onDemand) { L.push(`${ICON[r.level]} ${r.name}: on-demand (draws only when something changes) · ${r.draws ?? 0} draws${r.drawMsAvg != null ? ` · ${f1(r.drawMsAvg)} ms/draw avg, ${f1(r.drawMsP95)} p95` : ' · 0 fps is a pass'}`); continue }
    L.push(`${ICON[r.level]} ${r.name}: ${f1(r.avgFps)} / ${f1(r.low1Fps)} / ${f1(r.low01Fps)} / ${f1(r.p50Ms)} / ${f1(r.p95Ms)} / ${f1(r.p99Ms)} / ${r.longFrames ?? 'n/a'} / ${r.hitches ?? 'n/a'} · draws ${f1(r.drawsPerSec)}/s ${sparkText(r.spark?.slice(0, 40))}`)
    const rn = r.render || {}
    if (rn.canvas) L.push(`        render: pixelRatio ${rn.pixelRatio} · canvas ${rn.canvas}${rn.tier != null ? ` · tier ${rn.tier}` : ''}${rn.fpsCap ? ` · cap ${rn.fpsCap}` : ''}`)
  }
  const leak = rs.filter((r) => r.kind === 'leak')
  for (const r of leak) L.push(`${ICON[r.level]} ${r.name}: ${r.visual?.[0]?.detail || ''}`)

  const detail = rs.filter((r) => r.level !== 'green')
  if (detail.length) {
    L.push('')
    L.push('== DETAILS FOR FAILURES ==')
    for (const r of detail) {
      L.push(`-- ${r.name}`)
      for (const v of r.visual || []) L.push(`   ${v.skipped ? 'skip' : v.pass ? 'pass' : 'FAIL'} ${v.name}: ${v.detail}`)
      for (const e of (r.lab?.errors || []).slice(0, 6)) L.push(`   ${e.kind}${e.count > 1 ? ` x${e.count}` : ''}: ${e.msg}`)
      for (const e of r.lab?.gl?.shaderErrors || []) L.push(`   shader: ${e}`)
      for (const n of (r.lab?.net || []).slice(0, 4)) L.push(`   net ${n.status || 'FAILED'} ${n.ms}ms ${n.url}`)
      if (r.lab?.gl) L.push(`   GL: ${r.lab.gl.renderer || '?'} · textures ${r.lab.gl.live?.Texture} (${r.lab.gl.texMB} MB est.) · contexts ${r.lab.gl.liveContexts}/${r.lab.gl.contexts} · lost ${r.lab.gl.lost}`)
      if (r.lab?.memory) L.push(`   JS heap ${r.lab.memory.usedMB} MB`)
    }
  }
  L.push('')
  L.push('not measured on iPhone: battery %, thermal state, GPU ms (usually), JS heap; Low Power Mode is guessed from the rAF rate.')
  return L.join('\n')
}

/** The same data as JSON (for pasting into tools). Raw frame arrays are not included. */
export function buildLabJson(plan, meta = {}) {
  const strip = (r) => { const rest = { ...r }; delete rest.dts; delete rest.rawThumbs; return rest }
  return JSON.stringify({ meta, suite: plan.suite, startedAt: plan.startedAt, finishedAt: plan.finishedAt, stopped: plan.stopped, device: plan.device, batteryEnd: plan.batteryEnd, results: Object.fromEntries(Object.entries(plan.results).map(([k, r]) => [k, strip(r)])) }, null, 1)
}
