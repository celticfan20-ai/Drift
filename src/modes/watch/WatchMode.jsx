import Screen from '../../ui/layout/Screen.jsx'
import { navigate } from '../../lib/router.js'
import { WATCH, watchScene } from './list.js'
import WatchScene from './WatchScene.jsx'
import WatchCards from './WatchCards.jsx'

/** /watch lists the scenes, /watch/:id plays one. */
export default function WatchMode({ id }) {
  const s = watchScene(id)
  if (s) return <WatchScene key={s.id} scene={s} />
  return (
    <Screen className="watch-list" title="Watch" lede="Calm, slow views of real places in space." back={{ label: 'Home', onClick: () => navigate('/') }}>
      <WatchCards scenes={WATCH} big />
    </Screen>
  )
}
