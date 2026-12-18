// "More educated guesses" for a world page: things nobody measures at that spot today, worked out with simple,
// documented models. Every reading here is tagged ESTIMATED and carries a one-line `how` (how we guess).
// Pure: the date is passed in. Values stay SI-ish (°C or K, m/s, bar); src/lib/units.js converts them for display.
import * as Astronomy from 'astronomy-engine'
import { solarAt, sunEventsAt, galileanFrame, SOLAR_DAY_H } from './solar.js'
import { venusAt } from './venus.js'
import { airlessSurfaceK } from './moons.js'
import { saturnLs } from './giants.js'
import { marsLs } from '../astro/mars.js'
import { tempReading, fmtNum, C, mod, clamp } from './util.js'

const E = 'ESTIMATED'
const D2R = Math.PI / 180, R2D = 180 / Math.PI
const HELIO = { moon: 'Earth', mercury: 'Mercury', venus: 'Venus', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn', uranus: 'Uranus', neptune: 'Neptune', io: 'Jupiter', europa: 'Jupiter', titan: 'Saturn' }
const GIANTS = { jupiter: true, saturn: true, uranus: true, neptune: true }

/** "45 min", "3 h 12 min", "12 Earth days". */
export function durText(h) {
  if (!Number.isFinite(h)) return '–'
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`
  if (h < 48) {
    let hh = Math.floor(h), mm = Math.round((h - hh) * 60)
    if (mm === 60) { hh++; mm = 0 }
    return `${hh} h${mm ? ` ${mm} min` : ''}`
  }
  const d = h / 24
  return `${d < 10 ? d.toFixed(1) : Math.round(d)} Earth days`
}
const yourClock = (d) => `On your clock: ${d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.`
const angle = (a, b) => Math.acos(clamp((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b)), -1, 1)) * R2D
const helio = (name, date) => { const v = Astronomy.HelioVector(Astronomy.Body[name], date); return [v.x, v.y, v.z] }

// ---------- every world: the Sun's day here ----------
function sunRows(world, site, date) {
  const ev = sunEventsAt(world, site.lat, site.lon, date)
  const nowMs = date.getTime()
  const giant = GIANTS[world]
  const horizon = giant ? 'There is no ground: this is when the Sun clears the cloud-top horizon.' : world === 'venus' ? 'You would not see it: the clouds turn sunrise into a slow brightening of an orange sky.' : world === 'titan' ? 'Through Titan’s haze, sunrise is a slow brightening of an orange sky.' : 'With no air to scatter light, the sky stays black even in full sunlight.'
  const how = `Steps the real Sun position through one full day here (${durText(ev.dayH)}) and finds when its centre crosses a flat horizon. Ignores hills, haze and the bending of light.${world === 'titan' ? ' Titan’s Sun position is itself approximate.' : ''}`
  const polarWord = ev.polar === 'day' ? 'Not today: the Sun stays up' : 'Not today: the Sun stays down'
  const rows = []
  rows.push({ id: 'g-rise', label: 'Next sunrise here', value: ev.rise ? ev.rise.getTime() : null, display: ev.rise ? `in ${durText((ev.rise - nowMs) / 3.6e6)}` : polarWord, unit: '', tag: E, note: ev.rise ? yourClock(ev.rise) : 'Polar day or night at this latitude for now.', plain: horizon, how })
  rows.push({ id: 'g-set', label: 'Next sunset here', value: ev.set ? ev.set.getTime() : null, display: ev.set ? `in ${durText((ev.set - nowMs) / 3.6e6)}` : polarWord, unit: '', tag: E, note: ev.set ? yourClock(ev.set) : 'Polar day or night at this latitude for now.', plain: ev.up ? 'The Sun is up right now.' : 'It is night here right now.', how })
  rows.push({ id: 'g-daylen', label: 'Daylight in one day here', value: Math.round(ev.daylightH * 10) / 10, display: durText(ev.daylightH), unit: '', tag: E, note: `Out of a full sunrise-to-sunrise day of ${durText(ev.dayH)}.`, plain: ev.dayH > 300 ? 'A single day here lasts longer than many Earth weeks.' : ev.dayH > 30 ? `One day here lasts about ${Math.round(ev.dayH / 24)} Earth days.` : ev.dayH < 20 ? 'The Sun races across the sky: a whole day is shorter than an Earth day.' : 'Close to an Earth day.', how })
  return rows
}

// ---------- every world: what you would see overhead ----------
const MOONS_SEEN = {
  moon: null, // Earth, computed below
  mercury: ['None', 'Mercury has no moons. Venus and Earth shine as bright stars.'],
  venus: ['None', 'Venus has no moons, and from the ground the clouds hide every star.'],
  mars: ['Phobos and Deimos', 'Phobos rises in the west and crosses the sky twice a day, about a third as wide as our Moon; Deimos looks like a bright star.'],
  jupiter: ['Io, Europa, Ganymede, Callisto', 'Io looks a little wider than our Moon does from Earth; Europa and Ganymede about half as wide; Callisto smaller still.'],
  saturn: ['Titan and the rings', 'The rings arc low across the sky toward the equator. Titan is about half as wide as our Moon looks from Earth.'],
  titan: ['Saturn, never seen here', 'Saturn would look about 11 times wider than our Moon, but this side of Titan always faces away from it, and the haze would hide it anyway.'],
  io: null, europa: null, // Jupiter, computed below
  uranus: ['Miranda, Ariel, Umbriel, Titania, Oberon', 'Miranda looks about half as wide as our Moon; the others look like bright stars or tiny discs.'],
  neptune: ['Triton', 'Triton looks almost as wide as our Moon, and it orbits backwards, against Neptune’s spin.'],
}

function overheadRows(world, site, date) {
  const rows = []
  const P = helio(HELIO[world], date), au = Math.hypot(...P)
  const same = Math.abs(au - 1) < 0.05
  const wide = same ? 'Same size' : au < 1 ? `${(1 / au).toFixed(1)}× wider` : `1/${au < 10 ? au.toFixed(1) : Math.round(au)} as wide`
  const bright = same ? 'just as bright' : au < 1 ? `${(1 / au ** 2).toFixed(1)} times as bright` : `1/${Math.round(au ** 2)} as bright`
  const hidden = world === 'venus' ? ' From the ground it is hidden behind cloud.' : world === 'titan' ? ' Haze dims it to a pale smudge.' : ''
  rows.push({ id: 'g-sun', label: 'The Sun overhead', value: Math.round((1 / au) * 100) / 100, display: wide, unit: '', tag: E, note: `as it looks from Earth, and ${bright}.${hidden}`, plain: au > 5 ? 'Still far too bright to look at, but only a tiny disc.' : 'A disc you would know, with no air to soften it unless the world has one.', how: 'The Sun’s width falls off with distance; distance from real planetary positions right now.' })

  if (world === 'moon') {
    const el = Math.asin(clamp(Math.cos(site.lat * D2R) * Math.cos(site.lon * D2R), -1, 1)) * R2D
    rows.push({ id: 'g-earth', label: 'Earth in the sky', value: Math.round(el), display: `${Math.round(el)}° up`, unit: '', tag: E, note: 'Earth hangs in the same spot all month, about 4 times wider than our Moon looks from Earth, going through phases.', plain: 'The Moon keeps one face to Earth, so from here Earth never rises or sets.', how: 'Angle from the point that faces Earth (0°N 0°E); ignores the Moon’s small wobble (libration), up to about 7°.' })
    return rows
  }
  if (world === 'io' || world === 'europa') {
    const f = galileanFrame(world, date)
    const el = Math.asin(clamp(Math.cos(site.lat * D2R) * Math.cos(site.lon * D2R), -1, 1)) * R2D
    const size = 2 * Math.asin(71492 / f.distKm) * R2D
    rows.push({ id: 'g-jupiter', label: 'Jupiter in the sky', value: Math.round(el), display: el > 0 ? `${Math.round(el)}° up` : 'Below the horizon', unit: '', tag: E, note: `Jupiter is about ${Math.round(size)}° wide from here, ${Math.round(size / 0.52)} times wider than our Moon looks from Earth. It never moves in this sky.`, plain: el > 0 ? 'A giant striped disc that waxes and wanes with the Sun.' : 'This spot is on the side that always faces away from Jupiter.', how: `${world === 'io' ? 'Io' : 'Europa'} keeps one face to Jupiter, so Jupiter’s height here is set by the angle from the point that faces it (0°N 0°E). Size from the moon’s real distance.` })
  } else {
    const [seen, note] = MOONS_SEEN[world]
    rows.push({ id: 'g-moons', label: 'Moons in the sky', value: seen, display: seen, unit: '', tag: E, note, plain: 'What you would look for on a clear night, if there were one.', how: 'Apparent sizes from each moon’s known size and distance.' })
  }
  const E3 = helio('Earth', date)
  const el = angle([-P[0], -P[1], -P[2]], [E3[0] - P[0], E3[1] - P[1], E3[2] - P[2]])
  const glare = el < (au < 1 ? 15 : 8)
  const veil = world === 'venus' ? ' From the ground the clouds hide it.' : world === 'titan' ? ' Titan’s haze hides it.' : ''
  rows.push({ id: 'g-earthdot', label: 'Earth from here', value: Math.round(el), display: glare ? 'Lost in the glare' : `${Math.round(el)}° from the Sun`, unit: '', tag: E, note: (glare ? 'Earth is too close to the Sun in this sky to see right now.' : au < 1 ? 'A bright blue-white star in the night sky, brighter than any other.' : 'A faint dot that never strays far from the Sun, seen only around dusk or dawn.') + veil, plain: 'Everyone you know is on that dot.', how: 'Angle between the Sun and Earth seen from this world, from real planetary positions.' })
  return rows
}

// ---------- per world ----------
const airless = { moon: { night: 95, noon: 390 }, mercury: { night: 100, noon: 390 } }
function airlessSwing(world, site, date) {
  const o = airless[world]
  const au = world === 'moon' ? 1 : Math.hypot(...helio('Mercury', date))
  const noon = Math.max(o.night, (o.noon / Math.sqrt(au)) * Math.cos(site.lat * D2R) ** 0.25)
  return { id: 'g-swing', label: 'Day–night temperature swing', value: Math.round(C(noon) - C(o.night)), display: `${fmtNum(C(o.night))} to ${fmtNum(C(noon))}`, unit: '°C', tag: E, note: 'From the coldest hour before dawn to noon, at this latitude.', plain: world === 'moon' ? 'Hotter than boiling water by day, far colder than Antarctica by night.' : 'Hot enough to melt lead at noon, then one of the coldest places in the Solar System at night.', how: world === 'moon' ? 'Heat balance: noon temperature falls with the Sun’s height (cos¼ law), night floor from LRO Diviner. Good to about ±20 K.' : 'Heat balance at Mercury’s distance from the Sun today, night floor from MESSENGER. Good to about ±40 K.' }
}

/** Frost chance on Mars by latitude and season (a rule of thumb from lander photos). */
export function marsFrost(lat, ls) {
  const winter = lat >= 0 ? ls >= 240 || ls < 15 : ls >= 60 && ls < 195
  const a = Math.abs(lat)
  if (!winter) return a > 60 ? 'Possible' : 'Unlikely'
  return a > 40 ? 'Likely at dawn' : a > 15 ? 'Possible at dawn' : 'Unlikely'
}

// Giant planets below the 1-bar level: dry adiabat for hydrogen–helium air (T rises by g/cp per km, p ∝ T^3.5).
const GIANT = { jupiter: { t1: 165, lapse: 1.96 }, saturn: { t1: 134, lapse: 0.82 }, uranus: { t1: 76, lapse: 0.70 }, neptune: { t1: 72, lapse: 0.88 } }
export function giantDeep(world, altKm) {
  const g = GIANT[world]
  const z = Math.min(0, altKm)
  const t = g.t1 - g.lapse * z
  return { tempK: t, pressureBar: (t / g.t1) ** 3.5 }
}
function cloudAt(world, pBar) {
  if (world === 'saturn') return pBar < 0.5 ? 'Upper haze' : pBar < 2.5 ? 'Ammonia ice cloud' : pBar < 7 ? 'Ammonium hydrosulfide cloud' : 'Water cloud'
  return pBar < 1.2 ? 'Clear air just above the methane cloud' : pBar < 3 ? 'Methane ice cloud' : pBar < 40 ? 'Hydrogen sulfide cloud' : 'Deep, hot, clear hydrogen'
}
function giantRows(world, site) {
  const rows = []
  const down = (dz) => giantDeep(world, Math.min(site.altKm, 0) - dz)
  const a = down(site.altKm > 0 ? 50 - site.altKm : 50), b = down(site.altKm > 0 ? 100 - site.altKm : 100)
  const how = 'Dry adiabat for hydrogen–helium air below the 1-bar level: warmer by g/cp per km, pressure rising as temperature to the 3.5. Checked against the Galileo probe at Jupiter.'
  rows.push(tempReading({ id: 'g-deep-t', label: 'Temperature 50 km down', k: a.tempK, spreadK: 10, tag: E, note: `About ${Math.round(C(b.tempK))} °C at 100 km down.`, plain: 'The deeper you go, the hotter and denser it gets: there is no floor.', how }))
  rows.push({ id: 'g-deep-p', label: 'Pressure 50 km down', value: Math.round(a.pressureBar * 10) / 10, display: a.pressureBar.toFixed(1), unit: 'bar', tag: E, note: `About ${b.pressureBar.toFixed(0)} bar at 100 km down.`, plain: 'Pressure climbs fast: it would crush a submarine long before any surface.', how })
  if (world !== 'jupiter') {
    const p = Math.exp(-site.altKm / 60)
    const layer = cloudAt(world, p)
    rows.push({ id: 'g-cloud', label: 'Cloud layer at this depth', value: layer, display: layer, unit: '', tag: E, note: world === 'saturn' ? 'Saturn’s ammonia clouds sit near 1–2 bar, under a thick haze.' : 'The methane cloud deck sits near 1.2–1.5 bar; methane is what makes the planet blue.', plain: 'Each cloud layer forms where one gas gets cold enough to freeze.', how: 'Equilibrium cloud models: each gas condenses at the temperature and pressure where it freezes.' })
    const a2 = Math.abs(site.lat)
    const lit = world === 'saturn' ? (a2 > 25 && a2 < 45 ? 'Occasional' : 'Rare') : 'Rare'
    rows.push({ id: 'g-lightning', label: 'Lightning chance', value: lit, display: lit, unit: '', tag: E, note: world === 'saturn' ? 'Saturn’s big thunderstorms cluster near 35° north and south (“storm alley”).' : 'Only faint radio crackles that might be lightning have ever been detected.', plain: 'Lightning here would come from deep water clouds, far below.', how: world === 'saturn' ? 'Cassini radio and camera records of Saturn’s storms, by latitude.' : 'Voyager 2 radio data from its single flyby; never seen directly.' })
  }
  if (world === 'uranus' || world === 'neptune') rows.push({ id: 'g-press', label: 'Pressure here', value: 1, display: '1.00', unit: 'bar', tag: E, note: 'The 1-bar level is the giant planets’ “sea level”.', plain: 'The same pressure as at sea level on Earth, but in hydrogen and helium at about −200 °C.', how: 'By definition of this level; the height of that level is only known to a few km.' })
  return rows
}

function worldRows(world, site, date) {
  const rows = []
  switch (world) {
    case 'moon': case 'mercury': rows.push(airlessSwing(world, site, date)); break
    case 'venus': {
      const g = venusAt(0), up = venusAt(65)
      rows.push(tempReading({ id: 'g-vtemp', label: 'Surface temperature here', k: g.tempK, spreadK: 8, tag: E, note: 'Venera 13 itself read about 457 °C and 89 bar on this spot.', plain: 'Hot enough to melt lead, day and night.', how: 'Venus reference atmosphere at the mean surface level; this spot is close to it.' }))
      rows.push({ id: 'g-vpress', label: 'Surface pressure here', value: Math.round(g.pressureBar), display: String(Math.round(g.pressureBar)), unit: 'bar', tag: E, note: 'Like 900 m deep in Earth’s ocean.', plain: 'The air is so dense it behaves almost like a liquid.', how: 'Venus reference atmosphere (Seiff 1985) at the mean surface.' })
      rows.push({ id: 'g-vwind', label: 'Wind up in the cloud deck', value: Math.round(up.windMs), display: String(Math.round(up.windMs)), unit: 'm/s', tag: E, note: 'About 65 km above the ground, where the cloud tops race round the planet in about 4 Earth days.', plain: 'Down here the air barely moves; up there it is a planet-wide jet.', how: 'Cloud tracking by Venus Express and Akatsuki, smoothed into a typical profile.' })
      rows.push({ id: 'g-vwhy', label: 'Why Venus is the hottest planet', value: 'Runaway greenhouse', display: 'Runaway greenhouse', unit: '', tag: E, note: 'Thick carbon dioxide traps the heat, so it is hotter than Mercury though almost twice as far from the Sun.', plain: 'Without that blanket Venus would be about −40 °C, colder than Earth.', how: 'Textbook heat balance: sunlight absorbed versus heat radiated, with and without the atmosphere.' })
      break
    }
    case 'mars': {
      const ls = marsLs(date), f = marsFrost(site.lat, ls)
      rows.push({ id: 'g-frost', label: 'Frost at dawn', value: f, display: f, unit: '', tag: E, note: `Season now: Ls ${Math.round(ls)}°.`, plain: 'Thin frost of water or carbon dioxide ice can coat the ground before sunrise in winter, then vanish in the morning sun.', how: 'Rule of thumb by latitude and season: Viking 2 (48°N) photographed winter frost; near the equator only thin pre-dawn frost has been seen.' })
      break
    }
    case 'titan': {
      const ls = saturnLs(date)
      const eq = Math.min(Math.abs(mod(ls, 180)), 180 - Math.abs(mod(ls, 180))) < 30
      rows.push({ id: 'g-humid', label: 'Methane humidity', value: 45, display: '≈45', unit: '%', tag: E, note: 'Relative humidity of methane near the ground.', plain: 'Muggy, but with methane instead of water: the air holds about 5% methane.', how: 'Huygens measured about 45–50% at landing; this assumes it stays near that.' })
      rows.push({ id: 'g-rain', label: 'Methane rain chance', value: eq ? 'Low' : 'Very low', display: eq ? 'Low' : 'Very low', unit: '', tag: E, note: `Titan’s rain is rare and heavy: a place may go years dry, then get a downpour.${eq ? ' Near equinox, when big low-latitude storms have been seen.' : ''}`, plain: 'Rain falls slowly in big drops, like snowflakes falling on Earth.', how: 'Cassini saw large storms near the equator around equinox in 2010; the chance here is a rough guess from that.' })
      rows.push({ id: 'g-haze', label: 'Haze', value: 'Thick orange haze', display: 'Thick orange haze', unit: '', tag: E, note: 'You could see a few kilometres along the ground; the sky is dusky orange even at noon.', plain: 'The haze is made of soot-like organic specks built from methane by sunlight.', how: 'Huygens descent images and Cassini: the haze is hundreds of kilometres deep and changes little.' })
      break
    }
    case 'io': case 'europa': {
      const sun = solarAt(world, site.lat, site.lon, date)
      const io = world === 'io'
      const k = airlessSurfaceK(sun.el, 1, io ? { tNoon1au: 130, night: 90 } : { tNoon1au: 132, night: 86 })
      rows.push(tempReading({ id: 'g-temp', label: 'Surface temperature right now', k, spreadK: 10, tag: E, note: io ? 'Away from the lava itself, which is above 1,000 °C.' : 'Ice this cold is as hard as rock.', plain: sun.el > 0 ? 'In sunlight, but still hundreds of degrees below freezing.' : 'Night: the ice gives up its heat straight to space.', how: 'Heat balance from the Sun’s height here, scaled to Galileo’s measured day and night range. Ignores eclipses by Jupiter.' }))
      if (io) rows.push({ id: 'g-volcano', label: 'Volcanic activity nearby', value: 'Very active', display: 'Very active', unit: '', tag: E, note: 'Loki’s lava lake brightens every year or so as its crust sinks and overturns.', plain: 'You are standing at the edge of the most powerful volcano on the most volcanic world known.', how: 'Telescope and Juno infrared records show Loki brightening on a roughly 1 to 1.5 year cycle; today’s state is not known.' })
      else rows.push({ id: 'g-rad', label: 'Radiation at the surface', value: 5.4, display: '≈5.4', unit: 'Sv/day', tag: E, note: 'A deadly dose in about a day for an unprotected person. The top few centimetres of ice stop most of it.', plain: 'Jupiter’s magnetic field traps fast particles that rain onto Europa.', how: 'Galileo particle measurements (Paranicas and others); the leading and trailing sides differ a lot.' })
      break
    }
    default: if (GIANTS[world]) rows.push(...giantRows(world, site))
  }
  return rows
}

/** Every educated guess for a site, in display order. */
export function educatedGuesses(world, site, date = new Date()) {
  if (!SOLAR_DAY_H[world] || !site) return []
  return [...sunRows(world, site, date), ...worldRows(world, site, date), ...overheadRows(world, site, date)]
}
