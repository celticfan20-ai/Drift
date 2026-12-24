import { photoPlace } from './PhotoPlace.js'

const P = '/watch/places/crab/'
// The pulsar's own light curve in brief: a sharp main flash, then a weaker, wider one 0.4 of a turn later. Slowed 60 times.
const TURN = 0.0338 * 60
export const flash = (t) => { const p = (t / TURN) % 1, g = (c, w) => { const d = Math.min(Math.abs(p - c), 1 - Math.abs(p - c)); return Math.exp(-0.5 * (d / w) ** 2) }; return g(0, 0.034) + 0.5 * g(0.4, 0.055) }
export default photoPlace({
  sky: { ra: 83.633, dec: 22.015, up: 0 }, milky: 0.14, glow: 0.04, spike: 0.55, title: 'Crab Nebula', light: 'What is left of a star', line: '6,500 light years from home', still: 'A real Hubble photograph. The flashing star is slowed down 60 times. Tap it.',
  stars: [{ at: [0.5218, 0.5069], z: 0.5, ci: -0.05, mag: 9, pulse: (t) => -7.6 - 4.4 * Math.log10(0.006 + flash(t)) }],
  views: [{
    id: 'in', photo: `${P}photo.webp`, depth: `${P}depth.webp`, size: [3864, 3864], span: [88, 88], look: [2, 1, 62], deep: 0.24, edge: 10, maxZoom: 2.6,
    facts: [
      { name: 'The pulsar', at: [0.5218, 0.5069], r: 44, fact: 'The crushed heart of the star: more than the Sun’s weight in a ball about 12 miles across. It turns 30 times a second and sweeps two beams past us, so it seems to flash. Slowed down 60 times here.' },
      { name: 'Wisps', at: [0.56, 0.46], r: 50, fact: 'Ripples of light close to the pulsar, where its wind of particles piles up. In real time they move outward at about half the speed of light.' },
      { name: 'Threads of the star', at: [0.42, 0.63], r: 70, fact: 'Gas from the star that blew up, rich in helium, oxygen and sulfur. It is still rushing outward at about 3.4 million miles an hour.' },
      { name: 'The blue haze', at: [0.56, 0.4], r: 60, fact: 'Light from electrons spiralling in a magnetic field at nearly the speed of light. The pulsar powers it by slowing down, a little every day.' },
      { name: 'The southeast lobe', at: [0.33, 0.75], r: 100, fact: 'On 4 July 1054 sky watchers in China wrote down a “guest star” here, near one horn of the Bull. It could be seen in daylight for about three weeks.' },
      { name: 'The far edge', at: [0.75, 0.3], r: 90, fact: 'The cloud is now about 10 light years across, and still growing.' },
    ],
  }],
})
