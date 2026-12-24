// The places built from real photographs. Same shape as the entries in ../list.js, plus:
//   place: true     a still view: no speed switch.   hum: its quiet sound (src/audio/worlds.js)
export const JUPITER_STILL = {
  id: 'jupiter-still', name: 'Jupiter from Juno', world: 'Jupiter', card: 'A real photograph from close by. Storms, and the shadow of a moon.', rate: 5, place: true, hum: 'jupiter',
  views: [{ id: 'marble', label: 'The planet' }, { id: 'shadow', label: 'Moon’s shadow' }],
  load: () => import('./jupiter.js'),
  credit: 'Photographs: NASA/JPL-Caltech/SwRI/MSSS. The planet: processed by Kevin M. Gill, CC BY (PIA22946). Moon’s shadow: Thomas Thomopoulos, CC BY (PIA25015).',
  about: [
    ['Photograph', 'Both views are real pictures from the JunoCam camera on NASA’s Juno spacecraft, which has circled Jupiter since 2016. “The planet” joins three pictures from 12 February 2019, taken between 16,700 and 59,300 miles above the clouds. “Moon’s shadow” is from 25 February 2022, about 44,000 miles up.'],
    ['Brightened', 'Colour and contrast were strengthened by the people who processed the pictures, so the clouds stand out. By eye Jupiter is paler: cream, tan and soft brown.'],
    ['Artistic', 'The sense of depth as you look around. The photographs are flat; they are wrapped onto a ball of Jupiter’s shape. The stars are a real chart but are not lined up with the pictures, and with Jupiter this bright you would hardly see them.'],
    ['Invented', 'The sound. Space is silent, and nobody has recorded Jupiter’s wind.'],
  ],
}
export const PLACES = []
