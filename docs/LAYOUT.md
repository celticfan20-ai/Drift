# Layout system and iOS notes

## The rules (src/ui/layout/, AppShell, layout.css)
* **`.shell`** is fixed at `top: 0` with `height: var(--app-h)`. Dock screens (`Screen`: Home, Worlds, Now, Weather) scroll inside their own box, which ends above the dock (`--dock-space`); immersive scenes (Station, Globe, View, Drift, Lab) have no dock and one `TopBar` (back + one actions button). No hard-coded top/bottom offsets.
* **Safe area, one place.** `env(safe-area-inset-top/bottom)` is read only in `tokens.css`, as `--safe-top/--safe-bottom = max(env(), --safe-*-fix)`. The bottom inset is added once: the dock is `--dock-h` (56px, labels centred) + `--safe-bottom`, and nothing under it. `src/lib/viewport.js` sets `--app-h`, `--vp-short` and the `--safe-*-fix` values: in the installed app on iPhone the layout viewport is the status-bar height short of the screen (440x894 on a 956pt screen) and `env()` can read 0, which left a ~75pt dark bar under the dock and the title under the status bar. Full-screen boxes are `top: 0; height: var(--app-h)`, never `inset: 0` / `bottom: 0`. `viewport.test.js` guards this; `npm run test:dock` (Playwright, WebKit + Chromium, 393x852 and 440x894, safe area 59/34 by CSS override, plus an installed-app emulation) checks the dock sits on the bottom edge.
* No `vh` heights for layout. `--app-h` (100vh, then 100dvh) is the fallback only; the scenes that must reach the physical bottom in the **installed app** (Station, Globe) size their boxes from `screen.height` when `navigator.standalone`, because there `100vh/dvh/lvh` and sometimes `innerHeight` come out a few dozen px short of the screen (a black bar under the picture).
* Tap targets are >= 44 px (`--tap`): real size, or a `::after` hit slop that the audit understands.
* The page itself never scrolls (`overflow: hidden` on html/body).

## Safari tab vs installed app (what differs on iOS)
| | Safari tab | Installed (Add to Home Screen) |
|---|---|---|
| Height | toolbars collapse and expand; `dvh` follows, `lvh` is the big one | no toolbars, but `100vh/dvh` can be short of the screen; use `screen.height` (`--app-h`) |
| Status bar | Safari's | `black-translucent` (set in index.html): the page runs **under** it, so `safe-area-inset-top` is mandatory |
| Manifest `display` | ignored for tabs | iOS reads `apple-mobile-web-app-capable`; the manifest says `standalone` (it used to say `fullscreen`, which iOS ignores and other browsers treat differently) |
| JS lifetime | reloads when you navigate | **keeps the old JS in memory until the app is fully killed** → `/version.json` update check (`src/lib/version.js`) |
| WebGL contexts | a handful per page | the same handful; the app keeps exactly one live (`src/lib/gl`) |
| bfcache | restores pages | restores too; `pageshow` triggers the version check |

## Debugging from the phone
Open any URL with `?debug`. A green text block shows the build, route, env() and used safe-area insets, `--app-h`, the dock's measured height and edges (1px pink line at its top, cyan at its bottom), `innerWidth x innerHeight`, `visualViewport`, screen size, DPR, safe-area insets, standalone yes/no and live / pending / created WebGL contexts; the safe-area bands and an outline on every tap target (green >= 44x44, red smaller) are drawn too. A screenshot of it tells us what iOS is doing.

## Audit
`npm run build && node scripts/layout-audit.mjs [--shots] [--label=after] [--browser=webkit]` loads every screen (Home, Home > More, Worlds, Now (top and bottom), Weather + sheet, Drift, Station + sheet, Globe Mars/Jupiter/Saturn/Moon/Titan, View Jezero/Gale/Jupiter, Perf, Style) at 375x667, 393x852, 440x956 and 440x894 (installed-app viewport) and fails on overlapping controls (not scrolling content under the dock, not map pins, not a control behind an open sheet), controls cut off by the screen edge, horizontal overflow, taps under 44 px and controls under the notch / home bar. Screens go to `docs/screens/layout/<label>/`. `--browser=webkit` needs `npx playwright install webkit`; where the network blocks the download the script prints SKIP and exits 0.
