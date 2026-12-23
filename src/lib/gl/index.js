// Makes the renderer every scene uses. Which contexts are alive is kept in contexts.js (no Three.js there).
import * as THREE from 'three'
import { GLContextError, live, releaseEntry, finish, emit, injectedFailure, countCreation } from './contexts.js'

export { GLContextError, onGLEvent, liveContexts, stats, memory, whenReleased } from './contexts.js'

export function createRenderer(opts = {}, attempts = 3) {
  // never two live contexts: a leftover (scene that forgot to dispose) is force-released now
  for (const en of [...live]) { try { en.renderer.dispose(); en.renderer.forceContextLoss() } catch { /* ignore */ } releaseEntry(en) }
  let err
  for (let i = 0; i < attempts; i++) {
    try {
      if (injectedFailure()) throw new Error('injected WebGL failure')
      const renderer = new THREE.WebGLRenderer(opts)
      if (!renderer.getContext() || renderer.getContext().isContextLost?.()) throw new Error('context is lost')
      const canvas = renderer.domElement
      const en = { renderer, canvas, released: false }
      live.add(en)
      countCreation()
      const origLoss = renderer.forceContextLoss.bind(renderer)
      renderer.forceContextLoss = () => { releaseEntry(en); origLoss() }
      const origDispose = renderer.dispose.bind(renderer)
      renderer.dispose = () => { origDispose() }
      canvas.addEventListener('webglcontextlost', (e) => {
        if (en.released) { finish(en); return }
        e.preventDefault() // allow a restore
        emit('lost', en)
      })
      canvas.addEventListener('webglcontextrestored', () => { if (!en.released) emit('restored', en) })
      return renderer
    } catch (e) { err = e }
  }
  throw new GLContextError('Could not start 3D graphics', err)
}
