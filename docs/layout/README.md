# Layout: "Direction A: Dock"

One shared layout system in `src/ui/layout/`:

| File | What |
|---|---|
| `AppShell.jsx` | Frame around every screen. Dock on tab screens, none on immersive scenes. `?debug` adds `DebugOverlay`. |
| `Dock.jsx` | Home / Worlds / Now / Weather / More. 5 tabs, 11 px labels, glass blur, bottom safe area, accent dot on the active tab. |
| `MoreSheet.jsx` | Settings (night, frame rate, warmth), Drift float, Perf lab, build stamp + "Check for updates". |
| `TopBar.jsx` | Immersive screens: 44 px back on the left, one options button on the right. |
| `Sheet.jsx` | `Sheet` (modal) and `PeekSheet` (peek / half / full with a pull-up handle). |
| `Screen.jsx` | Scrolling tab screen with title, lede and right-hand actions. |
| `routes.js` | Which paths have a dock (`hasDock`, `isImmersive`, `activeTab`). |
| `layout.css` | Tokens (`--dock-h`, `--dock-space`, `--tap`, safe areas) and every layout class. 100dvh with a 100vh fallback, never 100vh alone. |

Screens: `/` Home, `/worlds` Worlds, `/now`, `/weather` Weather (tab screens). `/station`, `/view/:id`, `/globe/:id`, `/drift`, `/perf` are immersive or tool screens with no dock.

Guardrails (error boundary, lazy retry, update watcher, GL manager, switch storm) were already on main (`src/ui/ErrorBoundary.jsx`, `src/lib/lazyRetry.js`, `src/lib/version.js`, `src/lib/gl/`, `scripts/switch-storm.mjs`); this change adds `/worlds` and `/weather` to the storm and puts the build stamp in More.

## Check

`npm run build && node scripts/shoot-layout.mjs` shoots every screen at 393x852 and 440x894 into this folder and fails on: dock missing on a tab screen, dock shown on a scene, horizontal scroll, controls clipped off-screen, tap targets under 44 px, page errors. `ONLY=home,station` limits it.
