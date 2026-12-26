// A place you stand in: baked ground all round (scripts/pano), a live sky of real stars above it.
import * as THREE from 'three'
import { Stage, quadMaterial } from '../engine/Stage.js'
import { loadTexture } from '../engine/textures.js'
import { STAR_V, STAR_F } from '../scenes/pleiadesShader.js'
import { panoShader, softShader } from './panoShader.js'
import { dot, cross, add, mul, norm, clamp } from '../engine/look.js'

const D = Math.PI / 180
export const dirAt = (az, el) => [Math.sin(az * D) * Math.cos(el * D), Math.cos(az * D) * Math.cos(el * D), Math.sin(el * D)] // local: east, north, up

/**
 * c.ground: { front, back, depth, mask?, sizes: [[w, h], [w, h]], box: [az0, az1, el0, el1], in degrees, at the front }
 * c.look: [yaw, pitch, fov], c.low / c.high: how far down and up you can look (at zoom 1), c.maxZoom
 * c.frame(date): { east, north, up } of the ground in star coordinates (J2000), c.when(now): { date, note? } which moment to show
 * c.glsl + flags back / front / land / over: this place's own light. c.soft: { glsl, scale, every }. c.uniforms(three): its own values, c.tick(u, state)
 * c.disc: { tex, k, dark, air, bare (no air: lit like the Moon, flat to its edge), at(state): { dir, radius, sun, map } } in local directions. c.points(state): planets, [{ dir, mag, ci }]
 * c.facts: [{ name, at: [az, el] | (state) => [az, el] | null, fact, r }], c.dirs: named places in the sky
 */
export function panoPlace(c) {
  return class PanoPlace {
    constructor(host, { params }) {
      this.host = host; this.ac = new AbortController(); this.t = 0; this.which = params?.get('view') || c.views?.[0]?.id || 'stay'
      const s = this.stage = new Stage(host, { layered: true, direct: true, look: { pitch: 0, fov: 60, minPitch: -89, maxPitch: 89, sway: { yaw: 0, pitch: 0 } } }); s.onTap = (e) => this._tap(e); s.film = c.film ?? 0
    }
    async load(onStep) {
      const s = this.stage, r = s.renderer, o = { signal: this.ac.signal }, G = c.ground, V3 = () => ({ value: new THREE.Vector3() }), V2 = () => ({ value: new THREE.Vector2() }), V4 = () => ({ value: new THREE.Vector4() })
      const none = s.own(new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1)); none.needsUpdate = true
      const u = this.u = { ...Object.fromEntries(['uR', 'uU', 'uF', 'uX', 'uY', 'uZ', 'uEye', 'uDiscS'].map((k) => [k, V3()])), uTint: { value: new THREE.Vector3(1, 1, 1) }, uTan: V2(), uFrontSize: V2(), uBackSize: V2(), uFrontBox: V4(), uBackBox: V4(), uDiscP: V4(), uDiscAir: V4(), uDiscM: { value: new THREE.Matrix3() }, uDiscK: { value: 1 }, uDiscDark: { value: 0 }, uMilkyK: { value: 0 }, uLandIn: { value: 1 }, uPx: { value: 0.001 }, uTime: { value: 0 }, uFront: { value: none }, uBack: { value: none }, uDepth: { value: none }, uMilky: { value: none }, uDisc: { value: none }, uSoftPic: { value: none }, uMask: { value: none }, ...(c.uniforms?.(THREE) || {}) }
      const [a0, a1, e0, e1] = G.box.map((x) => x * D); u.uFrontBox.value.set(a0, a1, e0, e1); u.uBackBox.value.set(a1 - 0.5 * D, a0 + 2 * Math.PI + 0.5 * D, e0, e1); u.uFrontSize.value.set(...G.sizes[0]); u.uBackSize.value.set(...G.sizes[1])
      this.mat = s.own(quadMaterial(panoShader({ ...c, mask: !!G.mask }), u)); this.milkyIn = 0
      if (c.soft) this.softMat = s.own(quadMaterial(softShader(c.soft.glsl), u))
      loadTexture(r, '/watch/milkyway-fine.webp', { ...o, aniso: 1 }).then((t) => { if (s.dead) return t.dispose(); u.uMilky.value = s.own(t); this.milkyIn = 0.001 }).catch(() => { /* the faintest light: fine without */ })
      const tex = (url, x) => loadTexture(r, url, { ...o, aniso: 1, srgb: false, wrapX: false, ...x }).then((t) => s.dead ? (t.dispose(), null) : s.own(t))
      // the wide picture and the depth first, so there is ground at once; the sharp front follows
      const [bin, back, depth, front, mask, disc] = await Promise.all([fetch('/watch/pleiades/stars.bin', o).then((x) => { if (!x.ok) throw new Error(`stars ${x.status}`); return x.arrayBuffer() }), tex(G.back), tex(G.depth, { wrapX: true, mip: false }), tex(G.front), G.mask ? tex(G.mask, { mip: false }) : null, c.disc ? tex(c.disc.tex, { wrapX: true }) : null, ...(c.textures || []).map(([k, url, x]) => tex(url, x).then((t) => { if (t) u[k].value = t }))])
      if (s.dead) return
      u.uBack.value = back; u.uDepth.value = depth; u.uFront.value = front; if (mask) u.uMask.value = mask; if (disc) u.uDisc.value = disc
      const f = new Float32Array(bin), n = f.length / 5, extra = 12, pos = new Float32Array((n + extra) * 3), att = new Float32Array((n + extra) * 2).fill(99); this.n = n
      for (let i = 0; i < n; i++) { pos.set(f.subarray(i * 5, i * 5 + 3), i * 3); att.set(f.subarray(i * 5 + 3, i * 5 + 5), i * 2) }
      const g = this.geo = s.own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aStar', new THREE.BufferAttribute(att, 2))
      const range = r.getContext().getParameter(r.getContext().ALIASED_POINT_SIZE_RANGE), S = c.stars || {}
      this.su = { uP: V3(), uR: u.uR, uU: u.uU, uF: u.uF, uZ: u.uZ, uTan: u.uTan, uTime: u.uTime, uSoft: { value: null }, uPt: { value: 1 }, uM0: { value: S.m0 ?? 1.6 }, uG: { value: S.g ?? 0.62 }, uGain: { value: S.gain ?? 0.9 }, uAir: { value: S.air ?? 0 }, uTwk: { value: S.twinkle ?? 0 }, uSpike: { value: 0 }, uCut: { value: S.cut ?? 6.6 }, uMaxPt: { value: Math.min(480, range?.[1] || 64) } }
      this.starMat = s.own(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: STAR_V, fragmentShader: STAR_F, uniforms: this.su, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }))
      const pts = new THREE.Points(g, this.starMat); pts.frustumCulled = false; this.stars = new THREE.Scene(); this.stars.add(pts)
      const box = this.box = document.createElement('div'); box.className = 'w-names'; box.setAttribute('aria-hidden', 'true'); this.host.appendChild(box); this.tag = document.createElement('span'); this.tag.className = 'w-name pick'; box.appendChild(this.tag)
      this._moment(); this._set(); this._state(0); s.tri.material = this.mat; await Promise.all([r.compileAsync(s.qScene, s.qCam), r.compileAsync(this.stars, s.qCam)]).catch(() => {}); if (s.dead) return
      onStep?.(); s.start((dt) => this.frame(dt))
    }
    /** Turns the sky to the moment being shown. */
    _moment() {
      const w = this.when = { date: new Date(), ...c.when?.(this) }; this.at = Date.now(); const F = c.frame(w.date, this); this.E = F.east; this.N = F.north; this.Z = F.up; const put = (k, a) => this.u[k].value.set(...a)
      put('uX', this.E); put('uY', this.N); put('uZ', this.Z); this.local = (d) => [dot(d, this.E), dot(d, this.N), dot(d, this.Z)]; this.sky = ([x, y, z]) => add(add(mul(this.E, x), mul(this.N, y)), mul(this.Z, z))
      this.discAt = c.disc?.at?.(this) || null; if (this.discAt) { const q = this.discAt; this.u.uDiscP.value.set(...q.dir, q.radius); put('uDiscS', q.sun); if (q.map) this.u.uDiscM.value.set(...q.map[0], ...q.map[1], ...q.map[2]); this.u.uDiscK.value = c.disc.k ?? 1; this.u.uDiscDark.value = c.disc.dark ?? 0; if (c.disc.air) this.u.uDiscAir.value.set(...c.disc.air) } else this.u.uDiscP.value.w = 0
      const p = this.geo?.attributes.position, a = this.geo?.attributes.aStar; if (p) { const list = c.points?.(this) || []; for (let i = 0; i < 12; i++) { const x = list[i]; if (x) p.setXYZ(this.n + i, ...mul(this.sky(x.dir), 10)); a.setXY(this.n + i, x ? x.mag : 99, x?.ci ?? 0.5) } p.needsUpdate = a.needsUpdate = true; this.points = list }
      c.tick?.(this.u, this); this.stage.fresh = true
    }
    _set() { const L = this.stage.look, l = c.views?.find((v) => v.id === this.which)?.look || c.look; L.maxZoom = c.maxZoom ?? 3; L.reset({ pitch: Math.max(l[1], l[2] / 2 + (c.low ?? c.ground.box[2]) + 0.1 - (c.free || 0)), fov: l[2] }); this.yaw0 = l[0] * D; this.stage.fresh = true }
    view(id) { this.which = id; this.card = null; this._moment(); this._set(); this._state(0); this.changed?.() }
    jump() { this._moment() }
    _state(dt) {
      const s = this.stage, u = this.u, L = s.look; this.t += dt; L.minPitch = L.fov / 2 + (c.low ?? c.ground.box[2]) + 0.1 - (c.free || 0); L.maxPitch = c.high ?? 89; L.update(dt, 0, s.finger)
      const y = this.yaw0, f0 = add(mul(this.N, Math.cos(y)), mul(this.E, Math.sin(y))), ax = L.axes(f0, this.Z), ty = Math.tan(L.fov * D / 2), tan = [ty * s.w / s.h, ty], put = (k, a) => u[k].value.set(...a)
      put('uR', ax.r); put('uU', ax.u); put('uF', ax.f); u.uTan.value.set(...tan); u.uPx.value = 2 * ty / s.OH; u.uTime.value = this.t
      // your head moves a little as you turn it, and sways by itself, a few inches
      const g = clamp(this.t / 6, 0, 1) * (c.sway ?? 1), k = c.reach ?? 0.16, a = y + L.yaw; put('uEye', [k * Math.cos(a) * (Math.sin(L.yaw) + 0.32 * g * Math.sin(this.t * 0.21)), -k * Math.sin(a) * (Math.sin(L.yaw) + 0.32 * g * Math.sin(this.t * 0.21)), 0.05 * g * Math.sin(this.t * 0.17)])
      if (this.milkyIn > 0) this.milkyIn = Math.min(1, this.milkyIn + Math.max(dt, 0.02)); u.uMilkyK.value = (c.milky ?? 0.3) * this.milkyIn
      this.su.uPt.value = Math.max(1, s.out); this.cam = { r: ax.r, u: ax.u, f: ax.f, tan }; c.live?.(u, this, dt)
    }
    frame(dt) {
      const s = this.stage, r = s.renderer; if (c.turns && Date.now() - this.at > 20000) this._moment(); this._state(dt); const q = this.cam, u = this.u
      const key = [...q.f, ...q.u, ...q.tan, u.uEye.value.x * 0.3, u.uEye.value.z * 0.3, u.uMilkyK.value].map((x) => x.toFixed(5)).join(), moved = key !== this.key, idle = !s.look.held && !s.look.back; this.beat = (this.beat || 0) + 1; let soft = false
      if (this.softMat) {
        const k = c.soft.scale ?? 0.3, w = Math.max(64, Math.round(s.w * k * 1.6)), h = Math.max(64, Math.round(s.h * k * 1.6)); if (this.softT?.width !== w || this.softT?.height !== h) { this.softT?.dispose(); this.softT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }); u.uSoftPic.value = this.softT.texture; this.softKey = null }
        if (moved || this.beat % (c.soft.every ?? 2) === 0 || !this.softKey) { s.pass(this.softMat, this.softT); this.softKey = key; soft = true }
      }
      if (s.fresh || s.result !== s.hist[0] || soft || (c.alive && this.beat % c.alive === 0) || (moved && (!idle || this.beat % 2 === 0))) { this.key = key; s.prev?.dispose(); s.prev = null; s.pass(this.mat, s.hist[0]); s.result = s.hist[0]; s.fresh = false }
      s.lay(); this.su.uSoft.value = s.result.texture; r.setRenderTarget(s.full); r.render(this.stars, s.qCam)
      s.exposure = c.exposure ?? 1; s.glowK = c.glow ?? 0.04; s.vig = c.vig ?? 0.2; this._place()
    }
    _on(d) { const q = this.cam, z = dot(d, q.f); if (z < 0.05) return null; const x = dot(d, q.r) / z / q.tan[0], y = dot(d, q.u) / z / q.tan[1]; return Math.abs(x) > 1 || Math.abs(y) > 1 ? null : [(x + 1) / 2 * this.stage.w, (1 - y) / 2 * this.stage.h] }
    _facts() { return [...(c.facts || []), ...(c.more?.(this) || [])].map((f) => { const a = typeof f.at === 'function' ? f.at(this) : f.at; return a && { ...f, dir: this.sky(a.length === 3 ? a : dirAt(...a)) } }).filter(Boolean) }
    _tap(e) {
      const b = this.host.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, z = Math.max(1, this.stage.look.zoom * 0.8); let best = null, score = 1
      for (const f of this._facts()) { const p = this._on(f.dir); if (!p) continue; const d = Math.hypot(p[0] - x, p[1] - y) / ((f.r || 46) * z); if (d < score) { score = d; best = f } }
      this.card = best; this.changed?.()
    }
    _place() { const p = this.card && this._on(this.card.dir), T = this.tag; if (this.card && T.textContent !== this.card.name) T.textContent = this.card.name; T.style.opacity = p ? '' : '0'; if (p) T.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px)` }
    readout() { if (!this.cam) return null; const w = this.when, f = (x) => typeof x === 'function' ? x(this) : x; return { card: this.card && { name: this.card.name, fact: this.card.fact }, view: c.views ? this.which : undefined, title: f(c.title), light: f(c.light), line: w.line || f(c.line), still: w.still || f(c.still), note: w.note } }
    dispose() { this.ac.abort(); this.box?.remove(); this.softT?.dispose(); this.stage.dispose() }
  }
}
export { norm, cross, dot }
