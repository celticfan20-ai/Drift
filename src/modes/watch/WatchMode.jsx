import Screen from '../../ui/layout/Screen.jsx'
import { navigate } from '../../lib/router.js'
import { watchScene } from './list.js'
import { SHELVES } from '../map/atlas.js'
import WatchScene from './WatchScene.jsx'
import WatchCards from './WatchCards.jsx'

/** /watch lists the scenes on three shelves, /watch/:id plays one. */
export default function WatchMode({ id }) {
  const s = watchScene(id)
  if (s) return <WatchScene key={s.id} scene={s} />
  return (
    <Screen className="watch-list" title="Watch" lede="Calm, slow views of real places in space." back={{ label: 'Home', onClick: () => navigate('/') }}>
      {SHELVES.map((h) => <section key={h.name} aria-label={h.name}><div className="wc-shelf"><h2 className="t-display">{h.name}</h2><p>{h.line}</p></div><WatchCards scenes={h.scenes} big /></section>)}
    </Screen>
  )
}
