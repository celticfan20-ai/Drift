// How a view answers the finger, the same in every viewer: it follows closely while you drag, glides a little after a flick,
// and turns slowly only when the app itself turns it (a tap on a pin, Recenter).

/** Share of the remaining way to go this frame. turning: the app is turning the view, at its own calm `slow` rate; otherwise it stays with the finger. */
export const follow = (dt, turning, slow) => 1 - Math.exp(-dt * (turning ? slow : 40))

/** Finger speed at the moment of letting go, from the last tenth of a second. Holding still first means no glide. */
export class Flick {
  constructor() { this.s = [] }
  start() { this.s = [] }
  add(dx, dy, t) { this.s.push([dx, dy, t]); while (this.s.length && t - this.s[0][2] > 100) this.s.shift() }
  /** [x, y] in px a second. */
  end(t) {
    const s = this.s; this.s = []
    if (s.length < 3 || t - s.at(-1)[2] > 60) return [0, 0]
    const span = Math.max(16, s.at(-1)[2] - s[0][2]) / 1000
    let x = 0, y = 0; for (const [dx, dy] of s.slice(1)) { x += dx; y += dy } // the first step belongs to the time before the first sample
    return [x / span, y / span]
  }
}
