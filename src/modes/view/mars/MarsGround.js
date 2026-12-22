import * as THREE from 'three'
import { SITES, SHAPES, HILLS, groundWedge, placeRocks, shapeRadius, fbm } from './terrain.js'
import { groundVert, groundFrag, rockVert, rockFrag, depthFrag, hillVert, hillFrag, tileFrag, quadVert, contactVert, contactFrag } from './groundShaders.js'
import { isSaver, isLow } from '../../../lib/perf/power.js'

// The 3D ground of a site (Mars, and the other solid worlds in modes/stand, which pass their own look): one polar terrain mesh, thousands of instanced rocks, two sun shadow maps and the hills
// on the horizon. The eye never moves, so everything is cut into wedges around it and each rock's level of detail is fixed.
const WEDGES = 8
const LOD = [9, 4, 1] // subdivisions of the ball: 2000, 500, 80 triangles
const NEAR_R = 9, FAR_R = 95 // metres covered by each shadow map
const CONTACT_R = 13

/** How far the ground is lifted for night eyes. It starts before sunset, or dusk would be darker than midnight. */
export const nightLift = (alt) => { const t = Math.min(1, Math.max(0, (6 - alt) / 14)); return t * t * (3 - 2 * t) }

export class MarsGround {
  /** look: null for Mars, or { S, hills, tiles, tileFrag, groundFrag, defines } for another world. */
  constructor(renderer, siteId, sky, look = null) {
    this.renderer = renderer
    this.look = look
    this.site = look ? look.S : SITES[siteId] || SITES.jezero
    this.hills = look ? look.hills : HILLS[siteId] || HILLS.jezero
    this.siteId = siteId
    this.disposables = []
    this.ready = false
    this.shadowDir = null
    this.quality = isSaver() ? 0.5 : isLow() ? 0.7 : 1
    const S = this.site, v3 = (a) => ({ value: new THREE.Vector3(...a) })
    this.cam = new THREE.PerspectiveCamera(75, 1, 0.15, 2400)
    this.U = {
      ...sky, // uRes uYaw uPitch uFov uReveal uTime uSun uSunAlt uSkyLUT uLutSize
      uFace: { value: new THREE.Vector3() }, uGroundAmbient: { value: new THREE.Vector3() }, uBeta: { value: S.beta ?? 0.04 }, uNight: { value: 0 }, uNightK: { value: S.night }, uDust: { value: S.beta === undefined ? 1 : 0 },
      uSh0: { value: null }, uSh1: { value: null }, uL0: { value: new THREE.Matrix4() }, uL1: { value: new THREE.Matrix4() }, uShOn: { value: 0 },
      uSoftShadow: { value: S.softShadow ?? 1 }, uOpp: { value: S.opp ?? 0 }, uRough: { value: S.rough ?? 1 }, uFine: { value: S.fine ?? 1 }, uNightDir: v3([-0.612, 0.69, 0.39]), uNightTint: v3(S.nightTint ?? [0.86, 0.95, 1.22]),
      uSoil: { value: null }, uGrit: { value: null }, uHue: { value: S.hue ?? 1 }, uLow: { value: S.low ?? 2.4 }, uRipple: { value: null }, uRockT: { value: null }, uContact: { value: null }, uContactR: { value: CONTACT_R },
      uSand: v3(S.sand), uDark: v3(S.dark), uRockC: v3(S.rock), uSlab: v3(S.slab), uEye: { value: S.eye }, uRippleK: { value: S.ripple }, uStrata: { value: S.strata },
      uLight: { value: new THREE.Matrix4() }, uDepthPass: { value: 0 },
    }
  }

  /** Builds in short steps so the page keeps responding; resolves when the ground can be drawn. */
  async build() {
    const rest = () => new Promise((r) => setTimeout(r, 0))
    this._tiles(); await rest()
    this._hills(); if (this.dead) return; await rest()
    this.scene = new THREE.Scene()
    const mat = this._mat(groundVert, this.look?.groundFrag ?? groundFrag, {}, THREE.DoubleSide, this.look ? { defines: this.look.defines } : {})
    const nAng = this.quality < 1 ? 512 : 768, nRad = this.quality < 1 ? 360 : 520
    for (let k = 0; k < WEDGES; k++) {
      const w = groundWedge(this.site, k, WEDGES, nAng, nRad)
      this._mesh(this.scene, this._geo({ position: [w.pos, 3], nor: [w.nor, 3], mask: [w.mask, 2] }, w.idx), mat, k)
      await rest(); if (this.dead) return
    }
    this._rocks(); if (this.dead) return
    this._shadowMaps()
    this.ready = true
  }

  _mat(vertexShader, fragmentShader, extra = {}, side = THREE.BackSide, o = {}) {
    const m = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...this.U, ...extra }, side, ...o })
    this.disposables.push(m)
    return m
  }
  _geo(attrs, idx) {
    const g = new THREE.BufferGeometry()
    for (const [k, [a, n]] of Object.entries(attrs)) g.setAttribute(k, new THREE.BufferAttribute(a, n))
    if (idx) g.setIndex(new THREE.BufferAttribute(idx, 1))
    this.disposables.push(g)
    return g
  }
  _mesh(scene, geo, mat, wedge) {
    const m = new THREE.Mesh(geo, mat)
    m.frustumCulled = false; m.matrixAutoUpdate = false
    m.userData.az = wedge === undefined ? null : ((wedge + 0.5) / WEDGES) * 2 * Math.PI
    scene.add(m)
    return m
  }
  _target(size, o = {}) {
    const t = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: Math.min(8, this.renderer.capabilities.getMaxAnisotropy()), ...o })
    this.disposables.push(t)
    return t
  }

  _tiles() {
    const r = this.renderer, scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    const mat = new THREE.ShaderMaterial({ vertexShader: quadVert, fragmentShader: this.look?.tileFrag ?? tileFrag, uniforms: { uKind: { value: 0 } }, depthTest: false })
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
    scene.add(quad)
    for (const [i, u] of ['uSoil', 'uRipple', 'uRockT', 'uGrit'].entries()) {
      const t = this._target(1024)
      mat.uniforms.uKind.value = this.look?.tiles[i] ?? i
      r.setRenderTarget(t); r.render(scene, cam)
      this.U[u].value = t.texture
    }
    r.setRenderTarget(null)
    mat.dispose(); quad.geometry.dispose()
  }

  _hills() {
    this.hillScene = new THREE.Scene()
    const NA = this.quality < 1 ? 1440 : 2160, NT = 40
    for (const [li, H] of this.hills.entries()) {
      const W = NA + 1, pos = new Float32Array(W * NT * 3), nor = new Float32Array(W * NT * 3), hv = new Float32Array(W * NT * 2)
      for (let i = 0; i < W; i++) {
        const az = ((i % NA) / NA) * 360, a = az * Math.PI / 180, top = H.top(az), cx = Math.cos(a) * 26 + 60 + li * 9, cz = Math.sin(a) * 26 + 60
        for (let j = 0; j < NT; j++) {
          const t = j / (NT - 1), o = (j * W + i)
          // spurs, gullies and benches: broken up along the slope as well as across it
          const f1 = 1 - Math.abs(2 * fbm(cx * 0.55 + t * 2.2, cz * 0.55 - t * 1.6, 5) - 1), f2 = fbm(cx * 1.6 + 7, cz * 1.6 + t * 9, 4)
          const el = Math.max(-0.4, -0.4 + (top + 0.4) * (Math.pow(t, 0.9) - (0.13 * (f1 - 0.6) + 0.10 * (f2 - 0.5)) * Math.sin(Math.PI * t)))
          const d = H.near + (H.far - H.near) * (t * t * 0.6 + t * 0.4)
          pos[o * 3] = Math.sin(a) * d; pos[o * 3 + 1] = Math.tan(el * Math.PI / 180) * d; pos[o * 3 + 2] = Math.cos(a) * d
          hv[o * 2] = t; hv[o * 2 + 1] = d
        }
      }
      const at = (i, j, k) => pos[(Math.min(NT - 1, Math.max(0, j)) * W + ((i + NA) % NA)) * 3 + k]
      for (let j = 0; j < NT; j++) for (let i = 0; i < W; i++) {
        const ux = at(i + 1, j, 0) - at(i - 1, j, 0), uy = at(i + 1, j, 1) - at(i - 1, j, 1), uz = at(i + 1, j, 2) - at(i - 1, j, 2)
        const vx = at(i, j + 1, 0) - at(i, j - 1, 0), vy = at(i, j + 1, 1) - at(i, j - 1, 1), vz = at(i, j + 1, 2) - at(i, j - 1, 2)
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
        const l = (ny < 0 ? -1 : 1) * (Math.hypot(nx, ny, nz) || 1), o = (j * W + i) * 3
        nor[o] = nx / l; nor[o + 1] = ny / l; nor[o + 2] = nz / l
      }
      const idx = new Uint32Array(NA * (NT - 1) * 6)
      let q = 0
      for (let j = NT - 2; j >= 0; j--) for (let i = 0; i < NA; i++) { const a = j * W + i; idx.set([a, a + 1, a + W, a + 1, a + W + 1, a + W], q); q += 6 } // far rows first
      const mat = this._mat(hillVert, hillFrag, { uTint: { value: new THREE.Vector3(...H.tint) }, uStrata: { value: H.strata }, uMount: { value: H.mount || 0 } }, THREE.DoubleSide, { depthTest: false, depthWrite: false })
      this._mesh(this.hillScene, this._geo({ position: [pos, 3], nor: [nor, 3], hv: [hv, 2] }, idx), mat).renderOrder = li
    }
  }

  _shape(sh, detail) {
    const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position.array, n = p.length / 3
    const pos = new Float32Array(p.length), nor = new Float32Array(p.length), memo = new Map()
    const point = (x, y, z) => { const l = Math.hypot(x, y, z), d = [x / l, y / l, z / l], r = shapeRadius(sh, d); return [d[0] * r, d[1] * r, d[2] * r] }
    for (let i = 0; i < n; i++) {
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], key = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`
      let m = memo.get(key)
      if (!m) {
        const c = point(x, y, z), e = 0.05
        const t = Math.abs(y) < 0.9 ? [z, 0, -x] : [0, -z, y], tl = Math.hypot(...t), a = t.map((v) => v / tl), b = [y * a[2] - z * a[1], z * a[0] - x * a[2], x * a[1] - y * a[0]]
        const u = point(x + a[0] * e, y + a[1] * e, z + a[2] * e), v = point(x + b[0] * e, y + b[1] * e, z + b[2] * e)
        const U = u.map((q, k) => q - c[k]), V = v.map((q, k) => q - c[k])
        let N = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]]
        const l = (N[0] * c[0] + N[1] * c[1] + N[2] * c[2] < 0 ? -1 : 1) * (Math.hypot(...N) || 1)
        memo.set(key, (m = { c, N: N.map((q) => q / l) }))
      }
      pos.set(m.c, i * 3); nor.set(m.N, i * 3)
    }
    // broken rock has edges: lean each corner's normal toward its own flat face
    for (let i = 0; i < n; i += 3) {
      const A = pos.subarray(i * 3, i * 3 + 9)
      const ux = A[3] - A[0], uy = A[4] - A[1], uz = A[5] - A[2], vx = A[6] - A[0], vy = A[7] - A[1], vz = A[8] - A[2]
      let f = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(...f) || 1
      for (let k = 0; k < 3; k++) { const o = (i + k) * 3; let s = 0; for (let c = 0; c < 3; c++) { nor[o + c] = nor[o + c] * 0.6 + (f[c] / l) * 0.4; s += nor[o + c] ** 2 } s = Math.sqrt(s) || 1; for (let c = 0; c < 3; c++) nor[o + c] /= s }
    }
    g.dispose()
    return { pos, nor }
  }

  _rocks() {
    const rocks = (this.rocks = placeRocks(this.site, this.quality)), groups = new Map()
    for (const k of rocks) {
      const w = Math.floor((((Math.atan2(k.x, k.z) / (2 * Math.PI)) + 1) % 1) * WEDGES), id = `${k.shape}|${k.lod}|${w}`
      if (!groups.has(id)) groups.set(id, [])
      groups.get(id).push(k)
    }
    const kinds = { rock: 0, round: 0, shard: 0, layered: 1, slab: 2 }, mats = [0, 1, 2].map((k) => this._mat(rockVert, rockFrag, { uKind: { value: k } }, THREE.BackSide))
    const shapes = new Map(), q = new THREE.Quaternion(), e = new THREE.Euler()
    for (const [id, list] of groups) {
      const [s, l, w] = id.split('|').map(Number), sk = `${s}|${l}`
      if (!shapes.has(sk)) { const { pos, nor } = this._shape(SHAPES[s], LOD[l]); shapes.set(sk, { position: new THREE.BufferAttribute(pos, 3), nor: new THREE.BufferAttribute(nor, 3) }) }
      const g = new THREE.InstancedBufferGeometry(), sg = shapes.get(sk), n = list.length
      const P = new Float32Array(n * 4), R = new Float32Array(n * 4), V = new Float32Array(n * 4), V2 = new Float32Array(n * 4)
      list.forEach((k, i) => {
        P.set([k.x, k.y, k.z, k.s], i * 4)
        q.setFromEuler(e.set(k.tilt, k.yaw, k.tilt * 0.6)); R.set([q.x, q.y, q.z, q.w], i * 4)
        V.set([k.sy, k.base, k.tone, k.dust], i * 4); V2.set([k.sx, k.sz, k.hue, k.pits], i * 4)
      })
      g.setAttribute('position', sg.position); g.setAttribute('nor', sg.nor)
      for (const [name, a] of [['iPos', P], ['iRot', R], ['iVar', V], ['iVar2', V2]]) g.setAttribute(name, new THREE.InstancedBufferAttribute(a, 4))
      g.instanceCount = n
      this.disposables.push(g)
      this._mesh(this.scene, g, mats[kinds[SHAPES[s].kind]], w).userData.lod = l
    }
    // the soft dark contact patch under each rock
    const near = rocks.filter((k) => Math.abs(k.x) < CONTACT_R + 1 && Math.abs(k.z) < CONTACT_R + 1)
    const g = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(2, 2)
    g.index = plane.index; g.setAttribute('position', plane.attributes.position)
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(Float32Array.from(near.flatMap((k) => [k.x, 0, k.z, k.s * (SHAPES[k.shape].kind === 'slab' ? 0.8 : 0.85)])), 4)); g.instanceCount = near.length
    const m = new THREE.ShaderMaterial({ vertexShader: contactVert, fragmentShader: contactFrag, uniforms: { uR: { value: CONTACT_R } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor })
    const scene = new THREE.Scene(), mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; scene.add(mesh)
    const t = this._target(1024, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }), r = this.renderer
    r.setRenderTarget(t); r.setClearColor(0xffffff, 1); r.autoClear = true; r.clear(); r.render(scene, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); r.setClearColor(0x000000, 1); r.setRenderTarget(null)
    this.U.uContact.value = t.texture
    g.dispose(); m.dispose(); plane.dispose()
  }

  _shadowMaps() {
    const size = this.quality < 1 ? 1024 : 2048
    this.sh = [NEAR_R, FAR_R].map((R, i) => {
      const t = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
      const d = (t.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType))
      d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter
      this.U[`uSh${i}`].value = d
      this.disposables.push(t, d)
      return { R, t }
    })
    this.depthMats = [this._mat(groundVert, depthFrag, {}, THREE.DoubleSide), this._mat(rockVert, depthFrag, {}, THREE.DoubleSide)]
  }
  /** Redraw the shadow maps when the Sun has moved enough to see (about every half minute in real time). */
  _shadows() {
    const s = this.U.uSun.value
    this.U.uShOn.value = s.y > 0.004 && !this.noShadow ? 1 : 0
    if ((s.y <= 0.004 && this.shadowDir) || // drawn once even at night: a depth texture that was never drawn cannot be bound
      (this.shadowDir && this.shadowDir.dot(s) > 0.9999965)) return
    this.shadowDir = (this.shadowDir || new THREE.Vector3()).copy(s)
    const up = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3().crossVectors(up, s).normalize(), b = new THREE.Vector3().crossVectors(s, a), cos = Math.hypot(s.x, s.z)
    const r = this.renderer
    this.U.uDepthPass.value = 1
    const swap = []
    for (const m of this.scene.children) { swap.push(m.material); m.material = m.geometry.isInstancedBufferGeometry ? this.depthMats[1] : this.depthMats[0] }
    this.U.uShOn.value = 0
    for (const [i, { R, t }] of this.sh.entries()) {
      const H = i ? 5 : 1.6, kv = 1 / (R * Math.max(s.y, 0) + H * cos), kw = 1 / (R * 1.45 * cos + H * 3)
      const L = this.U[`uL${i}`].value.set(a.x / R, a.y / R, a.z / R, 0, b.x * kv, b.y * kv, b.z * kv, 0, -s.x * kw, -s.y * kw, -s.z * kw, 0, 0, 0, 0, 1)
      this.U.uLight.value.copy(L)
      const keep = [this.U.uSh0.value, this.U.uSh1.value]
      this.U.uSh0.value = this.U.uSh1.value = null
      for (const m of this.scene.children) m.visible = !(i && m.userData.lod === undefined) // the ground itself only casts in the near map
      r.setRenderTarget(t); r.autoClear = true; r.clear(); r.render(this.scene, this.cam)
      ;[this.U.uSh0.value, this.U.uSh1.value] = keep
    }
    r.setRenderTarget(null)
    this.scene.children.forEach((m, i) => { m.material = swap[i]; m.visible = true })
    this.U.uDepthPass.value = 0
    this.U.uShOn.value = s.y > 0.004 && !this.noShadow ? 1 : 0
  }

  setLight(model) {
    const s = Math.max(Math.sin(model.alt * Math.PI / 180), 0)
    if (model.face) { // another world's own light (modes/stand/light.js)
      this.U.uFace.value.set(...model.face); this.U.uGroundAmbient.value.set(...model.groundAmbient); this.U.uNight.value = model.night
      if (model.nightDir) this.U.uNightDir.value.set(...model.nightDir).normalize()
      if (model.nightTint) this.U.uNightTint.value.set(...model.nightTint)
      this.noShadow = !!model.diffuse
      return
    }
    this.U.uFace.value.set(...model.groundDirect).multiplyScalar(1 / Math.max(s, 0.05))
    // a low Sun leaves flat ground very dark next to the bright sky; the eye lifts it, so the scene does too
    const low = Math.min(1, Math.max(0, (14 - model.alt) / 14))
    this.U.uGroundAmbient.value.set(...model.groundAmbient).multiplyScalar(1 + 6 * low)
    this.U.uNight.value = nightLift(model.alt)
  }

  render(yaw, pitch, fov, aspect) {
    if (!this.ready) return
    this._shadows()
    const c = this.cam, r = this.renderer
    c.fov = fov * 180 / Math.PI; c.aspect = aspect; c.updateProjectionMatrix()
    c.up.set(0, 1, 0); c.position.set(0, 0, 0)
    c.lookAt(-Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw))
    // only draw the wedges in view (all of them when looking steeply up or down, where the view spans every bearing)
    const hf = Math.atan(Math.tan(fov / 2) * aspect) , steep = Math.abs(pitch) + fov / 2, wide = steep > 1.35 ? Math.PI : Math.min(Math.PI, Math.atan(Math.tan(hf) / Math.max(0.05, Math.cos(steep)) * Math.cos(fov / 2)) + 0.12)
    for (const m of this.scene.children) { let d = Math.abs(m.userData.az - yaw) % (2 * Math.PI); if (d > Math.PI) d = 2 * Math.PI - d; m.visible = d < wide + Math.PI / WEDGES }
    r.autoClear = false
    r.render(this.hillScene, c)
    r.clearDepth()
    r.render(this.scene, c)
  }

  dispose() { this.dead = true; for (const d of this.disposables) d.dispose(); this.disposables = []; this.rocks = null }
}
