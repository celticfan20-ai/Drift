// A place made from one real photograph. A place file says which photo, how much of the sky around you it fills, and what can be tapped.
import * as THREE from 'three'
import { Stage, quadMaterial } from '../engine/Stage.js'
import { loadTexture } from '../engine/textures.js'
import { STAR_V, STAR_F } from '../scenes/pleiadesShader.js'
import { PHOTO } from './photoShader.js'
import { dirOf, eastNorth } from '../../../lib/astro/pleiades.js'
import { dot, cross, add, mul, clamp } from '../engine/look.js'

const D = Math.PI / 180, turn = (v, k, a) => add(add(mul(v, Math.cos(a)), mul(cross(k, v), Math.sin(a))), mul(k, dot(k, v) * (1 - Math.cos(a))))

/**
 * c.views: [{ id, label, photo, depth, size: [w, h] px, span: [w, h] degrees it fills, look: [yaw, pitch, fov], maxZoom, deep, fine: { url, size, box: [left, top, right, bottom] 0..1 from the left top },
 *            ball: [cx, cy, rx, ry] of a photographed globe (0..1), instead of a depth picture,
 *            facts: [{ name, at: [x, y] from the photo's left top 0..1, fact, r: tap radius px }], line, still, title, light }]
 * c.sky: { ra, dec, up } where it really is, and how far the photo's up is turned from north (degrees, toward east)
 */
export function photoPlace(c) {
  return class PhotoPlace {
    constructor(host, { params }) {
      this.host = host; this.ac = new AbortController(); this.t = 0; this.which = (c.views.find((v) => v.id === params?.get('view')) || c.views[0]).id
      const A = dirOf(c.sky.ra, c.sky.dec), [, N] = eastNorth(c.sky.ra, c.sky.dec); this.fwd = A; this.up = turn(N, A, -(c.sky.up || 0) * D); this.right = cross(this.fwd, this.up)
      this.stage = new Stage(host, { layered: true, direct: true, look: { pitch: 0, fov: 60, minPitch: -86, maxPitch: 86, sway: { yaw: 0, pitch: 0 } } }); this.stage.onTap = (e) => this._tap(e)
      this.stage.film = c.film ?? 0
    }
    get v() { return c.views.find((v) => v.id === this.which) }
    async load(onStep) {
      const s = this.stage, r = s.renderer, o = { signal: this.ac.signal }, V3 = () => ({ value: new THREE.Vector3() }), V2 = () => ({ value: new THREE.Vector2() })
      const none = this.none = s.own(new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)); none.needsUpdate = true; const flat = this.flat = s.own(new THREE.DataTexture(new Uint8Array([128, 255, 0, 255]), 1, 1)); flat.needsUpdate = true
      this.u = { uR: V3(), uU: V3(), uF: V3(), uX: V3(), uY: V3(), uZ: V3(), uTan: V2(), uSpan: V2(), uEye: V2(), uSize: V2(), uFineSize: V2(), uFineBox: { value: new THREE.Vector4() }, uBall: { value: new THREE.Vector4() }, uDeep: { value: 0 }, uFineK: { value: 0 }, uMilkyK: { value: 0 }, uEdge: { value: 0.2 }, uGain: { value: c.gain || 1 }, uSpill: { value: c.spill ?? 1 }, uPhoto: { value: none }, uFine: { value: none }, uDepth: { value: none }, uMilky: { value: none } }
      this.mat = s.own(quadMaterial(PHOTO, this.u)); this.pics = {}; this.milkyIn = 0
      loadTexture(r, '/watch/milkyway-fine.webp', { ...o, aniso: 1 }).then((t) => { if (s.dead) return t.dispose(); this.u.uMilky.value = s.own(t); this.milkyIn = 0.001 }).catch(() => { /* the faintest light: fine without */ })
      const [bin] = await Promise.all([fetch('/watch/pleiades/stars.bin', o).then((x) => { if (!x.ok) throw new Error(`stars ${x.status}`); return x.arrayBuffer() }), this._photo(this.which)])
      if (s.dead) return
      const f = new Float32Array(bin), n = f.length / 5, own = c.stars || [], pos = new Float32Array(n * 3), att = new Float32Array(n * 2)
      for (let i = 0; i < n; i++) { pos.set(f.subarray(i * 5, i * 5 + 3), i * 3); att.set(f.subarray(i * 5 + 3, i * 5 + 5), i * 2) }
      const g = this.geo = s.own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aStar', new THREE.BufferAttribute(att, 2))
      const range = r.getContext().getParameter(r.getContext().ALIASED_POINT_SIZE_RANGE), U = this.u
      this.su = { uP: V3(), uR: U.uR, uU: U.uU, uF: U.uF, uZ: U.uZ, uTan: U.uTan, uTime: { value: 0 }, uSoft: { value: null }, uPt: { value: 1 }, uM0: { value: 1.4 }, uG: { value: 0.6 }, uGain: { value: 0.75 }, uAir: { value: 0 }, uTwk: { value: 0 }, uSpike: { value: 0 }, uCut: { value: 6.4 }, uMaxPt: { value: Math.min(480, range?.[1] || 64) } }
      this.starMat = s.own(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: STAR_V, fragmentShader: STAR_F, uniforms: this.su, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }))
      const pts = new THREE.Points(g, this.starMat); pts.frustumCulled = false; this.stars = new THREE.Scene(); this.stars.add(pts)
      if (own.length) { const open = s.own(new THREE.DataTexture(new Uint8Array(4), 1, 1)); open.needsUpdate = true // stars of this place itself, drawn over the photograph
        const og = this.own = s.own(new THREE.BufferGeometry()); og.setAttribute('position', new THREE.BufferAttribute(new Float32Array(own.length * 3), 3)); og.setAttribute('aStar', new THREE.BufferAttribute(new Float32Array(own.length * 2), 2))
        const m = s.own(this.starMat.clone()); m.uniforms = { ...this.su, uSoft: { value: open }, uSpike: { value: c.spike ?? 0 } }; const op = new THREE.Points(og, m); op.frustumCulled = false; op.renderOrder = 1; this.stars.add(op)
      }
      const box = this.box = document.createElement('div'); box.className = 'w-names'; box.setAttribute('aria-hidden', 'true'); this.host.appendChild(box); this.tag = document.createElement('span'); this.tag.className = 'w-name pick'; box.appendChild(this.tag)
      this._set(); this._state(0); s.tri.material = this.mat; await Promise.all([r.compileAsync(s.qScene, s.qCam), r.compileAsync(this.stars, s.qCam)]).catch(() => {}); if (s.dead) return
      onStep?.(); s.start((dt) => this.frame(dt))
    }
    /** The pictures of one view; those of the view before are let go, so only one set is ever held. */
    async _photo(id) {
      const v = c.views.find((x) => x.id === id), s = this.stage, o = { signal: this.ac.signal, wrapX: false }
      const [photo, depth] = await Promise.all([loadTexture(s.renderer, v.photo, { ...o, aniso: 4, srgb: false }), v.depth ? loadTexture(s.renderer, v.depth, { ...o, aniso: 1, srgb: false }) : null])
      if (s.dead) { photo.dispose(); depth?.dispose(); return }
      const old = this.pics; this.pics = { id, photo, depth }; Object.values(old).forEach((t) => t?.dispose?.()); this.u.uPhoto.value = photo; this.u.uDepth.value = depth || this.flat; this.u.uFineK.value = 0; this.u.uFine.value = this.none
      this.fineIn = null; this.wantFine = !!v.fine
    }
    /** The sharp middle of the photograph comes in when you first lean closer. */
    _sharp() {
      const v = this.v, s = this.stage, id = this.which; this.wantFine = false
      loadTexture(s.renderer, v.fine.url, { signal: this.ac.signal, wrapX: false, aniso: 4, srgb: false }).then((t) => { if (s.dead || this.pics.id !== id) return t.dispose(); this.pics.fine = t; this.u.uFine.value = t; this.fineIn = 0 }).catch(() => { /* the wide photo is still there */ })
    }
    _set() {
      const v = this.v, u = this.u, L = this.stage.look, put = (k, a) => u[k].value.set(...a); L.maxZoom = v.maxZoom || 4; L.reset({ pitch: v.look[1], fov: v.look[2] }); this.yaw0 = v.look[0] * D
      const y = this.yaw0; this.f0 = add(mul(this.fwd, Math.cos(y)), mul(this.right, Math.sin(y)))
      put('uX', this.right); put('uY', this.fwd); put('uZ', this.up); put('uSpan', v.span.map((x) => x * D)); put('uSize', v.size); u.uEdge.value = (v.edge ?? 9) * D; u.uDeep.value = v.deep ?? 0.12; put('uBall', v.ball || [0, 0, 0, 0])
      if (v.fine) { put('uFineBox', v.fine.box); put('uFineSize', v.fine.size) }
      if (this.own) { const p = this.own.attributes.position, a = this.own.attributes.aStar; c.stars.forEach((x, i) => { p.setXYZ(i, ...mul(this._dir(x.at, v), 100)); a.setXY(i, !x.view || x.view === this.which ? x.mag - 5 : 99, x.ci || 0) }); p.needsUpdate = a.needsUpdate = true }
      this.stage.fresh = true; this.key = null
    }
    async view(id) { if (id === this.which) { this._set(); return } await this._photo(id); if (this.stage.dead) return; this.which = id; this.card = null; this._set(); this._state(0); this.changed?.() }
    _dir([x, y], v = this.v) { const a = (x - 0.5) * v.span[0] * D, b = (0.5 - y) * v.span[1] * D; return add(add(mul(this.fwd, Math.cos(a) * Math.cos(b)), mul(this.right, Math.sin(a) * Math.cos(b))), mul(this.up, Math.sin(b))) }
    _state(dt) {
      const s = this.stage, u = this.u, L = s.look, S = this.su; this.t += dt; L.update(dt, 0, s.finger)
      const ax = L.axes(this.f0, this.up), ty = Math.tan(L.fov * D / 2), tan = [ty * s.w / s.h, ty], put = (k, a) => u[k].value.set(...a)
      put('uR', ax.r); put('uU', ax.u); put('uF', ax.f); u.uTan.value.set(...tan)
      const g = clamp(this.t / 6, 0, 1), k = 1 / Math.sqrt(L.zoom); u.uEye.value.set((0.75 * Math.sin(L.yaw) + 0.16 * g * Math.sin(this.t * 0.075)) * k, (0.75 * Math.sin(L.pitch) + 0.11 * g * Math.sin(this.t * 0.053)) * k) // your head moves a little with the view, and drifts by itself
      if (this.wantFine && this.pics.id === this.which && L.zoom > (this.v.fine.zoom ?? 1.2)) this._sharp()
      if (this.milkyIn > 0) this.milkyIn = Math.min(1, this.milkyIn + Math.max(dt, 0.02)); u.uMilkyK.value = (c.milky ?? 0.16) * this.milkyIn
      if (this.fineIn != null) { this.fineIn = Math.min(1, this.fineIn + Math.max(dt, 0.02) / 0.8); u.uFineK.value = this.fineIn }
      S.uTime.value = this.t; S.uPt.value = Math.max(1, s.out); this.cam = { r: ax.r, u: ax.u, f: ax.f, tan }
      c.stars?.forEach((x, i) => { const e = u.uEye.value, z = (x.z ?? 0) * u.uDeep.value / D, V = this.v; this.own.attributes.position.setXYZ(i, ...mul(this._dir([x.at[0] - e.x * z / V.span[0], x.at[1] + e.y * z / V.span[1]]), 100)); this.own.attributes.position.needsUpdate = true; if (x.pulse) { this.own.attributes.aStar.setX(i, x.pulse(this.t) - 5); this.own.attributes.aStar.needsUpdate = true } })
    }
    frame(dt) {
      const s = this.stage, r = s.renderer; this._state(dt); const c1 = this.cam, u = this.u
      const key = [...c1.f, ...c1.u, ...c1.tan, u.uEye.value.x * 0.2, u.uEye.value.y * 0.2, u.uFineK.value, u.uMilkyK.value].map((x) => x.toFixed(5)).join(), moved = key !== this.key, idle = !s.look.held && !s.look.back
      if (s.fresh || s.result !== s.hist[0] || (moved && (!idle || (this.beat = (this.beat || 0) + 1) % 3 === 0))) { this.key = key; s.prev?.dispose(); s.prev = null; s.pass(this.mat, s.hist[0]); s.result = s.hist[0]; s.fresh = false }
      s.lay(); this.su.uSoft.value = s.result.texture; r.setRenderTarget(s.full); r.render(this.stars, s.qCam)
      s.exposure = 1; s.glowK = c.glow ?? 0.03; s.vig = 0.22; this._place()
    }
    _on(d) { const q = this.cam, z = dot(d, q.f); if (z < 0.05) return null; const x = dot(d, q.r) / z / q.tan[0], y = dot(d, q.u) / z / q.tan[1]; return Math.abs(x) > 1 || Math.abs(y) > 1 ? null : [(x + 1) / 2 * this.stage.w, (1 - y) / 2 * this.stage.h] }
    _tap(e) {
      const b = this.host.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null, score = 1
      for (const f of this.v.facts || []) { const p = this._on(this._dir(f.at)); if (!p) continue; const d = Math.hypot(p[0] - x, p[1] - y) / ((f.r || 60) * Math.max(1, this.stage.look.zoom * 0.7)); if (d < score) { score = d; best = f } }
      this.card = best; this.changed?.()
    }
    _place() { const p = this.card && this._on(this._dir(this.card.at)), T = this.tag; if (this.card && T.textContent !== this.card.name) T.textContent = this.card.name; T.style.opacity = p ? '' : '0'; if (p) T.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px)` }
    readout() { if (!this.cam) return null; const v = this.v; return { card: this.card && { name: this.card.name, fact: this.card.fact }, view: this.which, title: v.title || c.title, light: v.light || c.light, line: v.line || c.line, still: v.still || c.still } }
    dispose() { this.ac.abort(); this.box?.remove(); Object.values(this.pics || {}).forEach((t) => t?.dispose?.()); this.stage.dispose() }
  }
}
