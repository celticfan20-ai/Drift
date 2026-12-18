import { describe, it, expect, vi } from 'vitest'
import { retryImport, staleChunkReload } from './lazyRetry.js'
const wait = () => Promise.resolve()
describe('lazy import recovery', () => {
  it('retries twice then succeeds', async () => {
    let n = 0
    const f = vi.fn(async () => { if (++n < 3) throw new Error('404'); return 'ok' })
    expect(await retryImport(f, { wait })).toBe('ok')
    expect(f).toHaveBeenCalledTimes(3)
  })
  it('rejects after the retries (stale chunk) and reloads once per minute', async () => {
    const f = vi.fn(async () => { throw new Error('Failed to fetch dynamically imported module') })
    await expect(retryImport(f, { wait })).rejects.toThrow()
    expect(f).toHaveBeenCalledTimes(3)
    const m = {}; const store = { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v } }
    const reload = vi.fn()
    expect(staleChunkReload(store, reload, 100000)).toBe(true)
    expect(staleChunkReload(store, reload, 101000)).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
