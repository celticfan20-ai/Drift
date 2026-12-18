// Jupiter: places to float, the atmosphere model behind the readout,
// and the "curious" text. Altitudes are km relative to the 1-bar level
// (the usual "cloud-top" reference). Keep every fact here checkable.

export const ROTATION_HOURS = 9.925 // 9 h 55.5 min
export const SUN_DEG_PER_SEC = 360 / (ROTATION_HOURS * 3600)
export const SUN_START_DEG = 10 // late afternoon: ~16 min to sunset

export const STATIONS = [
  {
    id: 'high',
    alt: 50,
    name: 'High above the clouds',
    caption:
      "You're floating about 50 km above Jupiter's main cloud deck, in thin, freezing hydrogen air. The haze below softens everything to gold.",
  },
  {
    id: 'ammonia',
    alt: 7,
    name: 'Among the ammonia clouds',
    caption:
      "You've sunk into the ammonia ice clouds — the white and cream clouds you see in every photo of Jupiter. Wisps drift past above you.",
  },
  {
    id: 'between',
    alt: -10,
    name: 'Between the cloud layers',
    caption:
      'Below the cloud tops now. The ammonia deck is your ceiling. The tan clouds below are thought to be ammonium hydrosulfide ice.',
  },
  {
    id: 'water',
    alt: -35,
    name: 'Above the water clouds',
    caption:
      "Deep down, below you are clouds of water — where Jupiter's lightning is born. NASA's Galileo probe fell through these layers in 1995.",
  },
]

// Rough temperature profile (Galileo probe-like), kelvin by altitude.
const TEMP_TABLE = [
  [60, 112],
  [30, 125],
  [0, 165],
  [-20, 205],
  [-50, 265],
]

export function atmosphereAt(alt) {
  const H = 27 // km, scale height near the cloud tops
  const pressureBar = Math.exp(-alt / H)
  let tempK = TEMP_TABLE[0][1]
  if (alt <= TEMP_TABLE[TEMP_TABLE.length - 1][0]) tempK = TEMP_TABLE[TEMP_TABLE.length - 1][1]
  for (let i = 0; i < TEMP_TABLE.length - 1; i++) {
    const [a0, t0] = TEMP_TABLE[i]
    const [a1, t1] = TEMP_TABLE[i + 1]
    if (alt <= a0 && alt >= a1) tempK = t0 + ((alt - a0) / (a1 - a0)) * (t1 - t0)
  }
  // Galileo found winds strengthening with depth, to ~400 mph.
  const f = Math.min(1, Math.max(0, (50 - alt) / 100))
  const windMph = 230 + f * 170
  const tempC = tempK - 273.15
  const tempF = tempC * 1.8 + 32
  const windMs = windMph / 2.2369363
  return { pressureBar, tempK, tempC, tempF, windMph, windMs }
}

// Sun bookkeeping. sunDeg decreases with time; 0..180 = above horizon.
export function sunStatus(sunDeg) {
  const ang = ((sunDeg % 360) + 360) % 360
  const degPerMin = SUN_DEG_PER_SEC * 60
  if (ang < 180) {
    const m = Math.round(ang / degPerMin)
    return { up: true, label: m <= 0 ? 'Setting now' : `Sets in ${fmtMin(m)}` }
  }
  const m = Math.round((ang - 180) / degPerMin)
  return { up: false, label: `Rises in ${fmtMin(m)}` }
}

function fmtMin(m) {
  if (m < 60) return `${m} min`
  return `${Math.floor(m / 60)}h ${m % 60}m`
}

// Hotspots: things to tap in the scene when curious mode is on.
// Pop-up clouds (ammonia hotspot, 'below'): NASA/JPL "When Jupiter's Clouds Pop Up" (PIA24041,
// JunoCam): small bright clouds rising above their surroundings, casting shadows on the layer
// below, thought to be the tops of violent thunderstorms. Heights of ~10-20 km above the deck
// come from an EGU 2024 conference abstract ("How high are Jupiter's clouds?"), so the app only
// says "standing above the deck"; the sim's towers (up to ~20 km) are an artistic scale, not a
// measurement of any particular cloud.
// `dir` is resolved in the scene (some move with the sun / your depth).
export const HOTSPOTS = {
  sun: {
    title: 'The Sun',
    body:
      "From Jupiter the Sun looks about a fifth as wide as it does from Earth and gives about 1/27th of the light. The light reaching you left it about 43 minutes ago. Jupiter spins once every 9 hours 56 minutes, so you can actually watch it move.",
  },
  storm: {
    title: 'Lightning storm',
    body:
      "These flashes come from thunderstorms in the water clouds far below — built like storms on Earth, from rising warm, wet air. NASA's Juno spacecraft also found 'shallow lightning' higher up, in clouds of ammonia-water slush.",
  },
  grs: {
    title: 'The Great Red Spot',
    body:
      'Past the southern horizon spins the Great Red Spot, a storm wider than Earth. People have watched it continuously since at least the 1830s. It has been slowly shrinking for over a century.',
  },
  below: {
    high: {
      title: 'The cloud bands',
      body:
        "Light bands are called zones and dark ones belts. Neighboring bands blow in opposite directions, in jet streams that reach around 350 mph — that's what stretches the clouds into stripes.",
    },
    ammonia: {
      title: 'The main cloud deck',
      body:
        "This is the ammonia ice deck, near 1 bar — about Earth's sea-level air pressure, but at around −160°F. Gaps in it show the darker, deeper layers underneath. Here and there Juno's camera caught small, bright 'pop-up' clouds standing above the deck and casting shadows on it, probably the tops of powerful thunderstorms.",
    },
    between: {
      title: 'Ammonium hydrosulfide clouds',
      body:
        'This layer sits near 2 bar. Scientists think it is ammonium hydrosulfide ice, and that chemistry like this helps paint Jupiter tan and brown — the exact cause of the colors is still being studied.',
    },
    water: {
      title: 'Water clouds',
      body:
        "Water clouds sit around 5 bar — five times Earth's sea-level pressure — where it is near freezing. They power Jupiter's biggest thunderstorms.",
    },
  },
  above: {
    high: {
      title: 'The sky',
      body:
        "The air is about 90% hydrogen and 10% helium. Hydrogen scatters blue light the way Earth's air does, so the high sky likely fades to deep blue. You'd weigh about 2.5 times what you do on Earth.",
    },
    ammonia: {
      title: 'Ammonia wisps',
      body:
        'The higher wisps are fresh ammonia ice, lifted by rising air — the bright white puffs that stand out in close-up photos from Juno.',
    },
    between: {
      title: 'The deck above you',
      body:
        'The ammonia deck above blocks most sunlight. Even at noon it would be dim and brownish down here.',
    },
    water: {
      title: 'Darkness above',
      body:
        'Two cloud decks now sit between you and the Sun. Almost all the light down here comes from lightning.',
    },
  },
}
