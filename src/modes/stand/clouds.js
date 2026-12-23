// The cloud tops of Saturn, Uranus and Neptune, in place of ground: the same baked cloud shapes as Jupiter's Station
// (station/skyPanorama.js), turned the other way round and re-lit, re-coloured and buried in haze for each world, with a
// generated layer of high, wind-drawn streaks above. One full-screen draw over the sky and stars.
import * as THREE from 'three'
import { skyCommon } from '../view/skyShaders.js'
import { loadSkyPanoramas, LAYERS } from '../station/skyPanorama.js'
import { isLow, isSaver } from '../../lib/perf/power.js'

const lin = (c) => new THREE.Vector3(...c.map((v) => (v / 255) ** 2.2))
const f = (x) => Number(x).toFixed(3)
// deep..top: cloud colours, sRGB. shape: deck height scale, tower height scale, tower cover, blur (texture level)
// haze: starts at km, fades over km, how much shadow it fills near you, contrast. streak: cover, east-west stretch, speed, brightness. drift: degrees a second, deck and towers
export const DECK = {
  saturn: { deep: [180, 158, 118], mid: [214, 196, 154], pale: [236, 224, 190], top: [246, 238, 214], shape: [1.0, 1.9, 0.92, 0], haze: [12, 100, 0.42, 0.85], streak: [0.34, 0.30, 0.010, 0.60], drift: [0.05, 0.10], night: 1.75, hd: true },
  uranus: { deep: [146, 190, 197], mid: [172, 211, 215], pale: [202, 230, 231], top: [240, 250, 248], shape: [1.1, 2.3, 0.80, 2.6], haze: [16, 90, 0.40, 0.74], streak: [0.40, 0.42, 0.006, 0.75], drift: [0.03, 0.06], hd: false },
  neptune: { deep: [54, 98, 150], mid: [84, 136, 184], pale: [128, 178, 216], top: [230, 240, 246], shape: [1.0, 2.0, 0.85, 0], haze: [10, 90, 0.38, 0.95], streak: [0.62, 0.20, 0.050, 1.2], drift: [0.16, 0.34], night: 1.6, hd: true },
}

const frag = /* glsl */ `${skyCommon}
uniform sampler2D uDa, uDb, uTa, uTb, uDh, uTh; uniform float uHd, uNight, uNightK;
uniform vec2 uTurn; uniform vec3 uDeep, uMid, uPale, uTop, uDirect, uAmb; uniform vec4 uShape, uHaze, uStreak;
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 5.3; a *= 0.5; } return s; }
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
  float band = (vnoise(vec2(g.x * 0.006, g.y * 0.022) + 9.0) * 0.65 + vnoise(vec2(g.x * 0.015, g.y * 0.05) + 31.0) * 0.35 - 0.5) * 0.9 + 0.55 + h * 0.022;
  vec3 alb = mix(uDeep, uMid, smoothstep(0.22, 0.42, band)); alb = mix(alb, uPale, smoothstep(0.42, 0.62, band)); alb = mix(alb, uTop, smoothstep(-2.0, 12.0, h) * 0.8);
  lit = mix(0.42, lit, uHaze.w);
  float s = smoothstep(0.02, 0.85, lit), rim = pow(max(mu, 0.0), 9.0) * (1.0 - B.b * B.b * 0.72) * 1.3;
  vec3 c = alb * (uDirect * (s * 1.05 + rim * (0.3 + 0.7 * lit)) + uAmb * (0.45 + 0.95 * open) * (1.0 + 0.5 * hd));
  float nl = (0.35 * B.r + 0.45 * A.w + 0.2 * open) * (1.0 + hd); nl = mix(0.5, nl, uHaze.w);
  c = mix(c, mix(vec3(0.62, 0.72, 0.90), alb / max(luma(alb), 0.02), 0.55) * (0.010 + 0.17 * pow(nl, 1.4)) * (0.65 + 0.7 * luma(alb)) * uNightK, uNight);
  float low = exp(-max(h + 4.0, 0.0) / 12.0), x = max(km - uHaze.x, 0.0);
  float hz = 1.0 - exp(-x / mix(uHaze.y * 2.0, uHaze.y, low));
  c = mix(c, fog * 0.6 + c * 0.45, uHaze.z * (1.0 - s) * (1.0 - exp(-x / (uHaze.y * 0.5))));      // haze fills the shadows first
  return mix(c, fog, hz * 0.96);
}
void over(inout vec3 c, inout float a, vec3 lc, float la){ c = mix(c, lc, la); a = la + a * (1.0 - la); }
void main(){
  vec3 d = viewDir(), m = vec3(1e-6 - d.x, d.y, d.z), sm = vec3(-uSun.x, uSun.y, uSun.z);        // m: mirrored, so the banks are not Jupiter's
  float mu = dot(d, uSun), t = uTime, el = degrees(asin(clamp(d.y, -1.0, 1.0)));
  vec3 fog = skyAtDir(normalize(vec3(d.x, 0.015, d.z)));
  vec3 c = fog; float a = 0.0;                                                               // c is always mixed over, a says how much of the sky it hides
  // high streaks: thin white cloud far above, drawn out along the winds
  if (d.y > 0.004 && uStreak.x > 0.0) {
    vec2 p = d.xz / (d.y + 0.07); p.x += t * uStreak.z * 6.0;
    vec2 q = vec2(p.x * uStreak.y, p.y * 1.15) + 0.45 * vec2(0.0, fbm(vec2(p.x * 0.16, p.y * 0.5) + 3.0));
    float n = fbm(q + 11.0), fil = fbm(vec2(q.x * 2.6 + 0.4 * n, q.y * 8.5) + 40.0), th = 0.66 - 0.24 * uStreak.x;
    float den = smoothstep(th, th + 0.20, n + (fil - 0.47) * 0.34) * (0.45 + 0.75 * fil) * smoothstep(0.004, 0.10, d.y);
    float tow = fbm(q + 11.0 + vec2(uSun.x * uStreak.y, uSun.z) * 0.10);                     // brighter on the side facing the Sun
    vec3 lc = uTop * (uDirect * (0.62 + 1.6 * clamp(n - tow + 0.10, 0.0, 0.5) + 0.9 * pow(max(mu, 0.0), 8.0)) + uAmb * 0.8) * uStreak.w;
    lc = mix(lc, vec3(0.62, 0.74, 0.95) * 0.075 * uNightK * uStreak.w, uNight);
    lc = mix(lc, fog, exp(-d.y * 7.0) * 0.6);
    over(c, a, lc, clamp(den, 0.0, 0.94));
  }
  // slow swell and rising billows keep the deck alive
  float ba = atan(m.x, m.z);
  vec2 sw = vec2(vnoise(vec2(ba * 9.0, d.y * 9.0 - t * 0.05)), vnoise(vec2(ba * 9.0 + 7.0, d.y * 9.0 - t * 0.06))) - 0.5;
  vec2 bl = vec2(vnoise(vec2(ba * 38.0, d.y * 38.0 - t * 0.16)), vnoise(vec2(ba * 38.0 + 9.0, d.y * 38.0 - t * 0.19))) - 0.5;
  float baz = ba + sw.x * 0.011 + bl.x * 0.0042, bel = el + (sw.y * 0.5 + bl.y * 0.26);
  vec2 u = uvOf(baz, bel * uShape.x, uTurn.x, ${f(LAYERS.deck.e0)}, ${f(LAYERS.deck.e1)});
  if (u.y < 0.998) {
    float L = uShape.w; u.y = max(u.y, 0.004);
    vec4 A = textureLod(uDa, u, L), B = textureLod(uDb, u, L);
    float hd = uHd > 0.5 ? textureLod(uDh, u, 0.0).r - 0.502 : 0.0;
    float down = smoothstep(0.55, 0.80, -d.y);                                               // straight down the picture runs out: billows on a flat map take over
    if (d.y < -0.12) { vec2 g = d.xz / -d.y * 7.0 + vec2(t * uStreak.z * 2.0, 0.0); float n1 = fbm(g + 0.8 * fbm(g * 0.6)), n2 = fbm(g * 3.1 + 17.0);
      hd += ((n1 - 0.47) * 0.6 + (n2 - 0.47) * 0.35) * smoothstep(0.12, 0.45, -d.y) * uHaze.w;
      A = mix(A, vec4(0.30 + 0.75 * (n1 - 0.2)), down); B = mix(B, vec4(0.45 + 0.6 * (n1 - 0.3), 0.55, 1.0, B.a), down); }
    float al = smoothstep(0.04, 0.96, B.b) * smoothstep(0.998, 0.95, u.y);
    over(c, a, cloud(A, B, hd, m, sm, uTurn.x, fog, mu, uShape.x), al);
  }
  u = uvOf(baz, bel * uShape.y, uTurn.y, ${f(LAYERS.towers.e0)}, ${f(LAYERS.towers.e1)});
  if (u.y > 0.002 && u.y < 0.998 && uShape.z > 0.0) {
    float L = uShape.w; vec4 A = textureLod(uTa, u, L), B = textureLod(uTb, u, L);
    vec2 H = uHd > 0.5 ? textureLod(uTh, u, 0.0).rg : vec2(0.502, B.b);
    float w = 0.0022 * (1.0 + L); vec2 wx = vec2(w, 0.0), wy = vec2(0.0, w * 4.2);
    float am = (H.g * 2.0 + textureLod(uTb, u + wx, L).b + textureLod(uTb, u - wx, L).b + textureLod(uTb, u + wy, L).b + textureLod(uTb, u - wy, L).b) / 6.0;
    float fray = (fbm(vec2(ba * 46.0, d.y * 70.0 - t * 0.10)) - 0.47) * 0.6;
    float al = smoothstep(0.10, 0.96, am + fray * 4.0 * am * (1.0 - am)) * smoothstep(0.002, 0.16, u.y) * uShape.z;
    if (al > 0.002) over(c, a, cloud(A, B, H.r - 0.502, m, sm, uTurn.y, fog, mu, uShape.y), al);
  }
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
      uDirect: { value: new THREE.Vector3() }, uAmb: { value: new THREE.Vector3() }, uShape: v(D.shape), uHaze: v(D.haze), uStreak: v(D.streak),
    }
    this.mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: this.U, transparent: true, depthTest: false, depthWrite: false })
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.quad.frustumCulled = false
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
  render() {
    if (!this.ready) return
    const t = this.U.uTime.value * Math.PI / 180, D = this.D.drift
    this.U.uTurn.value.set((t * D[0]) % (2 * Math.PI), (t * D[1]) % (2 * Math.PI))
    this.renderer.autoClear = false
    this.renderer.render(this.scene, this.cam)
  }
  dispose() { this.dead = true; this.pano?.dispose(); this.soft?.forEach((t) => t.dispose()); this.mat.dispose(); this.quad.geometry.dispose() }
}
