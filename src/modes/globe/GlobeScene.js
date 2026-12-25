// The Globe engine: a lit sphere with streamed map tiles, relief shading from elevation tiles, atmosphere rim,
// star backdrop, inertial orbit camera. Renders ON DEMAND: when nothing moves, nothing is drawn.
import * as THREE from 'three'
import { createRenderer } from '../../lib/gl/index.js'
import { STARS } from '../../lib/astro/stars.data.js'
import { pixelCap, onVisibility, isSaver, sceneFps, getPowerMode, Boost } from '../../lib/perf/power.js'
import { JupiterFluff, fluffFade } from './jupiterFluff.js'
import {
  toVec3, fromVec3, tileBounds, ancestorRect, tileUrl, levelForView, minDistFor, sunDirection, approxMoonSun,
  sceneFrame, tileCols, tileRows, clamp, D2R, R2D,
} from './geo.js'
import { probe } from '../../lib/perf/probe.js'
import { makePlaceholder } from './placeholder.js'
import { makeJupiterBase, makeJupiterShells } from './jupiterLayers.js'
import { liveUniforms, Lightning, makeAurora, makeMoons } from './jupiterLive.js'
import { rotationDeg, moonScene, grsShift0, bandShift, subEarthPoint, MOONS } from '../../lib/astro/jovian.js'

const FOV = 50
const TILE_BYTES = 256 * 256 * 4
const BUDGET = 60 * 1024 * 1024
const MAX_FLIGHTS = 6
const FADE_MS = 380

// ---- shaders ---------------------------------------------------------------------------------------------
const globeVert = /* glsl */ `
uniform sampler2D uDem; uniform vec4 uDemRect; uniform float uHasDem, uDispK, uDispZero;
varying vec2 vUv; varying vec3 vN; varying vec3 vP;
void main() {
  vUv = uv; vN = position;
  vec3 p = position;
  if (uDispK > 0.0 && uHasDem > 0.5) { // real relief: lift the vertex by the elevation (radii), same data as the shading
    float g = texture2D(uDem, uDemRect.xy + uv * uDemRect.zw).r;
    p *= 1.0 + (g - uDispZero) * uDispK;
  }
  vP = p;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`

const globeFrag = /* glsl */ `
precision highp float;
uniform sampler2D uMap; uniform sampler2D uDem;
uniform vec4 uDemRect;        // dem uv of this patch: offset x, offset y, scale x, scale y
uniform vec2 uDemTexel;       // one dem texel in dem uv
uniform float uHasDem, uDemScale, uGray, uFalse, uOpacity, uAmb, uSat;
uniform vec3 uSun, uCam, uTint, uAtmo, uRim; uniform float uAtmoK, uOpaque, uRings, uRingIn, uRingOut;
uniform sampler2D uRingTex;
varying vec2 vUv; varying vec3 vN; varying vec3 vP;
vec3 ramp(float l) { // false colour for radar, in the pale yellow-white Venus shows from space (dim olive-grey -> cream)
  vec3 a = vec3(0.23, 0.21, 0.15), b = vec3(0.56, 0.52, 0.39), c = vec3(0.91, 0.87, 0.69);
  return l < 0.5 ? mix(a, b, l * 2.0) : mix(b, c, (l - 0.5) * 2.0);
}
void main() {
  vec3 n = normalize(vN);
  vec4 t = texture2D(uMap, vUv);
  vec3 alb = t.rgb;
  if (uGray > 0.5) alb = vec3(t.r) * uTint;
  else alb = mix(vec3(dot(alb, vec3(0.2126, 0.7152, 0.0722))), alb, uSat);
  if (uFalse > 0.5) { float l = clamp((t.r - 0.28) * 2.1, 0.0, 1.0); alb = ramp(l); }
  vec3 east = cross(vec3(0.0, 1.0, 0.0), n);
  east = length(east) < 1e-3 ? vec3(0.0, 0.0, -1.0) : normalize(east);
  vec3 north = cross(n, east);
  vec3 nn = n;
  if (uHasDem > 0.001) {
    vec2 du = uDemRect.xy + vUv * uDemRect.zw;
    float e = texture2D(uDem, du + vec2(uDemTexel.x, 0.0)).r - texture2D(uDem, du - vec2(uDemTexel.x, 0.0)).r;
    float s = texture2D(uDem, du - vec2(0.0, uDemTexel.y)).r - texture2D(uDem, du + vec2(0.0, uDemTexel.y)).r; // v grows southward
    nn = normalize(n - (e * east + s * north) * uDemScale * uHasDem);
  }
  float sd = dot(n, uSun);
  float lit = smoothstep(-0.07, 0.16, sd);                    // soft twilight band instead of a hard line
  float diff = max(dot(nn, uSun), 0.0);
  diff = mix(diff, max(sd, 0.0), 0.35);                        // keep a little of the plain sphere so relief is not harsh
  vec3 col = alb * (uAmb + lit * diff * 1.18);
  // atmosphere seen at the limb: scatters toward the Sun, bluer in the twilight (Mars)
  vec3 V = normalize(uCam - vP);
  float ndv = clamp(dot(n, V), 0.0, 1.0);
  if (uAtmoK > 0.0) {
    float rim = pow(1.0 - ndv, 2.5);
    vec3 ac = mix(uRim, uAtmo, smoothstep(0.0, 0.5, sd));
    col = mix(col, col * (1.0 - 0.45 * uOpaque) + ac * (0.25 + lit) * 0.5, clamp(rim * uAtmoK * (0.45 + 0.55 * uOpaque), 0.0, 0.92));
    col = mix(col, ac * (0.12 + 0.55 * lit), uOpaque * 0.12);
  }
  // Saturn: the rings cast a shadow on the cloud tops
  if (uRings > 0.5 && abs(uSun.y) > 0.02) {
    float tt = -n.y / uSun.y;
    if (tt > 0.0) {
      float r = length((n + uSun * tt).xz);
      if (r > uRingIn && r < uRingOut) {
        float u = (r - uRingIn) / (uRingOut - uRingIn);
        float a = texture2D(uRingTex, vec2(u, 0.5)).a;
        col *= 1.0 - 0.7 * a;
      }
    }
  }
  gl_FragColor = vec4(col, uOpacity);
  #include <colorspace_fragment>
}`

const atmVert = /* glsl */ `varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(position); vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `
const atmFrag = /* glsl */ `
precision highp float;
uniform vec3 uCam, uSun, uAtmo, uRim; uniform float uK, uShell, uSoft;
varying vec3 vN; varying vec3 vP;
void main() {
  vec3 V = normalize(uCam - vP);
  float ndv = abs(dot(vN, V));
  float a;
  if (uSoft > 0.5) a = pow(1.0 - ndv, 3.2) * smoothstep(0.0, 0.2, ndv); // Jupiter: fades out at the shell's own edge
  else {
    // b: how close this line of sight passes to the centre (1 = the planet's edge). Brightest at the edge, thinning outward to nothing.
    float b = uShell * sqrt(max(0.0, 1.0 - ndv * ndv)), h = clamp((b - 1.0) / (uShell - 1.0), 0.0, 1.0);
    a = b > 1.0 ? 0.55 * (exp(-3.2 * h) - 0.0408) / 0.9592 : 0.14 * pow(1.0 - sqrt(max(0.0, 1.0 - b * b)), 3.0);
  }
  vec3 W = normalize(vP);
  float sd = dot(W, uSun);
  float sun = smoothstep(-0.35, 0.25, sd);
  vec3 c = mix(uRim, uAtmo, smoothstep(0.0, 0.6, sd));
  float g = a * sun * uK;
  gl_FragColor = vec4(c * g, g);
  #include <colorspace_fragment>
}`

const starVert = /* glsl */ `
attribute float aSize; attribute vec3 aColor; varying vec3 vC;
void main() { vC = aColor; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize; }`
const starFrag = /* glsl */ `
precision highp float; varying vec3 vC; uniform float uDim;
void main() { vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(d)); gl_FragColor = vec4(vC * a * uDim, 1.0); }`

const skyVert = /* glsl */ `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `
const skyFrag = /* glsl */ `
precision highp float; varying vec3 vD; uniform float uDim;
// The Milky Way in galactic coordinates (J2000 pole at RA 192.86, Dec 27.13): a thin disc, brightest toward Sgr A.
float h(vec3 p){ p = fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float nz(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
void main() {
  vec3 d = normalize(vD);
  vec3 pole = normalize(vec3(cos(27.128*0.0174533)*cos(192.859*0.0174533), cos(27.128*0.0174533)*sin(192.859*0.0174533), sin(27.128*0.0174533)));
  vec3 ctr = normalize(vec3(cos(-28.94*0.0174533)*cos(266.4*0.0174533), cos(-28.94*0.0174533)*sin(266.4*0.0174533), sin(-28.94*0.0174533)));
  float b = asin(clamp(dot(d, pole), -1.0, 1.0));
  float toC = max(dot(d, ctr), 0.0);
  float band = exp(-b*b/(2.0*0.11*0.11));
  float cloud = 0.45 + 0.9*nz(d*7.0) * nz(d*15.0+3.0);
  float g = band * cloud * (0.5 + 0.9*pow(toC, 3.0));
  vec3 c = mix(vec3(0.5,0.56,0.8), vec3(0.95,0.82,0.62), pow(toC, 2.0)) * g * 0.07 * uDim;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`

const ringVert = /* glsl */ `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `
const ringFrag = /* glsl */ `
precision highp float;
uniform sampler2D uRingTex; uniform vec3 uSun; uniform float uIn, uOut, uAmb;
varying vec3 vP;
void main() {
  float r = length(vP.xz);
  float u = (r - uIn) / (uOut - uIn);
  vec4 t = texture2D(uRingTex, vec2(u, 0.5));
  // the globe's shadow falls across the rings on the night side
  float along = dot(vP, uSun);
  float shadow = 1.0;
  if (along < 0.0) { float dperp = length(vP - uSun * along); shadow = smoothstep(0.96, 1.04, dperp); }
  float lit = mix(0.12, 1.0, shadow);
  gl_FragColor = vec4(t.rgb * lit * (uAmb + 1.0), t.a);
  #include <colorspace_fragment>
}`

function ringTexture() {
  const W = 512, c = document.createElement('canvas')
  c.width = W; c.height = 1
  const ctx = c.getContext('2d'), img = ctx.createImageData(W, 1)
  // radii in Saturn radii (60,268 km): C ring 1.24-1.53, B 1.53-1.95, Cassini division 1.95-2.03, A 2.03-2.27 (Encke gap ~2.21)
  const IN = 1.24, OUT = 2.27
  for (let i = 0; i < W; i++) {
    const r = IN + (OUT - IN) * (i / (W - 1))
    let a = 0, k = 0.78
    if (r < 1.53) { a = 0.18 + 0.1 * Math.sin(r * 90); k = 0.55 }
    else if (r < 1.95) { a = 0.88 + 0.1 * Math.sin(r * 60) * Math.sin(r * 17); k = 0.9 }
    else if (r < 2.03) { a = 0.1; k = 0.5 }
    else { a = 0.7 + 0.15 * Math.sin(r * 120); k = 0.82; if (Math.abs(r - 2.21) < 0.008) a = 0.05 }
    a = Math.max(0, Math.min(1, a + 0.05 * Math.sin(r * 400)))
    img.data.set([255 * k, 238 * k, 205 * k, 255 * a], i * 4)
  }
  ctx.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false
  return t
}

const w_hasDem = (w) => !!w?.dem

// ---- patch geometry --------------------------------------------------------------------------------------
const geoCache = new Map()
function patchGeometry(z, x, y, seg) {
  const key = `${z}/${x}/${y}/${seg}`
  if (geoCache.has(key)) return geoCache.get(key)
  const b = z === -1 ? { lon0: -180, lon1: 180, lat0: -90, lat1: 90 } : tileBounds(z, x, y)
  const nx = seg * (z === -1 ? 8 : 1), ny = seg * (z === -1 ? 4 : 1)
  const pos = [], uv = [], idx = []
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const u = i / nx, v = j / ny
    const lon = b.lon0 + (b.lon1 - b.lon0) * u, lat = b.lat1 - (b.lat1 - b.lat0) * v
    pos.push(...toVec3(lat, lon)); uv.push(u, v)
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, c = a + nx + 1
    idx.push(a, c, a + 1, a + 1, c, c + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeBoundingSphere()
  g.boundingSphere.radius += 0.06 // displaced vertices can stand above the unit sphere
  if (geoCache.size > 400) geoCache.clear()
  geoCache.set(key, g)
  return g
}

// worlds whose 4096 base map has a 2048 twin (name-color-2k.webp) used from far away
const LO_BASE = new Set(['mars', 'moon', 'mercury', 'venus', 'io', 'europa', 'titan'])
export class GlobeScene {
  constructor(canvas, { onFrame, onStatus, onTele } = {}) {
    this.canvas = canvas
    this.onFrame = onFrame
    this.onStatus = onStatus
    this.onTele = onTele
    this.renderer = createRenderer({ canvas, antialias: true, powerPreference: 'low-power', alpha: false })
    this.renderer.setClearColor(0x02030a, 1)
    this.scene = new THREE.Scene()
    this.fov = FOV
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 400)
    this.dirty = true
    this.animating = false
    this.lastDraw = 0
    this.moving = 0
    // camera state: focus point on the surface, distance from it (radii), tilt from straight down, heading from north
    this.cam = { lat: 10, lon: 0, L: 2.6, tilt: 0, heading: 0 }
    this.dprAdapt = 1
    this.vel = { x: 0, y: 0 }
    this.flight = null
    this.exag = 2
    this.date = new Date()
    this.tiles = new Map() // key -> { tex, bytes, last, state }
    this.queue = []
    this.inflight = 0
    this.okCount = 0; this.failCount = 0
    this.patches = new Map()
    this.world = null
    this.groups = { globe: new THREE.Group(), stars: new THREE.Group() }
    this.scene.add(this.groups.stars, this.groups.globe)
    this._buildSky()
    this._resize = this._resize.bind(this)
    window.addEventListener('resize', this._resize)
    window.visualViewport?.addEventListener('resize', this._resize)
    window.addEventListener('orientationchange', this._resize)
    if (typeof ResizeObserver !== 'undefined') { this._ro = new ResizeObserver(() => this._resize()); this._ro.observe(this.canvas) }
    this._offVis = onVisibility?.((hidden) => { this.hidden = hidden; if (!hidden) this.invalidate() })
    this.ringTex = null
    this._resize()
  }

  // ---- world ---------------------------------------------------------------------------------------------
  setWorld(world) {
    this._clearWorld()
    this.world = world
    this._loadBase = null; this._baseUrl = null; this._lo = null
    const g = this.groups.globe
    const color = world.color
    this.minL = 0.05
    this.demMaxZ = world.dem?.maxZ ?? 0
    // base textures: bundled low-res (tiled worlds) or the one global map / placeholder
    this.live = world.jupiter ? liveUniforms() : null
    this.baseMat = world.jupiter ? makeJupiterBase(null, null, world, this.live) : this._material()
    const loader = new THREE.TextureLoader()
    const setMap = (tex, mips = true) => { tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = mips; tex.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; tex.anisotropy = 4; tex.needsUpdate = true; this.baseMat.uniforms.uMap.value = tex; this.baseTex = tex; this.fluff?.setMap(tex); for (const m of this.jupShells || []) m.material.uniforms.uMap.value = tex; this.invalidate() }
    if (color.pending) {
      this.status = { pending: true, mode: 'placeholder' }
      queueMicrotask(() => this.onStatus?.({ mode: 'placeholder', pending: true }))
      setMap(makePlaceholder(color))
      loader.load(color.file, (t) => { this.status = { mode: 'texture' }; setMap(t); this.onStatus?.(this.status) }, undefined, () => {})
    } else {
      this.status = { mode: color.url ? 'tiles' : 'texture' }
      // A 2048 map (with mips) from far away, the full 4096 map (no mip chain) once zoomed in. Same picture at each distance, ~25 MB less texture memory.
      const lo = color.lo || (LO_BASE.has(world.id) ? color.base.replace('-color.webp', '-color-2k.webp') : null)
      this._lo = lo
      this._loadBase = (hi) => {
        const want = hi ? color.base : (lo || color.base)
        if (this._baseUrl === want) return
        this._baseUrl = want
        loader.load(want, (t) => {
          if (this.disposed || (this._baseUrl !== want && this.baseTex)) { t.dispose(); return } // a superseded map is still better than none
          const old = this.baseTex
          setMap(t, !(hi && lo))
          if (old && old !== t) old.dispose()
        }, undefined, () => { this._baseUrl = null; this.onStatus?.({ error: 'base' }) })
      }
      this._loadBase(false)
    }
    if (world.dem?.base) {
      loader.load(world.dem.base, (t) => {
        t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false
        this.baseMat.uniforms.uDem.value = t; this.baseMat.uniforms.uHasDem.value = 1; this.baseDem = t
        if (world.displace) this._buildHeightGrid(t.image)
        this.invalidate()
      })
    }
    const u = this.baseMat.uniforms
    if (!world.jupiter) {
      u.uDemRect.value.set(0, 0, 1, 1)
      u.uDemTexel.value.set(1 / 2048, 1 / 1024)
      u.uDemScale.value = this._demScale(2) // base DEM is level 2 (2048 px)
    }
    this.baseMesh = new THREE.Mesh(patchGeometry(-1, 0, 0, world.displace || world.jupiter ? 45 : 16), this.baseMat)
    this.baseMesh.frustumCulled = false
    g.add(this.baseMesh)
    this.atmoMesh = null
    if (world.atmosphere) {
      const a = world.atmosphere
      this.atmoMat = new THREE.ShaderMaterial({
        vertexShader: atmVert, fragmentShader: atmFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
        uniforms: { uCam: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(1, 0, 0) }, uAtmo: { value: new THREE.Vector3(...a.color) }, uRim: { value: new THREE.Vector3(...a.rim) }, uK: { value: Math.min(1.3, a.strength * 1.6) }, uShell: { value: 1 + a.height }, uSoft: { value: world.jupiter ? 1 : 0 } },
      })
      this.atmoMesh = new THREE.Mesh(new THREE.SphereGeometry(1 + a.height, world.jupiter ? 192 : 96, world.jupiter ? 128 : 64), this.atmoMat)
      this.atmoMesh.renderOrder = 50
      g.add(this.atmoMesh)
      const bu = this.baseMat.uniforms
      bu.uAtmo.value.set(...a.color); bu.uRim.value.set(...a.rim); bu.uAtmoK.value = a.strength; if (bu.uOpaque) bu.uOpaque.value = a.opaque ? 1 : 0
    }
    this.jupShells = []; this.hazeMesh = null
    if (world.jupiter) {
      // layered cloud decks + a thin bright haze line at the limb
      this.jupShells = makeJupiterShells(null, null, world, this.live)
      for (const m of this.jupShells) g.add(m)
      // live extras: auroras (one noise shell), the four Galilean moons, lightning
      this.aurora = makeAurora(); g.add(this.aurora)
      this.moonMeshes = makeMoons(MOONS); for (const m of this.moonMeshes) g.add(m)
      this.lightning = new Lightning()
      this.moonScr = MOONS.map((m) => ({ id: m.id, name: m.name, x: 0, y: 0, vis: false }))
      loader.load(world.heightFile, (t) => {
        t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false
        t.wrapS = THREE.RepeatWrapping
        this.heightTex = t
        this.baseMat.uniforms.uHeight.value = t
        for (const m of this.jupShells) m.material.uniforms.uHeight.value = t
        this._updateSun(); this.invalidate()
      })
      const a = world.atmosphere
      const hm = new THREE.ShaderMaterial({
        vertexShader: atmVert, fragmentShader: atmFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
        uniforms: { uCam: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(1, 0, 0) }, uAtmo: { value: new THREE.Vector3(1.0, 0.86, 0.66) }, uRim: { value: new THREE.Vector3(0.7, 0.82, 1.0) }, uK: { value: 1.15 }, uShell: { value: 1.004 }, uPow: { value: 7.0 }, uSoft: { value: 1 } },
      })
      this.hazeMat = hm
      this.hazeMesh = new THREE.Mesh(new THREE.SphereGeometry(1.004, 192, 128), hm)
      this.hazeMesh.renderOrder = 51
      g.add(this.hazeMesh)
    }
    if (world.rings) {
      this.ringTex = ringTexture()
      const mat = new THREE.ShaderMaterial({
        vertexShader: ringVert, fragmentShader: ringFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uRingTex: { value: this.ringTex }, uSun: { value: new THREE.Vector3(1, 0, 0) }, uIn: { value: 1.24 }, uOut: { value: 2.27 }, uAmb: { value: 0.1 } },
      })
      this.ringMat = mat
      const rg = new THREE.RingGeometry(1.24, 2.27, 180, 1); rg.rotateX(-Math.PI / 2)
      this.ringMesh = new THREE.Mesh(rg, mat); this.ringMesh.renderOrder = 40
      g.add(this.ringMesh)
      const bu = this.baseMat.uniforms
      bu.uRings.value = 1; bu.uRingTex.value = this.ringTex
    }
    this._updateSun()
    this._resize()
    const start = world.pins?.find((p) => p.id === world.tour?.[0])
    this.cam = { lat: start ? clamp(start.lat * 0.4 + 12, -50, 50) : 10, lon: start ? start.lon : 0, L: world.rings ? 6 : 3.9, tilt: 0, heading: 0 }
    this.vel.x = this.vel.y = 0
    this.invalidate()
  }

  _clearWorld() {
    this.baseDrop = 0; this.hgrid = null; this.lift = 0
    for (const p of this.patches.values()) { this.groups.globe.remove(p.mesh); p.mat.dispose() }
    this.patches.clear()
    for (const t of this.tiles.values()) t.tex?.dispose()
    this.tiles.clear(); this.queue.length = 0; this.okCount = 0; this.failCount = 0
    for (const o of [this.baseMesh, this.atmoMesh, this.ringMesh, this.hazeMesh, this.aurora, ...(this.moonMeshes || []), ...(this.jupShells || [])]) if (o) { this.groups.globe.remove(o); o.material?.dispose() }
    this.baseTex?.dispose(); this.ringTex?.dispose(); this.heightTex?.dispose(); this.heightTex = null; this.jupShells = []; this.hazeMesh = null; this.aurora = null; this.moonMeshes = []; this.lightning = null; this.live = null
    this.baseMesh = this.atmoMesh = this.ringMesh = null
    this.liveOn = false; this._shearMs = null
    if (this.tele) { this.tele = false; this.onTele?.(false) }
    this.fov = FOV
    if (this.fluff) { this.groups.globe.remove(this.fluff.comp); this.fluff.dispose(); this.fluff = null }
    this._detailK = 0
  }

  _demScale(zd) {
    // slope per gray level: (relief range as a fraction of the radius / 255) / (2 texels' arc), times gain and exaggeration
    const w = this.world
    if (!w?.dem) return 0
    const texelRad = Math.PI / 2 ** zd / 256
    return ((w.dem.rangeKm / w.radiusKm) / 255 / (2 * texelRad)) * w.reliefGain * (this.exag / 2)
  }

  _material() {
    const U = THREE.UniformsUtils
    const w = this.world
    const c = w.color
    return new THREE.ShaderMaterial({
      vertexShader: globeVert, fragmentShader: globeFrag, transparent: true, depthWrite: true,
      uniforms: {
        uMap: { value: null }, uDem: { value: null }, uDemRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uDemTexel: { value: new THREE.Vector2(1 / 256, 1 / 256) },
        uHasDem: { value: 0 }, uDemScale: { value: 0 }, uDispK: { value: this._dispK() }, uDispZero: { value: w.dem?.zeroGray ?? 0 }, uGray: { value: c.gray ? 1 : 0 }, uFalse: { value: c.falseColor ? 1 : 0 }, uSat: { value: c.sat ?? 1 }, uOpacity: { value: 1 },
        uAmb: { value: w.ambient }, uSun: { value: new THREE.Vector3(1, 0, 0) }, uCam: { value: new THREE.Vector3() },
        uTint: { value: new THREE.Vector3(...(c.tint || [1.0, 0.98, 0.95])) }, uAtmo: { value: new THREE.Vector3() }, uRim: { value: new THREE.Vector3() },
        uAtmoK: { value: 0 }, uOpaque: { value: 0 }, uRings: { value: 0 }, uRingIn: { value: 1.24 }, uRingOut: { value: 2.27 }, uRingTex: { value: null },
      },
    })
  }

  /** Height per gray level in radii (true scale x slider); 0 where the world does not displace. */
  _dispK() {
    const w = this.world
    return w?.displace && w.dem ? (w.dem.rangeKm / w.radiusKm / 255) * this.exag : 0
  }

  /** Coarse CPU copy of the bundled DEM so the camera can stay above the ground. */
  _buildHeightGrid(img) {
    try {
      const W = 1024, H = 512
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H
      const cx = cv.getContext('2d', { willReadFrequently: true })
      cx.drawImage(img, 0, 0, W, H)
      const d = cx.getImageData(0, 0, W, H).data
      const g = new Float32Array(W * H)
      for (let i = 0; i < W * H; i++) g[i] = d[i * 4] / 255
      this.hgrid = { g, W, H }
    } catch { this.hgrid = null }
  }

  /** Ground height above the datum at lat/lon, in radii (coarse; includes the slider's exaggeration). */
  groundHeight(lat, lon) {
    const hg = this.hgrid, w = this.world
    if (!hg || !w?.displace) return 0
    const fx = (((lon + 180) / 360) % 1 + 1) % 1 * hg.W - 0.5, fy = clamp((90 - lat) / 180 * hg.H - 0.5, 0, hg.H - 1)
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0
    const at = (x, y) => hg.g[y * hg.W + ((x % hg.W) + hg.W) % hg.W]
    const v = (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, Math.min(y0 + 1, hg.H - 1)) * (1 - tx) + at(x0 + 1, Math.min(y0 + 1, hg.H - 1)) * tx) * ty
    return Math.max(0, (v - w.dem.zeroGray) * (w.dem.rangeKm / w.radiusKm) * this.exag) + (w.dem.rangeKm / w.radiusKm) * this.exag * 0.02
  }

  _baseDropTarget() { return this._dispK() > 0 ? (1.2 / this.world.radiusKm) * this.exag : 0 }

  setExaggeration(x) {
    this.exag = x
    if (!this.world?.dem) return
    const k = this._dispK()
    this.baseMat.uniforms.uDispK.value = k
    for (const p of this.patches.values()) p.mat.uniforms.uDispK.value = k
    this.baseMat.uniforms.uDemScale.value = this._demScale(2)
    for (const p of this.patches.values()) p.mat.uniforms.uDemScale.value = this._demScale(p.zd || 2)
    this.invalidate()
  }

  /** Debug / perf tests: fix the Sun `deg` degrees of longitude east of the camera, on the equator. */
  pinSun(deg) { const a = (this.cam.lon + deg) * D2R; this.sunOverride = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)); this._updateSun(); this.invalidate() }
  setDate(d) {
    if (this.liveOn) return // the live clock owns the date
    this.date = d
    if (this.world?.jupiter && !this.liveOn) this._anchorShear(d.getTime())
    this._updateSun(); this.invalidate()
  }

  // ---- live Jupiter ----------------------------------------------------------------------------------------------
  /** Shear and the Great Red Spot are measured from this moment: bands slide from here, the Spot starts at its approximate current longitude. */
  _anchorShear(ms) { this._shearMs = ms; this._shift0 = grsShift0(ms) }
  /** Start / stop the real-time rotation. `speed` is a multiple of real time (1 = Live). */
  setLive(on, speed = 1, fromMs = null) {
    if (!this.world?.jupiter) { this.liveOn = false; return }
    on = !!on
    if (on && !this.liveOn) { this.simMs = fromMs ?? this.date.getTime(); this._anchorShear(this.simMs); this._lp = 0 }
    this.liveOn = on
    this.setSpeed(speed)
    if (!on) { this.moonScr?.forEach((m) => { m.vis = false }) }
    this.invalidate()
  }
  setSpeed(speed) {
    if (this.liveOn) { this._simBase = this.simMs; this._perfBase = performance.now() }
    this.speed = speed
  }
  jumpTo(ms) { if (!this.liveOn) return; this.simMs = ms; this._simBase = ms; this._perfBase = performance.now(); this._anchorShear(ms); this._lastSim = ms; this.date = new Date(ms); this._updateSun(false); this.invalidate() }
  /** Latitude/longitude of a pin now: map pins that ride a cloud band (the Great Red Spot) move with the shear. */
  pinPos(p) {
    if (!this.world?.jupiter || !p.band) return p
    const days = this.liveOn ? (this.simMs - this._shearMs) / 86400000 : 0
    let lon = p.lon + bandShift(p.lat, days, this._shift0 || 0)
    lon = ((lon + 540) % 360) - 180
    return { ...p, lon }
  }
  /**
   * "Earth view": the camera sits where Earth is, far away, through a narrow lens, so moons in front of the disc line up
   * the way they do in a telescope (a wide lens close up would show them shifted by parallax). Toggles back to the normal lens.
   */
  async earthView() {
    if (this.tele) { this.tele = false; this.fov = FOV; this.onTele?.(false); return this.flyTo({ L: 4.4 }, 1200) }
    const e = subEarthPoint(this.date)
    this.tele = true; this.onTele?.(true)
    this.fov = 12
    return this.flyTo({ lat: e.lat, lon: e.lon, L: 24, tilt: 0, heading: 0 }, 1800)
  }
  _advanceLive() {
    if (!this.liveOn) return
    const perf = performance.now()
    const ms = (this._simBase ?? this.simMs) + (perf - (this._perfBase ?? perf)) * this.speed
    const prev = this._lastSim ?? ms
    this.simMs = ms; this._lastSim = ms
    this.date = new Date(ms)
    // the camera stays fixed in space, so the planet turns underneath it (System III, 9 h 55 m 29.7 s)
    if (!this.flight) { const l = this.cam.lon - rotationDeg(prev, ms); this.cam.lon = ((l + 540) % 360 + 360) % 360 - 180 }
    this._updateSun(false)
    if (perf - (this._starsAt || 0) > 250) { this._starsAt = perf; this._placeStars() }
  }


  _updateSun(stars = true) {
    const w = this.world
    if (!w) return
    let s = w.sunBody ? sunDirection(w.sunBody, this.date) : approxMoonSun(w.orbitDays, this.date)
    if (this.sunOverride) s = this.sunOverride // debug / screenshots: a fixed Sun direction
    this.sun = new THREE.Vector3(...s)
    this.baseMat.uniforms.uSun.value.copy(this.sun)
    if (this.atmoMat) this.atmoMat.uniforms.uSun.value.copy(this.sun)
    for (const m of this.jupShells || []) m.material.uniforms.uSun.value.copy(this.sun)
    if (this.hazeMat && this.hazeMesh) this.hazeMat.uniforms.uSun.value.copy(this.sun)
    if (this.ringMat) this.ringMat.uniforms.uSun.value.copy(this.sun)
    for (const p of this.patches.values()) p.mat.uniforms.uSun.value.copy(this.sun)
    if (stars) this._placeStars()
    if (w.jupiter) this._updateJovian()
  }

  /** Moons, shadows, shear and the aurora's Io spot for `this.date`. */
  _updateJovian() {
    const u = this.live
    if (!u) return
    const ms = this.date.getTime()
    if (this._shearMs == null) this._anchorShear(ms)
    u.uBandSh.value.set((this._shift0 || 0) / 360, (ms - this._shearMs) / 86400000, 0)
    const ms4 = moonScene(this.date)
    this._moons = ms4
    ms4.forEach((m, i) => {
      const mesh = this.moonMeshes[i]
      mesh.position.set(m.pos[0], m.pos[1], m.pos[2])
      const su = mesh.material.uniforms
      su.uSunL.value.copy(this.sun); su.uLit.value = m.eclipsed ? 0.03 : 1
      if (m.shadow) { u.uShd.value[i].set(m.shadow[0], m.shadow[1], m.shadow[2], m.radiusKm / this.world.radiusKm * 1.05); u.uShdK.value.setComponent(i, 1) } else u.uShdK.value.setComponent(i, 0)
    })
    if (this.aurora) { const au = this.aurora.material.uniforms; au.uSun.value.copy(this.sun); const io = ms4[0].pos; au.uIo.value.set(io[0], io[1], io[2]).normalize() }
  }

  // ---- sky -----------------------------------------------------------------------------------------------
  _buildSky() {
    const n = STARS.length
    const pos = new Float32Array(n * 3), size = new Float32Array(n), col = new Float32Array(n * 3)
    STARS.forEach(([ra, dec, mag, bv], i) => {
      const a = ra * D2R, d = dec * D2R, R = 90
      pos.set([R * Math.cos(d) * Math.cos(a), R * Math.cos(d) * Math.sin(a), R * Math.sin(d)], i * 3)
      const b = Math.max(0.12, Math.min(1, Math.pow(10, -0.4 * (mag - 1.5)) * 0.55 + 0.12))
      size[i] = 1.2 + 3.2 * Math.min(1, Math.pow(10, -0.4 * (mag - 0.5)))
      const t = clamp((bv + 0.3) / 2, 0, 1) // blue-white -> orange
      col.set([b * (0.75 + 0.25 * t * 1.3), b * (0.82 + 0.1 * (1 - Math.abs(t - 0.4))), b * (1.0 - 0.45 * t)], i * 3)
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(size, 1)); g.setAttribute('aColor', new THREE.BufferAttribute(col, 3))
    this.starMat = new THREE.ShaderMaterial({ vertexShader: starVert, fragmentShader: starFrag, uniforms: { uDim: { value: 1 } }, depthWrite: false, transparent: false, blending: THREE.AdditiveBlending })
    this.stars = new THREE.Points(g, this.starMat); this.stars.frustumCulled = false
    this.skyMat = new THREE.ShaderMaterial({ vertexShader: skyVert, fragmentShader: skyFrag, uniforms: { uDim: { value: 1 } }, side: THREE.BackSide, depthWrite: false })
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(95, 48, 32), this.skyMat); this.skyMesh.frustumCulled = false
    this.skyMesh.renderOrder = -10; this.stars.renderOrder = -9
    this.groups.stars.add(this.skyMesh, this.stars)
  }

  _placeStars() {
    if (!this.world) return
    const f = sceneFrame(this.world.sunBody || this.world.id, this.date)
    const x = f([1, 0, 0]), y = f([0, 1, 0]), z = f([0, 0, 1])
    const m = new THREE.Matrix4().set(x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, 0, 0, 0, 1)
    this.groups.stars.matrixAutoUpdate = false
    this.groups.stars.matrix.copy(m)
    this.groups.stars.matrixWorldNeedsUpdate = true
  }

  // ---- size + camera ---------------------------------------------------------------------------------------
  _resize() {
    // Installed iOS apps can report a layout viewport a few dozen px short of the screen (home-bar area). There,
    // size the Globe boxes from the real screen height so the picture reaches the physical bottom edge.
    const standalone = window.navigator.standalone === true || window.matchMedia?.('(display-mode: standalone), (display-mode: fullscreen)').matches
    const land = window.innerWidth > window.innerHeight
    const sh = Math.max(window.screen.width, window.screen.height), sw = Math.min(window.screen.width, window.screen.height)
    const root = document.documentElement
    if (standalone && window.screen.height > 0) root.style.setProperty('--globe-h', Math.max(land ? sw : sh, window.innerHeight) + 'px')
    else root.style.removeProperty('--globe-h')
    this._debug?.()
    const vv = window.visualViewport
    const w = Math.round(this.canvas.clientWidth || window.innerWidth)
    const h = Math.round(Math.max(this.canvas.clientHeight || 0, window.innerHeight, vv ? vv.height : 0))
    const dpr = Math.min(pixelCap(2), 2)
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(w, h, false)
    this.W = w; this.H = h; this.dpr = dpr
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    if (this.world) {
      const px = this.world.soft ?? 1
      this.minL = minDistFor(this.world.color.maxZ ?? 3, h * dpr, this.fov, px) - 1
      this.minL = Math.max(this.minL, 0.02)
      if (this.world.minL) this.minL = this.world.minL
    }
    this.invalidate()
  }

  /** Orthonormal frame at the focus point: F (up from the surface), up (screen up on the ground), right (east-ish). */
  _frame(c = this.cam) {
    const F = new THREE.Vector3(...toVec3(c.lat, c.lon))
    let N = new THREE.Vector3(0, 1, 0).addScaledVector(F, -F.y)
    if (N.lengthSq() < 1e-8) N.set(-1, 0, 0).addScaledVector(F, F.x)
    N.normalize()
    const E = new THREE.Vector3().crossVectors(N, F)
    const h = c.heading
    const up = N.clone().multiplyScalar(Math.cos(h)).addScaledVector(E, Math.sin(h)).normalize()
    const right = new THREE.Vector3().crossVectors(up, F).normalize()
    return { F, up, right }
  }

  _applyCamera() {
    const c = this.cam
    const { F, up } = this._frame()
    this.lift = this.groundHeight(c.lat, c.lon)
    const Fg = F.clone().multiplyScalar(1 + this.lift) // focus on the (coarse) ground, not the datum sphere
    const pos = Fg.clone().add(F.clone().multiplyScalar(Math.cos(c.tilt)).addScaledVector(up, -Math.sin(c.tilt)).multiplyScalar(c.L))
    this.camera.position.copy(pos)
    this.camera.up.copy(up)
    this.camera.lookAt(Fg)
    const alt = Math.max(pos.length() - 1 - this.lift, 1e-4)
    this.camera.near = Math.max(alt * 0.12, 0.0004)
    this.camera.far = 400
    this.camera.fov = this.fov
    this.camera.updateProjectionMatrix()
    this.camPos = pos
  }

  subSolarLon() { return Math.atan2(-this.sun.z, this.sun.x) * R2D }
  get distance() { return this.camPos ? this.camPos.length() : 1 + this.cam.L }
  get altitudeKm() { return (this.distance - 1 - (this.lift || 0)) * (this.world?.radiusKm || 1) }

  // ---- interaction -----------------------------------------------------------------------------------------
  _pxPerRad() { return (this.H * this.dpr) / (2 * Math.tan((this.fov * D2R) / 2) * this.cam.L) / this.dpr } // CSS px per radian of arc at the focus

  panBy(dxPx, dyPx) {
    const k = 1 / this._pxPerRad()
    const { F, up, right } = this._frame()
    const cy = Math.max(Math.cos(this.cam.tilt), 0.35)
    const move = right.clone().multiplyScalar(-dxPx * k).addScaledVector(up, (dyPx * k) / cy)
    const nf = F.clone().add(move).normalize()
    const p = fromVec3([nf.x, nf.y, nf.z])
    this.cam.lat = clamp(p.lat, -89.5, 89.5); this.cam.lon = p.lon
    this.invalidate(true)
  }
  setVelocity(vx, vy) { this.vel.x = vx; this.vel.y = vy; if (vx || vy) this.invalidate(true) }
  zoomBy(f) { this.cam.L = clamp(this.cam.L / f, this.minL, this.world?.rings ? 14 : this.world?.jupiter ? 34 : 8); this.invalidate(true) }
  twist(d) { this.cam.heading += d; this.invalidate(true) }
  tiltBy(d) { this.cam.tilt = clamp(this.cam.tilt + d, 0, 75 * D2R); this.invalidate(true) }
  northUp() { this.flyTo({ heading: 0, tilt: 0 }, 600) }
  cancelFlight() { this.flight = null }

  /** Surface point under a screen position, or null. */
  pick(xPx, yPx) {
    const ndc = new THREE.Vector2((xPx / this.W) * 2 - 1, -(yPx / this.H) * 2 + 1)
    const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, this.camera)
    const o = ray.ray.origin, d = ray.ray.direction
    const b = o.dot(d), c = o.lengthSq() - 1, disc = b * b - c
    if (disc < 0) return null
    const t = -b - Math.sqrt(disc)
    if (t < 0) return null
    const p = o.clone().addScaledVector(d, t)
    return fromVec3([p.x, p.y, p.z])
  }

  flyTo(target, ms = 2400, opts = {}) {
    return new Promise((resolve) => {
      const from = { ...this.cam }
      const to = { ...from, ...target }
      if (target.heading !== undefined) { let dh = to.heading - from.heading; dh = ((dh + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; to.heading = from.heading + dh }
      const a = new THREE.Vector3(...toVec3(from.lat, from.lon)), b = new THREE.Vector3(...toVec3(to.lat, to.lon))
      const ang = a.angleTo(b)
      this.flight = { from, to, a, b, ang, t0: performance.now(), ms, arc: opts.arc ?? Math.min(1.2, ang * 0.9), done: resolve }
      this.vel.x = this.vel.y = 0
      this.invalidate(true)
    })
  }

  _stepFlight(now) {
    const f = this.flight
    if (!f) return
    let t = clamp((now - f.t0) / f.ms, 0, 1)
    const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
    const v = f.a.clone().lerp(f.b, e)
    if (f.ang > 3.1) v.set(0, 1, 0)
    // slerp for long hops
    if (f.ang > 1e-4) { const s = Math.sin(f.ang); v.copy(f.a).multiplyScalar(Math.sin((1 - e) * f.ang) / s).addScaledVector(f.b, Math.sin(e * f.ang) / s) }
    const p = fromVec3([v.x, v.y, v.z])
    this.cam.lat = clamp(p.lat, -89.5, 89.5); this.cam.lon = p.lon
    const l0 = Math.log(f.from.L), l1 = Math.log(f.to.L)
    this.cam.L = Math.exp(l0 + (l1 - l0) * e) * (1 + f.arc * 1.5 * Math.sin(Math.PI * e))
    this.cam.tilt = f.from.tilt + (f.to.tilt - f.from.tilt) * e
    this.cam.heading = f.from.heading + (f.to.heading - f.from.heading) * e
    if (t >= 1) { const d = f.done; this.flight = null; d() }
  }

  // ---- render loop -----------------------------------------------------------------------------------------
  invalidate(moving = false) {
    if (moving) this.moving = performance.now()
    this.dirty = true
    if (!this._raf && !this.hidden && !this.disposed) this._raf = requestAnimationFrame((t) => this._tick(t))
  }

  /** Jupiter close-ups draw at up to 3x pixel density; if frames get slow it steps itself down. */
  _wantDpr() {
    const close = this.world?.jupiter && (this._detailK || 0) > 0.5
    return Math.max(1, Math.min(pixelCap(close ? 3 : 2), close ? 3 : 2) * (this.world?.jupiter ? this.dprAdapt || 1 : 1))
  }
  _adaptDpr(now) {
    const last = this._rt || 0; this._rt = now
    const moving = this.flight || performance.now() - this.moving < 400 || Math.abs(this.vel.x) > 1e-4 || Math.abs(this.vel.y) > 1e-4
    let dt = now - last
    const close = (this._detailK || 0) > 0.5
    if (sceneFps() < 30 || !this.world?.jupiter || !((close && moving) || this.liveOn) || dt <= 0 || dt > 2000) { this._slow = 0; return }
    dt = Math.min(dt, 200) // a very slow frame still counts as slow, but a single stall does not
    this._ema = this._ema ? this._ema * 0.9 + dt * 0.1 : dt
    if (this._ema > 42 && this.dpr > 1.3) { if (++this._slow > 20) { this.dprAdapt = Math.max(0.5, (this.dprAdapt || 1) * 0.8); this._ema = 33; this._slow = 0 } } else this._slow = 0
  }
  _syncDpr() {
    const want = this._wantDpr()
    if (Math.abs(want - this.dpr) < 0.2) return
    this.dpr = want
    this.renderer.setPixelRatio(want)
    this.renderer.setSize(this.W, this.H, false)
  }

  _tick(now) {
    this._raf = 0
    if (this.disposed || this.hidden) return
    const live = this.liveOn
    const active = this.flight || Math.abs(this.vel.x) > 1e-4 || Math.abs(this.vel.y) > 1e-4 || this.fading || live
    // 60 while you turn it or it flies (30 if it cannot keep that up), 30 for the live clock and fades, 20 in battery saver, a few under a sheet
    const boost = (this._boost ||= new Boost()), fps = boost.rate(now, Math.min(30, sceneFps()), !live && !!(this.flight || this.vel.x || this.vel.y || performance.now() - this.moving < 600))
    const cap = performance.now() - this.moving < 600 || active ? 1000 / fps : 0
    if (now - this.lastDraw < cap - 2) { this._raf = requestAnimationFrame((t) => this._tick(t)); return }
    const dt = Math.min((now - (this.lastDraw || now - 16)) / 1000, 0.1)
    this.lastDraw = now; boost.drew(now)
    if (probe.autoPan) {
      // performance test: a slow simulated drag with a gentle tilt sway, back and forth
      this.panBy(55 * dt, 30 * Math.sin(now / 2600) * dt)
      this.cam.tilt = clamp(0.45 + 0.4 * Math.sin(now / 3100), 0, 75 * D2R)
      this.moving = performance.now()
    }
    if (probe.autoZoom) {
      // performance test: slowly zoom in towards the surface and back out (about 7.5 s a cycle)
      if (!this._zoomL0) this._zoomL0 = this.cam.L
      const lo = Math.max(this.minL * 3, 0.35), L0 = this._zoomL0
      const k = lo < L0 ? 0.5 - 0.5 * Math.cos(now / 1200) : 0
      this.cam.L = clamp(Math.exp(Math.log(L0) - k * Math.log(L0 / lo)), this.minL, 34)
      this.moving = performance.now()
    }
    if (this._loadBase && this._lo) { if (this.cam.L < 3.4) this._loadBase(true); else if (this.cam.L > 4.4) this._loadBase(false) }
    if (this.flight) this._stepFlight(performance.now())
    else if (Math.abs(this.vel.x) > 1e-4 || Math.abs(this.vel.y) > 1e-4) {
      this.panBy(this.vel.x * dt, this.vel.y * dt)
      const k = Math.pow(0.04, dt)
      this.vel.x *= k; this.vel.y *= k
      if (Math.hypot(this.vel.x, this.vel.y) < 4) this.vel.x = this.vel.y = 0
    }
    if (this._reported !== true && probe.rec) { this._reported = true; probe.tier({ why: 'start', pixelRatio: +this.dpr.toFixed(2), canvas: `${Math.round(this.W * this.dpr)}x${Math.round(this.H * this.dpr)}` }) }
    probe.frameBegin(now, this.renderer.getContext())
    this._render(now)
    probe.frameEnd()
    if (this.flight || this.vel.x || this.vel.y || this.fading || this.liveOn || probe.autoPan || probe.autoZoom || performance.now() - this.moving < 600) this._raf = requestAnimationFrame((t) => this._tick(t))
    else this.dirty = false
  }

  _render(now) {
    this._adaptDpr(now)
    this._syncDpr()
    this._advanceLive()
    this._applyCamera()
    this._updateTiles(now)
    const cp = this.camera.position
    for (const mat of [this.baseMat, ...[...this.patches.values()].map((p) => p.mat)]) mat.uniforms.uCam.value.copy(cp)
    this.baseMat.uniforms.uSun.value.copy(this.sun)
    if (this.atmoMat) this.atmoMat.uniforms.uCam.value.copy(cp)
    if (this.world?.jupiter) {
      // calm cloud churn: advances only while frames are being drawn (idle stays at zero redraws)
      this._jt = (this._jt || 0) + Math.min(0.1, (now - (this._jlast || now)) / 1000); this._jlast = now
      const bu = this.baseMat.uniforms
      bu.uTime.value = this._jt
      this._detailK = clamp((0.7 - this.cam.L) / 0.5, 0, 1)
      // the volume slab takes over below ~4,000 km: the old streaky detail and shells fade out so they do not fight
      const alt = Math.max(this.camPos.length() - 1, 1e-4)
      const fade = this.fluffOff ? 0 : fluffFade(alt)
      bu.uDetail.value = this._detailK * (1 - fade) // fully off once the slab is in: it is the dearest part of the old pass
      if (alt < 0.12 && !this.fluff && this.baseTex) {
        this.fluff = new JupiterFluff(this.renderer, { map: this.baseTex, shared: this.baseMat.uniforms })
        this.groups.globe.add(this.fluff.comp)
      }
      bu.uPix.value = (this.cam.L * 2 * Math.tan((this.fov * D2R) / 2)) / (this.H * this.dpr) // arc (radians) per device pixel at the focus
      this.jupShells.forEach((m, i) => { const u = m.material.uniforms; u.uCam.value.copy(cp); u.uTime.value = this._jt; u.uClose.value = bu.uDetail.value; u.uAlpha.value = (m.userData.a0 ??= u.uAlpha.value) * (1 - 0.88 * fade) })
      if (this.hazeMat) this.hazeMat.uniforms.uCam.value.copy(cp)
      this._renderJovian(now, cp)
      if (this.fluff) {
        if (fade > 0.004) {
          const bs = this.renderer.getDrawingBufferSize(new THREE.Vector2())
          const tier = this.fluffTier || (getPowerMode() === 'saver' ? 'saver' : getPowerMode() === '60' ? 'high' : 'normal')
          this.fluff.setTier(tier)
          this.fluff.render(this.camera, this.sun, this._jt, fade, bs.x, bs.y, (2 * Math.tan((this.fov * D2R) / 2)) / bs.y, this.dpr)
        } else this.fluff.hide()
      }
    }
    // stars dim when the lit limb is bright, so the daylit horizon does not wash them out in the same frame
    this.renderer.render(this.scene, this.camera)
    this.onFrame?.(this)
  }

  /** Lightning, aurora motion and the moons' size and labels for this frame. */
  _renderJovian(now, cp) {
    const u = this.live
    if (!u) return
    const saver = isSaver()
    const dtSec = this._flt ? Math.min(0.25, (now - this._flt) / 1000) : 0.033
    this._flt = now
    if (this.lightning) {
      if (this.liveOn || this.cam.L < 6) {
        const camDir = cp.clone().normalize()
        const days = (this.date.getTime() - (this._shearMs ?? 0)) / 86400000
        this.lightning.update(performance.now(), this.liveOn ? dtSec : 0, this.sun, camDir, days, this._shift0 || 0, saver, u)
      } else u.uFlN.value = 0
    }
    if (this.aurora) { const au = this.aurora.material.uniforms; au.uCam.value.copy(cp); au.uTime.value = this._jt; au.uLite.value = saver ? 1 : 0 }
    // moons: true size, but never smaller than a few pixels
    const pw = (2 * Math.tan((this.fov * D2R) / 2)) / this.H // world units per CSS pixel at distance 1
    this.moonMeshes.forEach((mesh, i) => {
      const d = cp.distanceTo(mesh.position)
      const trueR = MOONS[i].radiusKm / this.world.radiusKm
      mesh.scale.setScalar(Math.max(trueR, 3.2 * pw * d))
      const v = mesh.position.clone().project(this.camera)
      const dir = mesh.position.clone().sub(cp)
      const b = cp.dot(dir) / dir.lengthSq(), c = cp.lengthSq() - 1
      const disc = b * b - c / dir.lengthSq() // ray cp + t*dir hits the unit sphere before t=1 => the moon is hidden behind Jupiter
      let hidden = false
      if (disc > 0) { const t1 = -b - Math.sqrt(disc); hidden = t1 > 0 && t1 < 1 }
      const q = this.moonScr[i]
      q.x = (v.x * 0.5 + 0.5) * this.W; q.y = (-v.y * 0.5 + 0.5) * this.H
      q.vis = !hidden && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && this.liveOn !== undefined
    })
  }

  /** Screen position of a surface point, plus whether it faces the camera. */
  project(lat, lon) {
    const p = new THREE.Vector3(...toVec3(lat, lon))
    const facing = p.dot(this.camPos) > 1.004
    const v = p.clone().project(this.camera)
    return { x: (v.x * 0.5 + 0.5) * this.W, y: (-v.y * 0.5 + 0.5) * this.H, facing: facing && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1, onScreen: Math.abs(v.x) < 1 && Math.abs(v.y) < 1 }
  }

  // ---- tiles -----------------------------------------------------------------------------------------------
  _visibleTiles(z) {
    const set = new Map()
    const ray = new THREE.Raycaster()
    const cols = tileCols(z), rows = tileRows(z)
    const n = z >= 6 ? 15 : 11, m = z >= 6 ? 25 : 19
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const ndc = new THREE.Vector2((i / n) * 2.2 - 1.1, (j / m) * 2.2 - 1.1)
      ray.setFromCamera(ndc, this.camera)
      const o = ray.ray.origin, d = ray.ray.direction
      const b = o.dot(d), c = o.lengthSq() - 1, disc = b * b - c
      if (disc < 0) continue
      const t = -b - Math.sqrt(disc)
      if (t < 0) continue
      const p = o.clone().addScaledVector(d, t), ll = fromVec3([p.x, p.y, p.z])
      const x = clamp(Math.floor(((ll.lon + 180) / 360) * cols), 0, cols - 1), y = clamp(Math.floor(((90 - ll.lat) / 180) * rows), 0, rows - 1)
      set.set(`${x}/${y}`, [x, y])
    }
    return [...set.values()]
  }

  _tileKey(kind, z, x, y) { return `${kind}/${z}/${x}/${y}` }

  _want(kind, layer, z, x, y, prio) {
    const key = this._tileKey(kind, z, x, y)
    let t = this.tiles.get(key)
    if (!t) { t = { key, kind, state: 'new', last: this.frameNo, bytes: 0, tex: null, z, x, y, layer, prio }; this.tiles.set(key, t) }
    t.last = this.frameNo
    t.prio = prio
    if (t.state === 'new' || (t.state === 'failed' && performance.now() - t.failedAt > 15000)) { t.state = 'queued'; this.queue.push(t) }
    return t.state === 'ready' ? t : null
  }

  _pump() {
    // drop requests for tiles that left the view long ago (fast flights and pans queue many)
    if (this.queue.length) this.queue = this.queue.filter((t) => { const keep = t.state === 'queued' && t.last >= this.frameNo - 6; if (!keep && t.state === 'queued') t.state = 'new'; return keep })
    if (this.queue.length === 0) return
    this.queue.sort((a, b) => a.prio - b.prio)
    while (this.inflight < MAX_FLIGHTS && this.queue.length) {
      const t = this.queue.shift()
      if (t.state !== 'queued') continue
      t.state = 'loading'; this.inflight++
      const world = this.world
      fetch(tileUrl(t.layer, t.z, t.x, t.y), { mode: 'cors' })
        .then((r) => { if (!r.ok) throw new Error(r.status); return r.blob() })
        .then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
        .then((bm) => {
          if (this.world !== world || this.disposed) { bm.close?.(); return }
          const tex = new THREE.Texture(bm)
          tex.flipY = false; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter
          tex.colorSpace = t.kind === 'c' ? THREE.SRGBColorSpace : THREE.NoColorSpace
          tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping
          tex.needsUpdate = true
          this.renderer.initTexture(tex)
          bm.close?.()
          t.tex = tex; t.bytes = TILE_BYTES; t.state = 'ready'
          this.okCount++; this.failCount = 0
          this._emitStatus()
          this.invalidate()
        })
        .catch(() => { t.state = 'failed'; t.failedAt = performance.now(); this.failCount++; this._emitStatus() })
        .finally(() => { this.inflight--; this._pump() })
    }
  }

  _emitStatus() {
    const s = { mode: this.status?.mode, loading: this.inflight + this.queue.length, failed: this.failCount >= 4 && this.okCount === 0 }
    if (!this._lastStatus || s.loading !== this._lastStatus.loading || s.failed !== this._lastStatus.failed) { this._lastStatus = s; this.onStatus?.({ ...s, pending: this.status?.pending && this.status?.mode === 'placeholder' }) }
  }

  _evict() {
    let bytes = 0
    for (const t of this.tiles.values()) bytes += t.bytes
    for (const [k, t] of this.tiles) if (t.state !== 'ready' && t.state !== 'loading' && t.last < this.frameNo - 120) this.tiles.delete(k)
    if (bytes <= BUDGET) return
    const all = [...this.tiles.values()].filter((t) => t.state === 'ready' && t.last < this.frameNo - 2).sort((a, b) => a.last - b.last)
    for (const t of all) {
      if (bytes <= BUDGET * 0.85) break
      t.tex.dispose(); bytes -= t.bytes; this.tiles.delete(t.key)
    }
  }

  _updateTiles(now) {
    this.frameNo = (this.frameNo || 0) + 1
    const w = this.world
    if (!w?.color?.url) return // single-texture worlds have no tiles
    const dist = this.camPos.length()
    const zFine = levelForView(dist, this.H * this.dpr, this.fov, w.color.maxZ, -0.2)
    const levels = []
    if (zFine > 3) levels.push(zFine)
    if (zFine >= 6) levels.unshift(Math.max(4, zFine - 2))
    const want = new Set()
    const focusV = new THREE.Vector3(...toVec3(this.cam.lat, this.cam.lon))
    levels.forEach((z, li) => {
      const tiles = this._visibleTiles(z)
      for (const [x, y] of tiles) {
        const b = tileBounds(z, x, y)
        const c = new THREE.Vector3(...toVec3((b.lat0 + b.lat1) / 2, (b.lon0 + b.lon1) / 2))
        const prio = (levels.length - li) * 10 + focusV.angleTo(c)
        const key = `${z}/${x}/${y}`
        const ct = this._want('c', w.color, z, x, y, prio)
        let dt = null, rect = null
        if (w.dem) {
          const zd = Math.min(z, w.dem.maxZ)
          rect = ancestorRect(z, x, y, zd)
          dt = this._want('d', w.dem, rect.z, rect.x, rect.y, prio + 5)
        }
        want.add(key)
        let p = this.patches.get(key)
        if (ct && !p) p = this._addPatch(key, z, x, y, ct, li)
        if (p) {
          p.want = true
          if (dt && !p.demTile) { p.demTile = dt; p.mat.uniforms.uDem.value = dt.tex; p.mat.uniforms.uDemRect.value.set(rect.ox, rect.oy, rect.s, rect.s); p.mat.uniforms.uDemScale.value = this._demScale(rect.z); p.zd = rect.z; p.mat.uniforms.uDemTexel.value.set(1 / 256, 1 / 256) }
        }
      }
    })
    // fade patches in/out; drop the ones no longer wanted
    this.fading = false
    for (const [key, p] of this.patches) {
      const target = want.has(key) ? 1 : 0
      const dt = (now - (p.lastT || now)) / FADE_MS
      p.lastT = now
      p.a = target > p.a ? Math.min(1, p.a + Math.max(dt, 0.02)) : Math.max(0, p.a - Math.max(dt, 0.02))
      p.mat.uniforms.uOpacity.value = p.a
      if (!p.demTile && this.baseDem && w_hasDem(this.world)) {
        // until its own elevation tile arrives, shade from the bundled global DEM so the patch matches its neighbours
        const u = p.mat.uniforms, b = p.b
        if (u.uDem.value !== this.baseDem) {
          u.uDem.value = this.baseDem
          u.uDemRect.value.set((b.lon0 + 180) / 360, (90 - b.lat1) / 180, (b.lon1 - b.lon0) / 360, (b.lat1 - b.lat0) / 180)
          u.uDemTexel.value.set(1 / 2048, 1 / 1024); u.uDemScale.value = this._demScale(2); p.zd = 2
        }
        u.uHasDem.value = 1
      } else p.mat.uniforms.uHasDem.value = p.demTile ? 1 : 0
      if (p.a !== target) this.fading = true
      if (p.a <= 0 && target === 0) { this.groups.globe.remove(p.mesh); p.mat.dispose(); this.patches.delete(key) }
      if (p.colorTile) p.colorTile.last = this.frameNo
      if (p.demTile) p.demTile.last = this.frameNo
    }
    // with real relief the global sphere sinks under the fine tiles, so coarse and fine surfaces never cross
    const dropT = this.patches.size ? this._baseDropTarget() : 0
    const cur = this.baseDrop || 0
    if (Math.abs(dropT - cur) > 1e-7) {
      this.baseDrop = cur + (dropT - cur) * Math.min(1, 0.12 + 0.002 * (now - (this._dropT || now)))
      if (Math.abs(dropT - this.baseDrop) < 1e-7) this.baseDrop = dropT
      this.baseMesh?.scale.setScalar(1 - this.baseDrop)
      this.fading = true
    }
    this._dropT = now
    this._pump()
    this._evict()
    this._emitStatus()
  }

  _addPatch(key, z, x, y, ct, li) {
    const mat = this._material()
    mat.uniforms.uMap.value = ct.tex
    mat.uniforms.uSun.value.copy(this.sun)
    mat.uniforms.uOpacity.value = 0
    const b = this.baseMat.uniforms
    mat.uniforms.uAtmo.value.copy(b.uAtmo.value); mat.uniforms.uRim.value.copy(b.uRim.value); mat.uniforms.uAtmoK.value = b.uAtmoK.value; mat.uniforms.uOpaque.value = b.uOpaque.value
    mat.uniforms.uRings.value = b.uRings.value; mat.uniforms.uRingTex.value = b.uRingTex.value
    mat.polygonOffset = true; mat.polygonOffsetFactor = -(li + 1) * 2; mat.polygonOffsetUnits = -(li + 1) * 2
    mat.depthWrite = false
    const mesh = new THREE.Mesh(patchGeometry(z, x, y, this.world.displace ? 32 : z >= 5 ? 6 : 10), mat)
    mesh.renderOrder = 1 + z
    mesh.scale.setScalar(1 + 0.00012 * (li + 1))
    this.groups.globe.add(mesh)
    const p = { b: tileBounds(z, x, y), mesh, mat, a: 0, colorTile: ct, demTile: null, want: true, lastT: performance.now() }
    this.patches.set(key, p)
    this.fading = true
    return p
  }

  stats() { return { tiles: this.tiles.size, patches: this.patches.size, queue: this.queue.length, inflight: this.inflight, ok: this.okCount, failed: this.failCount } }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this._raf)
    window.removeEventListener('resize', this._resize)
    window.visualViewport?.removeEventListener('resize', this._resize)
    window.removeEventListener('orientationchange', this._resize)
    this._ro?.disconnect()
    document.documentElement.style.removeProperty('--globe-h')
    this._offVis?.()
    this._clearWorld()
    this.starMat.dispose(); this.skyMat.dispose(); this.stars.geometry.dispose(); this.skyMesh.geometry.dispose()
    geoCache.forEach((g) => g.dispose()); geoCache.clear()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
