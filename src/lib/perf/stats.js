// Pure statistics for the performance test (unit-tested).
export function percentile(sortedAsc, p) {
  if (!sortedAsc.length) return null
  const i = Math.min(sortedAsc.length - 1, Math.max(0, Math.ceil((p / 100) * sortedAsc.length) - 1))
  return sortedAsc[i]
}
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)

/**
 * dts: frame-to-frame times in ms (one per rendered frame). Gaps over 1 s are not frames
 * (the page was hidden), they are counted separately. sliceSec: length of a trend slice.
 * Returns avg fps, 1% low fps (fps of the slowest 1% of frames), median/p95 frame ms,
 * long frames (>50 ms) and the fps of each slice.
 */
export function summarize(dts, { durationSec, sliceSec = 30, slices = null, gpu = [] } = {}) {
  const frames = dts.filter((d) => d > 0 && d <= 1000)
  const gaps = dts.filter((d) => d > 1000).length
  const sorted = [...frames].sort((a, b) => a - b)
  const worst = sorted.slice(Math.floor(sorted.length * 0.99))
  const g = [...gpu].sort((a, b) => a - b)
  const m = mean(frames)
  return {
    frames: frames.length,
    gaps,
    avgFps: m ? 1000 / m : 0,
    drawsPerSec: durationSec ? frames.length / durationSec : 0, // draws over the whole run (a still image draws rarely)
    low1Fps: worst.length ? 1000 / mean(worst) : 0,
    p50Ms: percentile(sorted, 50),
    p95Ms: percentile(sorted, 95),
    longFrames: frames.filter((d) => d > 50).length,
    gpuAvgMs: g.length ? mean(g) : null,
    gpuP95Ms: g.length ? percentile(g, 95) : null,
    sliceFps: slices ? sliceRates(slices, durationSec, sliceSec) : [],
  }
}

/** Fraction the fps fell from the first slice to the last (0.2 = 20% slower). null if too short. */
export function throttleDrop(sliceFps) {
  if (!sliceFps || sliceFps.length < 4) return null
  const first = mean(sliceFps.slice(0, 2))
  const last = mean(sliceFps.slice(-2))
  return first > 0 ? (first - last) / first : null
}

// fps of each slice; a trailing slice shorter than 5 s is too noisy to show and is dropped
function sliceRates(slices, durationSec, sliceSec) {
  return slices.flatMap((n, i) => {
    const len = i === slices.length - 1 ? durationSec - i * sliceSec : sliceSec
    return len >= 5 ? [n / Math.min(len, sliceSec)] : []
  })
}
