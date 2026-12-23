import { useMotion, setMotion } from '../lib/motion.js'

/** "Motion: Real / Lively" for a scene menu. */
export function MotionRow() {
  const m = useMotion()
  return (
    <div className="m-row">
      <span><b>Motion</b><small>{m === 'real' ? 'About true speed: almost still' : 'Sped up so you can see it move'}</small></span>
      <div className="seg" role="group" aria-label="Motion">{[['real', 'Real'], ['lively', 'Lively']].map(([k, l]) => <button key={k} className={m === k ? 'on' : ''} aria-pressed={m === k} onClick={() => setMotion(k)}>{l}</button>)}</div>
    </div>
  )
}

/** The line about it in the info panel. `what` names the things that move here. */
export function MotionNote({ what, lightning = false }) {
  const m = useMotion()
  return <p className="v-small"><b>Motion:</b> {m === 'real'
    ? `${what} moves at about its true speed, which looks almost still. The speed is an estimate. Choose Lively in the menu to speed it up.`
    : `${what} is sped up, roughly 15 times, so you can see it move. The true speed is an estimate. Choose Real in the menu to slow it down.`}{lightning ? ' Flashes come more often on Lively too.' : ''}</p>
}
