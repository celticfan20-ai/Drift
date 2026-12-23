import { WorldViewer } from './WorldViewer.js'
import { CloudDeck } from './clouds.js'
import { gasLight, GAS } from './light.js'
import { gasBgFrag } from './shaders.js'

const L = { gas: true, discK: 0.9 }
/** Among the cloud tops of Saturn, Uranus or Neptune: the same viewer, with clouds where the solid worlds have ground. */
export class GasViewer extends WorldViewer {
  get L() { return L }
  _bgFrag() { return gasBgFrag }
  _makeGround(share) { const g = new CloudDeck(this.renderer, this.world, share); g.onStrike = (p) => this.onStrike?.(p); return g }
  setCalm(c) { super.setCalm(c); this.ground.calm = c }
  _model(alt) { return gasLight(alt, GAS[this.world]) }
}
