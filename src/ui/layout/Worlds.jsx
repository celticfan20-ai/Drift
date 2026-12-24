import { navigate } from '../../lib/router.js'
import { IconChevron } from '../Icons.jsx'
import Screen from './Screen.jsx'
import { WORLDS, mainPath } from '../../modes/map/atlas.js'
import Globe from '../../modes/map/Globe.jsx'
import '../../modes/map/map.css'

/** Every world from the Sun outward: tap it to orbit it, or go straight to one of its places. */
export default function Worlds() {
  return (
    <Screen title="Worlds" lede="Orbit a world in real light, or go down and look around." right={<button className="wc-all" onClick={() => navigate('/map')}>Star map <IconChevron /></button>}>
      <ul className="wl2">
        {WORLDS.map((x) => (
          <li key={x.id}>
            <button className="wl2-row" onClick={() => navigate(mainPath(x))} aria-label={x.globe ? `Open ${x.name} globe` : `Go to ${x.name}`}><Globe world={x} size={56} /><span><b>{x.name}</b><small>{x.line}</small></span><IconChevron /></button>
            {(x.globe || x.places.length > 1) && <div className="wl2-places">{x.places.map((p) => <button key={p.path} onClick={() => navigate(p.path)}>{p.name}</button>)}</div>}
          </li>
        ))}
      </ul>
    </Screen>
  )
}
