// Optional: play real licensed / CC0 tracks instead of, or mixed with, the generative music.
// OFF by default. To use it: drop files in public/music/ (e.g. public/music/home.mp3) and set
// `enabled: true` below. `mode: 'replace'` plays only the tracks; 'mix' plays them under the
// generative score. Each mood can list several files; one is chosen at random per visit.
// Only add audio you have the right to ship (own work, CC0, or properly licensed).
export const TRACKS = {
  enabled: false,
  mode: 'mix', // 'mix' | 'replace'
  level: 0.6,
  files: {
    // home: ['/music/home.mp3'],
    // mars: ['/music/mars.mp3'],
  },
}

/** Loops a decoded track per mood and crossfades between them. Pure Web Audio, no media elements. */
export class TrackPlayer {
  constructor(ctx, dest, config = TRACKS) {
    this.ctx = ctx
    this.cfg = config
    this.out = ctx.createGain()
    this.out.gain.value = config.level
    this.out.connect(dest)
    this.cache = new Map()
    this.cur = null
    this.want = null
  }

  async _load(url) {
    if (!this.cache.has(url)) {
      this.cache.set(url, fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then((b) => this.ctx.decodeAudioData(b)))
    }
    return this.cache.get(url)
  }

  async setMood(mood, xfade = 6) {
    const list = this.cfg.files[mood]
    this.want = mood
    const now = this.ctx.currentTime
    if (this.cur) { // fade the old one out whatever happens next
      const old = this.cur
      old.g.gain.setTargetAtTime(0, now, xfade / 4)
      old.src.stop(now + xfade * 1.5)
      this.cur = null
    }
    if (!list?.length) return
    try {
      const buf = await this._load(list[Math.floor(Math.random() * list.length)])
      if (this.want !== mood) return
      const src = this.ctx.createBufferSource()
      src.buffer = buf
      src.loop = true
      const g = this.ctx.createGain()
      g.gain.value = 0
      src.connect(g).connect(this.out)
      const t = this.ctx.currentTime
      src.start(t)
      g.gain.setTargetAtTime(1, t, xfade / 3)
      this.cur = { src, g }
    } catch { /* a missing file just means no track for this mood */ }
  }
}
