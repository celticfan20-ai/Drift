import { IconButton } from './Chrome.jsx'
import { IconSound } from './Icons.jsx'
import { SOUND_WORLDS, isAirless } from '../audio/worlds.js'
import { useMusicState, setSoundVolume, setBalance, soundMul } from '../lib/audio/musicStore.js'
import { claimableSilentSwitch } from '../audio/engine.js'

/** Sound on or off, and how loud, for a scene menu. `snd` is what useSound returned. */
export function SoundRow({ snd, world }) {
  const m = useMusicState(), W = SOUND_WORLDS[world]
  if (!snd.supported) return null
  const vol = (v) => { setSoundVolume(v); if (soundMul(m.balance) < 0.05) setBalance(0.5) } // the balance was all the way over to music
  return (
    <>
      <div className="m-row"><span><b>{isAirless(world) ? 'Suit hum' : 'Sound'}</b><small>{W.menu}</small></span><IconButton label={snd.on ? 'Sound off' : 'Sound on'} on={snd.on} onClick={snd.toggle}><IconSound off={!snd.on} /></IconButton></div>
      {snd.on && <label className="m-row"><span><b>Sound volume</b></span><input type="range" min="0" max="1" step="0.01" value={m.soundVol} onChange={(e) => vol(Number(e.target.value))} aria-label="Sound volume" /></label>}
    </>
  )
}

/** What you hear and why, for the info panel. */
export function SoundNote({ world }) {
  return (
    <>
      <p><b>{isAirless(world) ? 'Sound: none.' : 'Sound:'}</b> {SOUND_WORLDS[world].about}</p>
      <p className="v-small">All sound is made by the app; none of it is a recording. {claimableSilentSwitch() ? 'On this device it is set to play even with the silent switch on.' : 'On an iPhone, if you hear nothing, check that the silent switch is off.'}</p>
    </>
  )
}
