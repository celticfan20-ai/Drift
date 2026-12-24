// The Moon's real face (NASA's lunar map, scripts/build-map.py), lit as far as it is now.
// Lit side is drawn for the northern hemisphere (waxing = right side lit).
export default function MoonDisc({ percent, waxing, size = 96 }) {
  const r = 44
  const c = 50
  const f = Math.min(1, Math.max(0, percent / 100))
  const rx = Math.abs(1 - 2 * f) * r
  const gibbous = f > 0.5
  const limbSweep = waxing ? 1 : 0
  const termSweep = waxing ? (gibbous ? 1 : 0) : gibbous ? 0 : 1
  const lit =
    f < 0.004
      ? ''
      : f > 0.996
        ? `M ${c} ${c - r} A ${r} ${r} 0 1 1 ${c} ${c + r} A ${r} ${r} 0 1 1 ${c} ${c - r} Z`
        : `M ${c} ${c - r} A ${r} ${r} 0 0 ${limbSweep} ${c} ${c + r} A ${rx} ${r} 0 0 ${termSweep} ${c} ${c - r} Z`
  return (
    <svg className="moon-disc" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <clipPath id="moon-lit"><path d={lit || 'M0 0'} /></clipPath>
        <radialGradient id="moon-glow" cx="50%" cy="50%" r="50%">
          <stop offset="60%" stopColor="rgba(255,238,210,0.16)" />
          <stop offset="100%" stopColor="rgba(255,238,210,0)" />
        </radialGradient>
      </defs>
      <circle cx={c} cy={c} r="49" fill="url(#moon-glow)" />
      <circle cx={c} cy={c} r={r} fill="#1a1612" stroke="rgba(255,235,210,0.12)" strokeWidth="0.6" />
      <image href="/home/moon.webp" x={c - r} y={c - r} width={2 * r} height={2 * r} opacity="0.07" style={{ clipPath: 'circle(50%)' }} />
      {lit && <image href="/home/moon.webp" x={c - r} y={c - r} width={2 * r} height={2 * r} clipPath="url(#moon-lit)" />}
    </svg>
  )
}
