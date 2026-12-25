// Your own sky: the same stars and hills as "My sky" beside the Pleiades, with everything named, and a way to be led to one thing (?find=jupiter).
import Base from './pleiades.js'
import { MARKS } from '../../../lib/astro/skymarks.js'
import { dirOf, altAzOf, mySky } from '../../../lib/astro/pleiades.js'
import { SHOWERS, daysToPeak, stationPasses } from '../../../lib/astro/tonight.js'
import { now as appNow } from '../../../lib/astro/clock.js'
import { loadTrack } from '../issData.js'
import { compass } from '../../../lib/astro/sky.js'
import { dot, norm, add, mul } from '../engine/look.js'

const D = Math.PI / 180, POOL = 24
const PLANET = { Mercury: 'The smallest planet, never far from the Sun in our sky.', Venus: 'The brightest planet, wrapped in thick cloud.', Mars: 'The red planet. Its color is rust.', Jupiter: 'The largest planet. Good binoculars show four of its moons.', Saturn: 'A small telescope shows its rings.' }
const slug = (s) => s.toLowerCase().replace(/[^a-z]+/g, '-')

export default class SkyScene extends Base {
  constructor(host, o) { super(host, o); this.which = 'sky'; this.want = o.params?.get('find') || null; const w = Date.parse(o.params?.get('when') || ''); this.when = w > appNow().getTime() ? new Date(w) : null; if (this.want === 'space-station') this._pass() }
  /** A later moment tonight, when that is what was asked for. Pointing the phone always shows now. */
  _moment() { if (this.when && this.when < appNow()) this.when = null; return this.when && !this.pointing ? { ...mySky(this.when, this.here), date: this.when, live: false, dark: true } : super._moment() }
  /** The space station's way across, a mark for every minute. */
  _pass() {
    loadTrack(appNow().getTime()).then(({ track }) => {
      if (this.stage?.dead) return
      const list = stationPasses(track, new Date(+(this.when || appNow()) - 12 * 6e4), this.here, 0.6), p = list.sort((a, b) => b.top.alt - a.top.alt)[0]; if (!p) return
      const dir = (q) => add(add(mul(this.h.north, Math.cos(q.az * D) * Math.cos(q.alt * D)), mul(this.h.west, -Math.sin(q.az * D) * Math.cos(q.alt * D))), mul(this.h.up, Math.sin(q.alt * D)))
      this.track = { top: p.top, dots: p.path.map((q, i) => ({ ...q, said: i % 3 === 0 })), dir }; this._face(); this.stage.fresh = true; this.changed?.()
    }).catch(() => { /* no track */ })
  }
  view() { super.view('sky'); this._face() }
  /** Turn to what you came for; it may be below the horizon. */
  _face() { const t = this._aim(); if (t) { const L = this.stage.look; L.reset({ pitch: t.name === 'The Moon' ? altAzOf(t.dir, this.h).alt : L.basePitch, fov: 62 }); if (t.name === 'The Moon') L.zoomBy(9); if (t.name === 'Space station') L.zoomBy(0.72); this.card = this._cardOf(t) } }
  _aim() {
    const t = this.want && this._named().find((x) => slug(x.name) === slug(this.want)); if (!t) return null
    const a = altAzOf(t.dir, this.h), L = this.stage.look, up = Math.max(a.alt, 4); this.fwd = norm(add(mul(this.h.north, Math.cos(a.az * D)), mul(this.h.west, -Math.sin(a.az * D)))); L.basePitch = t.name === 'The Moon' ? up : Math.min(74, Math.max(up + 6, 18.6)); L.baseFov = 62; return t
  }
  /** As the hour turns the sky, stay with what was asked for. */
  _sky(keepLook) { super._sky(keepLook); if (keepLook) this._aim() }
  _cardOf(t) { const a = altAzOf(t.dir, this.h), where = a.alt > 0 ? `${Math.round(a.alt)}° up in the ${compass(a.az)}. ` : 'Below the horizon at this moment. '; return { name: t.name, fact: where + (t.fact || PLANET[t.name] || 'In its real place and phase.'), go: t.go } }
  _named() {
    if (!this.h) return []
    const out = MARKS.map((m) => ({ ...m, dir: (m.dir ??= dirOf(m.ra, m.dec)) })); for (const p of this.planets || []) out.push({ ...p, kind: 'planet' }); if (this.moon) out.push({ name: 'The Moon', dir: this.moon, m: -9, kind: 'planet' })
    for (const s of SHOWERS) if (Math.abs(daysToPeak(s, this.k.date)) < s.near + 1 || slug(s.name) === slug(this.want || '')) out.push({ name: s.name, dir: dirOf(s.ra, s.dec), m: 1, kind: 'pass', fact: 'Meteors of this shower seem to fly out from here, but they cross the whole sky. Lie back and look anywhere dark.' })
    if (this.track && this.when) { const w = this.track; out.push({ name: 'Space station', dir: w.dir(w.top), m: -9, kind: 'pass', fact: 'Its highest point tonight. The marks show its way across, one every 20 seconds: a bright, steady light, no blinking.' }); for (const q of w.dots) if (Math.abs(q.t - w.top.t) > 1e4) out.push(!q.said ? { name: '', dir: w.dir(q), m: -8, kind: 'pass', fact: '' } : { name: q.t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), dir: w.dir(q), m: -8, kind: 'pass', fact: 'The space station, on its way.' }) }
    return out
  }
  _tap(e) {
    if (!this.cam) return
    const b = this.host.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null, score = 40
    for (const s of this._named()) { if (!s.name || dot(s.dir, this.h.up) < 0) continue; const p = this._on(s.dir); if (!p) continue; const d = Math.hypot(p[0] - x, p[1] + (s.kind === 'figure' ? 12 : 0) - y); if (d < 40 && d + s.m < score) { score = d + s.m; best = s } }
    this.card = best && this._cardOf(best); this.changed?.()
  }
  _labels() {
    const box = this.box = document.createElement('div'); box.className = 'w-names sky-names'; box.setAttribute('aria-hidden', 'true'); this.host.appendChild(box)
    const mk = (c) => { const e = document.createElement('span'); e.className = c; e.style.opacity = '0'; box.appendChild(e); return e }; this.pool = Array.from({ length: POOL }, () => mk('w-name')); this.pick = mk('w-name pick'); this.arrow = mk('w-arrow')
  }
  _place() {
    const w = this.stage.w, h = this.stage.h, zoom = this.stage.look.zoom, spots = [], used = []
    for (const s of this._named()) {
      if (dot(s.dir, this.h.up) < 0.045 || /* behind the trees */ s.name === this.card?.name || (s.name === this.card?.name && s.kind === 'figure') || (s.kind === 'deep' && s.m > 4.5 && zoom < 1.6) || (s.kind === 'figure' && zoom > 2.5)) continue
      const p = this._on(s.dir); if (!p) continue; const rank = s.m - (s.kind === 'planet' ? 6 : s.kind === 'figure' ? -0.4 : 0); spots.push({ s, p, rank })
    }
    spots.sort((a, b) => a.rank - b.rank)
    for (const o of spots) { if (used.length >= POOL) break; const y = o.p[1] + (o.s.kind === 'figure' ? -46 : this.card?.name === o.s.name ? 20 : 9); if (o.s.name && used.some((q) => Math.abs(q.x - o.p[0]) < (o.s.kind === 'pass' && q.s.kind === 'pass' ? 30 : 74) && Math.abs(q.y - y) < 17) || o.p[0] < 24 || o.p[0] > w - 24 || (this.card && y < 175)) continue; used.push({ x: o.p[0], y, s: o.s }) }
    this.pool.forEach((e, i) => { const q = used[i]; if (!q) { e.style.opacity = '0'; return } const c = `w-name sky-${q.s.kind}`; if (e.textContent !== q.s.name) e.textContent = q.s.name; if (e.className !== c) e.className = c; e.style.opacity = ''; e.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px) translateX(-50%)` })
    const c = this.card && this._named().find((x) => x.name === this.card.name), p = c && this._on(c.dir); this.pick.style.opacity = p && !(c.name === 'The Moon' && zoom > 7) ? '' : '0'; if (p) this.pick.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px)`
    // the way to it, when it is off the screen
    let show = false
    if (c && !p) { const q = this.cam, x = dot(c.dir, q.r), y = dot(c.dir, q.u), a = Math.atan2(y, x), rx = w / 2 - 44, ry = h * 0.24; if (Math.hypot(x, y) > 0.05) { show = true; this.arrow.style.transform = `translate(${(w / 2 + Math.cos(a) * rx).toFixed(1)}px, ${(h * 0.42 - Math.sin(a) * ry).toFixed(1)}px) rotate(${(-a).toFixed(3)}rad)` } }
    this.arrow.style.opacity = show ? '1' : '0'
  }
  readout() {
    const o = super.readout(); if (!o || this.pointing) return o
    const k = this.k, t = k.date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    return { ...o, title: 'Your sky', light: this.when && !this.pointing ? `Tonight at ${t}` : k.live ? 'Right now' : `Tonight at ${t}, once it is dark`, line: `Facing ${compass(altAzOf(this.cam.f, this.h).az)}`, still: `The real sky ${this.here.isDefault ? 'over Long Island, NY (your location is not shared)' : 'where you are'}. Tap anything with a name, or point your phone at the sky.` }
  }
}
