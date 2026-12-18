import { useEffect, useMemo, useState } from 'react'
import {
  distanceFromEarth, lightTime, moonPhase, marsLocalTime, whatsUpTonight, voyagerDistance,
  getObserverLocation, DEFAULT_LOCATION, formatDuration,
} from '../../lib/astro/index.js'
import MoonDisc from './MoonDisc.jsx'
import SkyHint from './SkyHint.jsx'
import { navigate } from '../../lib/router.js'
import { IconChevron } from '../../ui/Icons.jsx'
import { NightButton } from '../../ui/Chrome.jsx'
import { MusicButton } from '../../ui/MusicButton.jsx'

import { distanceParts, formatDistance, L, useUnits } from '../../lib/units.js'
import './now.css'

const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

/** A big distance split into the number and its unit words, for "<big>444</big> million miles". */
function Big({ km }) {
  const [v, u] = distanceParts(km)
  return <>{v}<span className="unit"> {u}</span></>
}

function useClock(ms) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

function Card({ children, why, label, accent, i = 0, globe }) {
  const [open, setOpen] = useState(false)
  return (
    <section className="now-card glass" style={{ '--accent': `var(--accent-${accent})`, '--i': i }}>
      <div className="t-eyebrow">{label}</div>
      {children}
      {globe && <button className="now-globe" onClick={() => navigate(`/globe/${globe}`)}>See it on the Globe <IconChevron /></button>}
      {why && (
        <>
          <button className="now-why-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            <span>Why this number</span><IconChevron className="chev" />
          </button>
          <div className={`now-why ${open ? 'open' : ''}`}>
            <p>{why}</p>
          </div>
        </>
      )}
    </section>
  )
}

export default function NowScreen() {
  useUnits()
  const fast = useClock(1000) // Mars clock ticks
  const slow = useClock(60000) // distances refresh each minute
  const [loc, setLoc] = useState(DEFAULT_LOCATION)
  useEffect(() => {
    let alive = true
    getObserverLocation().then((l) => alive && setLoc(l))
    return () => { alive = false }
  }, [])

  const jezero = marsLocalTime('jezero', fast)
  const gale = marsLocalTime('gale', fast)
  const moon = useMemo(() => moonPhase(slow), [slow])
  const jup = useMemo(() => ({ d: distanceFromEarth('jupiter', slow), t: lightTime('jupiter', slow) }), [slow])
  const v1 = useMemo(() => voyagerDistance(1, slow), [slow])
  const v2 = useMemo(() => voyagerDistance(2, slow), [slow])
  const sky = useMemo(() => whatsUpTonight(loc.lat, loc.lon, slow), [loc, slow])

  const fullIn = moon.daysToFullMoon
  const fullText =
    moon.name === 'Full Moon' ? 'Full tonight' : fullIn < 1 ? 'Full later today' : `Full in ${Math.round(fullIn)} ${Math.round(fullIn) === 1 ? 'day' : 'days'}`

  return (
    <main className="now">
      <div className="now-stars" aria-hidden="true" />
      <div className="now-scroll">
        <header className="now-head">
          <div className="now-bar">
            <span />
            <div className="now-btns"><MusicButton /><NightButton /></div>
          </div>
          <h1 className="t-display">In space, this moment</h1>
          <p className="now-lede">Everything here is computed on your device, right now.</p>
        </header>

        <Card
          label="Mars" accent="mars" i={1} globe="mars"
          why="A Martian day, called a sol, lasts 24 hours 39 minutes 35 seconds — about 40 minutes longer than ours — so Mars clocks slowly slide away from Earth clocks. Rover teams keep their own time for each landing site."
        >
          <div className="now-big t-mono">
            {jezero.hours12}:{String(jezero.minutes).padStart(2, '0')}
            <span className="now-sec unit">:{String(jezero.seconds).padStart(2, '0')} {jezero.hours < 12 ? 'AM' : 'PM'}</span>
          </div>
          <p className="now-line">
            in Jezero Crater · <b>Sol {nf0.format(jezero.sol)}</b> for Perseverance
          </p>
          <p className="now-sub">
            {gale.text12} in Gale Crater · Sol {nf0.format(gale.sol)} for Curiosity
          </p>
        </Card>

        <Card
          label="The Moon" accent="moon" i={2} globe="moon"
          why="The Sun always lights half the Moon. What changes is how much of that lit half faces us as the Moon circles Earth, once every 29.5 days from one new moon to the next."
        >
          <div className="now-row">
            <MoonDisc percent={moon.percentIlluminated} waxing={moon.waxing} />
            <div>
              <div className="now-big t-mono">{Math.round(moon.percentIlluminated)}<span className="unit">% lit</span></div>
              <p className="now-line">{moon.name}</p>
              <p className="now-sub">{fullText}</p>
            </div>
          </div>
        </Card>

        <Card
          label="Jupiter" accent="jupiter" i={3} globe="jupiter"
          why={`Light travels about ${formatDistance(299792, { sig: 3 })} every second, so you always see Jupiter as it was a little while ago. Its distance from us swings between roughly ${formatDistance(590e6, { sig: 2 })} and ${formatDistance(970e6, { sig: 2 })} as the two planets circle the Sun at different speeds.`}
        >
          <div className="now-big t-mono"><Big km={jup.d.km} /></div>
          <p className="now-line">away · its light left {formatDuration(jup.t.seconds)} ago</p>
        </Card>

        <Card
          label="Voyager 1" accent="saturn" i={4}
          why="Voyager 1 launched in 1977 and entered interstellar space in August 2012. On 18 November 2026 NASA reported it reached one light-day from Earth. Shown as an estimate (≈) projected from NASA and JPL's published distances."
        >
          <div className="now-big t-mono">≈ <Big km={v1.km} /></div>
          <p className="now-line">from Earth · a radio signal takes ≈ {Math.round(v1.lightTime.hours)} hours</p>
          <p className="now-sub">Voyager 2 is ≈ {formatDistance(v2.km)} away · ≈ {Math.round(v2.lightTime.hours)} hours</p>
        </Card>

        <Card
          label={`Tonight from ${loc.isDefault ? loc.name : 'your sky'}`} accent="venus" i={5}
          why="The planets orbit the Sun in almost the same flat plane, so from Earth they all trace one arc across the sky — the same path the Sun and the Moon follow. That is why you find them lined up along it."
        >
          {sky.planets.length ? (
            <div className="now-row now-row-top">
              <SkyHint planets={sky.planets} />
              <ul className="now-planets">
                {sky.planets.slice(0, 4).map((p) => (
                  <li key={p.name}>{L(p.text)}</li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="now-line">No bright planets are well placed tonight.</p>
          )}
          {loc.isDefault && <p className="now-sub">Showing Long Island, NY. Allow location for your own sky.</p>}
        </Card>

        <footer className="now-foot">Calculated on your device with astronomy-engine. Voyager figures are estimates.</footer>
      </div>
    </main>
  )
}
