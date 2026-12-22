# Colour science

How each colour in Drift is chosen, what it rests on, and where it is artistic licence.
"Checked" means the source was read while writing this. "Reference" means standard knowledge that was **not**
re-checked.

## Station, "Accurate" colours (default)

Code: `src/lib/astro/skycolor.js` (physics), `src/modes/station/accurate.js` and `accurateShader.js`.
Settings: Station options > Colors. "Painted" is the older art palette (`grade.js`), kept for comparison.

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

### Artistic licence in Accurate mode
- **Cloud shapes** come from an artist's painting (licence unverified, see `docs/station/PAINTING_LICENSE.md`). Only its
  shapes and light-and-shade are used; which patch is brown or white is a generated pattern.
- **Sky brightness is raised** (square-root tone curve). On one exposure with the sunlit clouds, the upper sky would be a
  near-black navy. The colour is not changed.
- **No violet:** in deep twilight a red remainder plus blue-grey glow averages to faint violet; green is clamped up.
- **The Sun's glare** stands for what an eye or lens does with a very bright point, and clouds in front dim it only a little.
- **Moons are 4.5 times their true size** and their left-right position is squeezed into the frame (a phone shows too
  little sky to place them truly). Height is true. Stars are not drawn.
- The sky model is single scattering plus a fixed isotropic term, not a full radiative-transfer solution.

## Other worlds (audit, 2026-12-22)

| Where | Finding | Change |
| --- | --- | --- |
| Mars 3D views (Jezero, Gale) | Butterscotch day, blue glow round a setting Sun, from a dust-scattering model (`marsSky.js`) | None |
| Home Mars cards | The whole horizon turned blue at sunset | Tan / grey-brown sky; blue only in the glow by the Sun |
| Home Station card | Near-black brown cloud undersides | Lifted to cool blue-grey |
| Globe: Venus | Orange radar false colour | Pale yellow-white false colour and haze, as Venus looks from space (the surface is still radar) |
| Globe: Titan | Orange tint and haze too vivid | Muted tan-orange |
| Globe: Mercury | Enhanced-colour mosaic shown as is | Saturation cut to 20 % |
| Globe: Jupiter, Mars, Moon, Io, Europa, Saturn | Close enough to their sources (Saturn's map is a stylised texture, as its credit says) | None |

Targets for Mars, Titan and Venus are reference knowledge (rover sky images, Cassini natural colour, spacecraft
views of Venus), not pixel matches.

**Not audited:** the `/view/jupiter` still (a Blender render with an indigo sky), the `/drift` scene and the lit-puff
Station (`?look=puffs`). They keep their older art colours.
