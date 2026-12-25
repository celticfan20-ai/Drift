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
import { getFpsCap, getPowerMode } from './power.js'
import { runStorm } from './storm.js'
import { drawnStats, frameProblem, frameStats, speedProblems, textProblems } from './checks.js'

const KEY = 'drift.test'
const DWELL = { quick: 2200, full: 10000, all: 5500 }
const STORM_N = 80
const WARM = '/station/jupiter' // looked at again at the very end: slower then means the phone got warm
const BUDGET_SEC = 165 // past this Quick only glances at what is left
const HEAT_SEC = 300
const NEUTRAL = '/worlds' // no canvas: what is still alive here was left behind

export const loadReport = () => { try { return JSON.parse(localStorage.getItem(KEY)) } catch { return null } }
const save = (r) => {
  try { localStorage.setItem(KEY, JSON.stringify(r)) } catch { try { localStorage.setItem(KEY, JSON.stringify({ ...r, problems: r.problems.map((p) => ({ ...p, shot: undefined })) })) } catch { /* full */ } }
}

let state = null // { label, i, n, left (minutes) } while running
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

// The scenes report every picture they draw here (probe.js). A picture can only be read in the moment it is drawn,
// so the black-screen check and the screenshots ask for one and get it from the next frame.
const rec = {
  times: [], want: null,
  frame(now) { this.times.push(now) },
  gpuEnd() { const w = this.want; if (w) { this.want = null; w() } },
  tier() {}, pass() {}, setIdle() {}, setInfo() {},
}
let small = null // the newest screenshot
/** Reads the picture on screen: { data } (24x48) or null if nothing was drawn within a second. */
const picture = () => new Promise((done) => {
  const t = setTimeout(() => { rec.want = null; done(null) }, 1000)
  rec.want = () => {
    clearTimeout(t)
    const c = mainCanvas(), g = c && grab(c, 24, 48), s = c && grab(c, 96, Math.round((96 * c.clientHeight) / Math.max(1, c.clientWidth)))
    small = s?.t.toDataURL('image/jpeg', 0.6)
    done(g)
  }
})

// A finger moving slowly over the picture, so the scene does its real work. Drift has its own; a globe is also zoomed.
async function lookAround(ms, sc) {
  const own = sc.path.startsWith('/drift?'), c = mainCanvas()
  probe.autoPan = own; probe.autoZoom = sc.path.startsWith('/globe')
  const send = (type, x, y) => c?.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 77, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, buttons: type === 'pointerup' ? 0 : 1 }))
  const at = (t) => [innerWidth * (0.5 + 0.35 * Math.sin(t / 700)), innerHeight * (0.45 + 0.06 * Math.sin(t / 1100))]
  const t0 = performance.now()
  if (!own) send('pointerdown', ...at(0))
  try {
    rec.times = []
    return await measure(ms, own ? null : () => send('pointermove', ...at(performance.now() - t0)))
  } finally {
    if (!own) { // back to where it began, slowly enough not to be a flick, so the view is not left on empty sky
      const from = at(performance.now() - t0), home = at(0)
      for (let k = 1; k <= 14; k++) { const e = Math.min(1, k / 9); send('pointermove', from[0] + (home[0] - from[0]) * e, from[1] + (home[1] - from[1]) * e); await frame() }
      send('pointerup', ...home)
    }
    probe.autoPan = probe.autoZoom = false
  }
}

// A still scene only draws while something moves, so its picture is taken while looking around.
const movingPicture = async (sc) => (await Promise.all([picture(), lookAround(500, sc)]))[0]

// Watch for errors and new WebGL contexts for the length of a run.
function install() {
  const errors = [], contexts = []
  const orig = { get: HTMLCanvasElement.prototype.getContext, err: console.error, cap: Element.prototype.setPointerCapture }
  Element.prototype.setPointerCapture = function (id) { if (id !== 77) orig.cap.call(this, id) } // the pretend finger cannot be captured
  const onErr = (e) => errors.push(String(e.message || e.type))
  const onRej = (e) => errors.push(String(e.reason?.message || e.reason))
  window.addEventListener('error', onErr)
  window.addEventListener('unhandledrejection', onRej)
  console.error = (...a) => { errors.push(a.map((x) => x?.message || String(x)).join(' ')); orig.err.apply(console, a) }
  HTMLCanvasElement.prototype.getContext = function (type, opts) {
    const gl = /webgl/.test(type)
    const ctx = orig.get.call(this, type, opts)
    if (gl && ctx && !contexts.some((c) => c.ctx === ctx)) contexts.push({ ctx, canvas: this })
    return ctx
  }
  return {
    errors, contexts,
    remove() {
      HTMLCanvasElement.prototype.getContext = orig.get
      Element.prototype.setPointerCapture = orig.cap
      console.error = orig.err
      window.removeEventListener('error', onErr)
      window.removeEventListener('unhandledrejection', onRej)
    },
  }
}

const mainCanvas = () => [...document.querySelectorAll('.page canvas:not(.jo-veil)')].map((c) => ({ c, a: c.clientWidth * c.clientHeight })).sort((a, b) => b.a - a.a)[0]?.c
function grab(c, w, h) {
  try {
    const t = document.createElement('canvas'); t.width = w; t.height = h
    const g = t.getContext('2d', { willReadFrequently: true })
    g.drawImage(c, 0, 0, w, h)
    return { t, data: g.getImageData(0, 0, w, h).data }
  } catch { return null }
}

const pathOf = (p) => p.split('?')[0]
function loadState(sc) {
  if (document.querySelector('.err-screen')) return 'error'
  if (document.querySelector('.scene-failed, .jv-loading .loading-note') && /could not/i.test(document.body.textContent)) return 'failed'
  const pg = document.querySelector('.page')
  if (!pg || pg.dataset.route !== pathOf(sc.path) || document.querySelector('.boot, .scene-loading:not(.done), .jv-loading')) return 'wait'
  if (sc.test === 'scene' && (!mainCanvas() || (sc.path.startsWith('/journey') && !window.__scene))) return 'wait'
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

async function measure(ms, each) {
  const dts = []
  let last = null
  const end = performance.now() + ms
  while (performance.now() < end && !stopped) {
    await frame()
    each?.()
    const now = performance.now()
    if (last != null) dts.push(now - last)
    last = now
  }
  return frameStats(dts)
}

async function open(sc, add, limit = 12000) { // software GL (ci) builds the 3D scenes far slower than a phone
  if (document.querySelector('.page')?.dataset.route === pathOf(sc.path)) { navigate(NEUTRAL); await sleep(600) } // the same screen again starts afresh
  if (sc.path.startsWith('/drift-lab')) limit = limit > 12000 ? 180000 : 30000 // it computes its whole atmosphere first: a second or so on a phone, 90 s in software
  rec.times = []
  const t0 = performance.now()
  navigate(sc.path)
  let s = 'wait'
  while (performance.now() - t0 < limit && !stopped) {
    await sleep(limit > 12000 ? 30 : 60)
    s = loadState(sc)
    if (s === 'ok' && sc.test === 'scene' && !rec.times.length) s = 'wait' // open means the first picture is there
    if (s !== 'wait') break
  }
  const ms = performance.now() - t0
  if (s === 'error') add(3, 'The screen crashed (error page)')
  else if (s === 'failed') add(3, 'Said it could not be loaded')
  else if (s === 'wait' && !stopped) add(3, `Stuck loading: still not ready after ${limit / 1000} s`)
  return { ok: s === 'ok', ms }
}

async function visit(sc, { mode, ci, watch, report, deadline }) {
  const add = (sev, msg, withShot) => report.problems.push({ sev, scene: sc.name, msg, shot: withShot && report.problems.filter((p) => p.shot).length < 8 ? small || undefined : undefined })
  const errAt = watch.errors.length, glAt = watch.contexts.length
  const rushed = mode === 'quick' && performance.now() > deadline
  const isScene = sc.test === 'scene'
  small = null
  const { ok, ms } = await open(sc, add, ci ? 40000 : 12000)
  if (ok && sc.tap) { document.querySelector(sc.tap)?.click(); await sleep(350) }
  if (ok) {
    if (isScene) window.dispatchEvent(new Event('drift:sound-start')) // turn this screen's sound on (silently)
    const weather = sc.path.startsWith('/weather/')
    const short = ci && mode === 'quick' // headless does not judge speed, so it only needs the screen to settle
    const run = isScene ? await perform(sc, short ? 150 : rushed ? 700 : DWELL[mode], short) : await measure(short ? 80 : weather ? 250 : 500)
    if (isScene) {
      let c, bad
      for (let i = 0; i < 4 && (i === 0 || bad); i++) { // a picture still arriving is not a black screen: look again for up to 6 s
        if (i) await sleep(1500)
        c = mainCanvas()
        const g = c && await movingPicture(sc)
        bad = g ? frameProblem(g.data, 24, 48) : 'none'
      }
      if (bad === 'black') add(3, 'Black screen', true)
      if (bad === 'none' && !ci) add(3, 'Nothing is drawn while looking around') // a slow test computer can take seconds for one picture
      if (bad === 'half') add(2, 'Half the screen is black', true)
      if (c) { const r = c.getBoundingClientRect(); if (r.width < innerWidth - 2 || r.height < innerHeight - 2) add(2, 'The picture does not fill the screen', true) }
      if (!ci) {
        for (const m of speedProblems({ ...run, load: ms }, getFpsCap())) add(1, m, /^Slow:/.test(m))
        if (run.froze > 600) add(1, `Froze for ${(run.froze / 1000).toFixed(1)} s after opening`)
      }
      report.scenes.push({ name: sc.name, load: Math.round(ms), fps: run.fps, worst: run.worstMs, late: run.late, soft: run.soft, still: run.still })
      if (mode === 'all') await insides(sc, { ci, add, report })
    }
    const text = document.querySelector('#root')?.innerText || ''
    for (const p of textProblems(text, 'us')) add(p.sev, p.msg, true)
    for (const m of textLayout()) add(1, `Text layout: ${m}`, true)
    for (const c of domChecks()) if (!c.pass && /^Layout/.test(c.name) && !/tap target/.test(c.detail)) add(1, c.detail.replace(/^\d+ issue\(s\): /, 'Layout: ').slice(0, 160), true)
    if (sc.tap) document.querySelector('.sheet-handle')?.click()
  }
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

// One scene: a moment of rest, then looking around. Speed is judged by the pictures drawn while looking around.
async function perform(sc, ms, short) {
  const wide = () => window.__scene?.stage?.sharpness?.().out
  const before = wide(), rest = await measure(short ? ms : ms * 0.27)
  const ticks = await lookAround(short ? ms : ms * 0.73, sc)
  const d = drawnStats(rec.times, getFpsCap()) || { ...ticks, fps: Math.min(ticks.fps, getFpsCap()), late: 0, still: true }, after = wide()
  return { ...d, froze: rest.worstMs, soft: before && after < before - 0.01 ? `softened ${before.toFixed(1)}x to ${after.toFixed(1)}x` : undefined }
}

// The other views inside a place ("Stand there", "Neptune", "Journey"...), each by its own button.
async function insides(sc, { ci, add, report }) {
  const buttons = () => [...document.querySelectorAll('.w-seg[aria-label="What to see"] button')]
  const names = buttons().slice(1).map((b) => b.textContent)
  const trip = [...document.querySelectorAll('.w-trip')].find((b) => b.textContent === 'Journey')
  for (const name of trip ? [...names, 'Journey'] : names) {
    if (stopped) return
    const label = `${sc.name}, ${name}`, bad = (sev, msg, s) => add(sev, `${name}: ${msg}`, s), t0 = performance.now()
    set({ ...state, label })
    ;(name === 'Journey' ? [...document.querySelectorAll('.w-trip')].find((b) => b.textContent === name) : buttons().find((b) => b.textContent === name))?.click()
    await sleep(150)
    while (document.querySelector('.scene-loading:not(.done)') && performance.now() - t0 < (ci ? 40000 : 12000) && !stopped) await sleep(60)
    if (document.querySelector('.scene-loading:not(.done)')) { if (!stopped) bad(3, 'Stuck loading'); return }
    const load = performance.now() - t0, run = await perform(sc, ci ? 150 : 4000, ci)
    let g = await movingPicture(sc), wrong = g && frameProblem(g.data, 24, 48)
    if (!g || wrong === 'black') { await sleep(2000); g = await movingPicture(sc); wrong = g && frameProblem(g.data, 24, 48) }
    if (wrong === 'black') bad(3, 'Black screen', true)
    if (!g && !ci) bad(3, 'Nothing is drawn while looking around')
    if (!ci) for (const m of speedProblems({ ...run, load }, getFpsCap())) bad(1, m, /^Slow:/.test(m))
    report.scenes.push({ name: label, load: Math.round(load), fps: run.fps, worst: run.worstMs, late: run.late, soft: run.soft, still: run.still })
  }
}

function dataChecks(report) {
  for (const w of WEATHER_WORLDS) {
    try { for (const r of conditions(w, conditionsSite(siteFor(w)), new Date())) if (/wind/i.test(r.id) && typeof r.value === 'number' && r.value < 0) report.problems.push({ sev: 2, scene: `Weather: ${w}`, msg: `Negative wind speed in the data (${r.value})` }) } catch (e) { report.problems.push({ sev: 3, scene: `Weather: ${w}`, msg: `Weather data failed: ${e.message}` }) }
  }
}

async function session(title, total, fn, extra) {
  if (state) return null
  stopped = false
  const report = {
    status: 'running', title, at: Date.now(), phone: phone(), done: 0, total, seconds: 0, problems: [], scenes: [], notes: [], current: '',
    version: typeof __VERSION__ !== 'undefined' ? __VERSION__ : 'dev', commit: typeof __COMMIT__ !== 'undefined' ? __COMMIT__ : 'dev', // eslint-disable-line no-undef
  }
  Object.assign(report, extra)
  const { units, sound } = report.was = extra?.was || { units: getUnits(), sound: localStorage.getItem('drift.sound') }
  window.__quickTest = true
  setUnits('us')
  localStorage.setItem('drift.sound', 'on')
  testAudio(true)
  const watch = install()
  probe.rec = rec
  let lock = null
  try { lock = await navigator.wakeLock?.request('screen') } catch { /* not allowed */ }
  const onVis = async () => { if (!document.hidden) try { lock = await navigator.wakeLock?.request('screen') } catch { /* no */ } }
  document.addEventListener('visibilitychange', onVis)
  try { await fn(report, watch) } catch (e) { report.problems.push({ sev: 3, scene: 'Tester', msg: `The test itself failed: ${e.message}` }) } finally {
    document.removeEventListener('visibilitychange', onVis)
    lock?.release?.()
    watch.remove()
    probe.rec = null
    testAudio(false)
    putBack({ units, sound })
    report.status = 'done'
    report.stopped = stopped
    report.seconds = Math.round((Date.now() - report.at) / 1000) + (report.before || 0)
    save(report)
    set(null)
    navigate('/perf')
    window.__quickTest = false
    window.__testReport = report
  }
  return report
}

/** Roughly how long these screens take on a phone, with the further views inside them, then `end` minutes for the closing checks. */
export const minutes = (list, end = 1.5) => Math.ceil(list.reduce((t, s) => t + (s.test === 'scene' ? 13 : 1.2), 0) / 60 + end)
const TITLES = { quick: 'Quick test', full: 'Full test', all: 'Test of everything' }
const visible = () => new Promise((r) => { if (!document.hidden) return r(); const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); r() } }; document.addEventListener('visibilitychange', f) })

/** from: a report cut short by a crash or reload; the test carries on after the screen it was on. */
export function runTest(mode = 'quick', { ci = false, only, from } = {}) {
  const list = scenes(mode).filter((s) => !only || only.some((k) => s.path.includes(k)))
  const all = mode === 'all', extras = all && !only ? 2 : 0, total = list.length + extras
  const start = from ? Math.min(from.done + 1, list.length) : 0
  const extra = { mode, ...(from && { problems: from.problems, scenes: from.scenes, done: start, before: (from.before || 0) + from.seconds }) }
  return session(TITLES[mode], total, async (report, watch) => {
    const deadline = performance.now() + BUDGET_SEC * 1000
    const heap0 = performance.memory?.usedJSHeapSize
    const step = (label, i) => { report.current = label; save(report); set({ label, i, n: total, left: all ? minutes(list.slice(i), i > list.length ? 0.4 : 1.5) : 0 }) }
    let away = false
    const onHide = () => { if (document.hidden) away = true }
    document.addEventListener('visibilitychange', onHide)
    try {
      if (!from) dataChecks(report)
      for (let i = start; i < list.length && !stopped; i++) {
        step(list[i].name, i)
        for (let go = 0; go < 3; go++) { // the phone was locked or another app was opened: that visit says nothing, so do it again
          await visible()
          away = false
          const keep = [report.problems.length, report.scenes.length]
          await visit(list[i], { mode, ci, watch, report, deadline })
          if (!away || stopped) break
          report.problems.length = keep[0]; report.scenes.length = keep[1]
        }
        report.done = i + 1
      }
    } finally { document.removeEventListener('visibilitychange', onHide) }
    if (extras && !stopped) {
      step('Fast switching between screens', list.length)
      probe.rec = null
      const res = await runStorm({ n: STORM_N, stop: () => stopped, onProgress: (k, n) => set({ ...state, label: `Fast switching between screens ${k}/${n}` }) })
      probe.rec = rec
      if (!stopped) { report.problems.push(...res.failures.map((m) => ({ sev: 3, scene: 'Fast switching', msg: m.slice(0, 160) }))); report.done++ }
    }
    if (extras && !stopped) {
      step('Is the phone still fast when warm?', list.length + 1)
      const sc = list.find((s) => s.path === WARM), first = report.scenes.find((s) => s.name === sc.name)
      navigate(NEUTRAL); await sleep(1500)
      const { ok } = await open(sc, (sev, msg) => report.problems.push({ sev, scene: sc.name, msg }), ci ? 40000 : 12000)
      if (ok) {
        const run = await perform(sc, ci ? 150 : 15000, ci)
        if (first && !ci) {
          report.notes.push(`${sc.name} at the start and when warm: ${first.fps} → ${run.fps} frames a second`)
          if (run.fps < first.fps * 0.85) report.problems.push({ sev: 2, scene: sc.name, msg: `Slows down when the phone is warm: ${first.fps} → ${run.fps} frames a second` })
        }
      }
      report.done++
    }
    if (all && report.scenes.length) {
      const cap = getFpsCap(), good = report.scenes.filter((s) => s.fps >= cap * 0.8).length, opens = report.scenes.map((s) => s.load).sort((a, b) => a - b)
      report.notes.unshift(`${good} of ${report.scenes.length} views ran smoothly (aim: ${cap} frames a second, power setting "${getPowerMode()}")`, `Usually opens in ${(opens[opens.length >> 1] / 1000).toFixed(1)} s, slowest ${(opens.at(-1) / 1000).toFixed(1)} s`)
    }
    if (heap0) {
      const mb = (x) => Math.round(x / 1048576)
      const heap1 = performance.memory.usedJSHeapSize
      report.notes.push(`Memory: ${mb(heap0)} → ${mb(heap1)} MB`)
      if (mb(heap1 - heap0) > 200) report.problems.push({ sev: 1, scene: 'All screens', msg: `Memory grew by ${mb(heap1 - heap0)} MB during the test` })
    }
  }, extra)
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

function putBack({ units, sound }) { setUnits(units); if (sound == null) localStorage.removeItem('drift.sound'); else localStorage.setItem('drift.sound', sound) }

/** A report left "running" means the app reloaded or crashed mid-test: that is the finding. */
export function recoverReport() {
  const r = loadReport()
  if (r?.status !== 'running' || state) return r
  r.status = 'done'
  r.stopped = r.crashed = true
  if (r.was) putBack(r.was)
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
