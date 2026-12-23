// The tester: visits every screen in appRoutes.js inside the running app and writes down what is wrong.
// Nothing here runs until a button is pressed. Results are saved after every screen, so a crash or reload
// mid-test is itself reported.
import { useSyncExternalStore } from 'react'
import { navigate } from '../router.js'
import { scenes } from '../../appRoutes.js'
import { stats } from '../gl/contexts.js'
import { activeSounds, testAudio } from '../../audio/engine.js'
import { getUnits, setUnits } from '../units.js'
import { conditions } from '../conditions/index.js'
import { conditionsSite, siteFor } from '../conditions/sites.js'
import { WEATHER_WORLDS } from '../../ui/layout/routes.js'
import { probe } from './probe.js'
import { domChecks } from './detectors.js'
import { frameProblem, frameStats, textProblems } from './checks.js'

const KEY = 'drift.test'
const DWELL = { quick: 2200, full: 10000 }
const BUDGET_SEC = 165 // past this Quick only glances at what is left
const HEAT_SEC = 300
const NEUTRAL = '/worlds' // no canvas: what is still alive here was left behind

export const loadReport = () => { try { return JSON.parse(localStorage.getItem(KEY)) } catch { return null } }
const save = (r) => {
  try { localStorage.setItem(KEY, JSON.stringify(r)) } catch { try { localStorage.setItem(KEY, JSON.stringify({ ...r, problems: r.problems.map((p) => ({ ...p, shot: undefined })) })) } catch { /* full */ } }
}

let state = null // { label, i, n, left } while running
const subs = new Set()
const set = (s) => { state = s; subs.forEach((f) => f()) }
export const useRun = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => state)
let stopped = false
export const stopRun = () => { stopped = true }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const frame = () => new Promise((r) => { const t = setTimeout(r, 500); requestAnimationFrame(() => { clearTimeout(t); r() }) })

function phone() {
  const ua = navigator.userAgent
  const os = /OS (\d+)[_.](\d+)/.exec(ua)
  const dev = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Headless/.test(ua) ? 'headless' : /Android/.test(ua) ? 'Android' : 'computer'
  const app = navigator.standalone || matchMedia('(display-mode: standalone)').matches ? 'installed app' : 'browser tab'
  return `${dev}${os ? ` iOS ${os[1]}.${os[2]}` : ''} · ${innerWidth}x${innerHeight} @${window.devicePixelRatio || 1}x · ${app}`
}

// Watch for errors and new WebGL contexts for the length of a run. Contexts keep their drawing buffer while
// testing, so a frame can be read back at any time (black-screen check and screenshots).
function install() {
  const errors = [], contexts = []
  const orig = { get: HTMLCanvasElement.prototype.getContext, err: console.error }
  const onErr = (e) => errors.push(String(e.message || e.type))
  const onRej = (e) => errors.push(String(e.reason?.message || e.reason))
  window.addEventListener('error', onErr)
  window.addEventListener('unhandledrejection', onRej)
  console.error = (...a) => { errors.push(a.map((x) => x?.message || String(x)).join(' ')); orig.err.apply(console, a) }
  HTMLCanvasElement.prototype.getContext = function (type, opts) {
    const gl = /webgl/.test(type)
    const ctx = orig.get.call(this, type, gl ? { ...opts, preserveDrawingBuffer: true } : opts)
    if (gl && ctx && !contexts.some((c) => c.ctx === ctx)) contexts.push({ ctx, canvas: this })
    return ctx
  }
  return {
    errors, contexts,
    remove() {
      HTMLCanvasElement.prototype.getContext = orig.get
      console.error = orig.err
      window.removeEventListener('error', onErr)
      window.removeEventListener('unhandledrejection', onRej)
    },
  }
}

const mainCanvas = () => [...document.querySelectorAll('.page canvas')].map((c) => ({ c, a: c.clientWidth * c.clientHeight })).sort((a, b) => b.a - a.a)[0]?.c
function grab(c, w, h) {
  try {
    const t = document.createElement('canvas'); t.width = w; t.height = h
    const g = t.getContext('2d', { willReadFrequently: true })
    g.drawImage(c, 0, 0, w, h)
    return { t, data: g.getImageData(0, 0, w, h).data }
  } catch { return null }
}
const shot = () => { const c = mainCanvas(); if (!c) return undefined; const g = grab(c, 96, Math.round((96 * c.clientHeight) / Math.max(1, c.clientWidth))); return g?.t.toDataURL('image/jpeg', 0.6) }

const pathOf = (p) => p.split('?')[0]
function loadState(sc) {
  if (document.querySelector('.err-screen')) return 'error'
  if (document.querySelector('.scene-failed, .jv-loading .loading-note') && /could not/i.test(document.body.textContent)) return 'failed'
  const pg = document.querySelector('.page')
  if (!pg || pg.dataset.route !== pathOf(sc.path) || document.querySelector('.boot, .scene-loading:not(.done), .jv-loading')) return 'wait'
  if (sc.test === 'scene' && !mainCanvas()) return 'wait'
  return 'ok'
}

// Text that is cut off, runs off the side, or sits on other text.
function textLayout() {
  const out = []
  const items = []
  for (const el of document.querySelectorAll('#root *')) {
    if (items.length > 250) break
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1) || el.closest('.quick-bar, .gpin, .v-pin, svg')) continue
    const cs = getComputedStyle(el), r = el.getBoundingClientRect()
    if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.1 || r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight) continue
    const words = el.textContent.trim().slice(0, 24)
    let side = false
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) side = true
    if (!side && (r.right > innerWidth + 2 || r.left < -2)) out.push(`"${words}" runs off the side of the screen`)
    if (el.scrollWidth > el.clientWidth + 2 && /hidden|clip/.test(cs.overflowX) && cs.textOverflow !== 'ellipsis') out.push(`"${words}" is cut off`)
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    if (top && (el === top || el.contains(top))) items.push({ el, r, words, box: el.closest('.dock, .psheet, .sheet, .tb, .screen, .page') })
  }
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j]
    if (a.box !== b.box || a.el.contains(b.el) || b.el.contains(a.el) || a.el.parentElement === b.el.parentElement) continue
    const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top)
    if (x > 3 && y > 3 && x * y > 0.3 * Math.min(a.r.width * a.r.height, b.r.width * b.r.height)) out.push(`"${a.words}" and "${b.words}" overlap`)
  }
  return [...new Set(out)].slice(0, 2)
}

async function measure(ms) {
  const dts = []
  let last = null
  const end = performance.now() + ms
  while (performance.now() < end && !stopped) {
    await frame()
    const now = performance.now()
    if (last != null) dts.push(now - last)
    last = now
  }
  return frameStats(dts)
}

async function open(sc, add, limit = 12000) { // software GL (ci) builds the 3D scenes far slower than a phone
  const t0 = performance.now()
  navigate(sc.path)
  let s = 'wait'
  while (performance.now() - t0 < limit && !stopped) {
    await sleep(limit > 12000 ? 30 : 60)
    s = loadState(sc)
    if (s !== 'wait') break
  }
  const ms = performance.now() - t0
  if (s === 'error') add(3, 'The screen crashed (error page)')
  else if (s === 'failed') add(3, 'Said it could not be loaded')
  else if (s === 'wait' && !stopped) add(3, `Stuck loading: still not ready after ${limit / 1000} s`)
  return { ok: s === 'ok', ms }
}

async function visit(sc, { mode, ci, watch, report, deadline }) {
  const add = (sev, msg, withShot) => report.problems.push({ sev, scene: sc.name, msg, shot: withShot && report.problems.filter((p) => p.shot).length < 8 ? shot() : undefined })
  const errAt = watch.errors.length, glAt = watch.contexts.length
  const rushed = mode === 'quick' && performance.now() > deadline
  const isScene = sc.test === 'scene'
  probe.autoPan = probe.autoZoom = isScene && sc.path.startsWith('/globe')
  const { ok, ms } = await open(sc, add, ci ? 40000 : 12000)
  if (ok && sc.tap) { document.querySelector(sc.tap)?.click(); await sleep(350) }
  if (ok) {
    if (isScene) window.dispatchEvent(new Event('drift:sound-start')) // turn this screen's sound on (silently)
    const weather = sc.path.startsWith('/weather/')
    const short = ci && mode === 'quick' // headless does not judge speed, so it only needs the screen to settle
    const fs = await measure(isScene ? (short ? 150 : rushed ? 700 : DWELL[mode]) : short ? 80 : weather ? 250 : 500)
    if (isScene) {
      let c, bad
      for (let i = 0; i < 4 && (i === 0 || bad); i++) { // a picture still arriving is not a black screen: look again for up to 6 s
        if (i) await sleep(2000)
        c = mainCanvas()
        const g = c && grab(c, 24, 48)
        bad = g && frameProblem(g.data, 24, 48)
      }
      if (bad === 'black') add(3, 'Black screen', true)
      if (bad === 'half') add(2, 'Half the screen is black', true)
      if (c) { const r = c.getBoundingClientRect(); if (r.width < innerWidth - 2 || r.height < innerHeight - 2) add(2, 'The picture does not fill the screen', true) }
      if (!ci) {
        if (fs.fps && fs.fps < 24) add(1, `Slow: ${fs.fps} frames a second`, true)
        if (fs.worstMs > 600) add(1, `Froze for ${(fs.worstMs / 1000).toFixed(1)} s`)
        if (ms > 6000) add(1, `Slow to open: ${(ms / 1000).toFixed(1)} s`)
      }
      report.scenes.push({ name: sc.name, load: Math.round(ms), fps: fs.fps, worst: fs.worstMs })
    }
    const text = document.querySelector('#root')?.innerText || ''
    for (const p of textProblems(text, 'us')) add(p.sev, p.msg, true)
    for (const m of textLayout()) add(1, `Text layout: ${m}`, true)
    for (const c of domChecks()) if (!c.pass && /^Layout/.test(c.name) && !/tap target/.test(c.detail)) add(1, c.detail.replace(/^\d+ issue\(s\): /, 'Layout: ').slice(0, 160), true)
    if (sc.tap) document.querySelector('.sheet-handle')?.click()
  }
  probe.autoPan = probe.autoZoom = false
  if (isScene && !ok) { navigate(NEUTRAL); await sleep(1400); watch.contexts.splice(glAt) }
  if (isScene && ok) {
    navigate(NEUTRAL)
    const held = () => watch.contexts.slice(glAt).some((c) => !c.ctx.isContextLost()) || stats().live > 0
    await sleep(ci ? 100 : 350)
    for (let i = 0; i < 30 && (held() || activeSounds() > 0); i++) await sleep(100) // sound takes about a second to fade out
    if (held()) add(2, 'Graphics memory not released after leaving')
    if (activeSounds() > 0) add(2, 'Sound still playing after leaving')
    watch.contexts.splice(glAt)
  }
  for (const m of [...new Set(watch.errors.slice(errAt))].slice(0, 2)) add(3, `JavaScript error: ${m.slice(0, 140)}`)
}

function dataChecks(report) {
  for (const w of WEATHER_WORLDS) {
    try { for (const r of conditions(w, conditionsSite(siteFor(w)), new Date())) if (/wind/i.test(r.id) && typeof r.value === 'number' && r.value < 0) report.problems.push({ sev: 2, scene: `Weather: ${w}`, msg: `Negative wind speed in the data (${r.value})` }) } catch (e) { report.problems.push({ sev: 3, scene: `Weather: ${w}`, msg: `Weather data failed: ${e.message}` }) }
  }
}

async function session(title, total, fn) {
  if (state) return null
  stopped = false
  const report = {
    status: 'running', title, at: Date.now(), phone: phone(), done: 0, total, seconds: 0, problems: [], scenes: [], notes: [], current: '',
    version: typeof __VERSION__ !== 'undefined' ? __VERSION__ : 'dev', commit: typeof __COMMIT__ !== 'undefined' ? __COMMIT__ : 'dev', // eslint-disable-line no-undef
  }
  const units = getUnits()
  const sound = localStorage.getItem('drift.sound')
  window.__quickTest = true
  setUnits('us')
  localStorage.setItem('drift.sound', 'on')
  testAudio(true)
  const watch = install()
  let lock = null
  try { lock = await navigator.wakeLock?.request('screen') } catch { /* not allowed */ }
  const onVis = async () => { if (!document.hidden) try { lock = await navigator.wakeLock?.request('screen') } catch { /* no */ } }
  document.addEventListener('visibilitychange', onVis)
  try { await fn(report, watch) } catch (e) { report.problems.push({ sev: 3, scene: 'Tester', msg: `The test itself failed: ${e.message}` }) } finally {
    document.removeEventListener('visibilitychange', onVis)
    lock?.release?.()
    watch.remove()
    testAudio(false)
    setUnits(units)
    if (sound == null) localStorage.removeItem('drift.sound'); else localStorage.setItem('drift.sound', sound)
    report.status = 'done'
    report.stopped = stopped
    report.seconds = Math.round((Date.now() - report.at) / 1000)
    save(report)
    set(null)
    navigate('/perf')
    window.__quickTest = false
    window.__testReport = report
  }
  return report
}

export function runTest(mode = 'quick', { ci = false, only } = {}) {
  const list = scenes(mode).filter((s) => !only || only.some((k) => s.path.includes(k)))
  return session(mode === 'full' ? 'Full test' : 'Quick test', list.length, async (report, watch) => {
    const deadline = performance.now() + BUDGET_SEC * 1000
    const heap0 = performance.memory?.usedJSHeapSize
    dataChecks(report)
    for (let i = 0; i < list.length && !stopped; i++) {
      report.current = list[i].name
      save(report)
      set({ label: list[i].name, i, n: list.length })
      await visit(list[i], { mode, ci, watch, report, deadline })
      report.done = i + 1
    }
    if (heap0) {
      const mb = (x) => Math.round(x / 1048576)
      const heap1 = performance.memory.usedJSHeapSize
      report.notes.push(`Memory: ${mb(heap0)} → ${mb(heap1)} MB`)
      if (mb(heap1 - heap0) > 200) report.problems.push({ sev: 1, scene: 'All screens', msg: `Memory grew by ${mb(heap1 - heap0)} MB during the test` })
    }
  })
}

/** One heavy scene for five minutes. `battery` is the % before, typed by the user (Safari cannot read it). */
export function runHeat(path, battery) {
  const sc = scenes('full').find((s) => s.path === path)
  if (!sc) return null
  return session(`Heat check: ${sc.name}`, 1, async (report, watch) => {
    const add = (sev, msg) => report.problems.push({ sev, scene: sc.name, msg })
    const { ok } = await open(sc, add)
    if (!ok) return
    const slices = []
    const t0 = performance.now()
    probe.autoPan = sc.path.startsWith('/globe')
    while (!stopped && performance.now() - t0 < HEAT_SEC * 1000) {
      const left = Math.ceil(HEAT_SEC - (performance.now() - t0) / 1000)
      set({ label: `Heat check, leave it alone · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`, i: HEAT_SEC - left, n: HEAT_SEC })
      slices.push((await measure(Math.min(30000, left * 1000))).fps)
    }
    probe.autoPan = false
    report.done = 1
    if (battery !== '' && battery != null) report.batteryBefore = Number(battery)
    report.notes.push(`Frames a second every 30 s: ${slices.join(' ')}`)
    const first = slices[0], last = slices.at(-1)
    if (slices.length > 2 && first && last < first * 0.8) add(2, `Slowed down with heat: ${first} → ${last} frames a second`)
    for (const m of [...new Set(watch.errors)].slice(0, 3)) add(3, `JavaScript error: ${m.slice(0, 140)}`)
  })
}

/** A report left "running" means the app reloaded or crashed mid-test: that is the finding. */
export function recoverReport() {
  const r = loadReport()
  if (r?.status !== 'running' || state) return r
  r.status = 'done'
  r.stopped = true
  r.seconds = Math.round((Date.now() - r.at) / 1000)
  r.problems.push({ sev: 3, scene: r.current || 'unknown screen', msg: 'The app reloaded or crashed here' })
  save(r)
  return r
}
export function saveBatteryAfter(r, pct) {
  const notes = r.notes.filter((n) => !n.startsWith('Battery'))
  notes.push(`Battery: ${r.batteryBefore ?? '?'}% → ${pct}%${r.batteryBefore != null && pct !== '' ? ` (used ${r.batteryBefore - Number(pct)}% in ${Math.round(r.seconds / 60)} min)` : ''}`)
  const next = { ...r, notes }
  save(next)
  return next
}
