# Where the pictures of the places come from
Originals are not in the repo. Put each in `SRC/<name>/<name>.<ext>`, then `python3 -I scripts/build-places.py SRC [place]`.

| name | what | from | credit and licence |
|---|---|---|---|
| PIA22946 | Jupiter, three Juno pictures joined | images-assets.nasa.gov/image/PIA22946/PIA22946~orig.jpg | NASA/JPL-Caltech/SwRI/MSSS/Kevin M. Gill, CC BY |
| PIA25015 | Ganymede's shadow on Jupiter | the same host, PIA25015 | NASA/JPL-Caltech/SwRI/MSSS, Thomas Thomopoulos, CC BY |
| orion | Orion Nebula, 18000 x 18000 | science.nasa.gov, Hubble Orion mosaic 2006 (STScI-2006-01) | NASA, ESA, M. Robberto (STScI/ESA), Orion Treasury Project |
| pillars | Pillars of Creation, NIRCam | science.nasa.gov, Webb release 2022-052 | NASA, ESA, CSA, STScI; DePasquale, Koekemoer, Pagan |
| carina | Cosmic Cliffs, NIRCam | science.nasa.gov, Webb release 2022-031 | NASA, ESA, CSA, STScI |
| horseir | Horsehead, infrared | science.nasa.gov, Hubble release 2013-12 | NASA, ESA, Hubble Heritage Team (AURA/STScI) |
| crabs, crabn | Crab Nebula 2024, with and without added surrounding stars | science.nasa.gov, Hubble Crab 2024 | NASA, ESA, STScI, William Blair (JHU); DePasquale |

## The lava under "Stand there" (Pleiades)
`public/watch/pleiades/ground.webp` (job `lava`): the photograph of lava at Craters of the Moon, Idaho, 2024, by Lindsey Doermann, NASA Earth Observatory (Image of the Day 154207, `cratersmoon_lava_pho_lrg.jpg`). Plants replaced by neighbouring rock, daylight evened out, slopes worked out from the brightness, relit in the shader. Repeats seven times round. The far mountain is the outline of Mauna Kea from the same site's image 92630.

## Places with baked ground
The ground is a real or imagined shape, lit and drawn once in Blender (`scripts/pano/<place>.py`, then `bake.py`, then `finish.py`). The app lays it round you and moves it a little as you look.

| place | what is real | from | credit |
|---|---|---|---|
| lapland | heights of the hills round Lake Langas | Terrain Tiles on AWS | Mapzen; NASA, USGS, the European Environment Agency and others |
| desert | heights of Monument Valley (`fetch-monument.py`) | Terrain Tiles on AWS | USGS 3DEP |
| desert | the Milky Way (`scripts/build-deep-sky.py`) | svs.gsfc.nasa.gov/4851, Deep Star Maps 2020, 16k | NASA/Goddard SVS; Gaia: ESA/Gaia/DPAC |
| mars-rim | heights of Valles Marineris | planetarymaps.usgs.gov, HRSC and MOLA blend, 200 m | USGS; ESA/DLR/FU Berlin; NASA/GSFC |
| mars-rim | infrared mosaic, for the relief finer than 200 m | planetarymaps.usgs.gov, THEMIS day IR 100 m v12 | NASA/JPL-Caltech/Arizona State University |
| io-plume | the pattern of lava and ridged frost on the plain, drawn smaller | images-assets.nasa.gov, PIA02557 (Prometheus, Galileo), saved as `dl/prometheus.jpg` | NASA/JPL/University of Arizona |
| moon-eclipse | heights of the mountains and plain east of Mare Crisium (`fetch-usgs.py moon`) | planetarymaps.usgs.gov, LRO LOLA and Kaguya blend, 59 m | NASA/GSFC; JAXA; USGS |
| titan-shore | outlines of the headlands and islands of Ligeia Mare (`fetch-usgs.py titan`) | planetarymaps.usgs.gov, Cassini SAR and HiSAR mosaic, 351 m | NASA/JPL-Caltech/ASI/USGS |
| titan-shore, miranda | nothing measured; shaped after PIA07232 (Huygens) and PIA00044 (Voyager 2) | images-assets.nasa.gov | ESA/NASA/JPL/University of Arizona; NASA/JPL |
| apollo | the lander, Aldrin and the ground before you | images-assets.nasa.gov, AS11-40-5927 | Neil Armstrong, NASA |
| saturn-shadow | the whole picture (`scripts/build-saturn-shadow.py`) | PIA17172, The Day the Earth Smiled | NASA/JPL-Caltech/SSI |
| andromeda | the galaxy (`scripts/build-andromeda.py`) | Hubble M31 mosaic 2025; Kitt Peak; Adam Evans (three pictures, star matched to star) | NASA, ESA, B. Williams (University of Washington); T. Rector and B. Wolpa (NOAO/AURA/NSF); Adam Evans, CC BY 2.0 |
| the Moon in the sky | its map, `public/watch/moon/disc.webp` | svs.gsfc.nasa.gov/4720 | NASA/GSFC/Arizona State University |
