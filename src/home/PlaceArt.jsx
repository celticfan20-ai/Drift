import { useMemo } from 'react'

// Generated card art for places without a photo: a sky coloured by the real Sun
// altitude/azimuth now, a horizon silhouette per site, an accent glow at the Sun.
// (Mars daytime sky is butterscotch; at sunset it dims to tan-grey with a blue glow only around the Sun.)
const lerp = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t))
const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`
const stops = [
  // alt, zenith, horizon
  [-14, [13, 12, 16], [36, 28, 27]],
  [-6, [24, 20, 23], [76, 61, 55]],
  [0, [55, 45, 43], [128, 105, 90]],
  [8, [92, 70, 62], [214, 160, 116]],
  [30, [128, 92, 70], [208, 150, 106]],
]
function skyAt(alt) {
  const a = Math.max(stops[0][0], Math.min(stops.at(-1)[0], alt))
  for (let i = 0; i < stops.length - 1; i++) {
    const [a0, z0, h0] = stops[i], [a1, z1, h1] = stops[i + 1]
    if (a <= a1) { const t = (a - a0) / (a1 - a0); return [lerp(z0, z1, t), lerp(h0, h1, t)] }
  }
  return [stops.at(-1)[1], stops.at(-1)[2]]
}
const RIDGES = {
  // path heights in a 400x240 box; ground begins ~y=170
  jezero: ['M0 176 L40 168 L90 172 L140 160 L190 170 L250 156 L300 168 L350 162 L400 170 L400 240 L0 240Z', 'M0 200 L60 192 L130 198 L220 190 L320 197 L400 192 L400 240 L0 240Z'],
  gale: ['M0 178 L70 170 L130 140 L170 104 L205 124 L250 96 L290 134 L340 160 L400 172 L400 240 L0 240Z', 'M0 202 L80 196 L170 201 L260 193 L400 199 L400 240 L0 240Z'],
}
function stars(seed) {
  let s = seed, out = []
  const r = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296
  for (let i = 0; i < 46; i++) out.push([r() * 400, r() * 150, 0.4 + r() * 0.9, 0.35 + r() * 0.6])
  return out
}

export default function PlaceArt({ site, sun }) {
  const [zen, hor] = useMemo(() => skyAt(sun.alt), [Math.round(sun.alt)])
  const night = sun.alt < -2
  const st = useMemo(() => stars(site === 'gale' ? 7 : 3), [site])
  const sx = (((sun.az % 360) + 360) % 360) / 360 * 400
  const sy = 168 - Math.max(-6, sun.alt) * 3.2
  const ridges = RIDGES[site] || RIDGES.jezero
  const id = `pa-${site}`
  const glowC = sun.alt > 12 ? '255,240,218' : '150,190,235'
  return (
    <svg className="art" viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={rgb(zen)} /><stop offset="0.72" stopColor={rgb(hor)} />
        </linearGradient>
        <radialGradient id={`${id}-sun`}>
          <stop offset="0" stopColor={`rgba(${glowC},0.9)`} /><stop offset="0.25" stopColor={`rgba(${glowC},0.35)`} /><stop offset="1" stopColor={`rgba(${glowC},0)`} />
        </radialGradient>
        <linearGradient id={`${id}-gr`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2b1710" /><stop offset="1" stopColor="#0b0707" />
        </linearGradient>
      </defs>
      <rect width="400" height="240" fill={`url(#${id}-sky)`} />
      {night && st.map(([x, y, r, o], i) => <circle key={i} cx={x} cy={y} r={r} fill="#f1e9da" opacity={o * Math.min(1, (-sun.alt - 2) / 8)} />)}
      {sun.alt > -8 && <circle cx={sx} cy={sy} r="90" fill={`url(#${id}-sun)`} />}
      {sun.alt > -1 && <circle cx={sx} cy={sy} r="5" fill="#fff3dc" />}
      <ellipse cx="200" cy="176" rx="260" ry="70" fill="rgba(200,103,63,0.22)" />
      <path d={ridges[0]} fill="#2a1712" />
      <path d={ridges[0]} fill="none" stroke="rgba(224,140,96,0.45)" strokeWidth="1" />
      <path d={ridges[0]} fill={`url(#${id}-gr)`} opacity="0.55" />
      <path d={ridges[1]} fill="#160d0a" />
      <path d={ridges[1]} fill="none" stroke="rgba(224,140,96,0.22)" strokeWidth="1" />
      <rect y="214" width="400" height="26" fill="#080606" opacity="0.9" />
    </svg>
  )
}
