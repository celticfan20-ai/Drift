import { useUpdate, reloadNow } from '../lib/version.js'
import { usePath } from '../lib/router.js'
import { isImmersive } from '../lib/version.js'

// Inside a scene: a small non-blocking pill. Elsewhere App reloads by itself.
export default function UpdatePill() {
  const { ready } = useUpdate()
  const path = usePath()
  if (!ready || !isImmersive(path)) return null
  return (
    <button className="update-pill glass" onClick={() => reloadNow(true)} aria-label="New version ready, tap to update">
      New version ready, tap to update
    </button>
  )
}
