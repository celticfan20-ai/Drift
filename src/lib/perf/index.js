// Loads every test file in ./tests (they register themselves) and re-exports the registry.
// Only perf code imports this, so nothing of the lab loads for a normal visit except what Runner.jsx pulls in.
import.meta.glob('./tests/*.js', { eager: true })
export * from './registry.js'
