import { photoPlace } from './PhotoPlace.js'

const P = '/watch/places/carina/'
export default photoPlace({
  sky: { ra: 159.3, dec: -58.62, up: 102 }, milky: 0.1, glow: 0.03, title: 'The Cosmic Cliffs', light: 'In infrared light', line: '7,600 light years from home', still: 'A real Webb photograph. Tap the cliffs, or drag to look along them.',
  views: [{
    id: 'webb', photo: `${P}photo.webp`, depth: `${P}depth.webp`, size: [4096, 2372], span: [138, 80], look: [-6, 3, 60], deep: 0.17, edge: 10, maxZoom: 3, fine: { url: `${P}fine.webp`, size: [3900, 3764], box: [0.2, 0.1, 0.68, 0.9], zoom: 0 },
    facts: [
      { name: 'The peaks', at: [0.45, 0.365], r: 70, fact: 'The tallest “mountains” here are about seven light years high. This is the inner wall of a cavity blown open by hot young stars above the picture.' },
      { name: 'Rising mist', at: [0.52, 0.27], r: 80, fact: 'It looks like steam. It is hot gas and dust streaming off the wall as ultraviolet light heats it.' },
      { name: 'A stubborn pillar', at: [0.193, 0.3], r: 50, fact: 'Some parts of the wall are dense enough to stand up to the light. They stay behind as the rest is worn away.' },
      { name: 'Newborn stars', at: [0.61, 0.47], r: 60, fact: 'Dozens of very young stars were found in this picture for the first time, many by the jets they throw out. In ordinary light the dust hides them.' },
      { name: 'A bright star', at: [0.405, 0.195], r: 50, fact: 'The spikes are made by the telescope, not the star.' },
      { name: 'The bubble', at: [0.27, 0.6], r: 60, fact: 'An arch of gas like a bent cylinder. What shaped it is not known for certain.' },
      { name: 'Deep in the cloud', at: [0.55, 0.8], r: 90, fact: 'Colder and thicker here. As the glowing wall slowly eats its way in, it can press gas together and start new stars, or blow it away and stop them.' },
    ],
  }],
})
