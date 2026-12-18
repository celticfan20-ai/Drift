# Layout system and iOS notes

## The rules (src/styles/layout.css, src/lib/viewport.js)
* **`.stage`** (also applied to `.v-root`, `.globe`, `.app`, `.st-root`, `.lab`): `position: fixed; inset: 0`, **no `vh` heights**. `min-height` carries `100vh` → `-webkit-fill-available` → `100lvh` as old-WebKit fallbacks only.
* **`--app-h`**: set by `startViewport()` **only in the installed app** (`navigator.standalone` / `display-mode: standalone`) from `screen.height` (landscape: `screen.width`), because there `100vh/dvh/lvh` and sometimes `innerHeight` come out a few dozen px short of the physical screen (a black bar under the picture). In Safari it stays `auto`, so `inset: 0` follows the collapsing toolbar.
* **`.topbar` / `.bottombar`**: padding uses `env(safe-area-inset-*)` (never content under the Dynamic Island or home indicator), `max(var(--gutter), safe-left/right)` sideways. The same pattern everywhere: back, title, actions. Below 400 px the gaps and gutters tighten so back + six round buttons fit an iPhone SE / mini (375).
* Tap targets are >= 44 px (real size, or a `::after` hit slop the audit understands).
* Screens that scroll (Home, Now, Perf) scroll inside their own box; the page itself never scrolls (`overflow: hidden` on html/body).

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
Open any URL with `?debug` (it stays on for the session; tap the green box to switch off). It shows the build, route, `innerWidth x innerHeight`, `visualViewport`, screen size, DPR, safe-area insets, standalone yes/no, `--app-h`, and live/pending/created WebGL contexts. A screenshot of it tells us what iOS is doing.

## Audit
`npm run build && node scripts/layout-audit.mjs [--shots] [--label=after] [--browser=webkit]` loads every screen (Home top/mid/bottom, Drift, Station + readouts, Globe Mars/Jupiter/Saturn/Moon/Titan, View Jezero/Gale/Jupiter, Now, Perf, Style) at 375x667, 393x852, 440x956 and 440x894 (installed-app viewport) and fails on overlapping controls, controls cut off by the screen edge, horizontal overflow, taps under 44 px and controls under the notch / home bar. Screens go to `docs/screens/layout/<label>/`. `--browser=webkit` needs `npx playwright install webkit`; where the network blocks the download the script prints SKIP and exits 0.
