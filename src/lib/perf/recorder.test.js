import { describe, expect, it, vi } from 'vitest'

vi.mock('./instrument.js', () => ({ installInstruments: () => ({ snapshot: () => ({}), uninstall() {} }) }))
vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} })
const { Recorder } = await import('./recorder.js')

describe('Recorder measuring rules', () => {
  it('freeze() stops counting frames', () => {
    const r = new Recorder()
    r.frame(0); r.frame(16); r.frame(32)
    r.freeze()
    r.frame(500); r.frame(1000)
    expect(r.summary(1).frames).toBe(2)
    r.dispose()
  })
  it('idle frames are left out of the frame times and counted separately', () => {
    const r = new Recorder()
    r.frame(0); r.frame(16)
    r.setIdle(true)
    r.frame(100); r.frame(166); r.frame(233)
    r.setIdle(false)
    r.frame(300); r.frame(316)
    const s = r.summary(1)
    expect(s.idleFrames).toBe(3)
    expect(s.hitches).toBe(0)
    expect(Math.max(...[s.p99Ms])).toBeLessThan(50)
    r.dispose()
  })
})
