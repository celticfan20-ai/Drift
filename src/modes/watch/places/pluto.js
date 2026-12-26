import { panoPlace } from './PanoPlace.js'
import { onBody } from './farBodies.js'

const P = '/watch/places/pluto/', W = onBody({ body: 'pluto', site: { lat: 10, lon: 288 }, sun: [330, 15.6], days: 13 })
export default panoPlace({
  ground: { front: `${P}front.webp`, back: `${P}back.webp`, depth: `${P}depth.webp`, sizes: [[5632, 2403], [6144, 1864]], box: [18, 168, -34, 30] },
  look: [93, 5, 56], high: 86, maxZoom: 7, milky: 0.022, reach: 0.12, glow: 0.05, stars: { gain: 0.62, cut: 6.6 }, when: W.when, frame: W.frame,
  views: [{ id: 'stay', look: [93, 5, 56] }, { id: 'charon', look: [93, 14.9, 10] }],
  disc: { tex: `${P}charon.webp`, k: 1.5, dark: 0.004, bare: true, at: W.disc }, live(u, s) { u.uMilkyK.value *= Math.min(1, s.stage.look.fov / 30) },
  back: true, over: true,
  glsl: `// thin blue haze in many layers, brightest toward the Sun
float veil(vec3 h){ float z=max(h.z,-.004), l=0.; for(int i=0;i<9;i++){ float k=float(i), c=.012+.021*k+.004*sin(k*2.3); l+=exp(-pow((z-c)/(.0035+.0012*k),2.))*exp(-k*.34)*(.6+.4*sin(atan(h.x,h.y)*(1.+k*.4)+k*1.9)); } return .55*exp(-max(z,0.)/.085)+.16*l; }
vec3 back(vec3 h,vec3 c,inout float hide){ float m=max(dot(h,SUN),0.), v=veil(h)*(.35+2.6*pow(m,6.)); float d=acos(min(m,1.)); vec3 sun=vec3(1.,.985,.95)*(6.*(1.-smoothstep(.0009,.0009+uPx,d))+.35*exp(-d/.0045)+.03*exp(-d/.03)); return c*(1.-.4*exp(-max(h.z,0.)/.1))+vec3(.030,.052,.092)*v+sun; }
vec3 over(vec3 h,vec3 c,float g){ return c+g*vec3(.030,.052,.092)*.30*smoothstep(7.5,10.,log(farOf(vec2(atan(h.x,h.y),asin(clamp(h.z,-1.,1.)))))); }`.replaceAll('SUN', 'vec3(-.4816,.8341,.2689)'),
  title: 'The Charon side of Pluto', light: 'Afternoon', line: 'Charon never moves from this spot', still: 'Charon hangs here day and night. Tap it, the mountains, the ice or the haze.',
  facts: [
    { name: 'Small Magellanic Cloud', at: [94.2, 9.3], r: 34, fact: 'The faint smudge is a small galaxy that circles our own, 200,000 light-years away. The smaller dot of haze beside it is 47 Tucanae, a ball of several hundred thousand stars.' },
    { name: 'Mountains of ice', at: [82, 9], r: 90, fact: 'Water ice, as hard as rock at 380 degrees below zero. New Horizons found peaks like these up to about 2 miles high.' },
    { name: 'Nitrogen ice', at: [96, -18], r: 110, fact: 'A softer ice of frozen nitrogen, with some methane. It slowly evaporates into thin air, which leaves hollows like these, and it flows like a glacier.' },
    { name: 'Blue haze', at: [58, 5], r: 80, fact: 'Fine smoke in about 20 layers, made by sunlight in Pluto’s thin nitrogen air. New Horizons saw it glow blue as it looked back in 2015.' },
    { name: 'Rusty ice', at: [112, 4], r: 60, fact: 'Sunlight turns methane into dark, reddish stuff called tholins, which stains Pluto’s ice.' },
    { name: 'The Sun', at: [330, 15.6], r: 60, fact: 'More than 3 billion miles away, just a brilliant point. Noon here is still about as bright as a well-lit room, hundreds of times brighter than a full Moon.' },
  ],
  more: (s) => [{ name: 'Charon', r: 80, at: s.discAt?.dir, fact: 'Pluto’s big moon, half as wide as Pluto and only 12,200 miles away. It looks seven times wider than our Moon. The two always show each other the same face, so it stays fixed in the sky.' }],
})
