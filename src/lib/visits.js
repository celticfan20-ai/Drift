// Which places have been opened on this phone. Only the paths, only here.
const KEY = 'drift.visits'
let seen = null
const load = () => { if (!seen) try { seen = new Set(JSON.parse(localStorage.getItem(KEY) || '[]')) } catch { seen = new Set() } return seen }
const clean = (p) => p.replace(/\/+$/, '') || '/'
export const wasAt = (path) => load().has(clean(path))
export function visit(path) { if (window.__quickTest) return /* the tester is not you */; const s = load(), p = clean(path); if (s.has(p)) return; s.add(p); try { localStorage.setItem(KEY, JSON.stringify([...s])) } catch { /* private mode: for this visit only */ } }
