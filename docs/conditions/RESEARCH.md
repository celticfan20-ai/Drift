# Conditions — research notes

Confidence: **H** = published measurement or documented fact I read this session, **M** = standard reference value / review paper, consistent across sources but not re-read this session, **L** = my rough reading or a deliberate simplification. Anything tagged L in the app is shown as TYPICAL or ESTIMATED, never as a measurement.

How this was done: the PDS pages below were read through a search/fetch tool (NASA hosts were blocked at first; atmos.nmsu.edu was then allowed and the MEDA/REMS files were read directly, see the "Verified later" section). Planetary climatology values are standard reference knowledge written from memory and flagged M/L. Nothing here was measured by us.

## Tag semantics used in the app
- **LIVE**: computed from the real clock now (local solar time, Sun elevation, season/Ls). It is a calculation, not a weather measurement.
- **LATEST**: the most recent real measurement, shown with its date and age. Only Mars rovers can ever have this.
- **TYPICAL**: climatology for the season and local time. Not today's weather.
- **ESTIMATED**: a model guess (e.g. surface temperature from Sun elevation).

## Mars — what exists and how to get it

### Perseverance / MEDA (PDS4 bundle `mars2020_meda`)
- Bundle root: `https://atmos.nmsu.edu/PDS/data/PDS4/Mars2020/mars2020_meda/` (mirror host `pds-atmospheres.nmsu.edu`). Collections: `data_raw_env`, `data_partially_processed_env`, `data_calibrated_env`, `data_derived_env`, `data_skycam`. **H**
- Files are ASCII CSV, one sensor per file, **one sol per file**, plus a PDS4 XML label. Names like `WE__1945___________DER_PS__________________P01.CSV` (sol, level, sensor, version `P01`); highest version wins. Derived level has Pressure (`PS`), Humidity (`RHS`), TIRS, Wind (`WS`), and `ANCILLARY`. Air temperature (`ATS`) is only at calibrated level. **H**
- Directory layout: `data_derived_env/sol_1860_1979/sol_1945/<files>`; sol blocks are 90–120 sols wide. **H**
- Sizes: PS ~1–3.5 MB per sol, TIRS 2–5 MB, ancillary 2–7 MB. Too big to pull in a phone page uncompressed; a server-side summariser is the sensible design. **H**
- Pressure CSV columns (as used by an independent open-source processor reading the real files): `SCLK, LMST, LTST, PRESSURE, PRESSURE_UNCERTAINTY, TRANSDUCER`; pressure in pascal. Missing values are empty or a sentinel (readme says 9999999999; that processor treats 999999999). **M** (second-hand; label XML not read).
- Cadence: baseline is 12 hours of each sol at 1 Hz, even hours on even sols and odd hours on odd sols, so a full diurnal cycle needs 2 sols. Wind data before sol 36 and humidity before sol 63 are not reliable. **H** (bundle readme)
- **Release latency**: at the time of research (today 2026-12-17) the derived collection was last modified **2026-12-08** and its newest sol directories are **sol 1979** (≈ mid-Sept 2026). That is a ~3-month lag between measurement and public release, and releases come in batches (a previous release folder dated 2024-12-24 exists on pds.nasa.gov). The calibrated collection was last modified 2026-04-06 and is older still. **H**
- Per-product index logs exist as CSVs (e.g. `.../PERSEVERANCE/logs/TIRS_Derived.csv`) with columns incl. start/stop time, sol, Ls, Mars Year; they let a tool find the newest sol without crawling. **H** (seen via search; not tested for freshness)
- **CORS / browser access: none** (checked later, see below). Plan used: a Vercel serverless route fetches and summarises. **H**

### Curiosity / REMS (PDS3 volume `mslrem_1001`, and PDS4 `msl_rems`)
- Page: `pds-atmospheres.nmsu.edu/.../MARS/curiosity/rems.html` says REMS data run "Aug 7 2012 (Sol 1, Ls 151.0, MY 31) to **March 22, 2025 (Sol 4488, Ls 60.1, MY 38)** [ongoing]"; the ENVRDR catalog lists STOP_TIME 2025-11-05 with release 2026-03-17; the MODRDR catalog lists STOP_TIME **2026-07-28** with release date **2026-12-07**. So REMS is also released in batches, ~4–5 months behind. **H**
- ASCII comma-delimited tables, one sol per product; time columns REMS clock, LMST, LTST; then wind, ground temp, air temp, UV, humidity, pressure. MODRDR has the corrected, recommended values. Unknown values are `UNK` or `NULL`. Baseline is 5 minutes every hour at 1 Hz plus longer samples. **H**
- Wind sensor on Curiosity was damaged early (sol ~1491) and wind is modelled at MODRDR level. **M**
- CORS/browser access: none, same server-side summary. Fixtures are real subsamples (see below).

### Verified later the same day (atmos.nmsu.edu was allowed for this session; all **H**, read from the real files)
- Directory listings and XML labels are reachable and fast. Large CSV/TAB downloads from the archive sometimes reset the connection ("empty reply"); retries work. A MEDA sol file is 1–7 MB, a REMS RMD sol file ~13 MB.
- **No CORS**: the archive replies without any `Access-Control-Allow-Origin`, so a browser cannot read it directly. A server-side route (`api/mars-latest.js`) is required.
- Perseverance, latest released sol: **1979** (≈ 2026-09-14), derived and calibrated collections both. Pressure: `DER_PS` columns `SCLK,LMST,LTST,PRESSURE,PRESSURE_UNCERTAINTY,TRANSDUCER`. Air temperature: calibrated `CAL_ATS` columns `SCLK,LMST,LTST,ATS_LOCAL_TEMP1..5` (K). **There is no wind file (`DER_WS`/`CAL_WS`) for recent sols**: sol 1979 derived holds only ANCILLARY, PS, RHS, TIRS, so Perseverance wind is not available. TIRS derived is irradiance, not air temperature. No dust-opacity product is published in these collections.
- Real values: sol 1900 pressure 713–731 Pa; air temperature 186–216 K over the 00:00–10:46 hours measured. Sol 1979 whole-sol: 672–705 Pa, 195–253 K.
- Curiosity, latest released sol: **4967** (≈ 2026-07-27; PDS3 volume `mslrem_1001/DATA/SOL_04844_04967/SOL04967/`, MODRDR file `RME_<scet>RMD<sol>0000000_______P1.TAB`, 40 comma columns, header-less; order in `LABEL/MODRDR6.FMT`). Values: air temperature 200–269 K (`AMBIENT_TEMP`), pressure 740–818 Pa, wind `-999` (no valid wind at that sol).
- Release lag: Perseverance ≈ 3 months, Curiosity ≈ 4.5 months behind today. After 240 days the app says "no recent rover data".
- Calibration of TYPICAL against these real files: the first draft over-estimated pressure by ~7–10% (Jezero mean 740 → 695 Pa; Gale 830 → 760 Pa). Temperature curves were within ~5 K of the measured values.

### Still NOT verified
- Perseverance wind and dust opacity from other archive products (SkyCam tau products exist but are images, not summarised here).
- That REMS wind is ever valid in recent files (it is `-999` throughout sol 4967).

### Mars climatology (TYPICAL values)
Seasons by solar longitude Ls: 0 = northern spring equinox, 90 = northern summer solstice (aphelion), 180 = autumn equinox, 270 = southern summer solstice (near perihelion).
- **Dust storm season**: roughly Ls 180–360 (southern spring/summer), when Mars is nearer the Sun. Regional "A", "B", "C" storms cluster near Ls 190–215, 225–260 and 305–330; global storms (1971, 1977, 1982, 1994, 2001, 2007, 2018) began between Ls ~185 and ~270 and are not predictable. **M**
- **Dust optical depth (column, visible)**: background 0.3–0.6 in Ls 0–150 ("aphelion cloud belt" season, clearer), rising to 0.6–1.0 in Ls 180–360 on typical dusty-season days, > 2 in regional storms, 4–10 in global storms. At Gale/Jezero latitude and altitude values ~0.4–0.5 clear season and ~0.7–1.0 dusty season are typical. **M**
- **Pressure**: seasonal CO2 condensation cycle gives ±~12% about the mean. Surface pressure is lowest near Ls ~150 and has a main maximum near Ls ~250–270 and a secondary one near Ls ~330–360 (Viking Lander record; REMS and MEDA confirm). Gale (elev ≈ −4.4 km) ≈ 700–920 Pa; Jezero (≈ −2.6 km, but measured lower than Gale) ≈ 690–780 Pa. Diurnal pressure tide ±~5%. **M**
- **Air temperature**: Gale/Jezero near-surface (1.5 m) air temperature swings ~70–90 K per day: night minimum ~ −85…−75 °C near 04–06 LMST, afternoon maximum ~ −10…0 °C near 13–15 LMST in warm season; cooler by ~15–25 K at Ls 90–140 (cold, clear season) than at Ls 250–330. REMS full range over years is about 170–290 K. **M**
- **Wind**: calm pre-dawn (1–3 m/s), strongest around mid-late afternoon with typical 5–10 m/s and gusts to ~20+ m/s; Jezero typical hourly mean ~4–7 m/s by day. Winds measured by MEDA show strong local crater-circulation effects. **M/L**
- **Dust devils**: seen by Perseverance throughout the day with a broad peak around local noon to early afternoon, and more frequent in the warm dusty season. **M**
- **Earth comparison**: a night at Jezero is like inner Antarctica in winter (≈ −80 °C); but the air is less than 1% of Earth's, so a 10 m/s wind pushes with a hundredth of the force. Pressure ≈ 0.6–0.9% of sea level, similar to ~35 km altitude on Earth. **H**

## Venus (measured by probes; no weather station is operating)
- Surface: 737 K (464 °C), 92 bar (Venera/Pioneer Venus/Magellan). Almost no diurnal change at the surface. **H/M**
- Profile (VIRA model, Seiff 1985): 50 km ≈ 1.07 bar, 350 K; 55 km ≈ 0.53 bar, 300 K; 60 km ≈ 0.2 bar, 263 K; 70 km ≈ 0.04 bar, 230 K; 100 km ≈ 2×10⁻⁴ bar, ~175 K. Roughly 1 bar at 50 km, 1 bar level is Earth-like temperature at ~55 km. **M**
- Clouds: main sulfuric-acid cloud deck ~48–70 km (lower 48–51, middle 51–57, upper 57–70), tops ~70 km; haze above and below. **M**
- Winds: superrotation, ~100 m/s (≈ 4-day circuit of the planet) at cloud tops (~65–70 km), declining to ~1 m/s or less at the surface. About 60 m/s at 50 km, 5–10 m/s at 20 km. Surface winds ~0.3–1.5 m/s (Venera landers). **H/M**
- Variability: cloud-top winds vary by ~10–20 m/s over years (Akatsuki, Venus Express). **M**
- Weather at ground: effectively none. Constant "hot, crushing, still".

## Jupiter
- Zonal wind profile: Voyager/Cassini/Hubble combined; app already ships it in `src/lib/astro/station.js` (`zonalWind`). Equatorial jet ~100 m/s east, NTrZ jet ~140 m/s at 23°N, alternating belts. Measured at cloud tops (~0.5–1 bar). **H** (Porco 2003; Planetary Society figure)
- Temperature/pressure: 1 bar ≈ 165 K; 0.1 bar ≈ 110 K at tropopause; 5–7 bar water cloud ~270–290 K; ~22 bar Galileo probe end ~ 430 K. Scale height ~27 km. **H/M** (see docs/station/RESEARCH.md)
- Seasons: tilt only 3.1°, orbit 11.86 yr, so seasons are weak; local day ≈ 9.93 h. Interior heat is comparable to sunlight, so temperature barely varies by time of day. **H**
- Lightning: Juno sees lightning mostly poleward of ~±35° (mid to high latitudes), with few flashes at the equator — contrary to Earth. Rates: tens of flashes per second planet-wide. **H/M** (Brown et al. 2018; Becker 2020)
- Changes: Great Red Spot shrinking, NEB/SEB fades and revivals; belts change colour. These are not predictable and not shown as live.

## Saturn
- Year 29.46 Earth years; tilt 26.7°. Northern spring equinox 2009-08-11 (Ls 0°), northern summer solstice 2017-05-24 (Ls 90°), autumn equinox 2025-05-06 (Ls 180°), southern summer solstice ~2032. Ls from orbital position, computed in the engine. **H** (Cassini mission dates)
- Winds: equatorial jet ~ 400–430 m/s eastward (Cassini, higher than Voyager; at 1 bar level, altitude dependent), alternating jets to ±~60°. North polar hexagon: ~ 14,500 km wide, rotation period ~10 h 39 m, jet ~100 m/s at ~ 75°N; hexagon persists since Voyager (1981); polar vortex at centre. **H/M**
- Temperature: 1 bar ≈ 134 K; 0.1 bar ≈ 82 K. **M**
- Storms: great white storms ~ every 30 years (1876, 1933, 1960, 1990, 2010–11). Not predictable. **H**

## Titan
- Surface 93.7 K (−179 °C), 1.467 bar (Huygens, 14 Jan 2005). Day/night surface variation ≲ 1 K; pole-equator ~ 3 K. **H**
- Season: Saturn's year. Northern spring equinox 2009-08, summer solstice 2017-05, autumn equinox 2025-05 (Ls 180°). Methane cloud seasons: summer-hemisphere cloud outbreaks near southern summer poles (Ls ~270–330) and northern summer (~Ls 60–120); both observed as the clouds have moved in latitude since ~2004. **M**
- Winds: surface < 1 m/s (Huygens ~0.3–1 m/s), stratospheric winds ~ 100 m/s superrotation (Huygens + Cassini). Mid-troposphere 5–30 m/s. **H/M**
- Rain/methane lakes: rare surface rain on Titan; lakes near poles (Kraken, Ligeia). **M**
- Local day = 15.95 Earth days (tidal lock). Sunlight ~1% of Earth at the surface (Huygens), because of the haze: dusk-like. **M**

## Moon
- Equatorial surface temperature ~ 390 K (≈ +117 °C) at noon, ~ 95–100 K at night (Diviner); polar permanently-shadowed craters ≈ 25–40 K. **H**
- Rough model: T_surface ≈ 100 K at night and ≈ 390 K · (cos zenith)^¼ in daytime (equilibrium with ε≈0.95 and albedo ~0.12). The real surface lags and varies with soil. ESTIMATED. **M/L**
- Day length = 29.53 d.

## Mercury
- Day side ~ 700 K (430 °C) at perihelion subsolar point, night ~ 100 K (−173 °C); polar craters have water ice below ~ 100 K. Surface equilibrium temperature uses the same ¼-power law; scaled by 1/√ distance. Rotation 58.6 d with a 3:2 resonance, a solar day of 176 days. **H/M**
- No atmosphere worth speaking of (exosphere ~ 10⁻¹⁴ bar).

## Uranus / Neptune
- Uranus: 1 bar ≈ 76 K, 0.1 bar ≈ 53 K (Voyager), tilt 98°, season 84 years; equinox 2007, northern spring now. Neptune: 1 bar ≈ 72 K, 165 yr season, strongest winds in the solar system ≈ 250 m/s (Great Dark Spot and equatorial retrograde jet ~ 400 m/s, measured by Voyager; Voyager 2 only flyby, 1986 and 1989). **H/M**
- Wide uncertainty: values come from one flyby each plus Hubble/Keck. Shown with a ± range and always TYPICAL.

## Hubble OPAL
- OPAL annual campaigns (Simon et al.) catalogue year-to-year changes in Jupiter, Saturn, Uranus, Neptune cloud features. They are images, not live, and not used in the UI numbers except as a reminder: **belts and storms change**, so values on these four are climatology.
