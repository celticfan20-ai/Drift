import { MotionRow } from '../MotionRow.jsx'
import { navigate } from '../../lib/router.js'
import { IconChevron } from '../Icons.jsx'
import { setNightPref, setNightScenes, setNightStrength, useNight } from '../theme.jsx'
import { setPowerMode, usePowerMode } from '../../lib/perf/power.js'
import { buildLabel, checkForUpdate, reloadNow, useUpdate } from '../../lib/version.js'
import { useEffect, useState } from 'react'
import { Sheet } from './Sheet.jsx'
import { offlineState } from '../../lib/offline.js'
import { TiltRow } from '../TiltRow.jsx'
import { setUnits, useUnits, UNIT_LABELS } from '../../lib/units.js'


function BuildRow() {
  const u = useUpdate()
  const msg = u.checking ? 'Checking…' : u.lastResult === 'latest' ? 'You are on the latest' : u.lastResult === 'offline' ? 'Could not check, are you offline?' : u.lastResult === 'dev' ? 'Local build' : 'Tap to check for a newer version'
  const check = async () => { const n = await checkForUpdate(); if (n) reloadNow(true) }
  return (
    <div className="m-row m-stamp">
      <span><b className="t-mono">{buildLabel()}</b><small>{msg}</small></span>
      <button className="seg-btn" onClick={check}>Check for updates</button>
    </div>
  )
}

function OfflineRow() {
  const [s, set] = useState(null)
  useEffect(() => { offlineState().then(set) }, [])
  return s && <div className="m-row"><span><b>Without a connection</b><small>{s.ready ? `Ready. The app and the places you have opened are kept on this phone${s.mb ? ` (${s.mb} MB)` : ''}` : 'Not ready yet. Open Drift once more while you are online'}</small></span></div>
}

export default function MoreSheet({ open, onClose }) {
  const night = useNight()
  const power = usePowerMode()
  const units = useUnits()
  const go = (p) => { onClose(); navigate(p) }
  return (
    <Sheet open={open} onClose={onClose} title="More">
      <h3 className="sheet-h">Settings</h3>
      <div className="m-row">
        <span><b>Night mode</b><small>Warm menus and text for dark rooms · auto after 9 pm</small></span>
        <div className="seg" role="group" aria-label="Night mode">
          {['auto', 'on', 'off'].map((p) => <button key={p} className={night.pref === p ? 'on' : ''} onClick={() => setNightPref(p)}>{p}</button>)}
        </div>
      </div>
      <div className="m-row">
        <span><b>Warm scenes at night too</b><small>{night.scenes ? 'Scenes are tinted: colors are no longer accurate' : 'Scenes keep their true colors'}</small></span>
        <div className="seg" role="group" aria-label="Warm scenes at night too">
          {[[false, 'Off'], [true, 'On']].map(([v, l]) => <button key={l} className={night.scenes === v ? 'on' : ''} aria-pressed={night.scenes === v} onClick={() => setNightScenes(v)}>{l}</button>)}
        </div>
      </div>
      <div className="m-row">
        <span><b>Frame rate</b><small>{power === 'saver' ? 'Battery saver: 20 fps, lighter clouds' : power === 'low' ? 'Low: 24 fps, a little less sharp, much cooler' : power === '60' ? 'Always 60: best when plugged in' : '30 fps, and 60 while you move the view'}</small></span>
        <div className="seg" role="group" aria-label="Frame rate">
          {[['saver', 'Saver'], ['low', 'Low'], ['30', '30'], ['60', '60']].map(([k, l]) => <button key={k} className={power === k ? 'on' : ''} onClick={() => setPowerMode(k)}>{l}</button>)}
        </div>
      </div>
      <MotionRow />
      <TiltRow />
      <div className="m-row">
        <span><b>Units</b><small>{UNIT_LABELS[units]}</small></span>
        <div className="seg" role="group" aria-label="Units">
          {[['us', 'US'], ['metric', 'Metric']].map(([k, l]) => <button key={k} className={units === k ? 'on' : ''} onClick={() => setUnits(k)}>{l}</button>)}
        </div>
      </div>
      <label className="m-row">
        <span><b>Warmth</b></span>
        <input type="range" min="0" max="1" step="0.05" value={night.strength} onChange={(e) => setNightStrength(Number(e.target.value))} aria-label="Night warmth" />
      </label>
      <h3 className="sheet-h">Tools</h3>
      <button className="m-link" onClick={() => go('/drift')}><span><b>Drift float</b><small>Real-time Jupiter clouds, wind down</small></span><IconChevron /></button>
      <button className="m-link" onClick={() => go('/perf')}><span><b>Test everything</b><small>One button checks the speed of every screen</small></span><IconChevron /></button>
      <OfflineRow />
      <BuildRow />
    </Sheet>
  )
}
