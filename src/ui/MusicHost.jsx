import { useEffect, useState } from 'react'
import { usePath } from '../lib/router.js'
import { onVisibility } from '../lib/perf/power.js'
import { moodForPath } from '../lib/audio/moods.js'
import { useMusicState, startMusic, setMusicMood, setMusicHidden, musicSupported, getMusicState, getMusic } from '../lib/audio/musicStore.js'
import { MusicHint } from './MusicButton.jsx'

// Lives once in the app shell. It owns no sound itself: it keeps the shared music engine in step with
// the route (mood), the page visibility, and the browser's "needs a tap" rule.
// a Watch scene has its own very quiet pad: the app's music waits outside
const watching = () => /^\/watch\/./.test(window.location.pathname)
export default function MusicHost() {
  const path = usePath()
  const s = useMusicState()
  const [hint, setHint] = useState(false)

  useEffect(() => { setMusicMood(moodForPath(path)) }, [path])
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
