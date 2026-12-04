import { useEffect, useState } from 'react'
import { navigate } from '../lib/router.js'
import { sunAtSite, marsLocalTime, distanceFromEarth, now } from '../lib/astro/index.js'
import './home.css'

// Home: windows into other worlds. Every "live" line is computed now from real
// ephemerides (src/lib/astro). Clocks show local MEAN solar time (the mission
// convention, same as Right Now); Day/Night comes from the real Sun position. Photo cards for Mars wait for NASA panoramas.
function useTick(ms) {
  const [t, setT] = useState(() => now())
  useEffect(() => {
    const id = setInterval(() => setT(now()), ms)
    return () => clearInterval(id)
  }, [ms])
  return t
}

const million = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

function Card({ onClick, image, tone, kicker, title, line, soon, tag }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag className={`h-card ${soon ? 'soon' : ''} ${tone || ''}`} onClick={onClick}>
      {image && <img className="h-img" src={image} alt="" loading="lazy" />}
      <div className="h-shade" />
      <div className="h-text">
        {kicker && <div className="h-kicker">{kicker}</div>}
        <div className="h-title">{title}</div>
        <div className="h-line">{line}</div>
      </div>
      {tag && <div className="h-tag">{tag}</div>}
    </Tag>
  )
}

export default function Home() {
  const t = useTick(15000)
  const jez = sunAtSite('jezero', t)
  const gal = sunAtSite('gale', t)
  const jup = sunAtSite('jupiter', t)
  const earthKm = distanceFromEarth('mars', t).km

  return (
    <div className="home">
      <header className="h-head">
        <div className="h-brand">Drift</div>
        <div className="h-sub">Windows into other worlds, in real time.</div>
      </header>

      <Card
        onClick={() => navigate('/view/jupiter')}
        image="/home/jupiter.webp"
        kicker="View · Jupiter"
        title="Among Jupiter’s clouds"
        line={`Over the Great Red Spot’s latitude · ${jup.state}`}
        tag="Rendered"
      />
      <Card
        onClick={() => navigate('/view/jezero')}
        tone="mars"
        kicker="View · Mars"
        title="Jezero Crater"
        line={`${marsLocalTime('jezero', t).text12} · ${jez.state}`}
        tag="Perseverance"
      />
      <Card
        onClick={() => navigate('/view/gale')}
        tone="mars2"
        kicker="View · Mars"
        title="Gale Crater"
        line={`${marsLocalTime('gale', t).text12} · ${gal.state}`}
        tag="Curiosity"
      />
      <Card
        onClick={() => navigate('/now')}
        tone="now"
        kicker="Right now"
        title="What’s happening up there"
        line={`Mars clock ${marsLocalTime('jezero', t).text12} · Mars is ${million.format(Math.round(earthKm / 1e6))} million km away`}
      />

      <div className="h-soon-label">Coming soon</div>
      {['Moon', 'Venus', 'Titan', 'Saturn'].map((n) => (
        <Card key={n} soon title={n} line="Coming soon" />
      ))}
      <button className="h-lab" onClick={() => navigate('/drift')}>Drift · real-time Jupiter clouds (wind down)</button>
      <button className="h-lab" onClick={() => navigate('/drift-lab')}>Lab · Jupiter clouds experiment</button>
      <div className="h-foot">Times are computed live from NASA/JPL-style ephemerides. Photos: NASA/JPL.</div>
    </div>
  )
}
