// What the phone is: collected once when a report starts.
function measureRaf(ms = 1100) {
  return new Promise((resolve) => {
    const ts = []
    const t0 = performance.now()
    const tick = (n) => {
      ts.push(n)
      if (n - t0 < ms) requestAnimationFrame(tick)
      else {
        const d = ts.slice(1).map((x, i) => x - ts[i]).sort((a, b) => a - b)
        resolve(d.length ? 1000 / d[Math.floor(d.length / 2)] : 0)
      }
    }
    requestAnimationFrame(tick)
  })
}

function glInfo() {
  try {
    const c = document.createElement('canvas')
    const gl = c.getContext('webgl2') || c.getContext('webgl')
    if (!gl) return { renderer: 'no WebGL' }
    const dbg = gl.getExtension('WEBGL_debug_renderer_info')
    const info = {
      renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE),
      webgl2: typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext,
      gpuTimer: !!gl.getExtension('EXT_disjoint_timer_query_webgl2'),
    }
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return info
  } catch { return { renderer: 'unknown' } }
}

export async function collectDevice() {
  const rafHz = await measureRaf()
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  // iOS has no Low Power Mode API. In Low Power Mode Safari holds animation to ~30 Hz.
  const lowPowerGuess = rafHz && rafHz < 38 ? 'likely ON (animation frames arrive at about 30 Hz)' : rafHz >= 55 ? 'probably off' : 'unknown'
  let battery = null
  try { const b = await navigator.getBattery?.(); if (b) battery = { level: Math.round(b.level * 100), charging: b.charging } } catch { /* none */ }
  return {
    ua: navigator.userAgent,
    screen: `${screen.width}x${screen.height}`,
    viewport: `${innerWidth}x${innerHeight}`,
    dpr: window.devicePixelRatio || 1,
    cores: navigator.hardwareConcurrency || null,
    memoryGb: navigator.deviceMemory || null,
    standalone: !!(navigator.standalone || matchMedia('(display-mode: standalone)').matches),
    ios,
    rafHz: Math.round(rafHz),
    lowPowerGuess,
    battery,
    ...glInfo(),
  }
}
