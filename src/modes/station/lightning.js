// When and where lightning goes off, for Jupiter and Saturn. Where the flash happens it lights the cloud from inside
// (flow.js, flashGlow); the same strike is handed to the sound, so its thunder follows it.
const D2R = Math.PI / 180
export const NIGHT_GAP = [10, 20], DAY_GAP = [22, 45] // seconds between flashes (Lively)
const REAL_GAP = 4 // Motion: Real waits this many times longer
export const DAY_STRENGTH = 0.55

/** Where the next flash goes: nearly always inside the present view, low among the clouds. look: { az, alt }, half: half the view's width and height, degrees. */
export function pickStrike(look, half, rnd = Math.random) {
  const seen = rnd() < 0.88
  const az = seen ? look.az + (rnd() - 0.5) * 1.5 * half.x : look.az + (rnd() < 0.5 ? -1 : 1) * (half.x + 10 + rnd() * 60)
  const lo = Math.max(-15, look.alt - half.y * 0.62), hi = Math.min(4, look.alt + half.y * 0.6)
  const el = hi > lo ? lo + rnd() * (hi - lo) : Math.min(4, Math.max(-15, look.alt))
  return { az, el, km: 3 + rnd() * 9 /* invented; near enough that the thunder belongs to its flash */ }
}
export const nextGap = (night, real, rnd = Math.random) => { const [a, b] = night ? NIGHT_GAP : DAY_GAP; return (a + rnd() * (b - a)) * (real ? REAL_GAP : 1) }

export class Lightning {
  constructor({ onStrike, gentle = false } = {}) { this.onStrike = onStrike; this.gentle = gentle; this.next = null; this.w = 0; this.dir = [0, 0, 1] }

  /** Call once a frame; t in seconds. Returns the strength to draw, 0 when dark. */
  update(t, dt, { night, real, look, half, calm = 0 }) {
    if (this.next === null) this.next = t + 4 + Math.random() * 3
    if (t > this.next) { this.next = t + nextGap(night > 0.5, real) * (1 + calm * 2); if (calm < 0.7) this.strike(t, pickStrike(look, half)) }
    let want = 0
    if (this.on) {
      if (this.hold) want = 1
      else for (const [at, len, amp] of this.on) { const x = (t - this.t0 - at) / len; if (x >= 0 && x < 1) want = Math.max(want, amp * (1 - x * x)) }
    }
    this.w += (want - this.w) * (1 - Math.exp(-dt / (want > this.w ? 0.045 : 0.22))) // quick to brighten, slow to fade
    if (this.w < 0.004) this.w = 0
    return this.w * (DAY_STRENGTH + (1 - DAY_STRENGTH) * night) * (1 - calm)
  }

  strike(t, p, hold = false) {
    const n = this.gentle ? 1 : 2 + Math.floor(Math.random() * 2) // a strike flickers two or three times, never fast enough to strobe
    this.on = []; this.t0 = t; this.hold = hold
    for (let i = 0, at = 0; i < n; i++) { this.on.push([at, 0.16 + Math.random() * 0.14, i ? 0.45 + Math.random() * 0.45 : 1]); at += 0.36 + Math.random() * 0.22 }
    const a = p.az * D2R, e = p.el * D2R
    this.dir = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]
    this.onStrike?.({ ...p, az: ((p.az % 360) + 360) % 360 })
  }
}
