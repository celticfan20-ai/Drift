import { IconBack } from '../Icons.jsx'
import { IconButton } from '../Chrome.jsx'
import { navigate } from '../../lib/router.js'

/** The one bar on an immersive scene: back (44 px) on the left, one actions button on the right. Nothing else floats on the scene. */
export default function TopBar({ onBack, backLabel = 'Back', right, children }) {
  return (
    <div className="tb">
      <IconButton label={backLabel} onClick={onBack || (() => navigate('/'))}><IconBack /></IconButton>
      <div className="tb-mid">{children}</div>
      <div className="tb-right">{right}</div>
    </div>
  )
}
