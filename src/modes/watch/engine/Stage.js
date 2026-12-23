// What every Watch scene is drawn with: one renderer, a high-dynamic-range picture, glow around bright things, and a film-like finish.
// The picture size adapts to the phone: sharp when there is time to spare, a little softer rather than a stutter.
import * as THREE from 'three'
import { createRenderer } from '../../../lib/gl/index.js'
import { startLoop, isLow, isSaver, getFpsCap } from '../../../lib/perf/power.js'
import { Look, clamp } from './look.js'

const VERT = 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }'
const LEVELS = 5

const DOWN = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tex; uniform vec2 px; uniform float first;
vec3 s(vec2 d){ return min(texture(tex, vUv + d*px).rgb, vec3(300.)); }
float w(vec3 c){ return first > .5 ? 1./(1.+max(c.r,max(c.g,c.b))) : 1.; }
void main(){
  vec3 a=s(vec2(-1,-1)),b=s(vec2(1,-1)),c=s(vec2(-1,1)),d=s(vec2(1,1)),e=s(vec2(0));
  float wa=w(a),wb=w(b),wc=w(c),wd=w(d),we=w(e)*4.;
  o=vec4((a*wa+b*wb+c*wc+d*wd+e*we)/(wa+wb+wc+wd+we),1.);
}`
const UP = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tex; uniform vec2 px; uniform float k;
void main(){ vec3 c=vec3(0.); 
  c+=texture(tex,vUv+vec2(-1,-1)*px).rgb+texture(tex,vUv+vec2(1,-1)*px).rgb+texture(tex,vUv+vec2(-1,1)*px).rgb+texture(tex,vUv+vec2(1,1)*px).rgb;
  c+=2.*(texture(tex,vUv+vec2(0,-1)*px).rgb+texture(tex,vUv+vec2(0,1)*px).rgb+texture(tex,vUv+vec2(-1,0)*px).rgb+texture(tex,vUv+vec2(1,0)*px).rgb)+4.*texture(tex,vUv).rgb;
  o=vec4(c/16.*k,1.); }`
// ACES-like curve (Hill's fit): highlights roll off to white instead of clipping, the way film and mission cameras do
const FINAL = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tex, glow; uniform float exposure, glowK, seed, vig, sat, con; uniform vec2 res;
const mat3 I=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);
const mat3 O=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
float h(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){
  vec3 c=texture(tex,vUv).rgb, g=texture(glow,vUv).rgb;
  c=mix(c,g,glowK)*exposure;
  vec2 q=vUv-.5; c*=1.-vig*dot(q,q);
  c.g=mix(c.g,c.b,.11); c.r=mix(c.r,c.b,.015); c=pow(max(c,vec3(0.)),vec3(con))*pow(.18,1.-con); c=I*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081); c=clamp(O*c,0.,1.);
  float l=dot(c,vec3(.2126,.7152,.0722)); c=clamp(mix(vec3(l),c,sat),0.,1.);
  c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
  float n=h(gl_FragCoord.xy+seed*61.7)+h(gl_FragCoord.yx*1.31+seed*17.3)-1.;
  o=vec4(c+n*(1.1/255.),1.);
}`

// Several frames averaged: each frame looks through a slightly different part of every pixel, and the last picture is slid along with
// the camera before mixing. Edges come out smooth and the grain of the light steps disappears. The scene puts the distance in alpha (0 = far away).
const BLEND = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tex, old; uniform vec2 px, tanN, tanO; uniform vec3 rN,uN,fN,pN,rO,uO,fO,pO; uniform float keep;
vec3 enc(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))*.6); } vec3 dec(vec3 c){ return c/max(1e-3,1.-max(c.r,max(c.g,c.b))*.6); }
void main(){
  vec4 c0=texture(tex,vUv); vec3 c=enc(c0.rgb), m1=c, m2=c*c; float t=c0.a;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ if(x==0&&y==0) continue; vec4 q=texture(tex,vUv+vec2(x,y)*px); vec3 e=enc(q.rgb); m1+=e; m2+=e*e; }
  m1/=9.; vec3 sd=sqrt(max(vec3(0.),m2/9.-m1*m1))*1.6+.0008;
  vec2 q=vUv*2.-1.; vec3 rd=normalize(fN+rN*q.x*tanN.x+uN*q.y*tanN.y); vec3 v= t>0. ? rd*t+(pN-pO) : rd;
  float z=dot(v,fO); vec2 h=vec2(dot(v,rO)/tanO.x,dot(v,uO)/tanO.y)/max(z,1e-6)*.5+.5;
  float k=keep*step(0.,z)*step(0.,h.x)*step(h.x,1.)*step(0.,h.y)*step(h.y,1.);
  vec3 p=clamp(enc(texture(old,h).rgb),m1-sd,m1+sd);
  o=vec4(dec(mix(c,p,k)),t);
}`

export const quadMaterial = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra })

export class Stage {
  constructor(host, opts = {}) {
    this.host = host
    this.renderer = createRenderer({ antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' })
    const r = this.renderer
    r.autoClear = false; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace
    r.domElement.className = 'w-canvas'
    host.appendChild(r.domElement)
    this.look = new Look(opts.look)
    this.exposure = 1; this.glowK = 0.06; this.vig = 0.35; this.sat = 1; this.contrast = 1
    this.maxScale = isSaver() ? 1.1 : isLow() ? 1.25 : 2
    this.minScale = 0.85
    this.scale = Math.min(window.devicePixelRatio || 1, isSaver() ? 1 : isLow() ? 1.15 : 1.6)
    const px = Number(new URLSearchParams(location.search).get('px')); if (px) { this.scale = px; this.fixed = true } // ?px=0.3 for quick tests
    this.samples = opts.samples || 0; this.depth = !!opts.depth
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2))
    this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false
    this.qScene = new THREE.Scene(); this.qScene.add(this.tri); this.qCam = new THREE.Camera()
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.01, 100)
    this.mDown = quadMaterial(DOWN, { tex: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } })
    this.mUp = quadMaterial(UP, { tex: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true })
    this.mFinal = quadMaterial(FINAL, { tex: { value: null }, glow: { value: null }, exposure: { value: 1 }, glowK: { value: 0 }, seed: { value: 0 }, vig: { value: 0 }, sat: { value: 1 }, con: { value: 1 }, res: { value: new THREE.Vector2() } })
    const V3 = () => ({ value: new THREE.Vector3() }), V2 = () => ({ value: new THREE.Vector2() })
    this.mBlend = quadMaterial(BLEND, { tex: { value: null }, old: { value: null }, px: V2(), tanN: V2(), tanO: V2(), rN: V3(), uN: V3(), fN: V3(), pN: V3(), rO: V3(), uO: V3(), fO: V3(), pO: V3(), keep: { value: 0 } })
    this.jitter = new THREE.Vector2(); this.n = 0; this.keep = 0.88
    this.dead = false; this.slow = 0; this.fast = 0; this.owned = new Set()
    this._ro = new ResizeObserver(() => this.resize()); this._ro.observe(host)
    this.resize(); this._input()
  }
  own(...x) { x.forEach((d) => d && this.owned.add(d)); return x[0] }

  resize() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight)
    const W = Math.round(w * this.scale), H = Math.round(h * this.scale)
    if (this.W === W && this.H === H) return
    this.w = w; this.h = h; this.W = W; this.H = H
    this.renderer.setPixelRatio(1); this.renderer.setSize(W, H, false)
    this.camera.aspect = w / h
    this.hdr?.dispose(); this.mips?.forEach((m) => m.dispose())
    const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }
    this.hdr = new THREE.WebGLRenderTarget(W, H, { ...o, depthBuffer: this.depth, samples: this.samples })
    this.hist?.forEach((m) => m.dispose()); this.hist = [0, 1].map(() => new THREE.WebGLRenderTarget(W, H, o)); this.fresh = true
    this.mips = []
    for (let i = 0, x = W, y = H; i < LEVELS; i++) { x = Math.max(2, x >> 1); y = Math.max(2, y >> 1); this.mips.push(new THREE.WebGLRenderTarget(x, y, o)) }
  }

  /** Draw a full-screen material into a target (null = the screen). */
  pass(mat, target, clear = false) {
    this.tri.material = mat; this.renderer.setRenderTarget(target)
    if (clear) this.renderer.clear()
    this.renderer.render(this.qScene, this.qCam)
  }

  /** A sub-pixel offset for this frame's rays, in the -1..1 screen the scene shoots through. */
  nextJitter() { this.n = (this.n % 16) + 1; const hal = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b) } return r - 0.5 }; return this.jitter.set(hal(this.n, 2) * 2 / this.W, hal(this.n, 3) * 2 / this.H) }
  /** Mix this frame with the ones before it. view: { r, u, f, p } arrays and tan [x, y], all in the scene's frame. Then call finish(). */
  blend(view) {
    const m = this.mBlend.uniforms, o = this.lastView || view, [a, b] = this.hist
    m.tex.value = this.hdr.texture; m.old.value = b.texture; m.px.value.set(1 / this.W, 1 / this.H); m.keep.value = this.fresh ? 0 : Math.min(this.keep, 1 - 1 / (this.age = this.fresh ? 1 : (this.age || 1) + 1))
    if (this.fresh) this.age = 1
    m.rN.value.set(...view.r); m.uN.value.set(...view.u); m.fN.value.set(...view.f); m.pN.value.set(view.p[0] - o.p[0], view.p[1] - o.p[1], view.p[2] - o.p[2]); m.tanN.value.set(...view.tan)
    m.rO.value.set(...o.r); m.uO.value.set(...o.u); m.fO.value.set(...o.f); m.pO.value.set(0, 0, 0); m.tanO.value.set(...o.tan)
    this.pass(this.mBlend, a); this.hist = [b, a]; this.lastView = view; this.fresh = false; this.result = a
  }

  finish() {
    const { mDown: d, mUp: u, mFinal: f, mips } = this
    const pic = this.result || this.hdr; let src = pic
    mips.forEach((m, i) => { d.uniforms.tex.value = src.texture; d.uniforms.px.value.set(1 / src.width, 1 / src.height); d.uniforms.first.value = i ? 0 : 1; this.pass(d, m); src = m })
    for (let i = LEVELS - 1; i > 0; i--) { u.uniforms.tex.value = mips[i].texture; u.uniforms.px.value.set(1 / mips[i].width, 1 / mips[i].height); u.uniforms.k.value = 0.9; this.pass(u, mips[i - 1]) }
    const v = f.uniforms
    v.tex.value = pic.texture; v.glow.value = mips[0].texture; v.exposure.value = this.exposure; v.glowK.value = this.glowK
    v.vig.value = this.vig; v.sat.value = this.sat; v.con.value = this.contrast; v.seed.value = (v.seed.value + 0.618) % 1; v.res.value.set(this.W, this.H)
    this.pass(f, null)
  }

  /** frame(dt, nowMs) draws the scene into this.hdr; dt is real seconds, never negative. */
  start(frame) {
    let last = 0
    const still = Number(new URLSearchParams(location.search).get('still')) || 0 // ?still=8 draws eight frames and stops (screenshots)
    const render = (t) => {
      if (this.dead) return
      const dt = last ? clamp((t - last) / 1000, 0, 0.25) : 0; last = t
      this._adapt(dt)
      frame(dt, t); this.finish()
      this.frames = (this.frames || 0) + 1
    }
    this.stopLoop = startLoop(render, { gl: this.renderer.getContext(), skip: () => still && this.frames >= still, onResume: () => { last = 0 } })
  }
  // frames that arrive late for a second or two: a smaller picture. Never back up more than once, so it cannot see-saw.
  _adapt(dt) {
    if (!dt || this.fixed || location.search.includes('still=')) return
    const want = 1 / getFpsCap()
    if (dt > want * 1.45) { this.slow++; this.fast = 0 } else { this.slow = Math.max(0, this.slow - 0.5); this.fast++ }
    if (this.slow > 24 && this.scale > this.minScale) { this.scale = Math.max(this.minScale, this.scale * 0.85); this.slow = 0; this.capped = true; this.resize() }
    const top = Math.min(this.maxScale, window.devicePixelRatio || 1)
    if (!this.capped && this.fast > 240 && this.scale < top) { this.scale = Math.min(top, this.scale + 0.2); this.fast = 0; this.resize() }
  }

  _input() {
    const el = this.renderer.domElement, P = new Map(); let gap = 0
    const L = this.look
    const down = (e) => { P.set(e.pointerId, [e.clientX, e.clientY]); this.moved = 0; gap = 0; try { el.setPointerCapture(e.pointerId) } catch { /* synthetic */ } }
    const move = (e) => {
      const p = P.get(e.pointerId); if (!p) return
      const dx = e.clientX - p[0], dy = e.clientY - p[1]
      this.moved += Math.hypot(dx, dy)
      if (this.moved < 6 && P.size < 2) return
      p[0] = e.clientX; p[1] = e.clientY
      if (!L.held || L.back) { L.grab(); this.onHold?.(true) }
      if (P.size > 1) {
        const [a, b] = [...P.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1])
        if (gap) L.zoomBy(g / gap); gap = g; L.drag(dx / 2, dy / 2, this.h)
      } else L.drag(dx, dy, this.h)
      this.finger = true
    }
    const up = (e) => { if (!P.delete(e.pointerId)) return; gap = 0; if (!P.size) { this.finger = false; if (this.moved < 6 && e.type === 'pointerup') this.onTap?.() } }
    const wheel = (e) => { e.preventDefault(); L.zoomBy(Math.exp(-e.deltaY * 0.0012)); this.onHold?.(true) }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('wheel', wheel, { passive: false })
  }

  dispose() {
    if (this.dead) return
    this.dead = true; this.stopLoop?.(); this._ro.disconnect()
    this.owned.forEach((x) => x.dispose?.()); this.owned.clear()
    this.hdr?.dispose(); this.mips?.forEach((m) => m.dispose()); this.hist?.forEach((m) => m.dispose()); [this.mBlend, this.mDown, this.mUp, this.mFinal].forEach((m) => m.dispose()); this.tri.geometry.dispose()
    this.renderer.dispose(); this.renderer.forceContextLoss(); this.renderer.domElement.remove()
  }
}
