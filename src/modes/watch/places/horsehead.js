import { photoPlace } from './PhotoPlace.js'

const P = '/watch/places/horsehead/'
export default photoPlace({
  sky: { ra: 85.25, dec: -2.46, up: -104 }, milky: 0.14, glow: 0.035, title: 'Horsehead Nebula', light: 'In infrared light', line: 'About 1,300 light years from home', still: 'A real Hubble photograph. Tap the horse’s crest, or drag to look around.',
  views: [{
    id: 'in', photo: `${P}photo.webp`, depth: `${P}depth.webp`, size: [2704, 2826], span: [62, 64.8], look: [1, 6, 64], deep: 0.2, edge: 9, maxZoom: 2,
    facts: [
      { name: 'The crest', at: [0.55, 0.19], r: 90, fact: 'Lit from above by Sigma Orionis, a group of hot stars out of the picture. Their light boils gas off the cloud, which is why the edge glows.' },
      { name: 'A hidden young star', at: [0.345, 0.14], r: 46, fact: 'Still partly wrapped in the cloud it was born from. The light around it is slowly clearing the dust away.' },
      { name: 'The neck', at: [0.5, 0.6], r: 100, fact: 'A column of cold gas and dust. It is dense enough to outlast the thinner cloud that once surrounded it, but not for ever: perhaps five million years.' },
      { name: 'A small knot', at: [0.72, 0.41], r: 60, fact: 'A clump that resists the starlight. Behind it the gas is shaded, like the calm side of a rock in a stream.' },
      { name: 'Galaxies behind', at: [0.82, 0.12], r: 90, fact: 'Some of the small smudges here are whole galaxies, millions of light years farther away. Infrared light lets Hubble see past the dust.' },
      { name: 'Wisps', at: [0.25, 0.72], r: 100, fact: 'The whole horse’s head is a small part of a giant cloud in Orion, which also holds the Orion Nebula.' },
    ],
  }],
})
