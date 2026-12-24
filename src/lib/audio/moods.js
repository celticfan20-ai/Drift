// The music of each world, and what the time of day does to it. Data only; the engine (music.js) plays it.
//
// Each world: its own key (root + mode), pad range (MIDI notes), pad colour (`harm` = strength of each overtone, `cutoff` =
// low-pass centre in Hz, `breathe` = slow swell: seconds per breath and depth), `air` = a soft bed of filtered noise,
// and `layers` = the instruments that play single notes: range, seconds between phrases, notes in a phrase, seconds between notes.
// `moves[d]` lists the chord degrees (0-6) that may follow degree d, most likely first. Nothing has a beat: every gap is random.
import { PLACE_MOODS } from './placeMoods.js'
const warmMoves = { 0: [3, 4, 1, 5], 1: [0, 4, 3], 3: [0, 4, 1], 4: [0, 3, 5, 1], 5: [3, 0, 4], 2: [0, 3], 6: [0, 4] }
const darkMoves = { 0: [5, 3, 6, 4], 1: [0, 5], 3: [0, 5, 6], 4: [0, 5, 3], 5: [0, 6, 3], 6: [0, 5], 2: [0, 3] }
const stillMoves = { 0: [4, 3], 1: [0, 4], 2: [0, 4], 3: [0, 4], 4: [0, 3], 5: [0, 4], 6: [0, 4] }

const WORLDS = {
  earth: { // warm, familiar, hopeful: soft keys over a full chord
    name: 'Earth', root: 50, mode: 'ionian', moves: warmMoves, shapes: ['add9', 'seventh', 'triad'],
    padLo: 50, padHi: 76, voices: 4, harm: [1, 0.36, 0.14, 0.05], padLevel: 0.2, cutoff: 1300, cutoffDepth: 0.3, breathe: [17, 0.18],
    chordEvery: [30, 48], drone: 0.093, air: null, wet: 0.5, delaySend: 0.16, width: 0.35, gain: .36,
    layers: [{ inst: 'keys', lo: 62, hi: 81, gap: [6, 13], phrase: [3, 5], step: [0.7, 1.5], level: 0.1 }],
  },
  moon: { // still and empty: almost no pad, one lonely bell at a time
    name: 'Moon', root: 52, mode: 'lydian', moves: stillMoves, shapes: ['sus2', 'open'],
    padLo: 52, padHi: 78, voices: 2, harm: [1], padLevel: 0.055, cutoff: 1500, cutoffDepth: 0.2, breathe: [37, 0.3],
    chordEvery: [60, 90], drone: 0.022, air: null, wet: 0.95, delaySend: 0.34, width: 0.2, gain: .55,
    layers: [{ inst: 'bell', lo: 71, hi: 86, gap: [9, 18], phrase: [1, 2], step: [2.6, 4.5], level: 0.1 }],
  },
  mercury: { // stark and high: bare fifths with a bowed, metallic edge
    name: 'Mercury', root: 59, mode: 'dorian', moves: stillMoves, shapes: ['fifth', 'sus2'],
    padLo: 59, padHi: 86, voices: 3, harm: [1, 0.1, 0.42, 0.05, 0.22], padLevel: 0.11, cutoff: 3000, cutoffDepth: 0.2, breathe: [23, 0.25],
    chordEvery: [45, 70], drone: 0, air: null, wet: 0.4, delaySend: 0.1, width: 0.25, gain: .5,
    layers: [{ inst: 'edge', lo: 74, hi: 90, gap: [9, 17], phrase: [1, 2], step: [3, 5], level: 0.05 }],
  },
  venus: { // heavy, thick, slow and low: a dense chord and far gongs
    name: 'Venus', root: 37, mode: 'mixolydian', moves: warmMoves, shapes: ['seventh', 'add9'],
    padLo: 41, padHi: 64, voices: 5, harm: [1, 0.55, 0.3, 0.16, 0.08], padLevel: 0.26, cutoff: 430, cutoffDepth: 0.25, breathe: [29, 0.25],
    chordEvery: [55, 85], drone: 0.186, air: { f: 170, q: 0.6, level: 0.1, every: 19, depth: 0.5 }, wet: 0.7, delaySend: 0.05, width: 0.15, gain: .75,
    layers: [{ inst: 'gong', lo: 44, hi: 58, gap: [14, 26], phrase: [1, 1], step: [6, 9], level: 0.16 }],
  },
  mars: { // dry, lonely, warm desert: one reed over a thin drone
    name: 'Mars', root: 45, mode: 'dorian', moves: darkMoves, shapes: ['fifth', 'sus4', 'sus2'],
    padLo: 45, padHi: 69, voices: 3, harm: [1, 0.24, 0.2, 0.06], padLevel: 0.12, cutoff: 850, cutoffDepth: 0.35, breathe: [21, 0.3],
    chordEvery: [48, 78], drone: 0.105, air: { f: 520, q: 0.7, level: 0.035, every: 13, depth: 0.8 }, wet: 0.24, delaySend: 0.1, width: 0.2, gain: .6,
    layers: [{ inst: 'reed', lo: 57, hi: 74, gap: [9, 18], phrase: [2, 4], step: [2.2, 3.8], level: 0.085 }],
  },
  jupiter: { // huge and deep: slow swells like far-off horns
    name: 'Jupiter', root: 41, mode: 'aeolian', moves: darkMoves, shapes: ['seventh', 'open', 'add9'],
    padLo: 41, padHi: 67, voices: 4, harm: [1, 0.5, 0.26, 0.12], padLevel: 0.22, cutoff: 700, cutoffDepth: 0.5, breathe: [15, 0.75],
    chordEvery: [40, 65], drone: 0.161, air: { f: 110, q: 0.5, level: 0.09, every: 15, depth: 0.8 }, wet: 0.75, delaySend: 0.12, width: 0.5, gain: .7,
    layers: [{ inst: 'horn', lo: 41, hi: 57, gap: [13, 25], phrase: [1, 2], step: [7, 11], level: 0.15 }],
  },
  saturn: { // elegant, shimmering, wide: harp runs from side to side
    name: 'Saturn', root: 55, mode: 'lydian', moves: warmMoves, shapes: ['seventh', 'add9', 'open'],
    padLo: 55, padHi: 82, voices: 4, harm: [1, 0.2, 0.1], padLevel: 0.12, cutoff: 2300, cutoffDepth: 0.35, breathe: [9, 0.35],
    chordEvery: [36, 60], drone: 0.05, air: { f: 3600, q: 1.5, level: 0.006, every: 11, depth: 0.9 }, wet: 0.7, delaySend: 0.3, width: 0.95, gain: .52,
    layers: [{ inst: 'harp', lo: 67, hi: 91, gap: [6, 13], phrase: [4, 6], step: [0.28, 0.62], level: 0.06 }],
  },
  titan: { // hazy, muted, soft: everything heard through felt
    name: 'Titan', root: 46, mode: 'mixolydian', moves: warmMoves, shapes: ['add9', 'sus2', 'seventh'],
    padLo: 46, padHi: 68, voices: 4, harm: [1, 0.14], padLevel: 0.22, cutoff: 460, cutoffDepth: 0.3, breathe: [25, 0.35],
    chordEvery: [45, 75], drone: 0.087, air: { f: 300, q: 0.5, level: 0.075, every: 23, depth: 0.7 }, wet: 0.9, delaySend: 0.2, width: 0.4, gain: .36,
    layers: [{ inst: 'felt', lo: 55, hi: 70, gap: [7, 15], phrase: [2, 3], step: [1.6, 3], level: 0.13 }],
  },
  io: { // restless and dark: low glows of heat that come and go, never in time
    name: 'Io', root: 42, mode: 'phrygian', moves: darkMoves, shapes: ['fifth', 'sus4', 'seventh'],
    padLo: 42, padHi: 63, voices: 3, harm: [1, 0.6, 0.42, 0.28, 0.16], padLevel: 0.12, cutoff: 420, cutoffDepth: 0.55, breathe: [7, 0.55],
    chordEvery: [32, 52], drone: 0.099, air: { f: 90, q: 0.8, level: 0.16, every: 6, depth: 0.9 }, wet: 0.35, delaySend: 0.04, width: 0.3, gain: .7,
    layers: [
      { inst: 'ember', lo: 42, hi: 54, gap: [3.5, 9], phrase: [1, 3], step: [1.7, 4.2], level: 0.2 },
      { inst: 'felt', lo: 61, hi: 73, gap: [17, 34], phrase: [1, 2], step: [1.5, 2.6], level: 0.05 },
    ],
  },
  europa: { // glassy, icy, clear: struck glass with nothing behind it
    name: 'Europa', root: 56, mode: 'lydian', moves: stillMoves, shapes: ['open', 'sus2', 'add9'],
    padLo: 56, padHi: 84, voices: 3, harm: [1, 0.03, 0.12], padLevel: 0.09, cutoff: 3200, cutoffDepth: 0.15, breathe: [27, 0.2],
    chordEvery: [45, 75], drone: 0.019, air: null, wet: 0.8, delaySend: 0.28, width: 0.6, gain: .6,
    layers: [{ inst: 'glass', lo: 72, hi: 91, gap: [6, 13], phrase: [2, 3], step: [1.1, 2.4], level: 0.065 }],
  },
  uranus: { // cool, airy, drifting: breath with a pitch in it
    name: 'Uranus', root: 51, mode: 'dorian', moves: warmMoves, shapes: ['sus2', 'sus4', 'add9'],
    padLo: 51, padHi: 78, voices: 3, harm: [1, 0.08], padLevel: 0.12, cutoff: 1650, cutoffDepth: 0.45, breathe: [19, 0.6],
    chordEvery: [42, 70], drone: 0.037, air: { f: 1150, q: 0.9, level: 0.04, every: 21, depth: 0.95 }, wet: 0.85, delaySend: 0.2, width: 0.8, gain: .52,
    layers: [{ inst: 'breath', lo: 66, hi: 82, gap: [7, 14], phrase: [2, 3], step: [3, 5], level: 0.3 }],
  },
  neptune: { // deep blue, cold, flowing: low notes rolling over each other like slow water
    name: 'Neptune', root: 48, mode: 'aeolian', moves: darkMoves, shapes: ['add9', 'seventh', 'open'],
    padLo: 48, padHi: 72, voices: 4, harm: [1, 0.2, 0.05], padLevel: 0.17, cutoff: 780, cutoffDepth: 0.6, breathe: [11, 0.5],
    chordEvery: [38, 62], drone: 0.124, air: { f: 340, q: 0.8, level: 0.07, every: 10, depth: 0.95 }, wet: 0.8, delaySend: 0.26, width: 0.7, gain: .68,
    layers: [{ inst: 'wave', lo: 53, hi: 72, gap: [5, 10], phrase: [5, 7], step: [0.7, 1.3], level: 0.085 }],
  },
  enceladus: { // delicate and sparkling: tiny quick grains of ice, very quiet
    name: 'Enceladus', root: 57, mode: 'ionian', moves: warmMoves, shapes: ['sus2', 'add9', 'triad'],
    padLo: 57, padHi: 84, voices: 3, harm: [1, 0.06], padLevel: 0.07, cutoff: 2600, cutoffDepth: 0.3, breathe: [13, 0.4],
    chordEvery: [38, 62], drone: 0.012, air: { f: 4200, q: 2, level: 0.006, every: 7, depth: 0.95 }, wet: 0.75, delaySend: 0.38, width: 0.9, gain: .8,
    layers: [{ inst: 'spark', lo: 79, hi: 96, gap: [4, 9], phrase: [4, 7], step: [0.13, 0.42], level: 0.045 }],
  },
  pleiades: { // high, glittering, wide: single stars of sound over a far, open chord
    name: 'the Pleiades', root: 54, mode: 'lydian', moves: warmMoves, shapes: ['add9', 'open', 'sus2'],
    padLo: 57, padHi: 85, voices: 4, harm: [1, 0.12, 0.05, 0.02], padLevel: 0.12, cutoff: 2800, cutoffDepth: 0.35, breathe: [33, 0.3],
    chordEvery: [45, 72], drone: 0.03, air: { f: 5200, q: 1.8, level: 0.004, every: 17, depth: 0.95 }, wet: 0.92, delaySend: 0.36, width: 0.95, gain: .55,
    layers: [
      { inst: 'star', lo: 78, hi: 96, gap: [5, 11], phrase: [3, 6], step: [0.5, 1.3], level: 0.045 },
      { inst: 'glass', lo: 66, hi: 80, gap: [15, 30], phrase: [1, 2], step: [2.4, 4], level: 0.04 },
    ],
  },
}
export const MOOD_IDS = Object.keys(WORLDS)
export const MOODS = { ...WORLDS, ...PLACE_MOODS }

/**
 * What each time of day does. Multipliers, unless noted. bright: pad low-pass. high: low-pass on the played notes.
 * level: everything. gap / chord / step: how long until the next phrase / chord / note. more: notes added to a phrase.
 * shift: semitones the played range moves. contour: 1 = phrases climb, -1 = they fall. voices: pad notes added.
 */
export const TIMES = {
  sunrise: { bright: 0.95, high: 0.9, level: 0.86, lead: 1, gap: 0.85, chord: 0.85, step: 1, more: 1, shift: 1, contour: 1, drone: 0.75, air: 0.8, voices: 0 },
  day: { bright: 1.35, high: 1.25, level: 1, lead: 1.05, gap: 0.75, chord: 0.85, step: 0.9, more: 1, shift: 2, contour: 0, drone: 1, air: 1, voices: 1 },
  sunset: { bright: 0.72, high: 0.6, level: 0.82, lead: 0.95, gap: 1.2, chord: 1.15, step: 1.55, more: 0, shift: -2, contour: -1, drone: 1.1, air: 0.8, voices: 1 },
  night: { bright: 0.42, high: 0.34, level: 0.56, lead: 0.7, gap: 2.4, chord: 1.4, step: 1.6, more: -2, shift: -4, contour: 0, drone: 0.75, air: 0.5, voices: -1 },
}
export const TIME_IDS = Object.keys(TIMES)
export const DAY = { sunrise: 0, day: 1, sunset: 0, night: 0 }
/** The four times mixed by weight (they add up to 1), so the music slides from one to the next. */
export function mixTimes(w) {
  const out = {}
  for (const k of Object.keys(TIMES.day)) out[k] = TIME_IDS.reduce((s, id) => s + TIMES[id][k] * (w[id] || 0), 0)
  return out
}
/** Chords for the hour: open and expectant at sunrise, rich and warm at sunset, else the world's own. */
export const TIME_SHAPES = { sunrise: ['sus2', 'add9', 'sus4'], sunset: ['seventh', 'add9'] }
export const mainTime = (w) => TIME_IDS.reduce((a, b) => ((w[b] || 0) > (w[a] || 0) ? b : a))
