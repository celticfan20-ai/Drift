import { now as appNow } from '../../lib/astro/clock.js'
/** A scene's own time. It starts at the real moment; Relaxed lets it run ahead, Real brings it back to now. */
export class WatchClock {
  constructor(rate = 1, base = appNow) { this.base = base; this.rate = rate; this.ahead = 0; this.start = base().getTime() }
  /** Call once a frame with real seconds. */
  tick(dt) { if (this.rate !== 1) this.ahead += Math.max(0, dt) * (this.rate - 1) * 1000 }
  now() { return new Date(this.base().getTime() + this.ahead) }
  get live() { return this.rate === 1 && this.ahead === 0 }
  /** Returns how many ms the scene has to jump. */
  setRate(r) { const j = r === 1 ? this.ahead : 0; this.rate = r; if (r === 1) this.ahead = 0; return j }
}
