# Audit, December 23, 2026

Starting point: `e2678200cf0bee7b43b4aa554c6f4932604a694c` (v0.21.0). Ranked by how much each point matters when using the app. Measured in headless Chromium with software graphics, which is not an iPhone.

## Findings

| # | What | Before | Now |
|---|---|---|---|
| 1 | Scenes ran at full speed behind an open sheet | 30 pictures a second | about 7.5, back to 30 on closing or while a slider moves |
| 2 | Scenes never eased off when left alone | 30 a second for as long as the screen was on | about 20 after a minute without a touch (not in the 60 setting) |
| 3 | The sleep timer kept drawing after it had finished, behind a nearly black screen | late frames slowed but did not stop | drawing stops until a tap |
| 4 | The first screen downloaded the whole 3D library | main file 380 KB compressed | 194 KB; the library (about 188 KB) comes with the first 3D scene |
| 5 | Watch showed kilometres and km/s with US units chosen | metric everywhere in Watch | miles, feet and miles per second |
| 6 | Sheets blurred the moving scene behind them on every frame | blur on a sheet that is nearly solid anyway | no blur, slightly more solid |
| 7 | Mars weather request hung for 60 s and failed (two timeouts logged on December 17) | up to 4 tries of 20 s for each of several files | whole request ends by 24 s, the two files are asked for side by side |
| 8 | While NASA was down the app asked again on every visit | no memory of a failed try | waits 12 hours; the saved reading is shown meanwhile |
| 9 | Some Watch and Stand pictures were downloaded again on every visit | Pleiades, Stand and moon pictures not kept | kept for an hour, then checked |
| 10 | A missing app file returned a web page instead of "not found" | confusing error after an update | a real 404 (tested against Vercel's own route rules, not live) |
| 11 | Black strip at the bottom of Watch and Style, where there is no tab bar | page ended early | full height |
| 12 | The "Tap for music and sound" hint sat on top of open sheets and broke onto two lines | covered the readings | hidden while a sheet is open, one line |
| 13 | Star names crossed the caption in "My sky" | overlapping text | names fade out behind text |
| 14 | Buttons on Now were stacked with a gap; Station showed 24-hour time and the time twice; one Jupiter spot had a half-edited sentence | | fixed |

## Checked and healthy

- Drawing stops completely when the app is in the background.
- Leaving a scene gives back its graphics memory: 0 live graphics contexts after leaving each of Saturn, Station, Jupiter and Drift.
- Jupiter's flat view draws nothing while still.
- Resolution steps down when frames run late and back up when calm. It now compares with the current target speed, so the slower rates above are not mistaken for a slow phone.
- No planet, sky or star colour was changed.
- 29 screens opened at 390x844 and 375x667 with no crash, no failed file and no text off the edge. (Map pins outside the picture are meant to be there.)

## Server use

- **Two server functions**: `/api/mars-latest` and `/api/iss`. Everything else is static files.
- **Held open or retried**: mars-latest could run the full 60 s. Now 24 s at most, with a 30 s hosting limit. iss had 3 tries of 20 s though the app stops waiting at 9 s. Now 8 s at most, with a 15 s limit.
- **Caching**: Mars weather 24 hours (was 6), and up to a week more while a fresh copy is fetched. A partial or failed answer 1 hour (failed was 5 minutes). Timeouts used to be cached not at all. The station track stays at 3 hours, and the app no longer asks again when its own copy is under 3 hours old.
- **Polling**: the only repeat request is the small version file. It was every minute, now every 5 minutes, and never in a hidden tab.
- **Cold start**: loading the code takes 12 ms of processor time for iss and 4 ms for mars-latest. Nothing to gain.
- **Middleware**: none.

## Known and left alone

- The performance lab (`/perf`, 366 KB) is downloaded only when opened.
- Small moon and sun pins at the sky's edge can sit partly outside the picture while turning.
