// The moods: each world has its own scale, register, density and brightness.
// `moves[d]` lists the chord degrees (0-6) that may follow degree d, most likely first.
// Registers are MIDI notes. Brightness is the pad low-pass centre in Hz.

const warmMoves = { 0: [3, 4, 1, 5], 1: [0, 4, 3], 3: [0, 4, 1], 4: [0, 3, 5, 1], 5: [3, 0, 4], 2: [0, 3], 6: [0, 4] }
const darkMoves = { 0: [5, 3, 6, 4], 1: [0, 5], 3: [0, 5, 6], 4: [0, 5, 3], 5: [0, 6, 3], 6: [0, 5], 2: [0, 3] }

export const MOODS = {
  home: {
    name: 'Home', root: 50, mode: 'lydian', moves: warmMoves, shapes: ['add9', 'seventh', 'open'],
    padLo: 50, padHi: 76, voices: 4, padLevel: 0.2, cutoff: 1500, cutoffDepth: 0.35,
    chordEvery: [48, 80], bellGap: [9, 22], bellLo: 74, bellHi: 88, bellLevel: 0.07,
    drone: 0.16, swell: null, wet: 0.62, delaySend: 0.25,
  },
  mars: {
    name: 'Mars', root: 45, mode: 'dorian', moves: darkMoves, shapes: ['sus2', 'sus4', 'open'],
    padLo: 45, padHi: 69, voices: 3, padLevel: 0.17, cutoff: 900, cutoffDepth: 0.4,
    chordEvery: [55, 90], bellGap: [26, 55], bellLo: 69, bellHi: 81, bellLevel: 0.05,
    drone: 0.2, swell: null, wet: 0.55, delaySend: 0.16,
  },
  moon: {
    name: 'The Moon', root: 52, mode: 'ionian', moves: warmMoves, shapes: ['sus2', 'open', 'triad'],
    padLo: 52, padHi: 78, voices: 3, padLevel: 0.07, cutoff: 1800, cutoffDepth: 0.3,
    chordEvery: [60, 90], bellGap: [18, 38], bellLo: 79, bellHi: 91, bellLevel: 0.07,
    drone: 0.06, swell: null, wet: 0.7, delaySend: 0.3,
  },
  jupiter: {
    name: 'Jupiter', root: 41, mode: 'aeolian', moves: darkMoves, shapes: ['seventh', 'open', 'add9'],
    padLo: 41, padHi: 70, voices: 5, padLevel: 0.22, cutoff: 800, cutoffDepth: 0.55,
    chordEvery: [40, 65], bellGap: [30, 60], bellLo: 65, bellHi: 79, bellLevel: 0.04,
    drone: 0.24, swell: { gap: [24, 45], level: 0.1 }, wet: 0.7, delaySend: 0.2,
  },
  venus: {
    name: 'Venus', root: 43, mode: 'mixolydian', moves: warmMoves, shapes: ['seventh', 'add9', 'triad'],
    padLo: 43, padHi: 70, voices: 5, padLevel: 0.24, cutoff: 650, cutoffDepth: 0.3,
    chordEvery: [45, 75], bellGap: [34, 70], bellLo: 62, bellHi: 76, bellLevel: 0.035,
    drone: 0.26, swell: null, wet: 0.72, delaySend: 0.12,
  },
  saturn: {
    name: 'Saturn and Titan', root: 55, mode: 'lydian', moves: warmMoves, shapes: ['sus2', 'add9', 'open'],
    padLo: 55, padHi: 82, voices: 4, padLevel: 0.12, cutoff: 2300, cutoffDepth: 0.35,
    chordEvery: [42, 75], bellGap: [7, 18], bellLo: 76, bellHi: 91, bellLevel: 0.075,
    drone: 0.1, swell: null, wet: 0.7, delaySend: 0.34,
  },
}

export const MOOD_IDS = Object.keys(MOODS)

/** Which mood plays where: from the route path. Unknown places use Home. */
export function moodForPath(path = '/') {
  const p = path.replace(/\/+$/, '') || '/'
  const globe = p.match(/^\/globe(?:\/([\w-]+))?$/)
  if (globe) {
    return ({ mars: 'mars', moon: 'moon', mercury: 'moon', europa: 'moon', io: 'venus', venus: 'venus', titan: 'saturn', saturn: 'saturn', jupiter: 'jupiter' })[globe[1] || 'mars'] || 'home'
  }
  if (p === '/drift' || p === '/view/jupiter') return 'jupiter'
  if (/^\/view\//.test(p)) return 'mars'
  return 'home'
}
