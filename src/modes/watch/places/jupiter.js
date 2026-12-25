import { photoPlace } from './PhotoPlace.js'

const P = '/watch/places/jupiter/'
export default photoPlace({
  sky: { ra: 88, dec: 22, up: 20 }, spill: 0, milky: 0.07, glow: 0.02, title: 'Jupiter from Juno', light: 'Close to the giant',
  views: [
    { id: 'marble', photo: `${P}marble.webp`, ball: [0.48473, 0.49338, 0.3635, 0.3544], size: [3000, 3000], span: [70, 70], look: [-0.5, 7, 62], deep: 0.1, edge: 4, maxZoom: 3,
      line: 'About 60,000 miles above the clouds', still: 'A real photograph, 12 February 2019. Tap a storm.',
      facts: [
        { name: 'The Great Red Spot', at: [0.755, 0.32], r: 80, fact: 'A storm wider than Earth, watched for at least 190 years. Here it is slipping over the edge of the planet. Its winds blow at up to about 270 miles an hour, and it has been slowly shrinking.' },
        { name: 'A white oval', at: [0.553, 0.507], r: 60, fact: 'A storm turning counterclockwise, with high white ammonia clouds. A string of these ovals, the “String of Pearls”, circles the planet’s south.' },
        { name: 'A small red storm', at: [0.36, 0.448], r: 34, fact: 'Small for Jupiter. What stains some storms red is still not known for certain. One idea is sunlight changing ammonia and other gases high above the clouds.' },
        { name: 'A folded belt', at: [0.27, 0.585], r: 70, fact: 'Here a jet stream shears past calmer air and rolls the clouds into loops, much like milk stirred into coffee.' },
        { name: 'The white zone', at: [0.42, 0.28], r: 70, fact: 'Air rises in the pale zones and freezes into bright ammonia ice, and sinks in the brown belts, where you see deeper.' },
        { name: 'Toward the south pole', at: [0.45, 0.77], r: 90, fact: 'The bands break up here into a crowd of cyclones. Near the pole itself Juno found a ring of them, each about as wide as the United States.' },
        { name: 'Night coming on', at: [0.72, 0.72], r: 90, fact: 'Jupiter turns once in just under 10 hours, the fastest day of any planet. It takes only a few hours to go from sunrise to sunset.' },
      ] },
    { id: 'shadow', photo: `${P}shadow.webp`, ball: [-0.05039, 0.50115, 0.9405, 0.4943], size: [1856, 3298], span: [41.6, 73.9], look: [-1.9, 6, 62], deep: 0.1, edge: 5, maxZoom: 3,
      line: '44,000 miles above the clouds', still: 'A real photograph, 25 February 2022. Tap the dark oval.',
      facts: [
        { name: 'The shadow of a moon', at: [0.3, 0.14], r: 90, fact: 'Ganymede, the largest moon in the solar system, is passing between Jupiter and the Sun. Anyone floating inside this dark oval would see a total solar eclipse.' },
        { name: 'A white oval', at: [0.555, 0.45], r: 50, fact: 'A long-lived storm, big enough to cover much of a continent on Earth.' },
        { name: 'A folded belt', at: [0.45, 0.4], r: 60, fact: 'Fast jet streams run beside each other in opposite directions. Where they rub, clouds roll up into these folded, feather-like edges.' },
        { name: 'The blue south', at: [0.3, 0.8], r: 90, fact: 'Clearer, deeper air scatters blue light. The colors are strengthened in this picture so the differences can be seen; by eye it would be a much softer gray-blue.' },
      ] },
  ],
})
