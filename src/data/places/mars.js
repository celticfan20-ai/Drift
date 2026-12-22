// Mars: the places you can stand. Every fact here must be checkable; when in
// doubt the wording is softened ("about", "thought to be").
//
// `real` and `generated` are shown in the info panel; `openAz` is the compass bearing you first look at.

export const MARS_FACTS = {
  gravityMs2: 3.71, // m/s²; shown with its share of Earth's 9.81 m/s²
  temperatureC: -63, // planet-wide average (NASA Mars facts: about −81 °F)
  temperatureNote: 'Day to night swings are large',
}

export const MARS_PLACES = {
  jezero: {
    id: 'jezero',
    world: 'mars',
    name: 'Jezero Crater',
    line: 'Perseverance, Jezero Crater',
    site: 'jezero', // coordinates and Mars clock come from src/lib/astro (MARS_SITES)
    intro: 'Where Perseverance landed, on the floor of an ancient lake.',
    about: 'Perseverance touched down in Jezero Crater on 18 February 2021. The crater is about 45 km (28 mi) across and holds the remains of an ancient river delta, from a time when a lake filled it.',
    photo: true, // NASA's panorama is available as a second view (src/modes/view/mars/photo.js)
    openAz: 285, // where you look when the Sun is high or down: the delta scarp and the western rim
    real: 'the Sun, stars, planets and Earth, placed for this spot and moment; the outline of the hills, read from NASA’s panorama (PIA24264); and the ground and sky colors, matched to it. The photo’s compass heading is worked out from the Sun’s glow in the picture, good to about 15°.',
    generated: 'every rock, slab, pebble and sand ripple, the shading on the hills and the dust haze. They copy the look and spread of the real ones, not their exact places. Night is brightened so you can see the ground.',
  },
  gale: {
    id: 'gale',
    world: 'mars',
    name: 'Gale Crater',
    line: 'Curiosity, Mount Sharp',
    site: 'gale', // coordinates and Mars clock come from src/lib/astro (MARS_SITES)
    intro: 'Curiosity at the foot of a mountain three miles high.',
    openAz: 141, // Mount Sharp: the summit bears about 140 degrees (south-east) from the landing site
    about: 'Curiosity landed in Gale Crater on 6 August 2012 (UTC). The crater is about 154 km (96 mi) wide, and its central mound, Mount Sharp (Aeolis Mons), rises roughly 5.5 km (18,000 ft) from the crater floor.',
    real: 'the Sun, stars, planets and Earth, placed for this spot and moment, and the bearing, distance and height of Mount Sharp.',
    generated: 'all the ground, the rocks, the buttes and the detail on the mountain. They follow what Curiosity found: dark wind-blown sand, finely layered mudstone and sandstone, and flat-topped layered buttes at the mountain’s foot. No single real spot looks exactly like this. Night is brightened so you can see the ground.',
  },
}
