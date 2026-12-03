import { navigate } from '../lib/router.js'
import { MARS_PLACES } from '../data/places/mars.js'
import './home.css'

// Placeholder list until the NASA imagery is in: text-only cards.
const SOON = ['Moon', 'Jupiter', 'Saturn', 'Venus', 'Titan']

export default function Home() {
  return (
    <div className="home">
      <div className="home-title">Drift</div>
      {Object.values(MARS_PLACES).map((p) => (
        <button key={p.id} className="home-card" onClick={() => navigate(`/view/${p.id}`)}>
          <span className="home-name">{p.name}</span>
          <span className="home-line">{p.line}</span>
        </button>
      ))}
      {SOON.map((n) => (
        <div key={n} className="home-card soon">
          <span className="home-name">{n}</span>
          <span className="home-line">Coming soon</span>
        </div>
      ))}
      <button className="home-card" onClick={() => navigate('/now')}>
        <span className="home-name">Right now</span>
        <span className="home-line">What’s happening in space this moment</span>
      </button>
      <button className="home-card drift" onClick={() => navigate('/drift')}>
        <span className="home-name">Drift</span>
        <span className="home-line">Float in Jupiter’s clouds</span>
      </button>
    </div>
  )
}
