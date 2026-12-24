import { useEffect, useState } from 'react'
import { usePath } from '../lib/router.js'
import { onVisibility } from '../lib/perf/power.js'
import { now } from '../lib/astro/clock.js'
import { musicPlace } from '../lib/audio/place.js'
import { useMusicState, startMusic, setMusicPlace, getMusicView, setMusicHidden, musicSupported, getMusicState, getMusic } from '../lib/audio/musicStore.js'
import { MusicHint } from './MusicButton.jsx'

// Lives once in the app shell. It owns no sound itself: it keeps the shared music engine in step with
// the place on screen and the time of day there (also in Preview time), the page visibility, and the browser's "needs a tap" rule.
// a Watch scene starts silent: there, music only plays when its own button is tapped
const watching = () => /^\/(watch\/.|journey)/.test(window.location.pathname)
export default function MusicHost() {
  const path = usePath()
  const s = useMusicState()
  const [hint, setHint] = useState(false)

  useEffect(() => {
    const look = () => {
      if (document.hidden) return
      const v = getMusicView(), l = window.location
      try { setMusicPlace(musicPlace(l.pathname, l.search, v?.now?.() ?? now(), v)) } catch (e) { console.warn('music place', e) } // it keeps playing as it was
    }
    look()
    const id = setInterval(look, 1000)
    return () => clearInterval(id)
  }, [path])
  useEffect(() => onVisibility((h) => setMusicHidden(h)), [])

  useEffect(() => {
    if (!musicSupported()) return
    let hintTimer
    let shown = false
    const down = () => {
      const st = getMusicState()
      if (shown || st.playing || st.pref !== null || watching()) return
      shown = true
      // a moment later, not under the finger: it would take the tap meant for the button below it
      hintTimer = setTimeout(() => { if (watching() || getMusicState().pref !== null) return; setHint(true); hintTimer = setTimeout(() => setHint(false), 7000) }, 700)
    }
    // browsers need a real tap: a remembered "on" starts (with the 6 s fade-in) on the first one
    const up = () => { if (watching()) return; const st = getMusicState(); if (st.pref === 'on' && !st.playing) startMusic(true) }
    window.addEventListener('pointerdown', down, { passive: true })
    window.addEventListener('pointerup', up, { passive: true })
    return () => { window.removeEventListener('pointerdown', down); window.removeEventListener('pointerup', up); clearTimeout(hintTimer) }
  }, [])

  useEffect(() => { if (s.playing || s.pref !== null) setHint(false) }, [s.playing, s.pref])
  // debug: ?audiodebug exposes the engine
  useEffect(() => { if (new URLSearchParams(window.location.search).has('audiodebug')) window.__music = { state: getMusicState, start: startMusic, engine: getMusic } }, [])

  const accept = async () => {
    setHint(false)
    await startMusic(true)
    window.dispatchEvent(new Event('drift:sound-start')) // the screen's own sound (wind) starts with it
  }
  return <MusicHint show={hint && !s.playing} onTap={accept} />
}
