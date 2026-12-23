// The cloud tops of Saturn, Uranus and Neptune, in place of ground: the same baked cloud shapes as Jupiter's Station
// (station/skyPanorama.js), turned the other way round and re-lit, re-coloured and buried in haze for each world, with a
// generated layer of high, wind-drawn streaks above. One full-screen draw over the sky and stars.
import * as THREE from 'three'
import { skyCommon } from '../view/skyShaders.js'
import { loadSkyPanoramas, LAYERS } from '../station/skyPanorama.js'
import { flowGLSL, flowNoise } from '../station/flow.js'
import { Lightning } from '../station/lightning.js'
import { getMotion } from '../../lib/motion.js'
import { isLow, isSaver } from '../../lib/perf/power.js'

const lin = (c) => new THREE.Vector3(...c.map((v) => (v / 255) ** 2.2))
const f = (x) => Number(x).toFixed(3)
// deep..top: cloud colours, sRGB. shape: deck height scale, tower height scale, tower cover, blur (texture level)
// haze: starts at km, fades over km, how much shadow it fills near you, contrast. streak: cover, east-west stretch, speed, brightness. drift: degrees a second, deck and towers
export const DECK = {
  saturn: { deep: [180, 158, 118], mid: [214, 196, 154], pale: [236, 224, 190], top: [246, 238, 214], shape: [1.0, 1.9, 0.92, 0], haze: [12, 100, 0.42, 0.85], streak: [0.34, 0.30, 0.016, 0.60], drift: [0.15, 0.38], wisp: [0.9, 0.34], bolts: true, night: 1.75, hd: true },
  uranus: { deep: [146, 190, 197], mid: [172, 211, 215], pale: [202, 230, 231], top: [240, 250, 248], shape: [1.1, 2.3, 0.80, 2.6], haze: [16, 90, 0.40, 0.74], streak: [0.40, 0.42, 0.012, 0.75], drift: [0.08, 0.20], wisp: [0.7, 0.26], hd: false },
  neptune: { deep: [54, 98, 150], mid: [84, 136, 184], pale: [128, 178, 216], top: [230, 240, 246], shape: [1.0, 2.0, 0.85, 0], haze: [10, 90, 0.38, 0.95], streak: [0.62, 0.20, 0.050, 1.2], drift: [0.34, 0.80], wisp: [2.4, 0.50], night: 1.6, hd: true },
}

const frag = /* glsl */ `${skyCommon}${flowGLSL}
uniform sampler2D uDa, uDb, uTa, uTb, uDh, uTh; uniform float uHd, uNight, uNightK;
uniform vec2 uTurn, uWisp; uniform vec3 uDeep, uMid, uPale, uTop, uDirect, uAmb; uniform vec4 uShape, uHaze, uStreak;
float luma(vec3 c){ return dot(c, vec3(0.3, 0.59, 0.11)); }
vec2 uvOf(float az, float el, float turn, float e0, float e1){ return vec2(fract((az - turn) / (2.0 * PI)), (el - e0) / (e1 - e0)); }
float reach(vec4 A, float up, vec3 s, float a){          // the Sun's light reaching a point, from the five baked directions
  float c = cos(a), n = sin(a); vec3 l = vec3(c * s.x - n * s.z, max(s.y, 0.0), n * s.x + c * s.z);
  vec3 w = l * l; w /= max(w.x + w.y + w.z, 1e-3);
  return w.x * (l.x > 0.0 ? A.x : A.z) + w.z * (l.z > 0.0 ? A.y : A.w) + w.y * up;
}
vec3 cloud(vec4 A, vec4 B, float hd, vec3 m, vec3 sm, float turn, vec3 fog, float mu, float scale){
  float km = exp2(B.a * 10.0), h = km * m.y / scale + km * km / 120000.0;
  float lit = clamp(reach(A, B.r, sm, turn) * (1.0 + hd), 0.0, 1.0), open = B.g;
  float az = atan(m.x, m.z) - turn; vec2 g = vec2(cos(az), sin(az)) * km;
  float band = (vn(vec2(g.x * 0.006, g.y * 0.022) + 9.0) * 0.65 + vn(vec2(g.x * 0.015, g.y * 0.05) + 31.0) * 0.35 - 0.5) * 0.9 + 0.55 + h * 0.022;
  vec3 alb = mix(uDeep, uMid, smoothstep(0.22, 0.42, band)); alb = mix(alb, uPale, smoothstep(0.42, 0.62, band)); alb = mix(alb, uTop, smoothstep(-2.0, 12.0, h) * 0.8);
  lit = mix(0.42, lit, uHaze.w);
  float s = smoothstep(0.02, 0.85, lit), rim = pow(max(mu, 0.0), 9.0) * (1.0 - B.b * B.b * 0.72) * 1.3;
  vec3 c = alb * (uDirect * (s * 1.05 + rim * (0.3 + 0.7 * lit)) + uAmb * (0.45 + 0.95 * open) * (1.0 + 0.5 * hd));
  float nl = (0.35 * B.r + 0.45 * A.w + 0.2 * open) * (1.0 + hd); nl = mix(0.5, nl, uHaze.w);
  c = mix(c, mix(vec3(0.62, 0.72, 0.90), alb / max(luma(alb), 0.02), 0.55) * (0.010 + 0.17 * pow(nl, 1.4)) * (0.65 + 0.7 * luma(alb)) * uNightK, uNight);
  float low = exp(-max(h + 4.0, 0.0) / 12.0), x = max(km - uHaze.x, 0.0);
  float hz = 1.0 - exp(-x / mix(uHaze.y * 2.0, uHaze.y, low));
  c = mix(c, fog * 0.6 + c * 0.45, uHaze.z * (1.0 - s) * (1.0 - exp(-x / (uHaze.y * 0.5))));      // haze fills the shadows first
  return mix(c, fog, hz * 0.96) + flashGlow(vec3(-m.x, m.y, m.z), open, hd) * (0.35 + 0.65 * alb) * (1.0 - 0.5 * hz);
}
void over(inout vec3 c, inout float a, vec3 lc, float la){ c = mix(c, lc, la); a = la + a * (1.0 - la); }
void main(){
  vec3 d = viewDir(), m = vec3(1e-6 - d.x, d.y, d.z), sm = vec3(-uSun.x, uSun.y, uSun.z);        // m: mirrored, so the banks are not Jupiter's
  float mu = dot(d, uSun), t = uTime, el = degrees(asin(clamp(d.y, -1.0, 1.0)));
  vec3 fog = skyAtDir(normalize(vec3(d.x, 0.015, d.z)));
  vec3 c = fog; float a = 0.0;                                                               // c is always mixed over, a says how much of the sky it hides
  // high streaks: thin white cloud far above, drawn out along the winds
  if (d.y > 0.004 && uStreak.x > 0.0) {
    vec2 p = d.xz / (d.y + 0.07); p.x += t * uStreak.z * 6.0; p.y += t * 0.004;
    vec2 q = vec2(p.x * uStreak.y, p.y * 1.15) + 0.45 * vec2(0.0, fbm(vec2(p.x * 0.16, p.y * 0.5) + 3.0 + t * 0.008));
    float n = fbm(q + 11.0), fil = fbm(vec2(q.x * 2.6 + 0.4 * n, q.y * 8.5) + 40.0 - t * 0.012), th = 0.66 - 0.24 * uStreak.x;
    float den = smoothstep(th, th + 0.20, n + (fil - 0.47) * 0.34) * (0.45 + 0.75 * fil) * smoothstep(0.004, 0.10, d.y);
    float tow = fbm(q + 11.0 + vec2(uSun.x * uStreak.y, uSun.z) * 0.10);                     // brighter on the side facing the Sun
    vec3 lc = uTop * (uDirect * (0.62 + 1.6 * clamp(n - tow + 0.10, 0.0, 0.5) + 0.9 * pow(max(mu, 0.0), 8.0)) + uAmb * 0.8) * uStreak.w;
    lc = mix(lc, vec3(0.62, 0.74, 0.95) * 0.075 * uNightK * uStreak.w, uNight);
    lc = mix(lc, fog, exp(-d.y * 7.0) * 0.6);
    over(c, a, lc, clamp(den, 0.0, 0.94));
  }
  // the layers drift at different speeds, and within each the air climbs and turns over (station/flow.js)
  float ba = atan(m.x, m.z), be = asin(clamp(d.y, -1.0, 1.0)), L = uShape.w;
  vec3 tc = vec3(0.0); float tk = 0.0;                                                       // towers first: where they hide the deck, the deck is not worked out at all
  float te = el * uShape.y;
  if (te > ${f(LAYERS.towers.e0)} && te < ${f(LAYERS.towers.e1)} && uShape.z > 0.0) {
    Flow F = flowAt(vec2(ba - uTurn.y, be), t * 1.15, 0.026 / uShape.y * 1.6, 0.075 / uShape.y, 0.008);
    vec2 u = uvOf(F.a.x, degrees(F.a.y) * uShape.y, 0.0, ${f(LAYERS.towers.e0)}, ${f(LAYERS.towers.e1)}), v = uvOf(F.b.x, degrees(F.b.y) * uShape.y, 0.0, ${f(LAYERS.towers.e0)}, ${f(LAYERS.towers.e1)});
    u.y = clamp(u.y, 0.001, 0.999); v.y = clamp(v.y, 0.001, 0.999);
    vec4 B = mix(textureLod(uTb, u, L), textureLod(uTb, v, L), F.w);
    vec2 H = uHd > 0.5 ? mix(textureLod(uTh, u, 0.0).rg, textureLod(uTh, v, 0.0).rg, F.w) : vec2(0.502, B.b);
    float w = 0.0022 * (1.0 + L); vec2 wx = vec2(w, w * 3.0), wy = vec2(w, -w * 3.0);
    float am = (H.g * 2.0 + mix(textureLod(uTb, u + wx, L).b + textureLod(uTb, u - wx, L).b, textureLod(uTb, v + wy, L).b + textureLod(uTb, v - wy, L).b, F.w)) / 4.0;
    float ta = ba - uTurn.y, fray = (n4(vec2(ta * FK * 2.0, be * 24.0 - t * 0.16)).x - 0.5) * 0.50 + (n4(vec2(ta * FK * 5.0, be * 60.0 - t * 0.42) + 3.0).y - 0.5) * 0.34;
    float al = smoothstep(0.10, 0.96, am + fray * 4.0 * am * (1.0 - am)) * smoothstep(${f(LAYERS.towers.e0)}, ${f(LAYERS.towers.e0 + 9)}, te) * uShape.z;
    if (al > 0.002) { vec4 A = mix(textureLod(uTa, u, L), textureLod(uTa, v, L), F.w); tc = cloud(A, B, H.r - 0.502, m, sm, uTurn.y, fog, mu, uShape.y); tk = al; }
  }
  if (tk < 0.997 && el * uShape.x < ${f(LAYERS.deck.e1)}) {
    float near = smoothstep(-0.12, -0.75, be);
    Flow F = flowAt(vec2(ba - uTurn.x, be), t, 0.012, 0.040 + 0.03 * near, 0.014 + 0.05 * near);
    vec2 u = uvOf(F.a.x, degrees(F.a.y) * uShape.x, 0.0, ${f(LAYERS.deck.e0)}, ${f(LAYERS.deck.e1)}), v = uvOf(F.b.x, degrees(F.b.y) * uShape.x, 0.0, ${f(LAYERS.deck.e0)}, ${f(LAYERS.deck.e1)});
    u.y = clamp(u.y, 0.004, 0.999); v.y = clamp(v.y, 0.004, 0.999);
    vec4 A = mix(textureLod(uDa, u, L), textureLod(uDa, v, L), F.w), B = mix(textureLod(uDb, u, L), textureLod(uDb, v, L), F.w);
    float hd = uHd > 0.5 ? mix(textureLod(uDh, u, 0.0).r, textureLod(uDh, v, 0.0).r, F.w) - 0.502 : 0.0;
    float down = smoothstep(0.55, 0.80, -d.y);                                               // straight down the picture runs out: billows on a flat map take over
    if (d.y < -0.12) { vec2 g = d.xz / -d.y * 7.0 + vec2(t * (0.07 + uStreak.z * 2.0), 0.0); float n1 = fbm(g + 0.8 * fbm(g * 0.6 + t * 0.015)), n2 = fbm(g * 3.1 + 17.0 - t * 0.02);
      hd += ((n1 - 0.47) * 0.6 + (n2 - 0.47) * 0.35) * smoothstep(0.12, 0.45, -d.y) * uHaze.w;
      A = mix(A, vec4(0.30 + 0.75 * (n1 - 0.2)), down); B = mix(B, vec4(0.45 + 0.6 * (n1 - 0.3), 0.55, 1.0, B.a), down); }
    float al = smoothstep(0.04, 0.96, B.b) * smoothstep(${f(LAYERS.deck.e1)}, ${f(LAYERS.deck.e1 - 3)}, el * uShape.x);
    over(c, a, cloud(A, B, hd, m, sm, uTurn.x, fog, mu, uShape.x), al);
  }
  over(c, a, tc, tk);
  float ws = wisps(ba, be, t * uWisp.x) * uWisp.y;                                           // torn mist streaming by, nearest of all
  if (ws > 0.002) over(c, a, mix(fog, uTop * (uDirect * (0.46 + 0.22 * pow(max(mu, 0.0), 6.0)) + uAmb), 0.75 * (1.0 - uNight)) * mix(1.0, 1.9, uNight) + flashGlow(d, 0.8, 0.0) * 0.5, ws);
  gl_FragColor = vec4(finish(c), a);
}`

const blit = /* glsl */ `varying vec2 vUv; uniform sampler2D t; void main(){ gl_FragColor = texture2D(t, vUv); }`
const vert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`

/** Stands in for MarsGround in the viewer: build, setLight, render, ready, dispose. */
export class CloudDeck {
  constructor(renderer, world, share) {
    this.renderer = renderer; this.D = DECK[world]; this.ready = false
    const D = this.D, v = (a) => ({ value: new THREE.Vector4(...a) })
    this.U = {
      ...share, uDa: { value: null }, uDb: { value: null }, uTa: { value: null }, uTb: { value: null }, uDh: { value: null }, uTh: { value: null }, uHd: { value: 0 }, uNight: { value: 0 }, uNightK: { value: D.night ?? 1 },
      uTurn: { value: new THREE.Vector2() }, uDeep: { value: lin(D.deep) }, uMid: { value: lin(D.mid) }, uPale: { value: lin(D.pale) }, uTop: { value: lin(D.top) },
      uDirect: { value: new THREE.Vector3() }, uAmb: { value: new THREE.Vector3() }, uShape: v(D.shape), uHaze: v(D.haze), uStreak: v(D.streak), uWisp: { value: new THREE.Vector2(...D.wisp) }, uNoise: { value: (this.noiseTex = flowNoise()) }, uFlash: { value: new THREE.Vector4() },
    }
    this.mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: this.U, transparent: true, depthTest: false, depthWrite: false })
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.quad.frustumCulled = false
    if (D.bolts) this.bolt = new Lightning({ onStrike: (p) => this.onStrike?.(p), gentle: !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches })
    this.scene = new THREE.Scene(); this.scene.add(this.quad)
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  }

  build() {
    loadSkyPanoramas(this.renderer, { hd: this.D.hd && !isSaver() && !isLow(), alive: () => !this.dead }).then((P) => {
      if (!P) return
      this.pano = P
      if (this.D.shape[3] > 0) this._soften(P)
      else for (const k of ['uDa', 'uDb', 'uTa', 'uTb', 'uDh', 'uTh']) this.U[k].value = P[k] ?? null
      this.U.uHd.value = P.hd ? 1 : 0
      this.ready = true
    }).catch(() => { this.failed = true })
  }
  /** Soft worlds need only small, pre-blurred copies: make them and let the big ones go. */
  _soften(P) {
    this.soft = []
    const m = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: blit, uniforms: { t: { value: null } }, depthTest: false, depthWrite: false })
    const r = this.renderer, was = r.getRenderTarget(); this.quad.material = m
    for (const k of ['uDa', 'uDb', 'uTa', 'uTb']) {
      const rt = new THREE.WebGLRenderTarget(2048, 512, { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, generateMipmaps: true })
      m.uniforms.t.value = P[k]; r.setRenderTarget(rt); r.autoClear = true; r.render(this.scene, this.cam)
      this.soft.push(rt); this.U[k].value = rt.texture
    }
    r.setRenderTarget(was); this.quad.material = this.mat; m.dispose(); P.dispose(); this.pano = null
  }
  setLight(m) { this.U.uDirect.value.set(...m.face); this.U.uAmb.value.set(...m.groundAmbient); this.U.uNight.value = m.night }
  render(yaw, pitch, fov, aspect) {
    if (!this.ready) return
    if (this.bolt) {
      const now = performance.now() / 1000, dt = Math.min(0.1, now - (this._t ?? now)); this._t = now
      const w = this.bolt.update(now, dt, { night: this.U.uNight.value, real: getMotion() === 'real', look: { az: yaw * 180 / Math.PI, alt: pitch * 180 / Math.PI }, half: { x: Math.atan(Math.tan(fov / 2) * aspect) * 180 / Math.PI, y: fov * 90 / Math.PI }, calm: this.calm ?? 0 })
      this.U.uFlash.value.set(...this.bolt.dir, w)
    }
    const t = this.U.uTime.value * Math.PI / 180, D = this.D.drift
    this.U.uTurn.value.set((t * D[0]) % (2 * Math.PI), (t * D[1]) % (2 * Math.PI))
    this.renderer.autoClear = false
    this.renderer.render(this.scene, this.cam)
  }
  dispose() { this.dead = true; this.noiseTex.dispose(); this.pano?.dispose(); this.soft?.forEach((t) => t.dispose()); this.mat.dispose(); this.quad.geometry.dispose() }
}
