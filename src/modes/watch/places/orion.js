import { photoPlace } from './PhotoPlace.js'

const P = '/watch/places/orion/'
export default photoPlace({
  sky: { ra: 83.82, dec: -5.4, up: 0 }, milky: 0.14, glow: 0.035, title: 'Orion Nebula', light: 'Inside the glow', line: '1,300 light years from home', still: 'A real Hubble photograph. Tap the bright heart, or drag to look around.',
  views: [{
    id: 'in', photo: `${P}photo.webp`, depth: `${P}depth.webp`, size: [4096, 4096], span: [98, 98], look: [-4, 4, 62], deep: 0.16, edge: 12, maxZoom: 3.6, fine: { url: `${P}fine.webp`, size: [3600, 3600], box: [0.32, 0.27, 0.62, 0.57] },
    facts: [
      { name: 'The Trapezium', at: [0.443, 0.452], r: 50, fact: 'Four hot young stars, packed close together. The brightest one gives off most of the light that makes this whole cloud glow. They are only about a million years old or less.' },
      { name: 'The Orion Bar', at: [0.5, 0.525], r: 60, fact: 'A ridge seen edge-on, where fierce ultraviolet light meets cold, dense gas. Behind it lies a dark cloud with enough gas for thousands more suns.' },
      { name: 'The dark bay', at: [0.375, 0.385], r: 46, fact: 'Thick, cold dust lying in front of the glow. It hides what is behind it, much like a storm cloud in front of a sunset.' },
      { name: 'M43', at: [0.325, 0.215], r: 80, fact: 'A smaller round nebula lit by a single hot star in its middle. The dark lane that seems to cut it off is dust in between.' },
      { name: 'Planets in the making', at: [0.46, 0.475], r: 34, fact: 'Hubble found about 180 young stars here with flat discs of dust around them, the stuff planets are built from. They are too small to see at this size.' },
      { name: 'The western shell', at: [0.86, 0.48], r: 90, fact: 'Wind from the hot stars pushes the gas outward and piles it up in curved walls like this one.' },
      { name: 'Three more stars', at: [0.355, 0.505], r: 50, fact: 'These bright stars in a row help light the Bar and the violet gas beside it.' },
    ],
  }],
})
