import { lazy } from 'react'
import { logError } from './errors.js'

// import() that retries; used by lazyRetry and tested directly.
export async function retryImport(factory, { retries = 2, delay = 350, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let err
  for (let i = 0; i <= retries; i++) {
    try { return await factory() } catch (e) { err = e; if (i < retries) await wait(delay * (i + 1)) }
  }
  throw err
}

// After a deploy an old shell asks for chunk files that no longer exist (404). Reload once so the new
// shell loads; sessionStorage guards against a loop.
export function staleChunkReload(store = typeof sessionStorage !== 'undefined' ? sessionStorage : null, reload = () => location.reload(), now = Date.now()) {
  try {
    const last = Number(store?.getItem('drift.chunkReload') || 0)
    if (now - last < 60000) return false
    store?.setItem('drift.chunkReload', String(now))
  } catch { /* ignore */ }
  reload()
  return true
}

export function lazyRetry(factory) {
  return lazy(async () => {
    try { return await retryImport(factory) } catch (e) {
      logError('chunk', e)
      if (staleChunkReload()) return new Promise(() => {}) // the page is reloading
      throw e
    }
  })
}
