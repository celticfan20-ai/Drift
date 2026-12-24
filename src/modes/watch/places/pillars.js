import { photoPlace } from './PhotoPlace.js'

const P = '/watch/places/pillars/'
export default photoPlace({
  sky: { ra: 274.72, dec: -13.84, up: 0 }, milky: 0.1, glow: 0.03, title: 'Pillars of Creation', light: 'In infrared light', line: '6,500 light years from home', still: 'A real Webb photograph. Tap a red tip, or drag to look around.',
  views: [{
    id: 'webb', photo: `${P}photo.webp`, depth: `${P}depth.webp`, size: [2365, 4096], span: [53, 91.8], look: [2, 11, 60], deep: 0.15, edge: 8, maxZoom: 3.6, fine: { url: `${P}fine.webp`, size: [3000, 3604], box: [0.36, 0.13, 0.98, 0.56] },
    facts: [
      { name: 'The tallest pillar', at: [0.7, 0.25], r: 70, fact: 'Cold hydrogen and dust. From its foot to its tip light needs about four years, as long as from the Sun to the nearest star.' },
      { name: 'The second pillar', at: [0.76, 0.41], r: 60, fact: 'Radiation from hot young stars, out of the picture above, slowly eats the pillars away. The densest parts last longest and shade what is behind them.' },
      { name: 'A star being born', at: [0.865, 0.34], r: 38, fact: 'The red glow at the edge comes from young stars still wrapped in dust. They shoot out jets that hit the cloud and light it up. These stars are only a few hundred thousand years old.' },
      { name: 'The third pillar', at: [0.84, 0.5], r: 50, fact: 'Smaller and thinner, worn down by the same light.' },
      { name: 'A red tip', at: [0.265, 0.735], r: 50, fact: 'Jets from a hidden newborn star, pushing into the gas around it.' },
      { name: 'A blue star', at: [0.47, 0.143], r: 45, fact: 'The spikes are made by the telescope: light bending around the edges of its mirror and the struts in front of it.' },
      { name: 'No galaxies', at: [0.2, 0.25], r: 80, fact: 'You might expect galaxies in the background, but there are none to be seen. A thin haze of gas and dust in our own Milky Way hides them.' },
    ],
  }],
})
