import { useEffect, useRef } from 'react'
import { toVec3, fromVec3 } from '../../modes/globe/geo.js'
import { sunDir } from '../../lib/conditions/solar.js'

// A small round map of a world, centred on the site (orthographic view, so the site is the dot in the middle),
// shaded for day and night from the real Sun. Uses the Globe's own base maps (equirectangular, -180°E at the left
// edge, as in src/modes/globe/geo.js), downsampled once per world. Uranus and Neptune have no map: a plain disc.
const TEX = {
  moon: '/globe/moon-color-2k.webp', mercury: '/globe/mercury-color-2k.webp', venus: '/globe/venus-color-2k.webp',
  mars: '/globe/mars-color-2k.webp', jupiter: '/globe/jupiter-color-2k.webp', saturn: '/globe/saturn-color.webp',
  titan: '/globe/titan-color-2k.webp', io: '/globe/io-color-2k.webp', europa: '/globe/europa-color-2k.webp',
}
// gray maps get the world's colour (as the Globe does)
const TINT = { venus: [1, 0.96, 0.78], titan: [0.9, 0.68, 0.43], europa: [1, 0.97, 0.9] }
const SAT = { mercury: 0.2 }
const PLAIN = { uranus: [150, 212, 222], neptune: [70, 112, 205] }
const TW = 512, TH = 256
const cache = new Map()

function loadTex(world) {
  if (!TEX[world]) return Promise.resolve(null)
  if (!cache.has(world)) {
    cache.set(world, new Promise((resolve) => {
      const img = new Image()
      img.decoding = 'async'
      img.onload = () => {
        try {
          const c = document.createElement('canvas'); c.width = TW; c.height = TH
          const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, TW, TH)
          resolve(g.getImageData(0, 0, TW, TH).data)
        } catch { resolve(null) }
      }
      img.onerror = () => resolve(null)
      img.src = TEX[world]
    }))
  }
  return cache.get(world)
}

function draw(cv, world, site, date, tex) {
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const css = cv.clientWidth || 168
  const N = Math.round(css * dpr)
  if (cv.width !== N) { cv.width = N; cv.height = N }
  const g = cv.getContext('2d')
  const img = g.createImageData(N, N)
  const d = img.data
  const p = (site.lat * Math.PI) / 180, l = (site.lon * Math.PI) / 180
  const up = toVec3(site.lat, site.lon)
  const east = [-Math.sin(l), 0, -Math.cos(l)]
  const north = [-Math.sin(p) * Math.cos(l), Math.cos(p), Math.sin(p) * Math.sin(l)]
  const sun = sunDir(world, date) || [0, 0, 1]
  const tint = TINT[world], plain = PLAIN[world]
  const r = N / 2 - 1
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const X = (x + 0.5 - N / 2) / r, Y = (N / 2 - y - 0.5) / r
      const rr = X * X + Y * Y
      if (rr > 1) continue
      const Z = Math.sqrt(1 - rr)
      const v = [Z * up[0] + X * east[0] + Y * north[0], Z * up[1] + X * east[1] + Y * north[1], Z * up[2] + X * east[2] + Y * north[2]]
      let R, G, B
      if (tex) {
        const ll = fromVec3(v)
        const tx = Math.min(TW - 1, Math.floor(((ll.lon + 180) / 360) * TW)), ty = Math.min(TH - 1, Math.floor(((90 - ll.lat) / 180) * TH))
        const i = (ty * TW + tx) * 4
        R = tex[i]; G = tex[i + 1]; B = tex[i + 2]
        if (tint) { const m = (R + G + B) / 3; R = m * tint[0]; G = m * tint[1]; B = m * tint[2] }
        else if (SAT[world] !== undefined) { const m = (R + G + B) / 3, k = SAT[world]; R = m + (R - m) * k; G = m + (G - m) * k; B = m + (B - m) * k }
      } else {
        const c = plain || [160, 150, 140]; R = c[0]; G = c[1]; B = c[2]
      }
      const s = v[0] * sun[0] + v[1] * sun[1] + v[2] * sun[2]
      const t = Math.min(1, Math.max(0, (s + 0.04) / 0.12))
      const light = (0.16 + 0.84 * t * t * (3 - 2 * t)) * (0.72 + 0.28 * Z)
      const o = (y * N + x) * 4
      d[o] = R * light; d[o + 1] = G * light; d[o + 2] = B * light
      d[o + 3] = rr > 0.985 ? 255 * (1 - rr) / 0.015 : 255
    }
  }
  g.putImageData(img, 0, 0)
  // the site: always the centre of this view
  const c = N / 2
  g.lineWidth = 2 * dpr
  g.strokeStyle = 'rgba(0,0,0,.65)'; g.beginPath(); g.arc(c, c, 6.5 * dpr, 0, Math.PI * 2); g.stroke()
  g.strokeStyle = '#fff'; g.beginPath(); g.arc(c, c, 5 * dpr, 0, Math.PI * 2); g.stroke()
  g.fillStyle = '#ff9a4d'; g.beginPath(); g.arc(c, c, 2.6 * dpr, 0, Math.PI * 2); g.fill()
}

export default function WorldMap({ world, site, date, label }) {
  const ref = useRef(null)
  const minute = Math.floor(date.getTime() / 60000)
  useEffect(() => {
    let live = true
    loadTex(world).then((tex) => { if (live && ref.current) draw(ref.current, world, site, new Date(minute * 60000), tex) })
    return () => { live = false }
  }, [world, site, minute])
  return <canvas ref={ref} className="ww-map-cv" role="img" aria-label={label} />
}
