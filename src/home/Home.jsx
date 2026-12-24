import { useEffect, useMemo, useState } from 'react'
import { navigate } from '../lib/router.js'
import { sunAtSite, marsLocalTime, now } from '../lib/astro/index.js'
import { NightButton } from '../ui/Chrome.jsx'
import { MusicButton } from '../ui/MusicButton.jsx'
import { IconArrow } from '../ui/Icons.jsx'
import { TagChip, useConditions, useRoverLatest } from '../ui/ConditionsCard.jsx'
import { MARS_SITES } from '../lib/astro/mars.js'
import { mergeRoverReadings, isStale } from '../lib/conditions/marsData.js'
import Screen from '../ui/layout/Screen.jsx'
import Happening from './Happening.jsx'
import Tonight from './Tonight.jsx'
import WatchCards from '../modes/watch/WatchCards.jsx'
import PlaceArt from './PlaceArt.jsx'
import { readingText, useUnits } from '../lib/units.js'
import './home.css'

// Home: a title, one hero card into the Station, two Mars places, one line of weather.
// Every live line is computed now from real ephemerides (src/lib/astro).
function useTick(ms) {
  const [t, setT] = useState(() => now())
  useEffect(() => { const id = setInterval(() => setT(now()), ms); return () => clearInterval(id) }, [ms])
  return t
}

const PLACES = [
  { id: 'jezero', site: 'jezero', title: 'Mars Jezero', path: '/view/jezero' },
  { id: 'gale', site: 'gale', title: 'Mars Gale', path: '/view/gale' },
]

function PlaceCard({ place, t }) {
  const sun = sunAtSite(place.site, t)
  const a = Math.round(sun.alt)
  return (
    <button className="hp" onClick={() => navigate(place.path)} aria-label={`Open ${place.title}`}>
      <PlaceArt site={place.site} sun={sun} />
      <span className="hp-shade" />
      <span className="hp-text">
        <span className="hp-name t-display">{place.title}</span>
        <span className="hp-line t-mono">{marsLocalTime(place.site, t).text12} · Sun {a >= 0 ? `${a}° up` : `${-a}° below`}</span>
      </span>
    </button>
  )
}

/** One line of weather: Jezero, with the tag of what we actually have (LATEST when the rover data is fresh). */
function WeatherLine() {
  const rv = useRoverLatest('perseverance')
  useUnits()
  const nowMs = Date.now()
  const merge = useMemo(() => (rv && !isStale(rv, nowMs) ? (base) => mergeRoverReadings(base, rv, nowMs) : null), [rv]) // eslint-disable-line react-hooks/exhaustive-deps
  const j = MARS_SITES.jezero
  const site = useMemo(() => ({ key: 'jezero', lat: j.lat, lon: j.lonEast, label: 'Jezero Crater' }), [j])
  const rows = useConditions('mars', site, undefined, merge)
  const pick = ['temp', 'pressure', 'wind'].map((id) => rows.find((r) => r.id === id)).filter(Boolean)
  const tag = pick.some((r) => r.tag === 'LATEST') ? 'LATEST' : 'TYPICAL'
  return (
    <button className="hw" onClick={() => navigate('/weather')} aria-label="Open the weather screen">
      <span className="hw-k t-eyebrow">Weather</span>
      <span className="hw-vals t-mono">{pick.map((r) => readingText(r)).join(' · ')}</span>
      <TagChip tag={tag} />
      <IconArrow />
    </button>
  )
}

export default function Home() {
  const t = useTick(15000)
  return (
    <Screen className="home" title="Drift" lede="Windows into other worlds, in real time." right={<><MusicButton /><NightButton /></>}>
      <article className="hh" style={{ '--accent': 'var(--accent-jupiter)' }}>
        <img className="hh-img" src="/home/station.webp" alt="" />
        <div className="hh-shade" />
        <div className="hh-text">
          <div className="t-eyebrow">Station</div>
          <h2 className="hh-title t-display">Among Jupiter’s clouds</h2>
          <p className="hh-sub">One fixed spot above the cloud tops, in the real light of the real Sun and moons.</p>
          <button className="hh-enter" onClick={() => navigate('/station/jupiter')}>Enter <IconArrow /></button>
        </div>
      </article>

      <section className="hp-grid" aria-label="Places on Mars">
        {PLACES.map((p) => <PlaceCard key={p.id} place={p} t={t} />)}
      </section>

      <button className="nj" onClick={() => navigate('/journey')}>
        <img src="/watch/cards/orion.webp" alt="" decoding="async" /><span className="wc-shade" />
        <span className="nj-text"><span className="nj-name t-display">Night journey</span><span className="nj-line">About 20 calm minutes, from home to another galaxy.</span></span><span className="hn-go">Begin</span>
      </button>
      <Tonight />
      <Happening />

      <section aria-label="Watch">
        <div className="wc-head"><h2 className="t-display">Watch</h2><button className="wc-all" onClick={() => navigate('/watch')}>See all <IconArrow /></button></div>
        <WatchCards />
      </section>

      <button className="nj sm" onClick={() => navigate('/map')}>
        <img src="/home/map.webp" alt="" loading="lazy" decoding="async" /><span className="wc-shade" />
        <span className="nj-text"><span className="nj-name t-display">Star map</span><span className="nj-line">Every place you have been, and where it is.</span></span><IconArrow />
      </button>

      <WeatherLine />
      <p className="h-foot">Times are computed live from NASA/JPL-style ephemerides. Photos: NASA/JPL.</p>
    </Screen>
  )
}
