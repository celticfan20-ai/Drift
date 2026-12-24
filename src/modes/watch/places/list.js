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
const nebulaAbout = (photo, colour, depth) => [['Photograph', photo], ['Brightened', colour], ['Artistic', depth], ['Invented', 'The sound and the feeling of floating here. Space is silent. From this close a nebula would look far fainter than this, hardly there at all: the camera gathered light for hours.']]
const DEPTH = 'The depth. The photograph is flat. As you look around, parts of it slide slightly against each other, guided by its bright and dark shapes, not by measured distances. It is also spread much wider around you than it looks from Earth.'
export const PLACES = [
  {
    id: 'orion', name: 'Orion Nebula', world: 'Orion', card: 'Inside the glowing gas where new stars are lighting up.', rate: 5, place: true, hum: 'orion', group: 'deep',
    load: () => import('./orion.js'), credit: 'Photograph: NASA, ESA, M. Robberto (STScI/ESA) and the Hubble Space Telescope Orion Treasury Project Team.',
    about: nebulaAbout('One of the most detailed pictures ever made of this nebula, joined from 520 Hubble images taken in 2004 and 2005. More than 3,000 stars are in it. The picture here is about 13 light years wide.', 'Everything. Red shows glowing hydrogen and near infrared light, green and blue the shorter colours. Through a telescope most people see soft grey, sometimes a little green.', DEPTH),
  },
  {
    id: 'pillars', name: 'Pillars of Creation', world: 'Pillars', card: 'Towers of cold gas and dust, with stars forming at their tips.', rate: 5, place: true, hum: 'pillars', group: 'deep',
    load: () => import('./pillars.js'), credit: 'Photograph: NASA, ESA, CSA, STScI. Image processing: Joseph DePasquale, Anton M. Koekemoer and Alyssa Pagan (STScI).',
    about: nebulaAbout('Taken by the James Webb Space Telescope’s near infrared camera, released in October 2022.', 'The colours stand for infrared light, which no eye can see. In light we can see, the pillars are dark and mostly opaque; infrared passes through the dust and brings out the stars behind.', DEPTH),
  },
  {
    id: 'carina', name: 'The Cosmic Cliffs', world: 'Carina', card: 'The glowing edge of a huge cavity, carved by young stars.', rate: 5, place: true, hum: 'carina', group: 'deep',
    load: () => import('./carina.js'), credit: 'Photograph: NASA, ESA, CSA, STScI.',
    about: nebulaAbout('Taken by the James Webb Space Telescope and released on 12 July 2022, among its very first pictures. It shows the edge of a star-forming region called NGC 3324, in the Carina Nebula.', 'The colours stand for infrared light, which no eye can see. The longest waves are shown orange and red, the shorter ones blue.', DEPTH),
  },
  {
    id: 'horsehead', name: 'Horsehead Nebula', world: 'Horsehead', card: 'A cold dark cloud, seen in heat-like light that shines through it.', rate: 5, place: true, hum: 'horsehead', group: 'deep',
    load: () => import('./horsehead.js'), credit: 'Photograph: NASA, ESA and the Hubble Heritage Team (AURA/STScI).',
    about: nebulaAbout('Taken by Hubble in near infrared light, released in 2013 for its 23rd birthday.', 'The colours stand for two kinds of infrared light. In ordinary light the horse’s head is a black shape in front of glowing red gas; infrared passes partly through the dust, so it looks soft and see-through.', DEPTH),
  },
  {
    id: 'crab', name: 'Crab Nebula', world: 'The Crab', card: 'A star that exploded in 1054, and the flashing star left inside.', rate: 5, place: true, hum: 'crab', group: 'deep',
    load: () => import('./crab.js'), credit: 'Photograph: NASA, ESA, STScI, William Blair (JHU). Image processing: Joseph DePasquale (STScI).',
    about: [
      ...nebulaAbout('Taken by Hubble in 2024. The threads are gas from the star itself, still flying outward.', 'The colours stand for different glowing gases, mostly sulfur and oxygen, and the pale blue haze is light from fast electrons whirling in a magnetic field.', DEPTH),
      ['Slowed down', 'The flashing star is the real pulsar, in its real place. It really flashes about 30 times a second, far too fast to see. Here it is slowed 60 times, to one turn every two seconds, and made much brighter. Its two flashes per turn, one stronger and one weaker, are real.'],
    ],
  },
]
