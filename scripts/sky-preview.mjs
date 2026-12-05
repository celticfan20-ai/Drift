// Preview of the Mars sky model: node scripts/sky-preview.mjs <out.ppm> alt1 alt2 ...
// Each panel: x = azimuth offset from the Sun (-180..180), y = elevation (-6..70 deg).
import fs from 'node:fs'
import { buildSky, skyAt, toDisplay } from '../src/modes/view/marsSky.js'
const [out, ...alts] = process.argv.slice(2)
const W = 360, H = 200, EL0 = -6, EL1 = 70
const panels = alts.map(Number)
const img = Buffer.alloc(W * H * panels.length * 3)
panels.forEach((alt, p) => {
  const t0 = performance.now()
  const sky = buildSky(alt)
  const dt = performance.now() - t0
  console.log(`sun ${alt}: expo ${sky.expo.toExponential(2)} lumMean ${sky.lumMean.toExponential(2)} limMag ${sky.limMag.toFixed(1)} build ${dt.toFixed(1)} ms`,
    'near-sun(5deg off)', skyAt(sky, Math.max(alt, 0) + 5, 0.1).map((v) => v.toFixed(2)).join(','), 'anti', skyAt(sky, 10, Math.PI).map((v) => v.toFixed(2)).join(','))
  for (let y = 0; y < H; y++) {
    const el = EL1 - (y / (H - 1)) * (EL1 - EL0)
    for (let x = 0; x < W; x++) {
      const phi = Math.abs((x / (W - 1)) * 2 * Math.PI - Math.PI)
      let c = el >= 0 ? skyAt(sky, el, phi) : (() => { const g = [0.3 / Math.PI * (sky.groundDirect[0] + sky.groundAmbient[0]), 0.17 / Math.PI * (sky.groundDirect[1] + sky.groundAmbient[1]), 0.1 / Math.PI * (sky.groundDirect[2] + sky.groundAmbient[2])]; return g })()
      const d = toDisplay(c)
      const o = ((p * H + y) * W + x) * 3
      img[o] = Math.min(255, d[0] * 255); img[o + 1] = Math.min(255, d[1] * 255); img[o + 2] = Math.min(255, d[2] * 255)
    }
  }
})
fs.writeFileSync(out, Buffer.concat([Buffer.from(`P6\n${W} ${H * panels.length}\n255\n`), img]))
