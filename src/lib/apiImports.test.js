import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

// /api/iss once failed on every request because a shared file pulled in astronomy-engine, which does not load on the server.
// Tests did not see it, because Vitest loads that package differently.
const packagesOf = (file, seen = new Set()) => {
  if (seen.has(file)) return []
  seen.add(file)
  const from = [...readFileSync(file, 'utf8').matchAll(/^\s*(?:import|export)\b[^'"\n]*['"]([^'"]+)['"]/gm)].map((m) => m[1])
  return from.flatMap((f) => (f.startsWith('.') ? packagesOf(resolve(dirname(file), f), seen) : f.startsWith('node:') ? [] : [f]))
}

describe('server routes', () => {
  for (const f of readdirSync('api').filter((n) => n.endsWith('.js'))) {
    it(`api/${f} loads without any package`, () => expect(packagesOf(resolve(join('api', f)))).toEqual([]))
  }
})
