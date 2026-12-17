// Lab instruments: installed only while a perf-lab test runs (by Recorder), removed afterwards. Nothing here runs in normal use.
//  - errors: window.onerror, unhandledrejection, console.error / console.warn (deduplicated, counted)
//  - WebGL: wraps getContext so every context is watched: lost/restored events, shader compile / link errors, live object counts
//    (textures, buffers, programs, framebuffers ...), an estimate of texture memory, GPU renderer string, extensions, max texture size
//  - listeners: net count of addEventListener minus removeEventListener (leak check)
//  - network: fetch failures / slow requests and slow or failed resource-timing entries (textures, tiles, proxy calls)

/** Bytes per texel for the internal formats the app uses (everything else assumed RGBA8). */
const BPP = { 0x8814: 16, 0x881a: 8, 0x822e: 4, 0x822d: 2, 0x8229: 1, 0x822b: 2, 0x8231: 4, 0x8230: 8, 0x8815: 12, 0x881b: 6, 0x1908: 4, 0x1907: 3, 0x1909: 1, 0x1906: 1 }
export const texelBytes = (internalFormat) => BPP[internalFormat] ?? 4
/** Bytes of one texImage/texStorage call (w*h*depth texels; texStorage with levels adds the mip chain, about x1.33). */
export const textureBytes = (w, h, d = 1, internalFormat = 0x8058, levels = 1) => Math.round(w * h * d * texelBytes(internalFormat) * (levels > 1 ? 1.333 : 1))

/** Collapse repeated messages: [{msg, n, kind}] most frequent first. */
export function dedupe(list) {
  const m = new Map()
  for (const e of list) { const k = `${e.kind}|${e.msg}`; m.set(k, { ...e, n: (m.get(k)?.n || 0) + 1 }) }
  return [...m.values()].sort((a, b) => b.n - a.n)
}

const KINDS = ['Texture', 'Buffer', 'Program', 'Shader', 'Framebuffer', 'Renderbuffer', 'VertexArray', 'Query', 'Sampler']

export function installInstruments() {
  const errors = []
  const gl = { ctxs: [], lost: 0, restored: 0, shaderErrors: [] }
  const net = []
  let listeners = 0
  const undo = []
  const add = (obj, name, fn) => { const orig = obj[name]; obj[name] = fn(orig); undo.push(() => { obj[name] = orig }) }
  const msgOf = (a) => a.map((x) => (x instanceof Error ? x.message : typeof x === 'string' ? x : (() => { try { return JSON.stringify(x) } catch { return String(x) } })())).join(' ').slice(0, 300)

  // --- errors ---
  const onErr = (e) => errors.push({ kind: 'error', msg: `${e.message || e.type}${e.filename ? ` @ ${String(e.filename).split('/').pop()}:${e.lineno}` : ''}`.slice(0, 300) })
  const onRej = (e) => errors.push({ kind: 'rejection', msg: String(e.reason?.message || e.reason).slice(0, 300) })
  window.addEventListener('error', onErr); window.addEventListener('unhandledrejection', onRej)
  undo.push(() => { window.removeEventListener('error', onErr); window.removeEventListener('unhandledrejection', onRej) })
  for (const k of ['error', 'warn']) add(console, k, (o) => (...a) => { errors.push({ kind: `console.${k}`, msg: msgOf(a) }); return o.apply(console, a) })

  // --- event listeners (net count) ---
  // only listeners on things that outlive a scene count: window, document, <html>/<body>, visualViewport, media queries, other non-DOM targets.
  // Listeners on elements that get removed are garbage collected with the element and are not leaks.
  const countable = (k) => !(k instanceof Node) || k === document || k === document.documentElement || k === document.body
  const seen = new WeakMap()
  add(EventTarget.prototype, 'addEventListener', (o) => function (type, fn, opt) {
    try { const k = this ?? window; if (fn && typeof k === 'object' && countable(k) && !(opt && typeof opt === 'object' && (opt.once || opt.signal))) { let s = seen.get(k); if (!s) seen.set(k, (s = new Set())); if (!s.has(fn)) { s.add(fn); listeners++ } } } catch { /* counting must never break the page */ }
    return o.call(this, type, fn, opt)
  })
  add(EventTarget.prototype, 'removeEventListener', (o) => function (type, fn, opt) {
    try { const k = this ?? window; const s = typeof k === 'object' ? seen.get(k) : null; if (fn && s?.delete(fn)) listeners-- } catch { /* ignore */ }
    return o.call(this, type, fn, opt)
  })

  // --- WebGL ---
  add(HTMLCanvasElement.prototype, 'getContext', (orig) => function (type, ...rest) {
    const ctx = orig.call(this, type, ...rest)
    if (ctx && /webgl/.test(type) && !ctx.__labWrapped) { ctx.__labWrapped = true; watch(ctx, this) }
    return ctx
  })
  function watch(ctx, canvas) {
    let renderer = 'unknown'
    try { const d = ctx.getExtension('WEBGL_debug_renderer_info'); renderer = d ? ctx.getParameter(d.UNMASKED_RENDERER_WEBGL) : ctx.getParameter(ctx.RENDERER) } catch { /* ignore */ }
    const info = { renderer, webgl2: typeof WebGL2RenderingContext !== 'undefined' && ctx instanceof WebGL2RenderingContext, maxTexture: ctx.getParameter(ctx.MAX_TEXTURE_SIZE), exts: ctx.getSupportedExtensions()?.length ?? 0, canvas }
    const rec = { ctx, info, live: Object.fromEntries(KINDS.map((k) => [k, 0])), texBytes: 0 }
    gl.ctxs.push(rec)
    canvas.addEventListener('webglcontextlost', () => { gl.lost++ }, false)
    canvas.addEventListener('webglcontextrestored', () => { gl.restored++ }, false)
    for (const K of KINDS) {
      const c = ctx[`create${K}`], d = ctx[`delete${K}`]
      if (typeof c !== 'function') continue
      ctx[`create${K}`] = function (...a) { const r = c.apply(this, a); if (r) rec.live[K]++; return r }
      ctx[`delete${K}`] = function (o) { if (o) { rec.live[K]--; if (K === 'Texture' && o.__bytes) { rec.texBytes -= o.__bytes; o.__bytes = 0 } } return d.call(this, o) }
    }
    const bound = {}
    const bt = ctx.bindTexture
    ctx.bindTexture = function (t, tex) { bound[t] = tex; return bt.call(this, t, tex) }
    const addBytes = (target, n) => { const t = bound[target]; if (t) { t.__bytes = (t.__bytes || 0) + n; rec.texBytes += n } }
    const wrapTex = (name, calc) => { const o = ctx[name]; if (typeof o !== 'function') return; ctx[name] = function (...a) { try { addBytes(a[0], calc(a)) } catch { /* ignore */ } return o.apply(this, a) } }
    wrapTex('texImage2D', (a) => (a.length >= 8 ? textureBytes(a[3], a[4], 1, a[2]) : textureBytes(a[5]?.width || a[5]?.videoWidth || 1, a[5]?.height || a[5]?.videoHeight || 1, 1, a[2])))
    wrapTex('texStorage2D', (a) => textureBytes(a[3], a[4], 1, a[2], a[1]))
    wrapTex('texImage3D', (a) => textureBytes(a[3], a[4], a[5], a[2]))
    wrapTex('texStorage3D', (a) => textureBytes(a[3], a[4], a[5], a[2], a[1]))
    const cs = ctx.compileShader
    ctx.compileShader = function (s) { const r = cs.call(this, s); if (!this.getShaderParameter(s, this.COMPILE_STATUS)) gl.shaderErrors.push(`compile: ${(this.getShaderInfoLog(s) || '').slice(0, 300)}`); return r }
    const lp = ctx.linkProgram
    ctx.linkProgram = function (p) { const r = lp.call(this, p); if (!this.getProgramParameter(p, this.LINK_STATUS)) gl.shaderErrors.push(`link: ${(this.getProgramInfoLog(p) || '').slice(0, 300)}`); return r }
  }

  // --- network ---
  const t0 = performance.now()
  add(window, 'fetch', (o) => async function (input, init) {
    const url = String(input?.url || input)
    const s = performance.now()
    try {
      const r = await o.call(this, input, init)
      const ms = performance.now() - s
      if (!r.ok || ms > 1500) net.push({ url: url.slice(0, 120), status: r.status, ms: Math.round(ms), bytes: Number(r.headers.get('content-length')) || null })
      return r
    } catch (e) { net.push({ url: url.slice(0, 120), status: 0, ms: Math.round(performance.now() - s), error: String(e?.message || e) }); throw e }
  })

  return {
    snapshot() {
      let res = []
      try {
        res = performance.getEntriesByType('resource').filter((e) => e.startTime >= t0 - 1 && (e.duration > 1500 || e.responseStatus >= 400)).map((e) => ({ url: e.name.slice(0, 120), status: e.responseStatus || null, ms: Math.round(e.duration), bytes: e.transferSize || null }))
      } catch { /* ignore */ }
      const alive = gl.ctxs.filter((c) => { try { return !c.ctx.isContextLost() } catch { return false } })
      const live = Object.fromEntries(KINDS.map((k) => [k, alive.reduce((a, c) => a + c.live[k], 0)]))
      const texBytes = alive.reduce((a, c) => a + c.texBytes, 0)
      const c0 = gl.ctxs[0]?.info
      return {
        errors: dedupe(errors),
        gl: {
          contexts: gl.ctxs.length, liveContexts: alive.length, lost: gl.lost, restored: gl.restored, shaderErrors: [...new Set(gl.shaderErrors)],
          live, texMB: Math.round((texBytes / 1048576) * 10) / 10,
          renderer: c0?.renderer, webgl2: c0?.webgl2, maxTexture: c0?.maxTexture, exts: c0?.exts,
        },
        listeners,
        net: [...net, ...res.filter((r) => !net.some((n) => n.url === r.url))].slice(0, 20),
        memory: performance.memory ? { usedMB: Math.round(performance.memory.usedJSHeapSize / 1048576), limitMB: Math.round(performance.memory.jsHeapSizeLimit / 1048576) } : null,
      }
    },
    uninstall() { while (undo.length) undo.pop()() },
  }
}
