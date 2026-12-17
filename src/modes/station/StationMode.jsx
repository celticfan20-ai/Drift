import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { navigate } from '../../lib/router.js'
import { IconBack, IconInfo, IconSound } from '../../ui/Icons.jsx'
import { IconButton, NightButton, useIdle, SheetGrab, Section, Readout } from '../../ui/Chrome.jsx'
import { MusicButton } from '../../ui/MusicButton.jsx'
import { useSleepTimer, SleepVeil, SleepButton, SleepSheet } from '../../audio/sleep.jsx'
import { useSound, SoundHint } from '../../audio/useSound.jsx'
import { setMusicSleep, stopMusicQuiet } from '../../lib/audio/musicStore.js'
import { StationScene } from './StationScene.js'
import { STATION_SITES, DEFAULT_SITE } from './sites.js'
import { lstLabel, lightWord } from '../../lib/astro/station.js'
import { ConditionsCard, ConditionsStrip } from '../../ui/ConditionsCard.jsx'
import '../view/view.css'
import '../view/jupiterView.css'
import './station.css'

export default function StationMode({ siteId = DEFAULT_SITE }) {
  const site = STATION_SITES[siteId]?.ready ? STATION_SITES[siteId] : STATION_SITES[DEFAULT_SITE]
  const cdSite = useMemo(() => ({ lat: site.lat, lon: site.lonE, altKm: site.altKm, label: site.short }), [site])
  const q = useMemo(() => new URLSearchParams(window.location.search), [])
  const debug = useMemo(() => ({
    lat: q.has('lat') ? Number(q.get('lat')) : undefined,
    scale: q.has('scale') ? Number(q.get('scale')) : undefined,
    fps: q.has('fps') ? Number(q.get('fps')) : undefined,
    keep: q.has('keep'),
  }), [q])
  const canvasRef = useRef(null)
  const sceneRef = useRef(null)
  const [info, setInfo] = useState(null)
  const [sheet, setSheet] = useState('closed')
  const [sleepOpen, setSleepOpen] = useState(false)
  const idle = useIdle(5000, sheet === 'open' || sleepOpen)
  const sleep = useSleepTimer()

  const soundState = useMemo(() => ({ depth: 0 }), [])
  const getListener = useCallback(() => ({ fwd: [0, 0, -1], up: [0, 1, 0] }), [])
  const snd = useSound({ scape: 'jupiter', state: soundState, getListener, sleepGain: 1 - sleep.fade })
  useEffect(() => { setMusicSleep(sleep.fade); return () => setMusicSleep(0) }, [sleep.fade])
  useEffect(() => { if (sleep.done) { stopMusicQuiet(); snd.stopQuiet() } }, [sleep.done]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { sceneRef.current?.setDim(sleep.fade * 0.85) }, [sleep.fade])

  useEffect(() => {
    const s = new StationScene(canvasRef.current, { site, debug })
    sceneRef.current = s
    if (q.has('dbg')) window.__station = s
    const iv = setInterval(() => {
      const k = s.sky
      setInfo({ lst: k.lst, el: k.sun.el, az: k.sun.az })
    }, 1000)
    return () => { clearInterval(iv); s.dispose(); sceneRef.current = null; window.__station = undefined }
  }, [site, debug, q])

  return (
    <div className={`v-root st-root ${idle ? 'idle' : ''}`} style={{ '--accent': 'var(--accent-jupiter)' }}>
      <canvas ref={canvasRef} className="v-canvas" />
      <div className="v-scrim" />
      <div className="v-top">
        <div className="v-bar">
          <IconButton label="Home" onClick={() => navigate('/')}><IconBack /></IconButton>
          <div className="v-buttons">
            <IconButton label="Details" on={sheet === 'open'} onClick={() => setSheet(sheet === 'open' ? 'closed' : 'open')}><IconInfo /></IconButton>
            <IconButton label={snd.on ? 'Sound off' : 'Sound on'} on={snd.on} onClick={snd.toggle}><IconSound off={!snd.on} /></IconButton>
            <MusicButton />
            <SleepButton on={sleep.active} onClick={() => setSleepOpen(!sleepOpen)} />
            <NightButton />
          </div>
        </div>
        <h1 className="v-place t-display">Station · Jupiter</h1>
        <div className="v-time t-mono">{site.short} <span className="v-dot">·</span> {info ? `${lstLabel(info.lst)} local` : '…'} <span className="v-dot">·</span> {info ? lightWord(info.el) : ''}</div>
        <ConditionsStrip body="jupiter" site={cdSite} className="st-cd" />
      </div>
      <SoundHint show={snd.hint && !snd.on} onTap={snd.start} />
      <SleepSheet open={sleepOpen} onClose={() => setSleepOpen(false)} timer={sleep} />
      <SleepVeil fade={sleep.fade} done={sleep.done} onWake={sleep.cancel} />
      <div className={`v-sheet glass ${sheet}`}>
        <SheetGrab open={sheet === 'open'} setOpen={(o) => setSheet(o ? 'open' : 'closed')} />
        {sheet === 'open' && (
          <div className="v-body">
            <ConditionsCard body="jupiter" site={cdSite} />
            <Section title="Here"><Readout label="Place" tag="TYPICAL">{site.name}</Readout></Section>
          </div>
        )}
      </div>
    </div>
  )
}
