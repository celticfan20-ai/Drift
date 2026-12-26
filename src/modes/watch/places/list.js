// The places built from real photographs. Same shape as the entries in ../list.js, plus:
//   place: true     a still view: no speed switch.   hum: its quiet sound (src/audio/worlds.js)
export const JUPITER_STILL = {
  id: 'jupiter-still', name: 'Jupiter from Juno', world: 'Jupiter', card: 'A real photograph from close by. Storms, and the shadow of a moon.', rate: 5, place: true, hum: 'jupiter',
  views: [{ id: 'marble', label: 'The planet' }, { id: 'shadow', label: 'Moon’s shadow' }],
  load: () => import('./jupiter.js'),
  credit: 'Photographs: NASA/JPL-Caltech/SwRI/MSSS. The planet: processed by Kevin M. Gill, CC BY (PIA22946). Moon’s shadow: Thomas Thomopoulos, CC BY (PIA25015).',
  about: [
    ['Photograph', 'Both views are real pictures from the JunoCam camera on NASA’s Juno spacecraft, which has circled Jupiter since 2016. “The planet” joins three pictures from 12 February 2019, taken between 16,700 and 59,300 miles above the clouds. “Moon’s shadow” is from 25 February 2022, about 44,000 miles up.'],
    ['Brightened', 'Color and contrast were strengthened by the people who processed the pictures, so the clouds stand out. By eye Jupiter is paler: cream, tan and soft brown.'],
    ['Artistic', 'The sense of depth as you look around. The photographs are flat; they are wrapped onto a ball of Jupiter’s shape. The stars are a real chart but are not lined up with the pictures, and with Jupiter this bright you would hardly see them.'],
    ['Invented', 'The sound. Space is silent, and nobody has recorded Jupiter’s wind.'],
  ],
}
const nebulaAbout = (photo, colour, depth) => [['Photograph', photo], ['Brightened', colour], ['Artistic', depth], ['Invented', 'The sound and the feeling of floating here. Space is silent. From this close a nebula would look far fainter than this, hardly there at all: the camera gathered light for hours.']]
const DEPTH = 'The depth. The photograph is flat. As you look around, parts of it slide slightly against each other, guided by its bright and dark shapes, not by measured distances. It is also spread much wider around you than it looks from Earth.'
const ALL = [
  {
    id: 'orion', name: 'Orion Nebula', world: 'Orion', card: 'Inside the glowing gas where new stars are lighting up.', rate: 5, place: true, hum: 'orion', group: 'deep',
    load: () => import('./orion.js'), credit: 'Photograph: NASA, ESA, M. Robberto (STScI/ESA) and the Hubble Space Telescope Orion Treasury Project Team.',
    about: nebulaAbout('One of the most detailed pictures ever made of this nebula, joined from 520 Hubble images taken in 2004 and 2005. More than 3,000 stars are in it. The picture here is about 13 light years wide.', 'Everything. Red shows glowing hydrogen and near infrared light, green and blue the shorter colors. Through a telescope most people see soft gray, sometimes a little green.', DEPTH),
  },
  {
    id: 'pillars', name: 'Pillars of Creation', world: 'Pillars', card: 'Towers of cold gas and dust, with stars forming at their tips.', rate: 5, place: true, hum: 'pillars', group: 'deep',
    load: () => import('./pillars.js'), credit: 'Photograph: NASA, ESA, CSA, STScI. Image processing: Joseph DePasquale, Anton M. Koekemoer and Alyssa Pagan (STScI).',
    about: nebulaAbout('Taken by the James Webb Space Telescope’s near infrared camera, released in October 2022.', 'The colors stand for infrared light, which no eye can see. In light we can see, the pillars are dark and mostly opaque; infrared passes through the dust and brings out the stars behind.', DEPTH),
  },
  {
    id: 'carina', name: 'The Cosmic Cliffs', world: 'Carina', card: 'The glowing edge of a huge cavity, carved by young stars.', rate: 5, place: true, hum: 'carina', group: 'deep',
    load: () => import('./carina.js'), credit: 'Photograph: NASA, ESA, CSA, STScI.',
    about: nebulaAbout('Taken by the James Webb Space Telescope and released on 12 July 2022, among its very first pictures. It shows the edge of a star-forming region called NGC 3324, in the Carina Nebula.', 'The colors stand for infrared light, which no eye can see. The longest waves are shown orange and red, the shorter ones blue.', DEPTH),
  },
  {
    id: 'horsehead', name: 'Horsehead Nebula', world: 'Horsehead', card: 'A cold dark cloud, seen in heat-like light that shines through it.', rate: 5, place: true, hum: 'horsehead', group: 'deep',
    load: () => import('./horsehead.js'), credit: 'Photograph: NASA, ESA and the Hubble Heritage Team (AURA/STScI).',
    about: nebulaAbout('Taken by Hubble in near infrared light, released in 2013 for its 23rd birthday.', 'The colors stand for two kinds of infrared light. In ordinary light the horse’s head is a black shape in front of glowing red gas; infrared passes partly through the dust, so it looks soft and see-through.', DEPTH),
  },
  {
    id: 'andromeda', name: 'Andromeda galaxy', world: 'Andromeda', card: 'A trillion suns: the nearest big galaxy, filling a dark sky.', rate: 5, place: true, hum: 'andromeda', group: 'deep',
    load: () => import('./andromeda.js'), credit: 'Photographs: NASA, ESA, B. Williams (University of Washington); T. Rector and B. Wolpa (NOAO/AURA/NSF); Adam Evans, CC BY 2.0. Joined for Drift.',
    about: [
      ['Photographs', 'Three real ones, lined up star by star. The sharp body of the galaxy is the largest mosaic Hubble has made, finished in 2025 from more than 600 separate views. The edges beside it come from a telescope at Kitt Peak, Arizona, and the soft outer glow from a wide photograph by Adam Evans.'],
      ['Matched', 'The two wider pictures were given the same colors and brightness as Hubble’s, so the joins do not show. Stars near the edges were drawn again as points, in their real places.'],
      ['Brightened', 'The galaxy, very much. By eye, from a dark place, only the core shows, as a small gray smudge. The colors are close to real but stronger: yellow for old stars, blue for young ones, brown for dust.'],
      ['Much larger', 'In our sky it really is about six full Moons long. Here it is about 45 times larger than that.'],
      ['Artistic', DEPTH.replace('The photograph is flat.', 'The photographs are flat.').replace(' It is also spread much wider around you than it looks from Earth.', '')],
      ['Invented', 'The sound. Space is silent.'],
    ],
  },
  {
    id: 'crab', name: 'Crab Nebula', world: 'The Crab', card: 'A star that exploded in 1054, and the flashing star left inside.', rate: 5, place: true, hum: 'crab', group: 'deep',
    load: () => import('./crab.js'), credit: 'Photograph: NASA, ESA, STScI, William Blair (JHU). Image processing: Joseph DePasquale (STScI).',
    about: [
      ...nebulaAbout('Taken by Hubble in 2024. The threads are gas from the star itself, still flying outward.', 'The colors stand for different glowing gases, mostly sulfur and oxygen, and the pale blue haze is light from fast electrons whirling in a magnetic field.', DEPTH),
      ['Slowed down', 'The flashing star is the real pulsar, in its real place. It really flashes about 30 times a second, far too fast to see. Here it is slowed 60 times, to one turn every two seconds, and made much brighter. Its two flashes per turn, one stronger and one weaker, are real.'],
    ],
  },
  {
    id: 'lapland', name: 'Under the northern lights', world: 'Lapland', card: 'A frozen lake in northern Sweden, with tonight’s real stars.', rate: 5, place: true, hum: 'lapland', group: 'home', air: true,
    load: () => import('./lapland.js'), credit: 'Hills and lake: Terrain Tiles on AWS (Mapzen; elevation data courtesy of NASA, USGS, the European Environment Agency and others). Stars: Hipparcos, ESA. Moon: NASA/GSFC/Arizona State University.',
    about: [
      ['Real', 'The place: the south shore of Lake Langas at Saltoluokta in Swedish Lapland, 67.4° north. The hills across the water have their true shapes, from height measurements. The stars, the planets, the Moon and its phase are where they are tonight, seen from there.'],
      ['Not live', 'The northern lights. Whether they are really out at this moment is not shown. Their height, their colors and the way they stand along Earth’s magnetic field follow the real thing, and they move at about the pace of a calm evening.'],
      ['Imagined', 'The snowdrifts, the ski track and where each tree stands. The pines are models, not photographs.'],
      ['Brightened', 'Everything, about as much as a camera would. By eye the snow is darker and faint northern lights look gray, but strong ones really do look green.'],
      ['Invented', 'The sound of the wind, and the music.'],
    ],
    stories: [
      ['Herring flash', 'An old Swedish name for the northern lights is sillblixt, herring flash. People thought the light was sunlight or moonlight glinting off great shoals of herring in the sea. (Swedish Institute of Space Physics)'],
      ['The frozen swans', 'In Småland some said that swans once raced to see who could fly farthest north. The winners froze fast in the sky, and the lights are their wings beating as they try to come loose. (Swedish Institute of Space Physics)'],
      ['The King’s Mirror', 'A Norwegian book from about 1250 describes the lights the Greenlanders called norðrljós: like a great fire seen from far away, with sharp points shooting up. It offers three guesses. Fire around the edge of the ocean, the Sun’s light reaching up from below the Earth, or glaciers so cold that they shine. The writer liked the last one best.'],
      ['Guovssahas', 'The North Sámi word for the northern lights. It is related to the word for the glow of dawn and dusk. You may read that it means “the light you can hear”, but language researchers do not support that. In many places people taught that the lights deserve respect and should not be teased or whistled at.'],
      ['Frigg’s Distaff', 'In southern Sweden the three stars of Orion’s belt were Friggerocken, the stick that the goddess Frigg spins thread from. No text from the Viking Age has the name; it was written down from country people much later. (Institute for Language and Folklore)'],
      ['The Great Moose', 'In Sámi tradition the moose Sarvva fills the winter sky. Cassiopeia is its antlers. Hunters on skis, Castor and Pollux, chase it, and Arcturus draws the Big Dipper as his bow. If his arrow hits the North Star, the sky falls. Traditions differ from place to place. (Ájtte museum, Jokkmokk)'],
      ['What we do not know', 'You may hear that Vikings saw the lights as the armor of the Valkyries, or as the bridge Bifrost. No old Norse text says so. Snorri’s Edda calls Bifrost the rainbow.'],
    ],
  },
  {
    id: 'io-plume', name: 'A volcano on Io', world: 'Io', card: 'A plume 40 miles high, with giant Jupiter behind it.', rate: 5, place: true, hum: 'io-plume', group: 'worlds',
    load: () => import('./ioPlume.js'), credit: 'Lava field after Galileo picture PIA02557, NASA/JPL/University of Arizona. Colors of Io after the global mosaic by NASA/JPL/USGS (Galileo and Voyager). Jupiter: Cassini map PIA07782, NASA/JPL/Space Science Institute, its whites warmed to what the eye would see. Stars: Hipparcos, ESA.',
    about: [
      ['Real', 'The place: 47.5° south, 65.3° west, about 150 miles from the volcano Masubi, whose plume was seen by Voyager 1, Galileo and New Horizons. Jupiter’s size, height above the ground and phase, the other moons, the planets and the stars are worked out for a real moment. The plume’s height and umbrella shape follow the spacecraft pictures, and it moves at its real speed.'],
      ['Borrowed', 'The plain below you, where dark lava runs over bright ridges of sulfur frost. Its pattern comes from Galileo’s close picture of another lava field on Io, Prometheus, and is drawn smaller than it is there.'],
      ['Imagined', 'Everything finer: the lava beside you, the stones, and the cliffs and mountains. The sharpest pictures of Io show things no smaller than about 20 feet. No spacecraft has landed.'],
      ['Brightened', 'The plume, which is thin and faint, the shadows, and the stars, which sunlight on the ground would mostly drown out.'],
      ['Left out', 'The danger. Radiation from Jupiter would be deadly within a day or so.'],
      ['Invented', 'The sound. Io has almost no air, so it would be silent.'],
    ],
  },
  {
    id: 'titan-shore', name: 'A shore on Titan', world: 'Titan', card: 'Slow methane rain on a calm, dark sea.', rate: 5, place: true, hum: 'titan-shore', group: 'worlds', air: true,
    load: () => import('./titanShore.js'), credit: 'After pictures and measurements by Huygens (ESA/NASA/JPL/University of Arizona) and Cassini radar (NASA/JPL-Caltech/ASI/USGS).',
    about: [
      ['Real', 'Ligeia Mare is a real sea of methane and ethane near Titan’s north pole. The orange light, the rounded ice pebbles and the way the haze hides the Sun follow what the lander Huygens saw in 2005. The size and speed of the raindrops follow published calculations.'],
      ['Mapped', 'The headlands and islands across the water have the outlines that Cassini’s radar measured on this coast, about 1,000 feet to a dot.'],
      ['Imagined', 'The beach itself, its stones, and how high the hills stand. Nobody has seen a shore on Titan from the ground. Huygens came down on a dry plain, far to the south.'],
      ['Brightened', 'Daylight here is about a thousand times weaker than a sunny day on Earth. Your eyes would adjust, much as they do at dusk.'],
      ['Invented', 'The sound of the rain. Titan’s air does carry sound, and drops this slow would land very softly.'],
    ],
  },
  {
    id: 'moon-eclipse', name: 'Eclipse from the Moon', world: 'The Moon', card: 'Earth covers the Sun and becomes a thin red ring.', rate: 5, place: true, hum: 'moon-eclipse', group: 'worlds', views: [{ id: 'stay', label: 'Stand there' }, { id: 'ring', label: 'The ring' }],
    load: () => import('./moonEclipse.js'), credit: 'City lights: NASA Black Marble. Moon heights: LRO and Kaguya, NASA/JAXA/USGS. Small craters and stones after Apollo photographs, NASA. Milky Way: NASA/Goddard Space Flight Center Scientific Visualization Studio, with Gaia data from ESA/Gaia/DPAC. Stars: Hipparcos, ESA.',
    about: [
      ['Real', 'The next total eclipse, at its true date and middle. Earth’s size, place in the sky and turning, the hidden Sun behind it, the stars and the planets are all worked out for that moment, seen from 17° north, 69° east on the Moon. The mountains and the plain have their true shapes, from height maps by NASA’s Lunar Reconnaissance Orbiter and Japan’s Kaguya, about 200 feet to a dot.'],
      ['Known, but never seen', 'Nobody has stood here for a total eclipse. The red ring is certain, because its light is what turns the Moon red. NASA’s Surveyor 3 filmed part of one from the ground in 1967.'],
      ['Brightened', 'The ring is drawn thicker than it is, or you could hardly see it. The ground and the city lights are brightened too.'],
      ['Imagined', 'The craters and stones too small for those maps, and the shape of the Sun’s corona, which changes from year to year.'],
      ['Invented', 'The sound. There is no air on the Moon.'],
    ],
  },
  {
    id: 'pluto', name: 'Pluto and Charon', world: 'Pluto', card: 'Ice plains under a moon that never moves.', rate: 5, place: true, hum: 'pluto', group: 'worlds', views: [{ id: 'stay', label: 'Stand there' }, { id: 'charon', label: 'Charon' }],
    load: () => import('./pluto.js'), credit: 'Charon: New Horizons, NASA/Johns Hopkins APL/Southwest Research Institute/USGS. Ground after New Horizons pictures. Stars: Hipparcos, ESA.',
    about: [
      ['Real', 'Charon’s map, true size, height and phase, the Sun and the stars, all worked out for a real moment at 10° north, 288° east. The heights and colors of ice and mountains follow what New Horizons measured in 2015.'],
      ['Why not the heart?', 'Charon never rises over Pluto’s famous heart: that plain is on the opposite side. So you stand on the side that always has Charon in the sky.'],
      ['Imagined', 'The shapes of this ground. New Horizons saw this side only from far away. The hollows, ridges and peaks are modelled on its close pictures of the other side.'],
      ['Unknown', 'Charon’s far south was in winter darkness and has never been photographed. It is plain gray here, and mostly in shadow.'],
      ['Brightened', 'The haze and the stars.'],
      ['Invented', 'The sound. Pluto’s air is far too thin to carry any.'],
    ],
  },
  {
    id: 'triton', name: 'Geysers on Triton', world: 'Triton', card: 'A plume of dust and gas, with Neptune overhead.', rate: 5, place: true, hum: 'triton', group: 'worlds', views: [{ id: 'stay', label: 'Stand there' }, { id: 'neptune', label: 'Neptune' }],
    load: () => import('./triton.js'), credit: 'After Voyager 2 pictures, NASA/JPL/USGS. Neptune’s true color after Irwin and others, 2024. Stars: Hipparcos, ESA.',
    about: [
      ['Real', 'The place, 50° south, 2° east, where Voyager 2 saw the plume Mahilani. Its height of about 5 miles, its sharp bend and its long drifting cloud follow the pictures. Neptune’s size, place and phase, the Sun and the stars are worked out for a real moment.'],
      ['Unknown', 'Whether this geyser is still active. Nobody has been back since 1989.'],
      ['Imagined', 'The drifts, hollows and knobs of ice around you, the far hills, and Neptune’s clouds, which change all the time.'],
      ['Brightened', 'The stars and the thin haze. The plume is lit as the Sun would light it, but it is a little easier to see here.'],
      ['Invented', 'The sound. Triton’s air is 70,000 times thinner than ours.'],
    ],
  },
  {
    id: 'miranda', name: 'The great cliff of Miranda', world: 'Miranda', card: 'Under a cliff miles high, with Uranus above.', rate: 5, place: true, hum: 'miranda', group: 'worlds', views: [{ id: 'stay', label: 'Look up' }, { id: 'cliff', label: 'The cliff' }],
    load: () => import('./miranda.js'), credit: 'After Voyager 2 pictures, NASA/JPL/USGS. Uranus’s true color after Irwin and others, 2024. Stars: Hipparcos, ESA.',
    about: [
      ['Real', 'Verona Rupes, at 18° south, 347° east. Uranus’s size, place and phase, the Sun and the stars are worked out for January 24, 1986, the day Voyager 2 flew past. It is still the only visit.'],
      ['Uncertain', 'How high the cliff is. Published estimates run from about 3 to 12 miles. Here it stands about 6 miles above you.'],
      ['Imagined', 'The grooves and ledges finer than Voyager saw, the rubble, and all the ground around you. The long straight faces, scored from top to bottom, follow its closest picture. Voyager’s sharpest pictures show nothing smaller than a few hundred yards.'],
      ['Why 1986?', 'Seasons here last 21 years. The cliff is in its long winter darkness now.'],
      ['Left out', 'Uranus’s rings: they are darker than coal and nearly edge-on from here.'],
      ['Invented', 'The sound. There is no air.'],
    ],
  },
  {
    id: 'mars-rim', name: 'The rim of Valles Marineris', world: 'Mars', card: 'At the edge of the longest canyon we know.', rate: 5, place: true, air: true, hum: 'mars-rim', group: 'worlds', views: [{ id: 'stay', label: 'Stand there' }, { id: 'along', label: 'Along the rim' }],
    load: () => import('./marsRim.js'), credit: 'Heights: Mars Express HRSC and MOLA blend, ESA/DLR/FU Berlin, NASA/JPL/USGS. Relief: Mars Odyssey THEMIS, NASA/JPL-Caltech/Arizona State University.',
    about: [
      ['Real', 'The shape of the land: the rim, the canyon and the far wall are built from spacecraft height maps and infrared pictures of this very spot, 13.5° south, 62.9° west. They show things about 100 yards across and larger.'],
      ['Imagined', 'The stones and sand at your feet, the last steep step at the edge, and the small gullies, made to look like places rovers have driven.'],
      ['A clear day', 'Dust often hides the far wall. This is Mars on one of its clearest afternoons.'],
      ['Color', 'About what your eyes would see: tan sky, rusty dust and dark gray-brown lava.'],
      ['Invented', 'The music. The wind is made to be about as faint as it would be in such thin air.'],
    ],
  },
  {
    id: 'comet', name: 'On the comet', world: 'Comet 67P', card: 'Jets of dust, under cliffs taller than any skyscraper.', rate: 5, place: true, hum: 'comet', group: 'worlds', views: [{ id: 'stay', label: 'Stand there' }, { id: 'jets', label: 'The jets' }],
    load: () => import('./comet.js'), credit: 'After Rosetta pictures, ESA/Rosetta/NavCam and OSIRIS, and NASA/JPL. Stars: Hipparcos, ESA.',
    about: [
      ['Real', 'The kind of place: Hapi, the smooth valley between the comet’s two lobes, with its dust ripples and boulders, and the cliffs of Hathor rising about 3,000 feet beside it. All follow pictures from Rosetta, which flew with the comet from 2014 to 2016.'],
      ['Imagined', 'This exact view. Rosetta mapped the valley, but nobody has stood in it, so the rocks and the way the sky is turned are made up.'],
      ['Brightened', 'The ground is really as dark as charcoal, and the jets are fainter than this. Rosetta’s own pictures of jets were brightened too.'],
      ['When', 'As it was in the summer of 2015, near the Sun. Far from the Sun, the jets are quiet.'],
      ['Invented', 'The sound. There is no air to carry one.'],
    ],
  },
  {
    id: 'saturn-shadow', name: 'In Saturn’s shadow', world: 'Saturn', card: 'Saturn hides the Sun, and Earth is a dot.', rate: 5, place: true, hum: 'saturn-shadow', group: 'worlds', views: [{ id: 'in', label: 'The whole view' }, { id: 'earth', label: 'Find Earth' }],
    load: () => import('./saturnShadow.js'), credit: 'Picture: NASA/JPL-Caltech/Space Science Institute (Cassini). Stars around it: Hipparcos, ESA.',
    about: [
      ['Real', 'The whole scene is one photograph: 141 pictures taken by Cassini over four hours on July 19, 2013, in natural color. Nothing is painted in.'],
      ['Brightened', 'NASA brightened Earth, the moons, the stars and the faint outer rings so they can be seen next to the bright main rings.'],
      ['Larger', 'Saturn looks about four times larger here than it did from Cassini, which was 746,000 miles away.'],
      ['Turned', 'Tipped on its side to fill a phone. Space has no up or down.'],
      ['Added', 'A slight feeling of depth, and the sky beyond the edges of the photograph.'],
      ['Invented', 'The sound. Space is silent.'],
    ],
  },
  {
    id: 'apollo', name: 'Tranquility Base', world: 'The Moon', card: 'Apollo 11, with Earth high overhead.', rate: 5, place: true, hum: 'apollo', group: 'worlds', views: [{ id: 'stay', label: 'The lander' }, { id: 'earth', label: 'Look up' }],
    load: () => import('./apollo.js'), credit: 'Photo AS11-40-5927: Neil Armstrong, NASA. Earth: NASA Blue Marble. Ground around it: made for Drift.',
    about: [
      ['Real', 'The lander, Buzz Aldrin and the ground between you and them: this is one photograph, taken by Neil Armstrong with a film camera on the evening of July 20, 1969 in the United States. We only leveled it, took out the camera’s small cross marks and evened out a purple cast along its lower edge.'],
      ['Real', 'Earth’s place in the sky, its size and how much of it is lit, worked out for that hour. It really was about 60 degrees up, in the west.'],
      ['Imagined', 'The ground to the sides, behind you and at your feet, made to match the photo. Earth’s clouds that day are not known this exactly.'],
      ['No stars?', 'The Sun is up and the ground is dazzling, so neither eyes nor cameras could see them.'],
      ['Invented', 'The sound. There is no air on the Moon.'],
    ],
  },
  {
    id: 'desert', name: 'The Milky Way over the desert', world: 'Monument Valley', card: 'The middle of our galaxy, rising over red rock.', rate: 5, place: true, air: true, hum: 'desert', group: 'home',
    load: () => import('./desert.js'), credit: 'Milky Way: NASA/Goddard Space Flight Center Scientific Visualization Studio, with Gaia data from ESA/Gaia/DPAC. Heights: USGS 3DEP, by way of Terrain Tiles on AWS. Stars: Hipparcos, ESA.',
    about: [
      ['Real', 'The buttes and hills, from height measurements about 30 feet apart, seen from a spot by Monument Valley, 37.0° north, 110.1° west. The Milky Way is made from 1.7 billion measured stars. Everything in the sky is where it will be at the time shown.'],
      ['When', 'The next night when the middle of the galaxy rises here in full darkness, with no Moon. In late fall it is up only by day, so the date can be months away.'],
      ['Brightened', 'Everything, much like a long photograph. By eye, the Milky Way is a soft gray glow with dark lanes in it, and its colors are too faint to see.'],
      ['Imagined', 'The sand, the shrubs and the fine grooves in the cliffs.'],
      ['Invented', 'The sound of the desert night, and the music.'],
    ],
  },
]

/** A place marked `wait` is not finished: it is left out of the app, and shown only in a build made with VITE_ALL=1. */
export const PLACES = ALL.filter((p) => !p.wait || import.meta.env?.VITE_ALL)
