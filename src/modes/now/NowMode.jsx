import NowScreen from './NowScreen.jsx'
import { navigate } from '../../lib/router.js'

// Route wrapper: NowScreen itself has no routing.
export default function NowMode() {
  return (
    <>
      <NowScreen />
      <button className="now-close" onClick={() => navigate('/')} aria-label="Home">Home</button>
    </>
  )
}
