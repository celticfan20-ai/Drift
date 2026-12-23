// The Watch scenes, in the order the cards show them. `load` brings in the scene's own code; `rate` is how fast Relaxed runs.
export const WATCH = [
  {
    id: 'iss', name: 'Earth from the station', world: 'Earth', card: 'Over the clouds at 7.7 km a second, where the station is right now.', rate: 5, clocked: true,
    load: () => import('./scenes/iss.js'),
    credit: 'Imagery: NASA Blue Marble, Black Marble and Deep Star Maps. Track: NASA Johnson Space Center.',
    about: [
      ['Live', 'The station’s place, height and direction, from the track NASA publishes. The Sun, the Moon and its phase, the stars, day and night.'],
      ['Computed', 'The blue line of the atmosphere, sunrise and sunset colours, and the Sun’s glint on the sea, worked out from how air, ozone and water treat light. The place name below you.'],
      ['Typical', 'The ground (NASA satellite maps from 2004, the season nearest today), city lights (2016) and the green airglow. City lights, moonlight and airglow are brightened, as a long camera exposure would.'],
      ['Not live', 'Clouds are a real NASA satellite picture, but not today’s. Lightning is invented, placed inside big clouds in warm latitudes. The aurora is drawn where one usually sits, around the magnetic pole. None of the three shows today’s weather.'],
    ],
  },
  {
    id: 'saturn', name: 'Saturn ring ride', world: 'Saturn', card: 'Down through the rings, from bands to single blocks of ice.', rate: 5,
    load: () => import('./scenes/saturn.js'),
    credit: 'Ring and cloud colours: Cassini, NASA/JPL/Space Science Institute (PIA11142, PIA11141).',
    about: [
      ['Computed', 'Where the Sun stands over the rings today, Saturn’s shadow on them, their shadow on Saturn, and which side is lit. How bright each part is follows how much light it passes or sends back.'],
      ['Measured', 'Ring colours, gaps and ringlets from Cassini’s natural-colour scan, about 6 km per dot, placed by their true distance from Saturn. How opaque each ring is uses typical Cassini values.'],
      ['Typical', 'Everything finer than 6 km: clumps, streaks and blocks. Radio and star measurements say the blocks run from about a centimetre to ten metres and trail in slanted clumps. Nobody has photographed a single one.'],
      ['Artistic', 'The path. No spacecraft could glide like this. The dark side is shown brighter, as a longer exposure would. Saturn’s small cloud detail is invented over its real colours. Moons are not drawn.'],
    ],
  },
]
export const watchScene = (id) => WATCH.find((s) => s.id === id) || null
