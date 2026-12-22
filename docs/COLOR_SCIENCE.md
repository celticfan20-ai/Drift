# Colour science

How each colour in Drift is chosen, what it rests on, and where it is artistic licence.
"Checked" means the source was read while writing this. "Reference" means standard knowledge that was **not**
re-checked.

## Station

Code: `src/lib/astro/skycolor.js` (physics), `src/modes/station/accurate.js` and `skyShader.js`.

| Choice | Reasoning | Source |
| --- | --- | --- |
| Sunlight is a 5772 K blackbody: near-white, slightly warm | The Sun's effective temperature. Planck spectrum, turned into colour with the CIE 1931 observer and the sRGB matrix | IAU 2015 nominal solar temperature; CIE fit by Wyman, Sloan and Shirley (2013). Reference |
| Sunlight is 1/27 of Earth's | Inverse square at 5.2 AU. Applied in the light itself, then undone by eye adaptation (`exposureFor`), so a low Sun still looks dimmer than noon | Physics |
| Sun disc 0.10 degrees wide | 0.53 degrees divided by 5.2; drawn at true size from the live ephemeris | Physics |
| Sky is blue by day | Rayleigh scattering by 86 % H2 and 14 % He, 1/wavelength^4, about 0.48 bar of gas above the Station: vertical optical depth about half Earth's at sea level | Refractivities of H2 and He; pressure from `docs/station/RESEARCH.md`. Reference |
| Orange-red near a low Sun | The path at the horizon is about 64 times the overhead path, which removes blue from sunlight | Same model |
| Horizon whitens | A thin grey, forward-scattering ammonia-ice haze (optical depth 0.012, scale height 8 km) | Haze exists (RESEARCH.md); **these two numbers are estimates** |
| Twilight is short and blue-grey, then dark | Jupiter is so large that its shadow climbs past the atmosphere within a few degrees of sunset | Geometry; the blue-grey residual glow is a stand-in for multiple scattering |
| Cloud colours: brown, ochre, tan, cream, white (towers brightest) | Mean colours of brightness bands in the Cassini map, latitudes within 35 degrees | [PIA07782](https://science.nasa.gov/photojournal/cassinis-best-maps-of-jupiter-cylindrical-map/), NASA/JPL/Space Science Institute, December 2000. Checked: built from 750 nm and 451 nm filters, with colours NASA calls close to what the eye would see. **Juno images were not sampled** (many public ones are colour-enhanced) |
| Lit sides take the Sun's colour, shadows are cool blue-grey | Direct light is the computed sunlight; shadows get skylight plus some light bounced between clouds | Physics; **the bounce strength is chosen by eye** |
| Night is blue-grey and captioned "Exposure-adapted" | Real night here is close to black. The same cloud shapes are lifted, cool, as a long exposure or a dark-adapted eye would suggest | Convention, **artistic licence** |
| Moons: Io faint yellow-ochre, Europa whitish, Ganymede grey | Global mosaics, scaled to geometric albedos 0.63, 0.67, 0.43; real height, phase and sub-Jupiter face; faint Jupiter-shine on the dark side | NASA/JPL/USGS mosaics via NASA Trek; albedos from NASA fact sheets (reference). `scripts/bake-station-moons.py` |
| Lightning white with a slight warm tint, rare | Seen from inside water and ammonia-water clouds | Juno results in RESEARCH.md; timing is not measured data |
| No aurora | Jupiter's aurorae are near the poles. From 7.5 degrees north they are far below the horizon, so none is drawn | Geometry |

### Artistic licence at the Station
- **Cloud shapes are generated.** `scripts/station-sky` marches rays through a computed cloud field (decks, towers up to
  about 45 km above the 1-bar level) and stores how much light reaches each point from five directions; the app lights
  that from the real Sun. Sizes and heights follow `docs/station/RESEARCH.md`; no real place is copied. The west is kept
  low so the setting Sun has an open horizon. Which patch is brown or white is a generated pattern, whiter with height.
- **Clouds drift much faster than real** (0.045 and 0.11 degrees a second) and by turning round you, not by sliding past.
- **The high ice streaks** are a generated pattern.
- **Sky brightness is raised** (square-root tone curve). On one exposure with the sunlit clouds, the upper sky would be a
  near-black navy. The colour is not changed.
- **No violet:** in deep twilight a red remainder plus blue-grey glow averages to faint violet; green is clamped up.
- **The Sun's glare** stands for what an eye or lens does with a very bright point, and the glow just around it is held back a little so the disc stands out.
- **Moons are 4.5 times their true size**. Their places and phases are true. Io, Europa and Ganymede use real maps; Callisto is a plain grey-brown disc.
- The sky model is single scattering plus a fixed isotropic term, not a full radiative-transfer solution.

## Other worlds (audit, 2026-12-22)

| Where | Finding | Change |
| --- | --- | --- |
| Mars 3D views (Jezero, Gale) | See "Mars" below | Rebuilt in v0.4.0 |
| Home Mars cards | The whole horizon turned blue at sunset | Tan / grey-brown sky; blue only in the glow by the Sun |
| Home Station card | Near-black brown cloud undersides | Lifted to cool blue-grey |
| Globe: Venus | Orange radar false colour | Pale yellow-white false colour and haze, as Venus looks from space (the surface is still radar) |
| Globe: Titan | Orange tint and haze too vivid | Muted tan-orange |
| Globe: Mercury | Enhanced-colour mosaic shown as is | Saturation cut to 20 % |
| Globe: Jupiter, Mars, Moon, Io, Europa, Saturn | Close enough to their sources (Saturn's map is a stylised texture, as its credit says) | None |

Targets for Mars, Titan and Venus are reference knowledge (rover sky images, Cassini natural colour, spacecraft
views of Venus), not pixel matches.

**Not audited:** the `/view/jupiter` still (a Blender render with an indigo sky) and the `/drift` scene. They keep their
older art colours.

## Mars, Jezero and Gale (v0.4.0)

Code: `src/modes/view/marsSky.js` (sky), `src/modes/view/mars/` (ground). Reference picture: `public/panoramas/jezero.jpg`,
NASA PIA24264, taken by Mastcam-Z on 21 February 2021 (NASA/JPL-Caltech/MSSS/ASU).

| Choice | Reasoning |
| --- | --- |
| Day sky butterscotch | Hue set from the photo's sky away from the Sun, sRGB 165 121 79; brightness from the dust-scattering model |
| Blue glow round a low Sun | Fine dust scatters blue light forward. The glow's width and colour are set by eye |
| Jezero ground | Set from the photo's sunlit ground, sRGB 107 72 45, with paler flat slabs and darker loose rocks |
| Jezero hills | Their outline is read from the photo (`scripts/extract-jezero-skyline.py`), 7.156 px a degree. Relief on them is generated |
| Photo heading | The middle of the photo faces about 310 degrees. NASA does not print this with the image; it comes from the Sun's glow in the photo, taken as an afternoon Sun near 255 degrees. Good to about 15 degrees |
| Mount Sharp | Bears about 140 degrees from the landing site, 38 km to the summit, about 5 km up, so about 8 degrees high (it was drawn south-west before; that was wrong). Its shape is generated |
| Gale ground | Darker sand, finely layered rock, flat-topped layered buttes, from NASA's descriptions of [Murray Buttes](https://www.jpl.nasa.gov/news/mars-rover-views-spectacular-layered-rock-formations/) and the dark dune band at the mountain's foot. The colours are set by eye, not sampled |
| Dusk | The ground is lifted from just before sunset, and the horizon keeps a glow the single-scattering model misses. Both strengths are set by eye |
| Ground haze | Extra dust in the lowest 160 m, so the foot of a far hill fades before its crest. **Its strength (2.4 times the dust above) is set by eye** |
| Rock mix | Broken blocks, worn cobbles and split shards, some pitted, in iron-red, neutral and cooler grey. The proportions are set by eye |
| Night | Exposure-adapted and captioned; a made-up soft light so shapes read |

The photo view is shown as taken: never relit. Above and below the strip is a plain fill in the photo's own edge colours.

## Stand here: solid worlds (`src/modes/stand/`)

Same engine as Mars (`src/modes/view/`), with each world's land (`land.js`), light (`light.js`) and shaders. Sun, planets,
neighbours and stars come from `src/lib/astro/worldsky.js`. Ground colours are linear albedos; exposure is chosen per world.

| World | Rests on data | Chosen by eye |
| --- | --- | --- |
| Moon | Mare albedo about 0.07 to 0.12, black sky, hard shadows, glow round your shadow, Earth's position, phase and turning | Craters, rocks, Earth's clouds |
| Mercury | Darker than the Moon, slightly warm; Sun 2 to 3 times as wide as from Earth | Craters, ridges, the lens glare round the Sun |
| Venus | Venera 13/14: orange light with almost no blue, no Sun disc, no shadows, flat slabs and dark soil | Slab layout; haze near the ground is thicker than measured; night glow |
| Titan | Huygens DISR: even orange light, 3 to 15 cm pebbles, dark damp ground | Pebble layout, hills, extra ground haze, night glow |
| Io | Sulfur yellow, orange and white frost, dark lava; Jupiter's size, phase and eclipses | Shore, mountains, where lava glows, the plume's place |
| Europa | Bright ice, reddish-brown stains; Jupiter's size, phase and place on the horizon | All shapes at this scale |

Titan's Sun now uses the IAU 2015 rotation elements, and the Huygens site is at 192.3° W = 167.7° E (it was stored with the wrong sign).

## Stand here: Saturn, Uranus, Neptune

| World | Rests on data | Chosen by eye |
| --- | --- | --- |
| Saturn | Pale gold as Cassini saw it, Sun never more than a few degrees up this season at 78° N, rings below the horizon | Cloud shapes, haze depth, sky seen from inside, stars through haze |
| Uranus | Pale cyan from methane, almost no detail, low Sun near solstice | Cloud shapes and places, haze depth |
| Neptune | Blue, bright methane streaks high above the deck | A deeper blue than from space (true colour is nearly Uranus's), streak shapes, sped-up motion |

Cloud shapes are the Station's baked ones, mirrored. Light and sky colour: `gasLight` in `src/modes/stand/light.js`, not a scattering model.
