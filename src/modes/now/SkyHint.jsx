// A tiny "looking up" map: centre = straight overhead, rim = horizon. North is at the top.
const ABBR = { Mercury: 'Me', Venus: 'Ve', Mars: 'Ma', Jupiter: 'Ju', Saturn: 'Sa' }

export default function SkyHint({ planets, size = 132 }) {
  const c = 60
  const R = 50
  const pos = (az, alt) => {
    const rad = ((90 - Math.max(4, Math.min(90, alt))) / 90) * R
    const a = (az * Math.PI) / 180
    return [c + rad * Math.sin(a), c - rad * Math.cos(a)]
  }
  return (
    <svg className="sky-hint" width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="Where the planets are in the sky">
      <circle cx={c} cy={c} r={R} fill="rgba(255,240,220,0.025)" stroke="rgba(255,235,210,0.18)" strokeWidth="0.7" />
      <circle cx={c} cy={c} r={R * 0.5} fill="none" stroke="rgba(255,235,210,0.07)" strokeWidth="0.6" />
      {[['N', 0], ['E', 90], ['S', 180], ['W', 270]].map(([t, az]) => {
        const [x, y] = pos(az, -6)
        return <text key={t} x={x} y={y + 3} textAnchor="middle" className="sky-dir">{t}</text>
      })}
      {planets.map((p) => {
        const [x, y] = pos(p.azimuth, p.altitude)
        return (
          <g key={p.name}>
            <circle cx={x} cy={y} r="5.5" fill="rgba(255,226,180,0.14)" />
            <circle cx={x} cy={y} r="2.4" fill="#ffe6bd" />
            <text x={x} y={y - 7} textAnchor="middle" className="sky-name">{ABBR[p.name]}</text>
          </g>
        )
      })}
    </svg>
  )
}
