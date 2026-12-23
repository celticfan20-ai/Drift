import { useEffect, useRef, useState } from 'react'
import { IconButton } from './Chrome.jsx'
import { IconMusic } from './Icons.jsx'
import { useMusicState, toggleMusic, musicSupported, setMusicVolume, setSoundVolume, setBalance, musicMul, musicLabel } from '../lib/audio/musicStore.js'

// The music button for every top bar. Tap: music on/off (accent colour when on).
// Long-press (or right-click, or double-tap) opens the small panel: music volume, sound volume, balance.
export function MusicButton({ remember = true }) {
  const s = useMusicState()
  const [open, setOpen] = useState(false)
  const timer = useRef(null)
  const long = useRef(false)
  const last = useRef(0)
  useEffect(() => {
    if (!open) return
    const away = (e) => { if (!e.target.closest?.('.music-wrap')) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('pointerdown', away)
    window.addEventListener('keydown', esc)
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', esc) }
  }, [open])
  if (!musicSupported()) return null

  const down = () => { long.current = false; clearTimeout(timer.current); timer.current = setTimeout(() => { long.current = true; setOpen((o) => !o) }, 520) }
  const up = () => clearTimeout(timer.current)
  const click = () => {
    if (long.current) { long.current = false; return }
    const now = Date.now()
    if (now - last.current < 320) { setOpen((o) => !o); return } // double-tap: the panel
    last.current = now
    toggleMusic(remember)
  }
  return (
    <div className="music-wrap" onPointerDown={down} onPointerUp={up} onPointerLeave={up} onPointerCancel={up} onContextMenu={(e) => { e.preventDefault(); setOpen((o) => !o) }}>
      <IconButton label={s.playing ? 'Music off (hold for volume)' : 'Music on (hold for volume)'} on={s.playing} onClick={click}><IconMusic off={!s.playing} /></IconButton>
      {open && (
        <div className="music-panel glass" role="dialog" aria-label="Music and sound">
          <div className="music-title t-display">{musicLabel(s)}</div>
          <label className="music-row"><span>Music</span><input type="range" min="0" max="1" step="0.01" value={s.musicVol} onChange={(e) => setMusicVolume(+e.target.value)} aria-label="Music volume" /></label>
          <label className="music-row"><span>Sound</span><input type="range" min="0" max="1" step="0.01" value={s.soundVol} onChange={(e) => setSoundVolume(+e.target.value)} aria-label="Sound volume" /></label>
          <label className="music-row"><span>Balance</span><input type="range" min="0" max="1" step="0.01" value={s.balance} onChange={(e) => setBalance(+e.target.value)} aria-label="Balance between sound and music" /></label>
          <div className="music-ends"><span>more sound</span><span>more music</span></div>
        </div>
      )}
    </div>
  )
}

/** Music for a scene menu: what is playing ("Music: Mars, sunset"), on or off, and how loud. */
export function MusicRow({ remember = true }) {
  const s = useMusicState()
  if (!musicSupported()) return null
  const vol = (v) => { setMusicVolume(v); if (musicMul(s.balance) < 0.05) setBalance(0.5) } // the balance was all the way over to sound
  return (
    <>
      <div className="m-row"><span><b>{musicLabel(s)}</b><small>Follows this world and its time of day</small></span><MusicButton remember={remember} /></div>
      {s.playing && <label className="m-row"><span><b>Music volume</b></span><input type="range" min="0" max="1" step="0.01" value={s.musicVol} onChange={(e) => vol(Number(e.target.value))} aria-label="Music volume" /></label>}
    </>
  )
}

// The one calm hint on a first visit: "Tap for music and sound". Shown by <MusicHost/>.
export function MusicHint({ show, onTap }) {
  if (!show) return null
  return (
    <button className="music-hint glass" onClick={onTap}>
      <IconMusic off={false} width={18} height={18} />
      <span>Tap for music and sound</span>
    </button>
  )
}
