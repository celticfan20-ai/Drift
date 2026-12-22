import { navigate } from '../../lib/router.js'
import { IconChevron } from '../Icons.jsx'
import Screen from './Screen.jsx'
import { standPath } from './routes.js'

const NO_GLOBE = { uranus: 1, neptune: 1 } // no global map good enough to orbit

// Every world: tap a row to orbit it, or stand at its named place.
const WORLDS = [
  ['mars', 'Mars', 'Rovers, canyons and the real terrain'],
  ['moon', 'Moon', 'Apollo sites and the far side'],
  ['jupiter', 'Jupiter', 'Live rotation, moons and storms'],
  ['saturn', 'Saturn', 'The real Cassini map'],
  ['venus', 'Venus', 'Radar maps under the clouds'],
  ['mercury', 'Mercury', 'Craters and the Sun up close'],
  ['io', 'Io', 'The volcano moon'],
  ['europa', 'Europa', 'Ice and cracks'],
  ['titan', 'Titan', 'Seas of methane'],
  ['uranus', 'Uranus', 'Pale cyan haze, tipped on its side'],
  ['neptune', 'Neptune', 'The fastest winds known'],
]

export default function Worlds() {
  return (
    <Screen title="Worlds" lede="Orbit a world in real light, or stand on it and look around.">
      <ul className="wl-list">
        {WORLDS.map(([id, name, line]) => (
          <li key={id} className="wl-item">
            <button className="wl-row" onClick={() => navigate(!NO_GLOBE[id] ? `/globe/${id}` : standPath(id))} aria-label={!NO_GLOBE[id] ? `Open ${name} globe` : `Stand on ${name}`}>
              <span className={`disc ${id}`} style={{ '--accent': `var(--accent-${id}, var(--accent-jupiter))` }} />
              <span className="wl-t"><b>{name}</b><small>{line}</small></span>
              <IconChevron />
            </button>
            {standPath(id) && <button className="wl-stand" onClick={() => navigate(standPath(id))} aria-label={`Stand here: ${name}`}>Stand here</button>}
          </li>
        ))}
      </ul>
    </Screen>
  )
}
