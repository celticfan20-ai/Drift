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
]
export const watchScene = (id) => WATCH.find((s) => s.id === id) || null
