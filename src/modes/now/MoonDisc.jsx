// A small Moon phase disc drawn from the phase angle (0 new … 180 full … 360).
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
        <radialGradient id="moon-lit" cx="50%" cy="45%" r="60%">
          <stop offset="0%" stopColor="#fff7ea" />
          <stop offset="100%" stopColor="#e8d9c2" />
        </radialGradient>
        <radialGradient id="moon-glow" cx="50%" cy="50%" r="50%">
          <stop offset="60%" stopColor="rgba(255,238,210,0.16)" />
          <stop offset="100%" stopColor="rgba(255,238,210,0)" />
        </radialGradient>
      </defs>
      <circle cx={c} cy={c} r="49" fill="url(#moon-glow)" />
      <circle cx={c} cy={c} r={r} fill="#1a1612" stroke="rgba(255,235,210,0.12)" strokeWidth="0.6" />
      {lit && <path d={lit} fill="url(#moon-lit)" />}
    </svg>
  )
}
