import { photoPlace } from './PhotoPlace.js'

const P = '/watch/places/saturn-shadow/', EARTH = [0.4801, 0.6537]
const facts = [
  { name: 'Earth', at: EARTH, r: 60, fact: 'You, and everyone else, on July 19, 2013. Home was about 900 million miles away, so this light had taken 80 minutes to get here. The Moon is a faint bump on the lower edge of the dot.' },
  { name: 'Night side', at: [0.4779, 0.5094], r: 110, fact: 'The Sun is right behind Saturn. What little light you see on the dark globe is sunlight bounced off the rings: ringshine.' },
  { name: 'Edge of the air', at: [0.3985, 0.4299], r: 40, fact: 'Sunlight bending through the top of Saturn’s air draws this thin bright line.' },
  { name: 'Main rings', at: [0.5797, 0.636], r: 70, fact: 'Seen from their unlit side, with sunlight filtering through. The thickest rings let almost nothing by, so here the densest parts are the darkest. They are mostly water ice, and in most places only about 30 feet thick.' },
  { name: 'F ring', at: [0.3584, 0.287], r: 44, fact: 'A narrow, bright ring of fine dust. Small moons on either side help keep it in shape.' },
  { name: 'E ring', at: [0.6521, 0.4254], r: 80, fact: 'A huge, thin haze of ice dust, blown out of the moon Enceladus. Its grains are so fine that they scatter blue light best.' },
  { name: 'Enceladus', at: [0.244, 0.167], r: 50, fact: 'Only 313 miles wide, with an ocean under its ice. The jets at its south pole feed the E ring around it.' },
  { name: 'Tethys', at: [0.2593, 0.4018], r: 50, fact: 'An icy moon 660 miles across. It looks yellow because it is lit by light reflected off Saturn.' },
]
const base = { photo: `${P}photo.webp`, depth: `${P}depth.webp`, size: [3584, 4480], span: [84, 105], deep: 0.05, edge: 6, facts, fine: { url: `${P}fine.webp`, size: [3200, 4096], box: [0.25, 0.244, 0.75, 0.756] } }
export default photoPlace({
  sky: { ra: 38.96, dec: 12.75, up: 62 }, milky: 0.02, glow: 0.03, spill: 0, title: 'In Saturn’s shadow', light: 'July 19, 2013, from Cassini', line: 'With the Sun behind Saturn', still: 'A real photograph. Tap the rings, the moons, or the blue dot below Saturn.',
  views: [
    { id: 'in', look: [1, 0, 74], maxZoom: 5, ...base },
    { id: 'earth', look: [(EARTH[0] - 0.5) * 84, -(EARTH[1] - 0.5) * 105, 17], maxZoom: 2, ...base, line: 'Earth, from 900 million miles away', still: 'The blue dot in the middle is Earth.' },
  ],
})
