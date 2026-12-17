# Station (Jupiter) — research notes

Confidence: **H** = published measurement, **M** = model/review or consistent across sources, **L** = my reading/rough, treat as invented-within-bounds.
Web searches done for this file are linked; the rest is standard reference knowledge, flagged M/L where I could not re-verify in this session.

## Galileo probe (7 Dec 1995)
- Entered at ~6°N inside the south edge of a 5-µm "hot spot" (a dry, low-cloud region). **H** [JPL: probe suggests reappraisal](https://www.jpl.nasa.gov/news/galileo-probe-suggests-planetary-science-reappraisal/)
- Found a drier atmosphere than expected; no thick three-tier cloud structure. The nephelometer saw tenuous cloud and sparse particles down to ~0.55 bar (ammonia level), only a thin NH4SH cloud, no significant water cloud. **H** (same + [NSSDC probe text](https://nssdc.gsfc.nasa.gov/planetary/text/gal_probe_conf.txt))
- Zonal wind increased with depth to ~4 bar then stayed ~150-170 m/s down to 22 bar. **H** (but may reflect hot-spot dynamics, not global).
- Galileo orbiter imaging: ammonia clouds near-ubiquitous at ~0.75 ± 0.25 bar. **H**
- Deepest level 22 bar; ~1 bar temperature ~165 K (Voyager radio occultation/Galileo ASI, 1 bar ≈ 166 K). **H/M**
- Implication for Station: the probe site is *unusually clear*; the Station site (EZ/NEB boundary, plumes) is a *cloudier* neighbour, so ammonia deck and towers are appropriate. Deep decks are plausible but seen only in gaps.

## Juno
- **Shallow lightning** originates in ammonia-water-solution clouds, not water clouds; storms loft water-ice crystals up to ~25 km above the water clouds where ammonia melts them (T < −88 °C). **H** [NASA/JPL, Becker et al. 2020](https://www.jpl.nasa.gov/news/shallow-lightning-and-mushballs-reveal-ammonia-to-nasas-juno-scientists/)
- **Pop-up clouds** are bright towers ~50 km wide and (per NASA captions) up to ~50 km high; they cast shadows on lower decks, which is used to measure layer separation. **M** (image-team captions, not a paper) [PIA21647](https://www.jpl.nasa.gov/images/pia21647-stormy-day-at-jupiter/), [PIA22687](https://www.jpl.nasa.gov/images/pia22687-jupiters-swirling-cloudscape/), [PIA25031](https://www.jpl.nasa.gov/images/pia25031-giant-storms-and-high-clouds/), [PIA24041](https://www.jpl.nasa.gov/images/pia24041-when-jupiters-clouds-pop-up/)
- MWR: ammonia depleted/variable to ~30+ bar, EZ is ammonia-rich plume region; winds reach ~3000 km depth (gravity). **M**
- GRS: peak collar wind ~120-150 m/s, depth ~300-500 km, the vortex is ~1.3x Earth wide. **M**

## Winds by latitude (cloud level)
- Combined Voyager/Cassini/Hubble profile: [Planetary Society figure](https://www.planetary.org/space-images/zonal-winds-at-jupiter); Cassini profile Porco et al. 2003. **H**
- Equatorial jet (EZ, ~0-6°N) eastward ~100 m/s; NEB just north has weak westward shear at ~10-16°N; the NEB-S edge (7°N) is a strong cyclonic/anticyclonic shear region with eastward jet at ~7°N ~ 100-140 m/s depending on analysis (Beebe et al. 2011 suggest higher; treat as range). **H/M** [Choi et al. on hot spots and plumes at 7°N](https://arxiv.org/pdf/1302.0277)
- NTrZ jet at 23°N ~140 m/s (the strongest). **H**
- Station uses: mean flow +100 m/s east at 7.5°N; shear ~ +/-0.0004 /s-ish across the field of view (tens of m/s per 1000 km across belt/zone). **L** for the gradient (estimated from the profile slope).

## Structure and scales
- Scale height ~27 km at the 1 bar level (H₂/He at ~165 K, g ≈ 24.8 m/s²: H = RT/(μg) with μ ≈ 2.22 g/mol → ~26 km). **H/M**
- Cloud decks (equilibrium condensation, solar abundance): NH3 ice ~0.5-0.8 bar (~130-150 K), NH4SH ~2-2.5 bar (~200-230 K), H2O ~5-7 bar (~270-290 K). **M** [Atreya et al. via arXiv:2012.06740](https://web3.arxiv.org/pdf/2012.06740) (condensation-model summary)
- Altitude convention: 0 km = 1 bar; 0.5 bar ≈ +18.7 km (ln 2 × 27); 0.7 bar ≈ +9.6 km; 2 bar ≈ −18.7 km; 5-7 bar ≈ −45 to −52 km. Cloud tops observed near 0.4-0.7 bar. **M**
- Haze: upper-tropospheric/stratospheric haze at 200-300 mbar; the red/tan chromophore sits in a thin layer just above the ammonia cloud ("crème brûlée" model, Baines et al. 2019). **M** [Sromovsky/Baines chromophore papers](https://ar5iv.arxiv.org/html/1706.02779), [MUSE chromophore](https://ar5iv.labs.arxiv.org/html/1912.00918)
- Chromophore colour: reddish-tan, absorbs blue/UV; belts are redder (thicker chromophore), zones whiter (ammonia ice bright). **M**

## Light
- Solar irradiance at 5.2 AU = 1361/27.1 ≈ 50 W/m² → 1/27 of Earth. Sun angular diameter 0.0955° at 5.2 AU (~0.1°, Earth 0.53°). **H**
- Rayleigh scattering in H₂/He: cross-section ∝ λ⁻⁴, about 6 times weaker per molecule than air at the same wavelength but the column above 0.5 bar is similar in mass-thickness; sky is a pale blue **above the ammonia clouds** (CH4 absorption makes red absorbed too, so deep blue-greenish tint), no true horizon glow as on Earth because the cloud deck is the floor. **M/L** (computed Rayleigh optical depth ~0.2 at 450 nm above 0.5 bar → tinted but not saturated).
- Methane absorbs red (619, 727 nm...), pushing the sky colour slightly toward cyan-blue. **M**
- Light level during "full day" ≈ 1/27 of Earth full sun but dark-adapted eyes would still see it bright; scene uses exposure adaptation. **L** (artistic exposure).

## Jovian system / ephemeris
- System III 9h55m29.711s. Sun's apparent motion at the site: sub-solar longitude advances ~870.5°/day − orbital (small). Local solar day ≈ 9h55m33s ≈ synodic. **H**
- Io angular size from the cloud tops: Io radius 1821.6 km at 421,800 km from Jupiter's centre (~351,900 km from the cloud tops at the sub-Io point) → ≈ 0.59° across (about 6x the Sun). Europa ≈ 0.26°, Ganymede ≈ 0.43°, Callisto ≈ 0.29°. **H** (computed in `src/lib/astro/jovian.js`)
- Moon eclipses: Io shadow on the cloud tops is ~3,600 km wide; being under it = total solar eclipse (Io ~6× bigger than the Sun). **H** geometry.

## Visual targets (JunoCam in description terms)
- Cumulus-like towers: bright, crisp tops with cauliflower puffs, shadow dark brown-grey on the pale deck; towers ~50 km wide.
- Shadows are *long and soft-edged* when the Sun is low, and sit on a haze-veiled lower deck with a large distance (tens of km).
- Colours: pale cream/white tops, orange-tan in belts, bluer-grey in deep gaps.
- JunoCam images are overhead; at a horizon view you see the deck as a vast, nearly flat, textured plain with towers sticking up, and the curved horizon at 69,911 km radius (horizon at 12 km height is ~1,300 km away).

## What is invented in Station
The exact cloud arrangement, tower positions, wind-field shear gradient across the view, and the sky/haze tint values. All labelled "plausible simulation, not a photograph".
