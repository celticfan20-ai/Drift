import { panoPlace } from './PanoPlace.js'
import { farSky } from './farBodies.js'

const P = '/watch/places/miranda/', SITE = { lat: -18.3, lon: 347 }, DATE = new Date(Date.UTC(1986, 0, 24, 18))
const sky = (s) => (s.fs ||= farSky('miranda', SITE, DATE))
export default panoPlace({
  ground: { front: `${P}front.webp`, back: `${P}back.webp`, depth: `${P}depth.webp`, sizes: [[4608, 2519], [4608, 1791]], box: [-39, 111, -34, 48] },
  look: [36, 33, 80], high: 88, maxZoom: 6, milky: 0.02, reach: 0.12, glow: 0.05, stars: { gain: 0.6, cut: 6.4 }, when: () => ({ date: DATE }), frame: (d) => farSky('miranda', SITE, d),
  views: [{ id: 'stay', look: [36, 33, 80] }, { id: 'cliff', look: [36, 17, 48] }],
  disc: { tex: `${P}uranus.webp`, k: 1.05, dark: 0.0006, at: (s) => sky(s).disc }, live(u, s) { u.uMilkyK.value *= Math.min(1, s.stage.look.fov / 30) },
  title: 'Verona Rupes, Miranda', light: 'January 24, 1986, as Voyager 2 flew past', line: 'The tallest cliff we know', still: 'Look up for Uranus. Tap the cliff, the ice or Uranus.',
  facts: [
    { name: 'Verona Rupes', at: [36, 22], r: 130, fact: 'The tallest known cliff in the solar system. Estimates run from about 3 to 12 miles high. Miranda’s gravity is so weak that a rock dropped from the top could take around 10 minutes to land.' },
    { name: 'Icy rubble', at: [40, -14], r: 110, fact: 'Miranda is only 290 miles wide, made of ice and rock. You would weigh less than a hundredth of what you do at home, so walking here would be more like slow floating.' },
    { name: 'A patchwork moon', at: [92, 4], r: 70, fact: 'Great cracks, ridges and old craters lie side by side here. Tides from Uranus once warmed Miranda’s inside and broke its surface into pieces.' },
    { name: 'The Sun', at: [169, 13.3], r: 60, fact: 'About 1.8 billion miles away and 370 times fainter than on Earth. Here it was late in a 42-year-long summer day at the south pole. This cliff is in winter darkness now.' },
  ],
  more: (s) => [{ name: 'Uranus', r: 130, at: s.discAt?.dir, fact: 'More than 40 times wider than our Moon looks from Earth. It lies on its side, so its pole faces us and the Sun here. Its true colour is a pale greenish blue, with almost no markings.' }],
})
