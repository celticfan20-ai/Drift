// SWITCH STORM: hammer the router the way a nervous thumb does (random gaps, mid-load, back/forward,
// double taps) and assert that the app comes out clean. Runs in the page, so the same code is the
// one-tap iPhone test in /perf and the headless CI test (scripts/switch-storm.mjs).
import { navigate } from '../router.js'
import { getErrors, clearErrors } from '../errors.js'
import { stats, memory } from '../gl/contexts.js'

import { scenes } from '../../appRoutes.js'

export const ROUTES = [...new Set(scenes('full').filter((s) => !s.tap).map((s) => s.path.split('?')[0])), '/perf']
export const IPHONE_N = 150

// small deterministic PRNG so a failing run can be replayed
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Pure planning of the actions, so it can be unit-tested. */
export function planStorm({ n = IPHONE_N, seed = 1, routes = ROUTES, gap = [60, 600] } = {}) {
  const r = rng(seed), out = []
  for (let i = 0; i < n; i++) {
    const x = r()
    const kind = x < 0.7 ? 'go' : x < 0.82 ? 'back' : x < 0.9 ? 'forward' : 'double'
    out.push({ kind, to: routes[Math.floor(r() * routes.length)], wait: Math.round(gap[0] + r() * (gap[1] - gap[0])) })
  }
  return out
}

async function settled(route, timeout = 20000) {
  const t0 = performance.now()
  while (performance.now() - t0 < timeout) {
    const pg = document.querySelector('.page')
    if (pg && pg.dataset.route === route && !document.querySelector('.err-screen') && !document.querySelector('.boot')) return true
    await sleep(100)
  }
  return false
}

function canvasBlank(c) {
  // a canvas that cannot be read (WebGL, no preserved buffer) is judged by the drawn frame count instead of pixels
  try {
    const t = document.createElement('canvas'); t.width = t.height = 16
    const g = t.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, 16, 16)
    const d = g.getImageData(0, 0, 16, 16).data
    let mx = 0, mn = 255
    for (let i = 0; i < d.length; i += 4) { const l = d[i] + d[i + 1] + d[i + 2]; mx = Math.max(mx, l); mn = Math.min(mn, l) }
    return mx < 6 // pure black
  } catch { return false }
}

// WebGL buffers are only readable in the frame they were drawn: look at up to 40 frames for one that has pixels
async function anyFrameDrawn(c) {
  for (let i = 0; i < 40; i++) {
    const ok = await new Promise((r) => requestAnimationFrame(() => r(!canvasBlank(c))))
    if (ok) return true
  }
  return false
}

// GPU object counts once the scene has stopped loading (unchanged for 1.5 s), so a slow phone is not mistaken for a leak
async function steadyMemory(max = 15000) {
  let was = '', since = performance.now()
  for (const t0 = since; performance.now() - t0 < max && performance.now() - since < 1500; await sleep(100)) { const k = JSON.stringify(memory()); if (k !== was || k === 'null') { was = k; since = performance.now() } }
  return memory()
}

export async function runStorm({ n = IPHONE_N, seed = 1, routes = ROUTES, gap = [60, 600], finalRoute = '/station', onProgress, stop } = {}) {
  const res = { n, seed, startedAt: Date.now(), ok: false, failures: [], errors: [], maxLive: 0, memory: null, baseline: null }
  const unhandled = []
  const onRej = (e) => unhandled.push(String(e.reason?.message || e.reason))
  const onErr = (e) => unhandled.push(String(e.message))
  window.addEventListener('unhandledrejection', onRej)
  window.addEventListener('error', onErr)
  try {
    // baseline: the final route visited calmly
    navigate(finalRoute)
    if (!(await settled(finalRoute))) res.failures.push(`baseline: ${finalRoute} never settled`)
    res.baseline = await steadyMemory()
    clearErrors()
    const sample = setInterval(() => { res.maxLive = Math.max(res.maxLive, stats().live) }, 50)
    const steps = planStorm({ n, seed, routes, gap })
    let i = 0
    for (const st of steps) {
      if (stop?.()) break
      if (st.kind === 'back') history.back()
      else if (st.kind === 'forward') history.forward()
      else if (st.kind === 'double') { navigate(st.to); await sleep(40); navigate(st.to) }
      else navigate(st.to)
      await sleep(st.wait)
      onProgress?.(++i, n)
    }
    navigate(finalRoute)
    const okFinal = await settled(finalRoute, 30000)
    const settledMemory = await steadyMemory()
    clearInterval(sample)
    res.maxLive = Math.max(res.maxLive, stats().live)
    res.live = stats().live
    res.memory = settledMemory
    res.errors = getErrors().map((e) => `${e.source}: ${e.message}`)
    res.unhandled = unhandled
    if (!okFinal) res.failures.push(`final route ${finalRoute} did not show its page`)
    if (document.querySelector('.err-screen')) res.failures.push('error screen is showing')
    if (document.querySelector('.boot')) res.failures.push('stuck on the loading screen')
    const cv = document.querySelector('.page canvas')
    if (!cv) res.failures.push('no canvas on the final screen')
    else if (!(await anyFrameDrawn(cv))) res.failures.push('blank canvas on the final screen')
    if (res.errors.length) res.failures.push(`${res.errors.length} error(s): ${res.errors.slice(0, 3).join(' | ')}`)
    if (unhandled.length) res.failures.push(`${unhandled.length} uncaught error(s)/rejection(s): ${unhandled.slice(0, 3).join(' | ')}`)
    if (res.live > 1) res.failures.push(`${res.live} live WebGL contexts at the end`)
    if (res.maxLive > 1) res.failures.push(`up to ${res.maxLive} live WebGL contexts during the storm`)
    if (res.baseline && res.memory && (res.memory.textures > res.baseline.textures + 1 || res.memory.geometries > res.baseline.geometries + 2)) res.failures.push(`GPU objects grew: textures ${res.baseline.textures}->${res.memory.textures}, geometries ${res.baseline.geometries}->${res.memory.geometries}`)
    res.ok = res.failures.length === 0
  } finally {
    window.removeEventListener('unhandledrejection', onRej)
    window.removeEventListener('error', onErr)
    res.finishedAt = Date.now()
    try { localStorage.setItem('drift.storm', JSON.stringify(res)) } catch { /* full */ }
    window.__stormResult = res
  }
  return res
}

export const lastStorm = () => { try { return JSON.parse(localStorage.getItem('drift.storm') || 'null') } catch { return null } }
