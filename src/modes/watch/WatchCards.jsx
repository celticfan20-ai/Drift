import { navigate } from '../../lib/router.js'
import { L, useUnits } from '../../lib/units.js'
import { WATCH } from './list.js'
import './watch.css'

/** A card for each Watch scene: a sideways strip on Home, a column on the Watch screen. */
export default function WatchCards({ scenes = WATCH, big = false }) {
  useUnits()
  return (
    <div className={big ? 'wc-col' : 'wc-strip'}>
      {scenes.map((s) => (
        <button key={s.id} className="wc" onClick={() => navigate(`/watch/${s.id}`)} aria-label={`Watch: ${s.name}`}>
          <img src={`/watch/cards/${s.id}.webp`} alt="" loading="lazy" decoding="async" />
          <span className="wc-shade" />
          <span className="wc-text"><span className="wc-name t-display">{s.name}</span><span className="wc-line">{L(s.card)}</span></span>
        </button>
      ))}
    </div>
  )
}
