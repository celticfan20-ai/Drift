// One soundscape per world, as plain numbers (docs/SOUND_SCIENCE.md says which are measured, which modelled, which taste).
//   c     speed of sound, m/s        rho   density of the air, kg/m3 (both at the place you stand)
//   beds  steady layers of filtered noise: [colour, filter, Hz, Q, level, share of it that follows the wind (0..1)]
//   gust  every (s), level, Hz, attack and release (s)
//   wander how far each bed's level and pitch stray, slowly and at random, so it never sits still or repeats
import { PLACE_SOUNDS } from './placeSounds.js'
import { smoothstep } from './synth.js'

const AIRLESS = { id: 'suit', c: 0, rho: 0, level: 0.7, wander: 0.10,
  beds: [['brown', 'lowpass', 260, 0.5, 0.10, 0], ['pink', 'bandpass', 620, 0.6, 0.020, 0]], hum: [[96, 0.010], [144.6, 0.006], [193, 0.003]],
  menu: 'Outside is silent. This is a quiet hum inside your suit',
  about: 'The real sound here is silence: with no air there is nothing to carry it. What you hear is a very quiet, invented hum of fans and pumps inside your suit. Turn it off to hear what is really there.' }

export const SOUND_WORLDS = {
  mars: { id: 'mars', c: 240, rho: 0.020, level: 0.55, wander: 0.30, windRef: 6, ceiling: 1500,
    beds: [['brown', 'lowpass', 210, 0.5, 0.40, 1], ['pink', 'bandpass', 420, 0.5, 0.24, 1]],
    gust: { every: 13, level: 0.26, hz: 300, q: 0.7, attack: 2.6, release: 4.5 }, grains: 0.5,
    menu: 'Thin, muffled wind and ticks of dust',
    about: 'Built on what Perseverance’s microphones recorded: a low, quiet wind that gets louder as it blows harder, with dust grains ticking past. The air is about sixty times thinner than ours, so everything is faint, and carbon dioxide swallows high pitches within a few metres. It is played much louder than you would hear it. The gusts follow the wind speed shown here, but their timing is invented.' },
  venus: { id: 'venus', c: 410, rho: 65, level: 0.9, wander: 0.22, ceiling: 900,
    beds: [['brown', 'lowpass', 130, 0.6, 0.36, 0], ['brown', 'bandpass', 270, 0.6, 0.55, 0], ['pink', 'bandpass', 480, 0.5, 0.10, 0]],
    gust: { every: 26, level: 0.24, hz: 170, q: 0.7, attack: 7, release: 9 },
    menu: 'A slow, heavy rumble in air 50 times as dense as ours',
    about: 'Venera 13 and 14 carried microphones here in 1982. They picked up mostly the landers themselves and a slow wind, about half a metre a second. The recordings were never good enough to say how it feels to stand here, so this deep, slow rumble is worked out from the wind and the air, more than 50 times as dense as ours, and its character is a guess.' },
  titan: { id: 'titan', c: 194, rho: 5.4, level: 0.8, wander: 0.24, ceiling: 1100,
    beds: [['brown', 'lowpass', 190, 0.5, 0.32, 0], ['pink', 'bandpass', 340, 0.5, 0.15, 0]],
    gust: { every: 24, level: 0.20, hz: 220, q: 0.6, attack: 5.5, release: 8 }, drips: true,
    menu: 'A soft, deep breeze, and now and then a drop of methane',
    about: 'Huygens carried a microphone down through this air in 2005 and measured the speed of sound: 194 metres a second at the ground, a little over half of ours. The wind at the surface is very light, so the sound is soft and low. The drips are a guess, based on the damp ground Huygens landed on. Rain is rare: Cassini saw one storm near the equator, a year after the 2009 equinox, so a short shower can only pass here in the two years after an equinox.' },
  jupiter: { id: 'jupiter', c: 930, rho: 0.17, level: 0.85, wander: 0.30, ceiling: 2600,
    beds: [['brown', 'lowpass', 170, 0.6, 0.34, 0], ['pink', 'bandpass', 430, 0.5, 0.32, 0], ['pink', 'bandpass', 1050, 0.5, 0.030, 0]],
    gust: { every: 10, level: 0.30, hz: 360, q: 0.7, attack: 2.8, release: 5 }, thunder: 1,
    menu: 'Strong wind, and thunder after each flash',
    about: 'Nobody has recorded sound here. The wind is modelled as air tumbling past you. Drifting with it you would hear much less, so its strength is a choice. Thunder follows each flash by the time it would really take: sound runs almost three times as fast in this cold hydrogen as in our air. How far away the flash is, is made up.' },
  saturn: { id: 'saturn', c: 870, rho: 0.19, level: 0.8, wander: 0.30, ceiling: 2200,
    beds: [['brown', 'lowpass', 200, 0.6, 0.30, 0], ['pink', 'bandpass', 360, 0.7, 0.32, 0], ['pink', 'bandpass', 820, 0.6, 0.026, 0]],
    gust: { every: 12, level: 0.28, hz: 290, q: 0.8, attack: 3.6, release: 6 }, thunder: 0.8,
    menu: 'Strong, smooth wind, and thunder after each flash',
    about: 'Nobody has recorded sound here. You are inside the jet stream of the hexagon, so the wind is modelled as strong and steady; how loud it would be as you drift with it is a guess. Thunder follows each flash by the time it would really take in Saturn’s hydrogen. How far away the flash is, is made up.' },
  uranus: { id: 'uranus', c: 600, rho: 0.42, level: 0.62, wander: 0.26, ceiling: 2400,
    beds: [['brown', 'lowpass', 240, 0.5, 0.05, 0], ['pink', 'bandpass', 640, 1.1, 0.38, 0], ['pink', 'bandpass', 1250, 1.2, 0.07, 0]],
    gust: { every: 19, level: 0.13, hz: 560, q: 1.3, attack: 4.5, release: 7 },
    menu: 'Cold, thin-sounding wind',
    about: 'Nobody has recorded sound here. The wind is gentle for a giant planet, so this is the quieter of the two blue worlds. The thin, cold tone is an artistic choice, not a measurement. There is no thunder, because no flash has ever been seen here.' },
  neptune: { id: 'neptune', c: 590, rho: 0.45, level: 0.95, wander: 0.36, ceiling: 2600,
    beds: [['brown', 'lowpass', 220, 0.5, 0.10, 0], ['pink', 'bandpass', 600, 1.2, 0.72, 0], ['pink', 'bandpass', 1300, 1.4, 0.11, 0]],
    gust: { every: 7.5, level: 0.34, hz: 520, q: 1.5, attack: 2.4, release: 4.5 },
    menu: 'The strongest wind of all, cold and thin-sounding',
    about: 'Nobody has recorded sound here. The fastest winds known blow on Neptune, so this is the strongest wind in the app, with the most gusts. The thin, cold tone is an artistic choice, not a measurement. There is no thunder, because no flash has ever been seen here.' },
  moon: AIRLESS, mercury: AIRLESS, io: { ...AIRLESS, about: AIRLESS.about.replace('with no air there is nothing', 'Io’s wisp of sulfur dioxide is far too thin') }, europa: AIRLESS, ...PLACE_SOUNDS,
}
export const isAirless = (world) => SOUND_WORLDS[world]?.id === 'suit'

/** Seconds between seeing a flash and hearing it, at a world's own speed of sound. */
export const thunderDelay = (world, km) => (km * 1000) / SOUND_WORLDS[world].c

/** How the wind you can read on screen changes the sound: loudness, pitch, gusts and dust. Loudness grows with speed, as Perseverance measured. */
export function windSound(spec, windMs) {
  if (!spec.windRef || !Number.isFinite(windMs)) return { gain: 1, pitch: 1, gust: 1, every: spec.gust?.every ?? 0, grains: spec.grains ?? 0 }
  const x = Math.max(0, Math.min(3, windMs / spec.windRef))
  return { gain: Math.min(1.7, 0.18 + 0.82 * x ** 1.2), pitch: 0.75 + 0.25 * Math.min(2, x), gust: Math.min(1.6, 0.25 + 0.75 * x), every: spec.gust.every / (0.45 + 0.55 * x), grains: (spec.grains ?? 0) * smoothstep(0.25, 1.4, x) * 2 }
}

const EQUINOX = [2009.61, 2025.35, 2039.06] // northern spring and autumn on Saturn and Titan
/** Can it rain near Titan's equator? Only in the couple of years after an equinox, going by the one storm Cassini saw. */
export function titanRainSeason(date) {
  const y = date.getUTCFullYear() + date.getUTCMonth() / 12
  return EQUINOX.some((e) => y >= e && y < e + 2)
}
