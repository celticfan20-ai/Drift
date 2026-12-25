import { panoPlace } from './PanoPlace.js'
import { onWorld } from './onWorld.js'

const P = '/watch/places/apollo/', DATE = new Date(Date.UTC(1969, 6, 21, 3, 30)), W = onWorld({ world: 'moon', site: { lat: 0.674, lon: 23.473 }, sun: [88, 14.5], days: 1, disc: 'earth' })
export default panoPlace({
  ground: { front: `${P}front.webp`, back: `${P}back.webp`, depth: `${P}depth.webp`, sizes: [[5632, 3604], [4608, 1134]], box: [275, 375, -34, 30] },
  look: [325, 2, 74], high: 88, maxZoom: 5, milky: 0, reach: 0.04, glow: 0.03, stars: { gain: 0 }, when: () => ({ date: DATE }), frame: W.frame,
  views: [{ id: 'stay', look: [325, 2, 74] }, { id: 'earth', look: [273, 57.5, 13] }],
  disc: { tex: `${P}earth.webp`, k: 1.7, dark: 0.0004, air: [0.20, 0.42, 0.95, 0.012], at: (s) => W.disc(s) },
  back: true, glsl: `const vec3 SUN=vec3(.9675,.0338,.2504);
vec3 back(vec3 h,vec3 c,inout float hide){ float d=acos(clamp(dot(h,SUN),-1.,1.)); return c+vec3(1.,.985,.95)*(9.*(1.-smoothstep(.0046,.0046+uPx,d))+.7*exp(-d/.012)+.07*exp(-d/.08)+.015*exp(-d/.35)); }`,
  title: 'Tranquility Base, the Moon', light: 'July 20, 1969', line: 'Apollo 11, as Neil Armstrong saw it', still: 'Tap the lander, the astronaut or the ground. Look up for Earth.',
  facts: [
    { name: 'Buzz Aldrin', at: [322.6, -2], r: 34, fact: 'Unpacking two experiments from the side of the lander. One was a mirror that still sends laser light back to Earth today, which is how we know the Moon moves away about an inch and a half every year.' },
    { name: 'Eagle', at: [325.5, 14], r: 120, fact: 'The lunar module, 23 feet tall. The upper part flew the two men back up to Michael Collins in orbit. The lower part, on its gold legs, is still standing here.' },
    { name: 'Gold foil', at: [331, 4], r: 50, fact: 'Thin plastic film coated with aluminum, many layers deep. It kept out heat and cold. The amber color is the plastic itself.' },
    { name: 'A rock', at: [325.4, -13.4], r: 44, fact: 'The men brought home about 47 pounds of rock and dust from here. The rocks turned out to be lava, around 3.6 billion years old.' },
    { name: 'Footprints', at: [331, -16], r: 60, fact: 'With no wind or rain, prints like these can last for millions of years. Only tiny meteorites slowly wear them away.' },
    { name: 'The Sun', at: [88, 14.5], r: 60, fact: 'Low in the east. The landing was planned for early morning, when long shadows made craters and boulders easy to see.' },
  ],
  more: (s) => [{ name: 'Earth', r: 70, at: s.discAt?.dir, fact: 'Almost four times wider than the Moon looks from home. From here it never rises or sets, but hangs in the same part of the sky and slowly turns.' }],
})
