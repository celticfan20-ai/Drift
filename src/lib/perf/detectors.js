// Visual / layout bug detectors. The maths is pure (unit-tested); the DOM gatherers at the bottom feed it.
// Every detector returns { name, pass, detail, value? }.

// ---------- pure maths ----------
/** Luminance stats of a 32x32 RGBA thumbnail. range = brightest minus darkest texel. */
export function thumbStats(rgba) {
  const n = rgba.length / 4
  let sum = 0, sum2 = 0, lo = 255, hi = 0
  for (let i = 0; i < n; i++) {
    const y = 0.2126 * rgba[i * 4] + 0.7152 * rgba[i * 4 + 1] + 0.0722 * rgba[i * 4 + 2]
    sum += y; sum2 += y * y; if (y < lo) lo = y; if (y > hi) hi = y
  }
  const mean = sum / n
  return { mean, std: Math.sqrt(Math.max(0, sum2 / n - mean * mean)), range: hi - lo }
}
export function blankCanvas(rgba) {
  if (!rgba) return { name: 'Blank canvas', pass: true, detail: 'no frame could be read back (skipped)', skipped: true }
  const s = thumbStats(rgba)
  const pass = s.range >= 4
  return { name: 'Blank canvas', pass, value: Math.round(s.range * 10) / 10, detail: pass ? `contrast range ${s.range.toFixed(0)} (mean ${s.mean.toFixed(0)})` : `near-uniform frame (range ${s.range.toFixed(1)}, mean ${s.mean.toFixed(0)})${s.mean < 3 ? ': all black' : ''}` }
}
/** Gaps between a canvas box and the viewport (px). */
export function viewportCoverage(rect, vw, vh, tol = 2) {
  const gaps = { left: rect.left, top: rect.top, right: vw - rect.right, bottom: vh - rect.bottom }
  const bad = Object.entries(gaps).filter(([, v]) => v > tol).map(([k, v]) => `${k} ${Math.round(v)}px`)
  return { name: 'Full viewport', pass: bad.length === 0, detail: bad.length ? `canvas leaves a gap: ${bad.join(', ')} (canvas ${Math.round(rect.width)}x${Math.round(rect.height)} in ${vw}x${vh})` : `canvas ${Math.round(rect.width)}x${Math.round(rect.height)} covers ${vw}x${vh}` }
}
/** Mean absolute difference (0..255) between two same-size RGBA thumbnails, alpha ignored. */
export function frameDiff(a, b) {
  let d = 0
  const n = a.length / 4
  for (let i = 0; i < n; i++) d += Math.abs(a[i * 4] - b[i * 4]) + Math.abs(a[i * 4 + 1] - b[i * 4 + 1]) + Math.abs(a[i * 4 + 2] - b[i * 4 + 2])
  return d / (n * 3)
}
export const GRAIN_LIMIT = 6 // the Mars views carry a deliberate ±0.6% per-pixel grain; at the lowered pixel cap (1.35) its 32x32 thumbnail difference reads 4.3-5.1, so 4 was a false red
export function grain(a, b, limit = GRAIN_LIMIT) {
  if (!a || !b) return { name: 'Grain / flicker', pass: true, detail: 'fewer than two frames drawn: nothing to compare (static)', skipped: true }
  const v = frameDiff(a, b)
  return { name: 'Grain / flicker', pass: v <= limit, value: Math.round(v * 100) / 100, detail: `mean frame-to-frame difference ${v.toFixed(2)} of 255 (limit ${limit})` }
}

const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
export const relLum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
export function contrastRatio(fg, bg) {
  const a = relLum(fg), b = relLum(bg)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}
/** "rgba(1,2,3,0.5)" / "rgb(1 2 3 / 50%)" / "color(srgb ...)" -> [r,g,b,a] 0..255 / 0..1, or null. */
export function parseColor(str) {
  if (!str) return null
  const m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+)(%?))?\s*\)/.exec(str)
  if (m) return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : m[5] ? +m[4] / 100 : +m[4]]
  const c = /color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)/.exec(str)
  return c ? [+c[1] * 255, +c[2] * 255, +c[3] * 255, c[4] === undefined ? 1 : +c[4]] : null
}
export const over = (fg, bg) => { const a = fg[3] ?? 1; return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a), 1] }
/** WCAG AA: 4.5 for body text, 3 for large text (>= 24 px, or >= 18.66 px bold). */
export const aaLimit = (px, weight) => (px >= 24 || (px >= 18.66 && weight >= 700) ? 3 : 4.5)
/** items: [{text, ratio, px, weight}] -> detector result listing the worst offenders. */
export function legibility(items) {
  const bad = items.filter((i) => i.ratio < aaLimit(i.px, i.weight)).sort((a, b) => a.ratio - b.ratio)
  return { name: 'Text legibility (WCAG AA)', pass: bad.length === 0, value: bad.length, detail: bad.length ? `${bad.length} of ${items.length} text items below AA; worst: ${bad.slice(0, 3).map((i) => `"${i.text.slice(0, 24)}" ${i.ratio.toFixed(1)}:1 (${i.px}px)`).join(', ')}` : `${items.length} text items checked, all pass AA` }
}

const BAD_TEXT = /\b(NaN|undefined|Infinity|null)\b/
/** texts: readout strings (empty string = an empty readout). */
export function readouts(texts) {
  const bad = texts.filter((t) => t.trim() === '' || BAD_TEXT.test(t))
  return { name: 'Readouts (NaN / undefined / empty)', pass: bad.length === 0, value: bad.length, detail: bad.length ? `${bad.length} bad readout(s): ${bad.slice(0, 4).map((t) => JSON.stringify(t.slice(0, 40))).join(', ')}` : `${texts.length} readouts fine` }
}

/** els: [{label, left, right, top, bottom, w, h, tap}] with viewport vw, vh and safe-area insets. */
export function layout(els, vw, vh, insets = { top: 0, bottom: 0 }) {
  const issues = []
  for (const e of els) {
    if (!e.marker && (e.right > vw + 1 || e.left < -1)) issues.push(`${e.label} overflows horizontally (${Math.round(e.left)}..${Math.round(e.right)} of ${vw})`)
    if (e.tap && (e.w < 43.5 || e.h < 43.5)) issues.push(`${e.label} tap target ${Math.round(e.w)}x${Math.round(e.h)} (< 44)`)
    if (e.tap && insets.top && e.bottom > 0 && e.top < insets.top - 1 && e.fixed) issues.push(`${e.label} sits under the notch/status bar`)
    if (e.tap && e.fixed && (e.bottom > vh + 1 || e.top < -1)) issues.push(`${e.label} is cut off by the screen edge (${Math.round(e.top)}..${Math.round(e.bottom)} of ${vh})`)
    if (e.tap && e.over?.length) issues.push(`${e.label} overlaps ${e.over[0]}`)
    if (e.tap && insets.bottom && e.top < vh && e.bottom > vh - insets.bottom + 1 && e.fixed) issues.push(`${e.label} sits under the home bar`)
  }
  return { name: 'Layout (overflow, overlaps, cut-off, 44 px taps, notch/home bar)', pass: issues.length === 0, value: issues.length, detail: issues.length ? `${issues.length} issue(s): ${issues.slice(0, 4).join('; ')}` : `${els.length} elements checked` }
}

/** Compare live GL / listener counts across two scene visits. Growth beyond `slack` objects is a leak. */
export function leakCheck(first, second, slack = 2) {
  const keys = ['Texture', 'Buffer', 'Program', 'Framebuffer', 'Renderbuffer', 'VertexArray']
  const grew = keys.filter((k) => (second.live?.[k] ?? 0) - (first.live?.[k] ?? 0) > slack).map((k) => `${k} ${first.live[k]}→${second.live[k]}`)
  if ((second.liveContexts ?? 0) - (first.liveContexts ?? 0) > 1) grew.push(`live WebGL contexts ${first.liveContexts}→${second.liveContexts}`)
  const lst = (second.listeners ?? 0) - (first.listeners ?? 0)
  if (lst > 4) grew.push(`global listeners ${first.listeners}→${second.listeners}`)
  const mb = (second.texMB ?? 0) - (first.texMB ?? 0)
  if (mb > 4) grew.push(`texture memory ${first.texMB}→${second.texMB} MB`)
  return { name: 'Leak check (leave and re-enter twice)', pass: grew.length === 0, detail: grew.length ? `grew on the second return: ${grew.join(', ')}` : `stable (textures ${second.live?.Texture}, buffers ${second.live?.Buffer}, programs ${second.live?.Program}, global listeners ${second.listeners})` }
}

// ---------- DOM gatherers (browser only) ----------
/** Read the canvas into a 32x32 RGBA array. Must be called right after a render, in the same task. */
export function captureThumb(canvas) {
  try {
    const c = captureThumb.c || (captureThumb.c = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }))
    const g = c.getContext('2d', { willReadFrequently: true })
    g.drawImage(canvas, 0, 0, 32, 32)
    return g.getImageData(0, 0, 32, 32).data.slice()
  } catch { return null }
}

const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05 && r.bottom > 0 && r.top < innerHeight }

function safeInsets() {
  const d = document.createElement('div')
  d.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)'
  document.body.appendChild(d)
  const s = getComputedStyle(d)
  const r = { top: parseFloat(s.paddingTop) || 0, bottom: parseFloat(s.paddingBottom) || 0 }
  d.remove()
  return r
}

export function mainCanvas() {
  let best = null, area = 0
  for (const c of document.querySelectorAll('canvas')) { const r = c.getBoundingClientRect(); const a = r.width * r.height; if (a > area && getComputedStyle(c).display !== 'none') { area = a; best = c } }
  return best
}

function backgroundUnder(el, thumb) {
  let bg = null
  const stack = []
  for (let n = el; n && n.nodeType === 1; n = n.parentElement) { const c = parseColor(getComputedStyle(n).backgroundColor); if (c && c[3] > 0) { stack.push(c); if (c[3] >= 0.999) break } }
  if (!stack.length || stack[stack.length - 1][3] < 0.999) {
    let base = [7, 8, 12, 1]
    if (thumb) { // sample the canvas pixel under the element's centre
      const r = el.getBoundingClientRect()
      const x = Math.min(31, Math.max(0, Math.floor(((r.left + r.width / 2) / innerWidth) * 32))), y = Math.min(31, Math.max(0, Math.floor(((r.top + r.height / 2) / innerHeight) * 32)))
      const i = (y * 32 + x) * 4; base = [thumb[i], thumb[i + 1], thumb[i + 2], 1]
    }
    stack.push(base)
  }
  bg = stack[stack.length - 1]
  for (let i = stack.length - 2; i >= 0; i--) bg = over(stack[i], bg)
  return bg
}

function scrollerOf(el) {
  for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
    const oy = getComputedStyle(n).overflowY
    if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight + 2) return n
  }
  return null
}

function inHScroll(el) {
  for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
    const ox = getComputedStyle(n).overflowX
    if ((ox === 'auto' || ox === 'scroll') && n.scrollWidth > n.clientWidth + 1) return true
  }
  return false
}

/** The tappable rectangle of an element: its box plus any absolutely positioned ::before/::after "hit slop" (inputs cannot have pseudo-elements). */
export function hitRect(el) {
  const r = el.getBoundingClientRect(), cs = getComputedStyle(el)
  let L = r.left, T = r.top, R = r.right, B = r.bottom
  for (const ps of ['::after', '::before']) {
    const p = getComputedStyle(el, ps)
    if (!p || p.content === 'none' || p.position !== 'absolute') continue
    const w = parseFloat(p.width), h = parseFloat(p.height), l = parseFloat(p.left), t = parseFloat(p.top)
    if ([w, h, l, t].some(Number.isNaN)) continue
    const x0 = r.left + (parseFloat(cs.borderLeftWidth) || 0) + l, y0 = r.top + (parseFloat(cs.borderTopWidth) || 0) + t
    L = Math.min(L, x0); T = Math.min(T, y0); R = Math.max(R, x0 + w); B = Math.max(B, y0 + h)
  }
  return { left: L, top: T, right: R, bottom: B, w: R - L, h: B - T }
}

export function domChecks({ thumb } = {}) {
  const out = []
  const root = document.getElementById('root') || document.body
  // text legibility: elements with their own visible text
  const items = []
  for (const el of root.querySelectorAll('*')) {
    if (items.length >= 80) break
    if (!el.childNodes.length || !visible(el) || el.closest('.perf-pill, .quick-bar')) continue
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim()
    if (own.length < 2) continue
    const cs = getComputedStyle(el)
    const fg = parseColor(cs.color); if (!fg) continue
    const bg = backgroundUnder(el, thumb)
    const px = parseFloat(cs.fontSize)
    const eff = over([fg[0], fg[1], fg[2], fg[3] * Number(cs.opacity)], bg)
    items.push({ text: own, ratio: contrastRatio(eff, bg), px, weight: Number(cs.fontWeight) || 400 })
  }
  out.push(legibility(items))
  // layout
  const insets = safeInsets()
  const els = []
  for (const el of root.querySelectorAll('button, a, input, select, [role=button], h1, h2, .v-place, .v-time')) {
    if (!visible(el) || el.closest('.perf-pill, .quick-bar')) continue
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el), hr = hitRect(el)
    const sc = inHScroll(el) // inside a sideways-scrolling strip: off-screen items are not overflow
    const tap = /^(BUTTON|A|INPUT|SELECT)$/.test(el.tagName) || el.getAttribute('role') === 'button'
    els.push({ label: `<${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''}>${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 18)}`, left: sc ? Math.max(0, r.left) : r.left, right: sc ? Math.min(innerWidth, r.right) : r.right, top: r.top, bottom: r.bottom, node: el, scroller: scrollerOf(el), sticky: /sticky|fixed/.test(cs.position), marker: el.classList.contains('gpin'), w: hr.w, h: hr.h, tap, fixed: cs.position === 'fixed' || !!el.closest('.v-top,.globe-top,[class*=top]') })
  }
  // overlapping controls: two tappable boxes sharing more than a quarter of the smaller one (parent/child excluded)
  const taps = els.filter((e) => e.tap)
  const modal = !!document.querySelector('.sheet-wrap')
  for (let i = 0; i < taps.length; i++) for (let j = i + 1; j < taps.length; j++) {
    const a = taps[i], b = taps[j]
    if (a.node.contains(b.node) || b.node.contains(a.node)) continue
    if (a.node.classList?.contains('gpin') || b.node.classList?.contains('gpin')) continue
    if (a.node.closest('.music-hint') || b.node.closest('.music-hint')) continue // a transient toast
    if (a.scroller !== b.scroller) { if (a.scroller || b.scroller) continue } // scrolling content slides under a fixed dock / bar: normal
    else if (a.sticky || b.sticky) continue // a sticky handle over its own scrolling sheet
    if (modal && (!a.node.closest('.sheet-wrap') || !b.node.closest('.sheet-wrap'))) continue // behind an open modal sheet // map markers sit wherever the world puts them
    const inside = (p, q) => p.left >= q.left - 1 && p.right <= q.right + 1 && p.top >= q.top - 1 && p.bottom <= q.bottom + 1
    if (inside(a, b) || inside(b, a)) continue // a small button laid on a big card on purpose
    const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left), iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
    if (ix > 2 && iy > 2 && ix * iy > 0.25 * Math.min((a.right - a.left) * (a.bottom - a.top), (b.right - b.left) * (b.bottom - b.top))) (a.over ||= []).push(b.label)
  }
  out.push(layout(els, innerWidth, innerHeight, insets))
  // readouts
  const texts = [...root.querySelectorAll('.ro-v, .cd-val, .big, .v-time, .gcard-meta, [data-readout]')].filter(visible).map((e) => e.textContent || '')
  out.push(readouts(texts))
  // page-level horizontal overflow
  const over_ = document.documentElement.scrollWidth - innerWidth
  if (over_ > 1) out.push({ name: 'Page overflow', pass: false, detail: `page is ${over_}px wider than the screen` })
  return out
}

export function canvasChecks({ thumbs = [], still = false } = {}) {
  const c = mainCanvas()
  if (!c) return [{ name: 'Canvas checks', pass: true, skipped: true, detail: 'no canvas on this page' }]
  const vw = window.visualViewport?.width || innerWidth, vh = window.visualViewport?.height || innerHeight
  const res = [viewportCoverage(c.getBoundingClientRect(), Math.round(vw), Math.round(vh))]
  // a WebGL canvas can only be read right after it renders, so without a captured frame we skip rather than guess
  if (!thumbs.length) { res.push({ name: 'Blank canvas', pass: true, skipped: true, detail: 'no frame was drawn while checking' }); return res }
  res.push(blankCanvas(thumbs.at(-1)))
  if (still && thumbs.length > 1) res.push(grain(thumbs.at(-2), thumbs.at(-1)))
  return res
}
