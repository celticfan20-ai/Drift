import { WorldViewer } from './WorldViewer.js'
import { CloudDeck } from './clouds.js'
import { gasLight, GAS } from './light.js'
import { gasBgFrag } from './shaders.js'

const L = { gas: true, discK: 0.9 }
/** Among the cloud tops of Saturn, Uranus or Neptune: the same viewer, with clouds where the solid worlds have ground. */
export class GasViewer extends WorldViewer {
  get L() { return L }
  _bgFrag() { return gasBgFrag }
  _makeGround(share) { return new CloudDeck(this.renderer, this.world, share) }
  _model(alt) { return gasLight(alt, GAS[this.world]) }
}
