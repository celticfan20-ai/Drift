// What every Watch scene is drawn with: one renderer, a high-dynamic-range picture, glow around bright things, and a film-like finish.
// The picture size adapts to the phone (pace.js): sharp when there is time to spare, a little softer rather than a stutter.
import * as THREE from 'three'
import { createRenderer } from '../../../lib/gl/index.js'
import { startLoop, isLow, isSaver, sceneFps, getFpsCap, moving } from '../../../lib/perf/power.js'
import { Look, clamp } from './look.js'
import { Pace } from './pace.js'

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
const FINAL = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tex, glow; uniform float exposure, glowK, seed, vig, sat, con, film; uniform vec2 res; uniform float sharp;
const mat3 I=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);
const mat3 O=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
float h(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){
  vec3 c=texture(tex,vUv).rgb, g=texture(glow,vUv).rgb; vec2 e=1./res;
  // a light sharpening, worked out on tone-mapped values and never past its brightest or darkest neighbour by more than a hair, so no halos
  { float x=1./exposure; vec3 a1=texture(tex,vUv+vec2(e.x,0.)).rgb, a2=texture(tex,vUv-vec2(e.x,0.)).rgb, a3=texture(tex,vUv+vec2(0.,e.y)).rgb, a4=texture(tex,vUv-vec2(0.,e.y)).rgb; const vec3 L=vec3(.3,.6,.1);
    float l0=dot(c,L), b1=dot(a1,L), b2=dot(a2,L), b3=dot(a3,L), b4=dot(a4,L); l0=l0/(l0+x); b1=b1/(b1+x); b2=b2/(b2+x); b3=b3/(b3+x); b4=b4/(b4+x); float lo=min(l0,min(min(b1,b2),min(b3,b4))), hi=max(l0,max(max(b1,b2),max(b3,b4)));
    float s=l0+(l0-(b1+b2+b3+b4)*.25)*sharp*smoothstep(.004,.05,l0); float m=(hi-lo)*.10; s=clamp(s,max(lo-m,0.),min(hi+m,.9995)); if(l0>1e-5) c*=(s/(1.-s))/(l0/(1.-l0)); }
  c=mix(c,g,glowK)*exposure;
  vec2 q=vUv-.5; c*=1.-vig*dot(q,q);
  vec3 raw=c/(1.+max(max(c.r,max(c.g,c.b))-.8,0.)); // for photographs: their own colours as published, only light brighter than the photo's white is rolled off
  c.g=mix(c.g,c.b,.11); c.r=mix(c.r,c.b,.015); c=pow(max(c,vec3(0.)),vec3(con))*pow(.18,1.-con); c=I*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081); c=clamp(O*c,0.,1.);
  float l=dot(c,vec3(.2126,.7152,.0722)); c=clamp(mix(vec3(l),c,sat),0.,1.);
  c=mix(clamp(raw,0.,1.),c,film);
  c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
  float n=h(gl_FragCoord.xy+seed*61.7)+h(gl_FragCoord.yx*1.31+seed*17.3)-1.;
  o=vec4(c+n*(1.1/255.),1.);
}`

// Several frames gathered into one finer picture: each frame looks through a slightly different part of every pixel, and the last picture is slid along with
// the camera before mixing. A new ray counts most where it really landed, so detail builds up between the rays; edges come out smooth and grain disappears.
// The old picture is read with a sharp filter (Catmull-Rom), so sliding it along hundreds of times does not blur it. The scene puts the distance in alpha (0 = far away).
const BLEND = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tex, old; uniform vec2 res, resO, ratio, jit, tanN, tanO; uniform vec3 rN,uN,fN,pN,rO,uO,fO,pO; uniform float keep, first, limb;
vec3 enc(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))*.6); } vec3 dec(vec3 c){ return c/max(1e-3,1.-max(c.r,max(c.g,c.b))*.6); }
vec3 past(vec2 h){ vec2 p=h*resO, c=floor(p-.5)+.5, f=p-c; vec2 w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f), w=w1+w2; vec2 a=(c-1.)/resO, b=(c+w2/w)/resO, d=(c+2.)/resO;
  float x0=w.x*w0.y, x1=w0.x*w.y, x2=w.x*w.y, x3=w3.x*w.y, x4=w.x*w3.y; return max(vec3(0.),(enc(texture(old,vec2(b.x,a.y)).rgb)*x0+enc(texture(old,vec2(a.x,b.y)).rgb)*x1+enc(texture(old,b).rgb)*x2+enc(texture(old,vec2(d.x,b.y)).rgb)*x3+enc(texture(old,vec2(b.x,d.y)).rgb)*x4)/(x0+x1+x2+x3+x4)); }
void main(){
  vec2 p=(vUv-jit*.5)*res; ivec2 ic=ivec2(floor(p)), mx=ivec2(res)-1; vec2 d0=vec2(ic)+.5-p; vec3 c=vec3(0.), m1=c, m2=c; float ws=0., t=0., sky=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec4 q=texelFetch(tex,clamp(ic+ivec2(x,y),ivec2(0),mx),0); vec3 e=enc(q.rgb); vec2 d=d0+vec2(x,y); float w=exp(-dot(d,d)*2.6); c+=e*w; ws+=w; m1+=e; m2+=e*e; sky=max(sky,step(q.a,0.)); if(x==0&&y==0) t=q.a; }
  c/=ws; m1/=9.; vec3 sd=sqrt(max(vec3(0.),m2/9.-m1*m1))*1.8+.0008;
  // the edge of a world stays put while its ground slides past, so there the old picture is taken from the same spot (while a finger turns the view, from the same direction)
  vec2 q=vUv*2.-1.; vec3 rd=normalize(fN+rN*q.x*tanN.x+uN*q.y*tanN.y); vec3 v= t>0.&&sky*limb<.5 ? rd*t+(pN-pO) : rd;
  float z=dot(v,fO); vec2 h=vec2(dot(v,rO)/tanO.x,dot(v,uO)/tanO.y)/max(z,1e-6)*.5+.5; if(sky*limb>1.5){ h=vUv; z=1.; }
  float in1=step(0.,z)*step(0.,h.x)*step(h.x,1.)*step(0.,h.y)*step(h.y,1.); vec2 dd=d0*ratio; float hit=mix(.30,1.20,exp(-dot(dd,dd)*1.1));
  float n=in1*(1.-clamp(max(first,(1.-keep)*hit),0.,1.));
  vec3 g=clamp(past(h),m1-sd,m1+sd);
  o=vec4(dec(mix(c,g,n)),t);
}`

const COPY = 'precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tex; void main(){ o=vec4(texelFetch(tex,ivec2(gl_FragCoord.xy),0).rgb,1.); }'

export const quadMaterial = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra })

export class Stage {
  constructor(host, opts = {}) {
    this.host = host
    this.renderer = createRenderer({ antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' })
    const r = this.renderer
    r.autoClear = false; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace
    r.domElement.className = 'w-canvas'
    host.appendChild(r.domElement)
    this.look = new Look(opts.look); this.direct = !!opts.direct // direct: the scene draws every pixel of the finished picture itself, with no mixing of frames
    this.exposure = 1; this.glowK = 0.06; this.vig = 0.35; this.sat = 1; this.contrast = 1; this.film = 1 // film 0: a photograph keeps its own tones
    this.pace = new Pace(isSaver() ? 'saver' : isLow() ? 'low' : 'full'); this._level()
    const px = Number(new URLSearchParams(location.search).get('px')); if (px) { this.scale = px; this.out = Number(new URLSearchParams(location.search).get('out')) || px; this.fixed = true } // ?px=0.3&out=0.6 for quick tests
    this.samples = opts.samples || 0; this.depth = !!opts.depth
    this.layered = !!opts.layered // sharp things (stars) go on a copy of the blended picture: blend(), lay(), draw into .full, finish()
    if (this.layered) this.mCopy = quadMaterial(COPY, { tex: { value: null } })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2))
    this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false
    this.qScene = new THREE.Scene(); this.qScene.add(this.tri); this.qCam = new THREE.Camera()
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.01, 100)
    this.mDown = quadMaterial(DOWN, { tex: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } })
    this.mUp = quadMaterial(UP, { tex: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true })
    this.mFinal = quadMaterial(FINAL, { tex: { value: null }, glow: { value: null }, exposure: { value: 1 }, glowK: { value: 0 }, seed: { value: 0 }, sharp: { value: 0.55 }, vig: { value: 0 }, sat: { value: 1 }, con: { value: 1 }, film: { value: 1 }, res: { value: new THREE.Vector2() } })
    const V3 = () => ({ value: new THREE.Vector3() }), V2 = () => ({ value: new THREE.Vector2() })
    this.mBlend = quadMaterial(BLEND, { tex: { value: null }, old: { value: null }, res: V2(), resO: V2(), ratio: V2(), jit: V2(), first: { value: 0 }, limb: { value: 1 }, tanN: V2(), tanO: V2(), rN: V3(), uN: V3(), fN: V3(), pN: V3(), rO: V3(), uO: V3(), fO: V3(), pO: V3(), keep: { value: 0 } })
    this.jitter = new THREE.Vector2(); this.n = 0; this.keep = 0.9
    this.dead = false; this.owned = new Set()
    this._ro = new ResizeObserver(() => this.resize()); this._ro.observe(host)
    this.resize(); this._input()
  }
  own(...x) { x.forEach((d) => d && this.owned.add(d)); return x[0] }

  /** scale: rays traced per CSS pixel. out: pixels in the finished picture per CSS pixel. */
  _level() { const dpr = window.devicePixelRatio || 1, [ray, out] = this.pace.level; this.out = Math.min(dpr, out); this.scale = this.direct ? this.out : Math.min(this.out, ray) }
  resize() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight)
    const W = Math.round(w * this.scale), H = Math.round(h * this.scale), OW = Math.round(w * this.out), OH = Math.round(h * this.out)
    if (this.W === W && this.H === H && this.OW === OW && this.OH === OH) return
    const same = this.w === w && this.h === h
    this.w = w; this.h = h; this.W = W; this.H = H; this.OW = OW; this.OH = OH
    this.renderer.setPixelRatio(1); this.renderer.setSize(OW, OH, false)
    this.camera.aspect = w / h
    this.hdr?.dispose(); this.mips?.forEach((m) => m.dispose())
    const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }
    this.hdr = new THREE.WebGLRenderTarget(W, H, { ...o, depthBuffer: this.depth, samples: this.samples })
    // a new level carries the last picture over, so the change cannot be seen; a new shape starts afresh
    this.prev?.dispose(); this.prev = null; if (same && this.result) this.prev = this.result; else this.fresh = true
    this.hist?.forEach((m) => { if (m !== this.prev) m.dispose() }); this.hist = [0, 1].map(() => new THREE.WebGLRenderTarget(OW, OH, o)); this.result = null
    this.full?.dispose(); this.full = this.layered ? new THREE.WebGLRenderTarget(OW, OH, o) : null
    this.mips = []
    for (let i = 0, x = OW >> 1, y = OH >> 1; i < LEVELS; i++) { x = Math.max(2, x >> 1); y = Math.max(2, y >> 1); this.mips.push(new THREE.WebGLRenderTarget(x, y, o)) }
  }

  /** Draw a full-screen material into a target (null = the screen). */
  pass(mat, target, clear = false) {
    this.tri.material = mat; this.renderer.setRenderTarget(target)
    if (clear) this.renderer.clear()
    this.renderer.render(this.qScene, this.qCam)
  }

  /** A sub-pixel offset for this frame's rays, in the -1..1 screen the scene shoots through. */
  nextJitter() { this.n = (this.n % 32) + 1; const hal = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b) } return r - 0.5 }; return this.jitter.set(hal(this.n, 2) * 2 / this.W, hal(this.n, 3) * 2 / this.H) }
  /** Mix this frame with the ones before it. view: { r, u, f, p } arrays and tan [x, y], all in the scene's frame. Then call finish(). */
  blend(view) {
    const m = this.mBlend.uniforms, o = this.lastView || view, [a, b] = this.hist
    const was = this.prev || b; if (this.fresh) this.age = 0
    m.tex.value = this.hdr.texture; m.old.value = was.texture; m.res.value.set(this.W, this.H); m.resO.value.set(was.width, was.height); m.ratio.value.set(this.OW / this.W, this.OH / this.H); m.jit.value.copy(this.jitter)
    m.keep.value = this.keep; m.limb.value = view.follow ? 0 : this.finger || this.look.held !== this.wasHeld ? 1 : 2; this.wasHeld = this.look.held; m.first.value = this.age ? 1 / (this.age + 1) : 1; this.age = Math.min(this.age + 1, 1000)
    m.rN.value.set(...view.r); m.uN.value.set(...view.u); m.fN.value.set(...view.f); m.pN.value.set(view.p[0] - o.p[0], view.p[1] - o.p[1], view.p[2] - o.p[2]); m.tanN.value.set(...view.tan)
    m.rO.value.set(...o.r); m.uO.value.set(...o.u); m.fO.value.set(...o.f); m.pO.value.set(0, 0, 0); m.tanO.value.set(...o.tan)
    this.pass(this.mBlend, a); this.hist = [b, a]; this.lastView = view; this.fresh = false; this.result = a; this.prev?.dispose(); this.prev = null
  }

  /** The blended picture copied to .full, so what is drawn on it leaves no trace in the next frame's blend. */
  lay() { this.mCopy.uniforms.tex.value = this.result.texture; this.pass(this.mCopy, this.full) }

  finish() {
    const { mDown: d, mUp: u, mFinal: f, mips } = this
    const pic = this.full || this.result || this.hdr; let src = pic
    mips.forEach((m, i) => { d.uniforms.tex.value = src.texture; d.uniforms.px.value.set(1 / src.width, 1 / src.height); d.uniforms.first.value = i ? 0 : 1; this.pass(d, m); src = m })
    for (let i = LEVELS - 1; i > 0; i--) { u.uniforms.tex.value = mips[i].texture; u.uniforms.px.value.set(1 / mips[i].width, 1 / mips[i].height); u.uniforms.k.value = 0.9; this.pass(u, mips[i - 1]) }
    const v = f.uniforms
    v.tex.value = pic.texture; v.glow.value = mips[0].texture; v.exposure.value = this.exposure; v.glowK.value = this.glowK
    v.vig.value = this.vig; v.sat.value = this.sat; v.con.value = this.contrast; v.film.value = this.film; v.seed.value = (v.seed.value + 0.618) % 1; v.res.value.set(this.OW, this.OH)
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
  _adapt(dt) { if (this.fixed || location.search.includes('still=')) return; const fps = sceneFps(); if (this.pace.tick(dt, 1 / Math.max(1, fps), fps >= getFpsCap() && !moving())) { // a sharper picture is set up while nothing moves: the change itself takes a frame
      this._level(); this.resize() } }
  /** What is on screen right now, for the info sheet. */
  sharpness() { return { w: this.OW, h: this.OH, out: this.OW / this.w, ray: this.W / this.w, direct: this.direct } }

  _input() {
    const el = this.renderer.domElement, P = new Map(); let gap = 0
    const L = this.look
    const down = (e) => { P.set(e.pointerId, [e.clientX, e.clientY]); this.moved = 0; gap = 0; L.vy = L.vp = 0; L.flick.start() /* a touch stops a glide */; try { el.setPointerCapture(e.pointerId) } catch { /* synthetic */ } }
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
    const up = (e) => { if (!P.delete(e.pointerId)) return; gap = 0; if (!P.size) { if (this.finger) L.release(); this.finger = false; if (this.moved < 6 && e.type === 'pointerup') this.onTap?.(e) } }
    const wheel = (e) => { e.preventDefault(); L.zoomBy(Math.exp(-e.deltaY * 0.0012)); this.onHold?.(true) }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('wheel', wheel, { passive: false })
  }

  dispose() {
    if (this.dead) return
    this.dead = true; this.stopLoop?.(); this._ro.disconnect()
    this.owned.forEach((x) => x.dispose?.()); this.owned.clear()
    this.hdr?.dispose(); this.mips?.forEach((m) => m.dispose()); this.prev?.dispose(); this.full?.dispose(); this.mCopy?.dispose(); this.hist?.forEach((m) => m.dispose()); [this.mBlend, this.mDown, this.mUp, this.mFinal].forEach((m) => m.dispose()); this.tri.geometry.dispose()
    this.renderer.dispose(); this.renderer.forceContextLoss(); this.renderer.domElement.remove()
  }
}
