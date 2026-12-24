// How sharp the picture is, and when that changes. Each level: [ray, out]: rays traced per CSS pixel along each side, and pixels in the picture they build up.
// The rays are the heavy part. Every frame shoots them through slightly different points, so a few frames together fill a picture finer than any one of them.
const LEVELS = {
  full: [[[1, 1.7], [1.1, 2], [1.2, 2.2], [1.3, 2.4], [1.45, 2.5]], 3],
  low: [[[0.85, 1.4], [1, 1.7], [1.05, 1.8]], 1],
  saver: [[[0.8, 1.2], [0.9, 1.4]], 1],
}
/** Goes down a level after a second or so of late frames, and back up after a calm stretch. A climb that fails makes the next wait longer, so it cannot see-saw. */
export class Pace {
  constructor(mode = 'full') { [this.levels, this.i] = LEVELS[mode] || LEVELS.full; this.wait = 20; this.late = 0; this.good = 0; this.since = 0; this.climbed = false; this.hold = 3 }
  get level() { return this.levels[this.i] }
  /** dt: seconds since the last frame; want: seconds a frame should take; climb: false while frames are few on purpose (a sheet, nobody touching):
   *  keeping up then is easy and says nothing about full speed. True when the level changed. */
  tick(dt, want, climb = true) {
    if (!(dt > 0) || dt > 0.2) return false // a pause or a one-off hitch says nothing about speed
    if (this.hold > 0) { this.hold -= dt; return false } // settling: shaders and pictures still arriving
    this.since += dt
    if (dt > want * 1.45) { this.late++; this.good = Math.max(0, this.good - 0.5) } else { this.late = Math.max(0, this.late - 0.5); if (climb) this.good += dt }
    if (this.late > 20 && this.i > 0) {
      if (this.climbed && this.since < 40) this.wait = Math.min(600, this.wait * 2.5)
      this.climbed = false; return this._go(-1)
    }
    if (this.good > this.wait && this.i < this.levels.length - 1) { this.climbed = true; return this._go(1) }
    return false
  }
  _go(d) { this.i += d; this.late = 0; this.good = 0; this.since = 0; this.hold = 1; return true }
}
