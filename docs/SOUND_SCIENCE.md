# Sound science

What each world sounds like in Drift, and how much of it is known. All of it is synthesized in the browser from filtered noise and a few tones (`src/audio/`). There are no recordings in the app.

- **Measured**: an instrument recorded it on that world.
- **Modeled**: worked out from physics and typical conditions.
- **Artistic**: chosen because it is calm or fits. No evidence either way.

Every world is played far louder than, or at a different level from, what an ear there would get. Loudness between worlds is **artistic**.

| World | Speed of sound | Air density | Basis |
|---|---|---|---|
| Mars | about 240 m/s | about 0.02 kg/m³ | speed measured, density typical |
| Venus | about 410 m/s | about 65 kg/m³ | modeled from the surface temperature and pressure |
| Titan | 194 m/s | about 5.4 kg/m³ | speed measured, density modeled |
| Jupiter | about 930 m/s | about 0.17 kg/m³ | modeled near 1 bar, 165 K |
| Saturn | about 870 m/s | about 0.19 kg/m³ | modeled near 1 bar, 134 K |
| Uranus | about 600 m/s | about 0.4 kg/m³ | modeled near 1 bar, 76 K |
| Neptune | about 590 m/s | about 0.45 kg/m³ | modeled near 1 bar, 72 K |
| Moon, Mercury, Io, Europa | none | practically none | no sound |

Modeled speeds use c = √(γRT/M), good to roughly 5 to 10%.

## Mars
- **Measured:** Perseverance's microphones recorded wind, the rover and the Ingenuity helicopter. Sound got louder with the wind. Speed of sound near 240 m/s, about 10 m/s faster above 240 Hz than below. Strong damping of high pitches by carbon dioxide; NASA says high-pitched sounds are lost completely at 8 m [1, 2]. A dust devil that crossed the rover was recorded with grains striking it [3].
- **Modeled:** loudness, pitch, gust rate and dust ticks follow the wind speed shown in the app: the latest rover reading when there is one, otherwise a typical value for the hour.
- **Artistic:** the exact ceiling (1.5 kHz), when gusts and ticks come, and playing it loud enough to hear.

## Venus
- **Measured:** the Groza-2 microphones on Venera 13 and 14 covered 400 to 2500 Hz. The wind noise gave estimates of 0.35 to 0.57 m/s [4]. They also picked up the landers' own noises.
- **Modeled:** very dense air and slow wind, so slow, heavy swells and little high pitch.
- **Artistic:** the deep rumble. The microphones could not hear below 400 Hz, so nobody knows whether it is there.

## Titan
- **Measured:** Huygens carried an acoustic sensor down in 2005; the "sound of Titan" ESA released is a laboratory reconstruction from its data [5]. Speed of sound at the surface: 194.0 m/s [6]. The probe's sound pulses faded after landing, perhaps because of vapor from damp ground [7].
- **Modeled:** a soft breeze at about 0.5 m/s. Rain near the equator is rare: Cassini saw one large storm, in September 2010, about a year after the equinox [8]. The app allows a short shower only in the two years after an equinox (2009, 2025, 2039), about once in 17 minutes of listening.
- **Artistic:** the drips, how often they fall and how a methane drop sounds. A shower that often is far more than one storm suggests.

## Jupiter and Saturn
- **Measured:** no sound. Lightning is real on both: Juno sees it on Jupiter, mostly at high latitudes [9]; Cassini photographed it on Saturn near 35° north and south [10].
- **Modeled:** thunder arrives distance ÷ speed of sound after its flash. Near thunder is louder and less muffled.
- **Artistic:** the distance (3 to 12 km), how often it strikes at these two places, and the character of the thunder. Real flashes are likely much deeper and farther, so thunder might never reach you. The wind is loud by choice: floating along with it, you would hear much less.

## Uranus and Neptune
- **Measured:** no sound. Voyager 2 picked up radio signals that were probably lightning at Uranus and possibly at Neptune, but no flash was seen at either [11]. So: no flashes and no thunder.
- **Modeled:** Neptune's wind is the strongest in the app and Uranus's the gentlest of the giants, following their measured cloud speeds.
- **Artistic:** the cold, thin tone. Physics does not say the wind would sound thin.

## Moon, Mercury, Io and Europa
- **The real sound is silence.** The Moon, Mercury and Europa have practically no air, and Io's sulfur dioxide is far too thin to carry sound you could hear.
- **Artistic:** a very quiet hum of fans and pumps inside a suit. It is optional, and switching it off is remembered separately from the wind on other worlds.

## Drift float (Jupiter)
A musical drone with wind and distant thunder, for winding down. It is **artistic** throughout.

## Playing it on an iPhone
- Browsers only allow sound after a tap. The first tap unlocks it for the whole visit.
- By default iPhones mute web audio when the silent switch is on [12]. When you turn Sound on, the app asks for "playback" through the Audio Session API [13], which Safari 16.4 and later should honor even in silent mode. It also means other apps' audio may pause. On older versions the switch mutes the app.
- **Not tested on a real iPhone.** Simulators and headless browsers do not have the switch.
- Phone speakers play little below about 250 Hz, so each world has some middle pitches too. Headphones give the full depth.

## Sources
1. Maurice et al. 2022, *In situ recording of Mars soundscape*, Nature. https://doi.org/10.1038/s41586-022-04679-0
2. NASA/JPL, *What sounds captured by NASA's Perseverance rover reveal about Mars*. https://www.jpl.nasa.gov/news/what-sounds-captured-by-nasas-perseverance-rover-reveal-about-mars/
3. Eos, *Perseverance rover records the first sounds of a dust devil on Mars*. https://eos.org/uncategorized/nasas-perseverance-rover-records-the-first-sounds-of-a-dust-devil-on-mars
4. Ksanfomaliti et al. 1982, acoustic wind measurements at the Venera 13 and 14 sites. https://ui.adsabs.harvard.edu/abs/1982SvAL....8..227K/abstract
5. ESA, *Sounds of an alien world*. https://www.esa.int/Science_Exploration/Space_Science/Cassini-Huygens/Sounds_of_an_alien_world
6. Hagermann et al., speed of sound and methane in Titan's atmosphere. https://eprints.soton.ac.uk/55447
7. Lorenz et al., *Silence on Shangri-La*. https://eprints.whiterose.ac.uk/80312/
8. NASA/JPL, *Cassini sees seasonal rains transform Titan's surface*. https://www.jpl.nasa.gov/news/cassini-sees-seasonal-rains-transform-titans-surface/
9. Becker et al. 2020, Nature (Juno, shallow lightning).
10. NASA/JPL, *Cassini sees lightning on Saturn*. https://www.jpl.nasa.gov/news/flash-nasas-cassini-sees-lightning-on-saturn/ and Dyudina et al. https://arxiv.org/pdf/1111.4919
11. Aplin et al. 2020, *Atmospheric electricity at the ice giants*. https://arxiv.org/pdf/1907.07151
12. WebKit bug 237322. https://bugs.webkit.org/show_bug.cgi?id=237322
13. W3C Audio Session draft. https://www.w3.org/TR/2024/WD-audio-session-20241112/

These pages were found and read through search summaries, not all in full.
