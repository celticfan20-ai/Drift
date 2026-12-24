import { photoPlace } from './PhotoPlace.js'

const P = '/watch/places/andromeda/', at = (x, y) => [x / 1120, y / 1400]
export default photoPlace({
  sky: { ra: 10.856, dec: 41.4, up: 68 }, milky: 0.1, glow: 0.03, spill: 0, title: 'Andromeda galaxy', light: 'The galaxy next door', line: '2.5 million light years from home', still: 'Real photographs, joined star by star. Tap the galaxy, or drag to look around.',
  views: [{
    id: 'in', photo: `${P}photo.webp`, depth: `${P}depth.webp`, size: [3584, 4480], span: [84, 105], look: [-2.5, 3, 76], deep: 0.07, edge: 10, maxZoom: 5, fine: { url: `${P}fine.webp`, size: [3600, 3600], box: [0.2472, 0.3099, 0.7532, 0.7147] },
    facts: [
      { name: 'The core', at: at(515, 803), r: 60, fact: 'Old yellow stars, packed close. A black hole of about 100 million Suns sits in the middle, some 25 times heavier than the one in our own galaxy.' },
      { name: 'Dust lanes', at: at(485, 945), r: 46, fact: 'Dark lanes of cold dust, seen against the glow behind them. New stars form in clouds like these.' },
      { name: 'NGC 206', at: at(322, 1160), r: 46, fact: 'The brightest cloud of young blue stars in the whole galaxy, about 4,000 light years wide.' },
      { name: 'Blue arms', at: at(615, 420), r: 70, fact: 'Young, hot stars colour the arms blue. They burn fast and die young, so blue marks the places where stars were born recently.' },
      { name: 'M32', at: at(288, 900), r: 40, fact: 'A small companion galaxy, very tightly packed. It may be the core of a larger galaxy that Andromeda pulled apart.' },
      { name: 'M110', at: at(857, 955), r: 60, fact: 'Another companion galaxy, with a few billion stars of its own.' },
      { name: 'The far edge', at: at(860, 170), r: 80, fact: 'The outer disc runs on, fainter and fainter. From edge to edge it is roughly 200,000 light years, about twice as wide as the Milky Way.' },
      { name: 'Stars in between', at: at(690, 720), r: 40, fact: 'The separate bright dots are stars in our own Milky Way. You are looking out between them, like seeing a distant hill through nearby trees.' },
    ],
  }],
})
