import { summarize } from './stats.js'
import { installInstruments } from './instrument.js'
import { captureThumb } from './detectors.js'

// Collects what one test run sees. Attached to `probe.rec` only while a test runs.
export class Recorder {
  constructor({ sliceSec = 30 } = {}) {
    this.t0 = performance.now()
    this.sliceSec = sliceSec
    this.dts = []
    this.slices = [0]
    this.last = null
    this.tiers = []
    this.infoNow = {}
    this.gpu = []
    this.passes = { cloud: [], main: [] }
    this.hiddenSec = 0
    this._hiddenAt = null
    this.frozen = null // seconds measured, set by freeze(): later frames and readbacks are not counted
    this.idle = false // the scene is intentionally throttling (e.g. Station's calm 15 fps): not counted as long frames
    this.idleFrames = 0
    this.drawMs = [] // cost of each draw (frameBegin to frameEnd), for on-demand scenes
    this._beginAt = 0
    this._q = null
    this._ext = null
    this._gl = null
    this._onVis = () => {
      if (document.hidden) this._hiddenAt = performance.now()
      else if (this._hiddenAt) { this.hiddenSec += (performance.now() - this._hiddenAt) / 1000; this._hiddenAt = null }
    }
    document.addEventListener('visibilitychange', this._onVis)
    this.inst = installInstruments() // errors, WebGL, listeners, network (removed in dispose)
    this.rawThumbs = [] // 32x32 frames read back for the visual detectors (kept in memory only)
    this._wantThumb = 0
  }

  /** Start measuring now: drop everything recorded during warm-up (errors and WebGL info are kept). */
  resetMetrics() {
    this.t0 = performance.now()
    this.dts = []; this.slices = [0]; this.last = null; this.gpu = []
    this.passes = { cloud: [], main: [] }; this.tiers = []; this.hiddenSec = 0
    this.frozen = null; this.idleFrames = 0; this.drawMs = []; this._beginAt = 0
  }

  /** Stop counting frames (the measuring window is over). Readbacks and visual checks after this don't touch the numbers. */
  freeze() { if (this.frozen == null) this.frozen = this.elapsed() }

  /** Mark the scene as intentionally idling (or not). Idle frames are left out of the frame-time stats. */
  setIdle(on) { if (this.idle !== !!on) { this.idle = !!on; this.last = null } }

  elapsed() { return (performance.now() - this.t0) / 1000 }

  frame(now, gl) {
    this._beginAt = performance.now()
    if (this.frozen != null) { if (gl) this._gpuBegin(gl); return }
    if (this.idle) { this.idleFrames++; this.last = null } else {
      if (this.last !== null) this.dts.push(now - this.last)
      this.last = now
    }
    const s = Math.floor(this.elapsed() / this.sliceSec)
    while (this.slices.length <= s) this.slices.push(0)
    this.slices[s]++
    if (gl) this._gpuBegin(gl)
  }

  _gpuBegin(gl) {
    if (this._gl !== gl) {
      this._gl = gl
      this._ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
    }
    if (!this._ext) return
    // poll the previous query first
    if (this._pending && gl.getQueryParameter(this._pending, gl.QUERY_RESULT_AVAILABLE)) {
      if (!gl.getParameter(this._ext.GPU_DISJOINT_EXT)) this.gpu.push(gl.getQueryParameter(this._pending, gl.QUERY_RESULT) / 1e6)
      gl.deleteQuery(this._pending)
      this._pending = null
    }
    if (this._pending || this._open) return
    this._q = gl.createQuery()
    gl.beginQuery(this._ext.TIME_ELAPSED_EXT, this._q)
    this._open = true
  }

  /** Read the next n drawn frames back as thumbnails (called just after a render, same task, so WebGL still has the image). */
  requestThumbs(n = 3) { this._wantThumb = n; this.rawThumbs = [] }

  gpuEnd() {
    if (this.frozen == null && this._beginAt) this.drawMs.push(performance.now() - this._beginAt)
    if (this._wantThumb && this._gl?.canvas) { const t = captureThumb(this._gl.canvas); if (t) this.rawThumbs.push(t); this._wantThumb-- }
    if (!this._open) return
    this._gl.endQuery(this._ext.TIME_ELAPSED_EXT)
    this._pending = this._q
    this._open = false
  }

  pass(c, m) { if (c != null) this.passes.cloud.push(c); this.passes.main.push(m) }
  tier(info) { this.tiers.push({ t: Math.round(this.elapsed()), ...info }) }
  setInfo(info) { this.infoNow = { ...this.infoNow, ...info } }

  summary(durationSec = this.elapsed()) {
    this._onVis()
    return {
      ...summarize(this.dts, { durationSec, sliceSec: this.sliceSec, slices: this.slices, gpu: this.gpu }),
      gpuSupported: !!this._ext,
      idleFrames: this.idleFrames,
      draws: this.drawMs.length,
      drawMsAvg: avg(this.drawMs),
      drawMsP95: pct(this.drawMs, 0.95),
      passes: this.passes.main.length ? { n: this.passes.main.length, cloudMs: avg(this.passes.cloud), mainMs: avg(this.passes.main) } : null,
      durationSec: Math.round(durationSec),
      hiddenSec: Math.round(this.hiddenSec),
      tiers: this.tiers,
      render: this.infoNow,
      lab: this.inst.snapshot(),
    }
  }

  dispose() {
    document.removeEventListener('visibilitychange', this._onVis)
    this.inst.uninstall()
  }
}

const pct = (a, q) => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(b.length * q))] }
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
