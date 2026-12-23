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
  {
    id: 'moon', name: 'Earthrise', world: 'the Moon', card: 'Home comes up over the Moon, in the phase it has right now.', rate: 5, clocked: true, again: 'Next Earthrise',
    epochs: [{ id: 'now', label: 'Today' }, { id: 'apollo8', label: 'Apollo 8, 1968', at: '1968-12-24T16:38:00Z' }],
    load: () => import('./scenes/moon.js'),
    credit: 'Moon: NASA LRO heights and colour (CGI Moon Kit). Earth: NASA Blue Marble.',
    about: [
      ['Real now', 'Earth’s phase, size, place in the sky and which side faces you, and where the Sun stands over the ground. Around full Moon, Earth is almost dark from here.'],
      ['Measured', 'The ground: heights every 474 m from the laser on NASA’s Lunar Reconnaissance Orbiter, and colour from its camera. Shadows are worked out from those heights.'],
      ['Typical', 'Craters smaller than about a kilometre are generated. Earth’s clouds are a real NASA picture, but not from this day.'],
      ['Artistic', 'The orbit: 100 km up near the equator, much like Apollo, flown in whichever direction has better light on the ground. The camera zooms in as Earth rises. Night scenes are brightened.'],
      ['Apollo 8', 'The 1968 choice shows the sky at 16:38 UTC on 24 December 1968, about when Bill Anders took “Earthrise”.'],
    ],
  },
  {
    id: 'jupiter', name: 'Jupiter up close', world: 'Jupiter', card: 'Low over the storms, then round to the aurora on the night side.', rate: 10, clocked: true,
    views: [{ id: 'day', label: 'Storms' }, { id: 'night', label: 'Aurora' }, { id: 'shadow', label: 'Shadow' }, { id: 'eclipse', label: 'Eclipse' }],
    load: () => import('./scenes/jupiter.js'),
    credit: 'Clouds: Cassini map PIA07782, NASA/JPL/Space Science Institute, with added detail. Moons: NASA/JPL/USGS.',
    about: [
      ['Computed', 'Where the Sun stands, how Jupiter is turned, where its four big moons are, and the shadows they drop on the clouds. “Shadow” and “Eclipse” open the present or next real one, 45 seconds before it starts, and say when that is. In “Eclipse” a zoomed-in camera shows a moon sliding into Jupiter’s shadow. After half a minute of full shadow, time eases on to just before it comes back out.'],
      ['Approximate', 'Where the Great Red Spot is today, from its measured drift. It can be off by several degrees.'],
      ['Real, not live', 'The bands, storms and colours are Cassini’s map from December 2000. Colours are a little stronger than the eye would see. The other clouds have moved since.'],
      ['Artistic', 'Swirls finer than about 125 km are grown from the map by following its flow, in the style of Juno’s close-ups. Up close, the thinnest streaks (under about 40 km) are added on top, drawn along the cloud bands. The orbit is made up. The aurora sits on its real ovals but its shape and flicker are invented, and it is brightened a lot. Lightning is invented too: Juno really saw plenty on the night side, mostly toward the poles, but here it is bigger, brighter and always where you are looking. A moon in Jupiter’s shadow is brightened a lot, to a dim coppery grey: by eye it would be almost black. The faint stars behind it are typical, not a real chart.'],
    ],
  },
  {
    id: 'enceladus', name: 'Geysers of Enceladus', world: 'Enceladus', card: 'Jets of ice lit from behind by the Sun, with Saturn rising past them.', rate: 10, clocked: true,
    views: [{ id: 'saturn', label: 'Beside Saturn' }, { id: 'now', label: 'Right now' }],
    load: () => import('./scenes/enceladus.js'),
    credit: 'Ice: Cassini map PIA18435, NASA/JPL/Space Science Institute/LPI. Saturn and rings: NASA/JPL/Space Science Institute.',
    about: [
      ['Computed', 'How Enceladus is turned, where the Sun stands, and Saturn’s size, light and position in its sky. The rings really are a hairline: Enceladus circles in the same flat sheet. “Beside Saturn” goes to the next time the Sun comes out from behind Saturn, and says when.'],
      ['Real, not live', 'The ground is Cassini’s map. The jets stand on the four big cracks near the south pole, the “tiger stripes”, where Cassini saw about a hundred.'],
      ['Typical', 'How tall and bright the jets are. They really change as Enceladus goes round, and nobody is measuring them today.'],
      ['Artistic', 'The flow in the jets is sped up so you can see it, by the same amount in Real and Relaxed: the real spray would take minutes to climb this far. Also each jet’s shape and clumps, ridges too small for the map, and the camera’s path. The dark ground and Saturn’s night side are brightened.'],
    ],
  },
]
export const watchScene = (id) => WATCH.find((s) => s.id === id) || null
