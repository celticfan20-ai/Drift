// Regenerates public/data/mars-latest-*.json from NASA's PDS (what /api/mars-latest does, written to disk).
// Run on a machine that can reach atmos.nmsu.edu:  node scripts/update-mars-snapshot.mjs   (in a proxied sandbox: NODE_USE_ENV_PROXY=1)
import { writeFileSync } from 'node:fs'
import handler from '../api/mars-latest.js'
for (const rover of ['perseverance', 'curiosity']) {
  await handler({ query: { rover } }, { setHeader() {}, status() { return { json: (j) => { if (j.ok) { writeFileSync(new URL(`../public/data/mars-latest-${rover}.json`, import.meta.url), JSON.stringify({ ...j, snapshot: true }, null, 1)); console.log(rover, 'sol', j.sol) } else console.log(rover, 'failed', j.error) } } } })
}
