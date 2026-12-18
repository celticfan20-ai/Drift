import { buildLabel, checkForUpdate, reloadNow, useUpdate } from '../lib/version.js'
import { useEffect, useState } from 'react'
import { navigate } from '../lib/router.js'
import { sunAtSite, marsLocalTime, distanceFromEarth, now } from '../lib/astro/index.js'
import { NightButton } from '../ui/Chrome.jsx'
import { MusicButton } from '../ui/MusicButton.jsx'
import { IconArrow, IconChevron } from '../ui/Icons.jsx'
import { setPowerMode, usePowerMode } from '../lib/perf/power.js'
import { setNightPref, setNightStrength, useNight } from '../ui/theme.jsx'
import PlaceArt from './PlaceArt.jsx'
import './home.css'

// Home: windows into other worlds. Every live line is computed now from real
// ephemerides (src/lib/astro). Mars clocks show local MEAN solar time (mission
// convention, same as Right Now); Day/Night comes from the real Sun position.
function useTick(ms) {
  const [t, setT] = useState(() => now())
  useEffect(() => {
    const id = setInterval(() => setT(now()), ms)
    return () => clearInterval(id)
  }, [ms])
  return t
}

const million = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const userClock = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

function Art({ place, sun }) {
  return place.image
    ? <img className="art" src={place.image} alt="" loading="lazy" />
    : <PlaceArt site={place.site} sun={sun} />
}

function PlaceCard({ place, sun, i, hero, line, onOpen, onStill }) {
  return (
    <div className="pc-wrap" style={{ '--i': i }}>
    <button className={`pc ${hero ? 'hero' : ''}`} style={{ '--accent': `var(--accent-${place.world})`, '--i': i }} onClick={onOpen}>
      <Art place={place} sun={sun} />
      <div className="pc-shade" />
      <div className="pc-text">
        <div className="t-eyebrow">{hero ? 'Best view right now' : place.world === 'mars' ? 'Mars' : 'Jupiter'}</div>
        <div className="pc-name t-display">{place.title}</div>
        <div className="pc-line t-mono">{line}</div>
      </div>
      <div className="pc-state glass t-mono"><span className="dot" />{sun.state}</div>
    </button>
    {place.still && <button className="pc-still glass t-mono" onClick={onStill}>Still view</button>}
    </div>
  )
}

const GLOBE = [['Mars', 'mars'], ['Moon', 'moon'], ['Venus', 'venus'], ['Mercury', 'mercury'], ['Io', 'io'], ['Europa', 'europa'], ['Titan', 'titan'], ['Jupiter', 'jupiter'], ['Saturn', 'saturn']]

function BuildRow() {
  const u = useUpdate()
  const msg = u.checking ? 'Checking…' : u.lastResult === 'latest' ? 'You are on the latest' : u.lastResult === 'offline' ? 'Could not check, are you offline?' : u.lastResult === 'dev' ? 'Local build' : ''
  const check = async () => { const n = await checkForUpdate(); if (n) reloadNow(true) }
  return (
    <div className="row build-row">
      <span><b>{buildLabel()}</b><small>{msg || 'Tap to check for a newer version'}</small></span>
      <button className="seg-btn" onClick={check}>Check for updates</button>
    </div>
  )
}

export default function Home() {
  const t = useTick(15000)
  const night = useNight()
  const power = usePowerMode()
  const earthKm = distanceFromEarth('mars', t).km
  const jupKm = distanceFromEarth('jupiter', t).km
  const sunOf = (s) => sunAtSite(s, t)

  const places = [
    { id: 'jupiter', world: 'jupiter', site: 'jupiter', title: 'Among Jupiter’s clouds', image: '/home/jupiter.webp', path: '/drift', still: '/view/jupiter' },
    { id: 'jezero', world: 'mars', site: 'jezero', title: 'Jezero Crater', path: '/view/jezero' },
    { id: 'gale', world: 'mars', site: 'gale', title: 'Gale Crater', path: '/view/gale' },
  ].map((p) => ({ ...p, sun: sunOf(p.site) }))

  // best view now: the Sun low over the horizon beats full day beats night
  const rank = (p) => (p.sun.state === 'Golden hour' ? 0 : p.sun.state === 'Twilight' ? 1 : p.sun.state === 'Day' ? 2 : 3)
  const best = [...places].sort((a, b) => rank(a) - rank(b) || (a.id === 'jupiter' ? -1 : 1))[0]
  const rest = places.filter((p) => p !== best)

  const lineFor = (p) => {
    if (p.world === 'jupiter') {
      const a = Math.round(p.sun.alt)
      return `Sun ${a >= 0 ? `${a}° above the clouds` : `${-a}° below the clouds`} · ${million.format(Math.round(jupKm / 1e6))} million km away`
    }
    const m = marsLocalTime(p.site, t).text12
    const a = Math.round(p.sun.alt)
    return `${m} · Sun ${a >= 0 ? `${a}° up` : `${-a}° below`}`
  }
  const heroLine = best.world === 'jupiter'
    ? lineFor(best)
    : `Sun ${Math.round(best.sun.alt)}° ${best.sun.alt >= 0 ? 'above the horizon' : 'below the horizon'} · ${million.format(Math.round(earthKm / 1e6))} million km away`

  return (
    <div className="home">
      <div className="home-stars" aria-hidden="true" />
      <div className="home-col">
        <header className="h-head" style={{ '--i': 0 }}>
          <div>
            <h1 className="h-brand t-display">Drift</h1>
            <p className="h-sub">Windows into other worlds, in real time.</p>
            <div className="h-clock t-mono">{userClock(t)} <span className="unit">your time</span></div>
          </div>
          <div className="h-btns"><MusicButton /><NightButton /></div>
        </header>

        <PlaceCard hero place={best} sun={best.sun} i={1} line={heroLine} onOpen={() => navigate(best.path)} onStill={() => navigate(best.still)} />

        <section className="h-grid">
          {rest.map((p, k) => (
            <PlaceCard key={p.id} place={p} sun={p.sun} i={2 + k} line={lineFor(p)} onOpen={() => navigate(p.path)} onStill={() => navigate(p.still)} />
          ))}
        </section>

        <button className="h-now glass" style={{ '--i': 4, '--accent': 'var(--accent-mars)' }} onClick={() => navigate('/now')}>
          <div>
            <div className="t-eyebrow">Right now</div>
            <div className="h-now-line t-mono">{marsLocalTime('jezero', t).text12} <span className="unit">on Mars</span></div>
            <div className="h-now-sub">Mars is {million.format(Math.round(earthKm / 1e6))} million km away</div>
          </div>
          <IconArrow />
        </button>

        <section className="h-soon" style={{ '--i': 5 }}>
          <h2 className="h-h2 t-display">Globe</h2>
          <p className="h-globe-sub">Orbit a world in real light and zoom in until the data runs out.</p>
          <ul>
            {GLOBE.map(([n, k]) => (
              <li key={k}>
                <button onClick={() => navigate(`/globe/${k}`)} aria-label={`Open ${n} globe`}>
                  <span className={`disc ${k}`} style={{ '--accent': `var(--accent-${k}, var(--accent-jupiter))` }} />
                  <span>{n}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <button className="h-station" style={{ '--i': 6 }} onClick={() => navigate('/station/jupiter')} aria-label="Open Station, a fixed point inside Jupiter's clouds">
          <img src="/home/station.webp" alt="" loading="lazy" />
          <span className="h-station-copy">
            <span className="t-eyebrow">Station</span>
            <b>Stand inside Jupiter's clouds</b>
            <small>One fixed spot above the cloud tops, in the real light of the real Sun and moons</small>
          </span>
        </button>

        <section className="h-more" style={{ '--i': 7 }}>
          <h2 className="h-h2 t-display">More</h2>
          <button className="row" onClick={() => navigate('/drift')}><span><b>Drift</b><small>Real-time Jupiter clouds, wind down</small></span><IconChevron /></button>
          <button className="row" onClick={() => navigate('/drift-lab')}><span><b>Lab</b><small>Jupiter clouds experiment</small></span><IconChevron /></button>
          <div className="row night-row">
            <span><b>Night mode</b><small>Red light for dark rooms · auto after 9 pm</small></span>
            <div className="seg" role="group" aria-label="Night mode">
              {['auto', 'on', 'off'].map((p) => (
                <button key={p} className={night.pref === p ? 'on' : ''} onClick={() => setNightPref(p)}>{p}</button>
              ))}
            </div>
          </div>
          <div className="row night-row">
            <span><b>Frame rate</b><small>{power === 'saver' ? 'Battery saver: 20 fps, lighter clouds' : power === 'low' ? 'Low: 24 fps, a little less sharp, much cooler' : power === '60' ? 'Smooth 60: best when plugged in' : '30 fps: looks the same, runs cooler'}</small></span>
            <div className="seg" role="group" aria-label="Frame rate">
              {[['saver', 'Saver'], ['low', 'Low'], ['30', '30'], ['60', '60']].map(([k, l]) => (
                <button key={k} className={power === k ? 'on' : ''} onClick={() => setPowerMode(k)}>{l}</button>
              ))}
            </div>
          </div>
          <button className="row" onClick={() => navigate('/perf')}><span><b>Performance test</b><small>Measure heat and battery use, copy a report</small></span><IconChevron /></button>
          <label className="row warm">
            <span><b>Warmth</b></span>
            <input type="range" min="0" max="1" step="0.05" value={night.strength} onChange={(e) => setNightStrength(Number(e.target.value))} aria-label="Night warmth" />
          </label>
          <BuildRow />
        </section>

        <p className="h-foot">Times are computed live from NASA/JPL-style ephemerides. Photos: NASA/JPL.</p>
      </div>
    </div>
  )
}
