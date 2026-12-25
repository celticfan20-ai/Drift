import { PLACES, JUPITER_STILL } from './places/list.js'
// The Watch scenes, in the order the cards show them. `load` brings in the scene's own code; `rate` is how fast Relaxed runs.
export const WATCH = [
  {
    id: 'iss', hum: 'watch-iss', name: 'Earth from the station', world: 'Earth', card: 'Over the clouds at 7.7 km a second, where the station is right now.', rate: 5, clocked: true,
    load: () => import('./scenes/iss.js'),
    credit: 'Imagery: NASA Blue Marble, Black Marble and Deep Star Maps. Track: NASA Johnson Space Center.',
    about: [
      ['Live', 'The station’s place, height and direction, from the track NASA publishes. The Sun, the Moon and its phase, the stars, day and night.'],
      ['Computed', 'The blue line of the atmosphere, sunrise and sunset colors, and the Sun’s glint on the sea, worked out from how air, ozone and water treat light. The place name below you.'],
      ['Typical', 'The ground (NASA satellite maps from 2004, the season nearest today), city lights (2016) and the green airglow. City lights, moonlight and airglow are brightened, as a long camera exposure would.'],
      ['Not live', 'Clouds are a real NASA satellite picture, but not today’s. Lightning is invented, placed inside big clouds in warm latitudes. The aurora is drawn where one usually sits, around the magnetic pole. None of the three shows today’s weather.'],
    ],
  },
  {
    id: 'saturn', hum: 'watch-saturn', name: 'Saturn ring ride', world: 'Saturn', card: 'Down through the rings, from bands to single blocks of ice.', rate: 5,
    load: () => import('./scenes/saturn.js'),
    credit: 'Ring and cloud colors: Cassini, NASA/JPL/Space Science Institute (PIA11142, PIA11141).',
    about: [
      ['Computed', 'Where the Sun stands over the rings today, Saturn’s shadow on them, their shadow on Saturn, and which side is lit. How bright each part is follows how much light it passes or sends back.'],
      ['Measured', 'Ring colors, gaps and ringlets from Cassini’s natural-color scan, about 6 km per dot, placed by their true distance from Saturn. How opaque each ring is uses typical Cassini values.'],
      ['Typical', 'Everything finer than 6 km: clumps, streaks and blocks. Radio and star measurements say the blocks run from the size of a marble to about 10 m and trail in slanted clumps. Nobody has photographed a single one.'],
      ['Artistic', 'The path. No spacecraft could glide like this. The dark side is shown brighter, as a longer exposure would. Saturn’s small cloud detail is invented over its real colors. Moons are not drawn.'],
    ],
  },
  {
    id: 'moon', hum: 'watch-moon', name: 'Earthrise', world: 'the Moon', card: 'Home comes up over the Moon, in the phase it has right now.', rate: 5, clocked: true, again: 'Next Earthrise',
    epochs: [{ id: 'now', label: 'Today' }, { id: 'apollo8', label: 'Apollo 8, 1968', at: '1968-12-24T16:38:00Z' }],
    load: () => import('./scenes/moon.js'),
    credit: 'Moon: NASA LRO heights and color (CGI Moon Kit). Earth: NASA Blue Marble.',
    about: [
      ['Real now', 'Earth’s phase, size, place in the sky and which side faces you, and where the Sun stands over the ground. Around full Moon, Earth is almost dark from here.'],
      ['Measured', 'The ground: heights every 474 m from the laser on NASA’s Lunar Reconnaissance Orbiter, and color from its camera. Shadows are worked out from those heights.'],
      ['Typical', 'Craters too small to show in those heights are generated. Earth’s clouds are a real NASA picture, but not from this day.'],
      ['Artistic', 'The orbit: 100 km up near the equator, much like Apollo, flown in whichever direction has better light on the ground. The camera zooms in as Earth rises. Night scenes are brightened.'],
      ['Apollo 8', 'The 1968 choice shows the sky at 16:38 UTC on 24 December 1968, about when Bill Anders took “Earthrise”.'],
    ],
  },
  {
    id: 'jupiter', hum: 'watch-jupiter', name: 'Jupiter up close', world: 'Jupiter', card: 'Low over the storms, then round to the aurora on the night side.', rate: 10, clocked: true,
    views: [{ id: 'day', label: 'Storms' }, { id: 'night', label: 'Aurora' }, { id: 'shadow', label: 'Shadow' }, { id: 'eclipse', label: 'Eclipse' }],
    load: () => import('./scenes/jupiter.js'),
    credit: 'Clouds: Cassini map PIA07782, NASA/JPL/Space Science Institute, with added detail. Moons: NASA/JPL/USGS.',
    about: [
      ['Computed', 'Where the Sun stands, how Jupiter is turned, where its four big moons are, and the shadows they drop on the clouds. “Shadow” and “Eclipse” open the present or next real one, 45 seconds before it starts, and say when that is. In “Eclipse” a zoomed-in camera shows a moon sliding into Jupiter’s shadow. After half a minute of full shadow, time eases on to just before it comes back out.'],
      ['Approximate', 'Where the Great Red Spot is today, from its measured drift. It can be off by several degrees.'],
      ['Real, not live', 'The bands, storms and colors are Cassini’s map from December 2000. Colors are a little stronger than the eye would see. The other clouds have moved since.'],
      ['Artistic', 'Swirls finer than about 125 km are grown from the map by following its flow, in the style of Juno’s close-ups. Up close, the thinnest streaks (under about 40 km) are added on top, drawn along the cloud bands. The orbit is made up. The aurora sits on its real ovals but its shape and flicker are invented, and it is brightened a lot. Lightning is invented too: Juno really saw plenty on the night side, mostly toward the poles, but here it is bigger, brighter and always where you are looking. A moon in Jupiter’s shadow is brightened a lot, to a dim coppery gray: by eye it would be almost black. The faint stars behind it are typical, not a real chart.'],
    ],
  },
  {
    id: 'enceladus', hum: 'watch-enceladus', name: 'Geysers of Enceladus', world: 'Enceladus', card: 'Jets of ice lit from behind by the Sun, with Saturn rising past them.', rate: 10, clocked: true,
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
  {
    id: 'pleiades', hum: 'watch-pleiades', name: 'The Pleiades', world: 'the Pleiades', card: 'Blue stars in a drifting cloud of dust, 440 light years away.', rate: 5,
    views: [{ id: 'stay', label: 'Stay' }, { id: 'stand', label: 'Stand there' }, { id: 'sky', label: 'My sky' }], trip: 'Journey', point: 'sky',
    load: () => import('./scenes/pleiades.js'),
    credit: 'Dust: photograph by NASA, ESA and AURA/Caltech (Palomar Observatory), with its stars taken out. Stars: Gaia, Hipparcos and Tycho-2 (ESA), through the AT-HYG and HYG catalogues, CC BY-SA 4.0. Milky Way: NASA Deep Star Maps.',
    about: [
      ['Age', 'About 100 to 130 million years. When these stars lit up, dinosaurs walked on Earth.'],
      ['Distance', 'About 440 light years. The light you see tonight left around the time of Galileo’s youth.'],
      ['Measured', 'Every star: its direction, brightness and color, and for most its distance from Gaia. Move the camera and they shift as they really would. From here our own Sun is far too faint to see by eye.'],
      ['Uncertain', 'How deep each bright star sits. They are too bright for Gaia, whose raw figures scatter them over 120 light years, though the group is known to be small. So we place them near its middle, unsure by about 8 light years each. From HD 23514 that could move a star by 6 to 25 degrees: the pattern in “Stand there” is a likely one, not a certain one.'],
      ['Photograph', 'The faintest stars around the cluster, some 1,400 of them, come from the same photo. Their places on the sky are real. How far they are is not known to us, so we spread them through the back of the cluster; most truly lie far behind it.'],
      ['Artistic', 'The dust. It is a real cloud the stars happen to be passing through, blue because it reflects their light, and brightest near Merope. The picture of it is a real photograph from the Palomar Observatory, lined up with the stars to about an arcsecond. We took out its stars and lens glare, filled the gaps from the dust around them, and let it fade into the dark past its edges. Its depth is artistic: the photo is flat, and we spread it over a few layers that shift as you look around. The glow and the fine spikes on the bright stars are how a telescope would show them. The dust is also brightened, as in long photographs: by eye, even from close by, it would be a faint gray glow.'],
      ['Imagined', 'The world in “Stand there”. HD 23514 and its heavy ring of warm dust are real, and suggest young planets have collided there, but none has been found. Its ground is a photograph of real lava, from Craters of the Moon in Idaho (NASA Earth Observatory, Lindsey Doermann), with the plants taken out and lit again by this star; the far mountain has the outline of Mauna Kea in Hawaii. In sunlight you would have to shade your eyes to see the stars; here both are shown at once.'],
      ['Computed', '“My sky”: the stars, Moon and planets where they stand for your place and time. If it is daytime it shows tonight. At first it is what your eyes would see from a dark place: a small, tight group and no blue. The dust comes out only as you zoom in, as it does in long photographs. Hills are made up, and there are no clouds or town lights. Your location stays on this phone.'],
      ['Impossible', '“Journey”. It covers 440 light years in under two minutes, more than 100 million times the speed of light.'],
    ],
    stories: [
      ['Greece', 'Seven sisters, daughters of Atlas and Pleione. Orion chased them, and Zeus set them in the sky, where he still follows. Atlas and Pleione are among the seven brightest stars, so two of the sisters are hard to see.'],
      ['Sweden', 'Sjustjärnorna, “the seven stars”, also Sjustjärnan.'],
      ['The Norse', 'Often called “Freyja’s hens” today. We found no old source for that: it turns up in modern books, while hens and chicks are common across Europe. What the old texts do have is sjaustirni, “seven-star”, and in the Icelandic sagas simply “the Star”, used to tell the time on winter nights.'],
      ['Subaru', 'The Japanese name for the Pleiades, also understood as “to unite”. The car maker was formed in 1953 from five companies: its badge shows one large star for the whole and five small ones for them.'],
    ],
  },
  {
    id: 'sky', hum: 'watch-sky', name: 'Your sky', world: 'Earth', card: 'Point your phone at the real sky and see what is there.', rate: 5, place: true, point: true,
    load: () => import('./scenes/sky.js'),
    credit: 'Stars: Gaia, Hipparcos and Tycho-2 (ESA), through the AT-HYG and HYG catalogues, CC BY-SA 4.0. Milky Way: NASA Deep Star Maps. Compass correction: World Magnetic Model 2025, NOAA and BGS.',
    about: [
      ['Live', 'Where every star, planet and the Moon stands over your head, for your place and this moment. In daylight the picture shows tonight, unless you are pointing your phone: then it shows exactly now, with the daylight taken away.'],
      ['Computed', '“Point at the sky” uses your phone’s motion sensors and compass, corrected from magnetic north to true north for where you are.'],
      ['Uncertain', 'The compass. Phones are often off by 5 to 10 degrees, more near magnets, speakers, cars and steel. Drag sideways to line up one star you know, and the rest follows.'],
      ['Imagined', 'The hills. There are no clouds or town lights. Your location stays on this phone.'],
    ],
  },
  ...PLACES,
]
export const watchScene = (id) => WATCH.find((s) => s.id === id) || (id === JUPITER_STILL.id ? JUPITER_STILL : null)
