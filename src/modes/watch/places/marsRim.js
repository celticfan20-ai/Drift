import { panoPlace } from './PanoPlace.js'
import { NOISE } from './noise.js'

const P = '/watch/places/mars-rim/'
export default panoPlace({
  ground: { front: `${P}front.webp`, back: `${P}back.webp`, depth: `${P}depth.webp`, sizes: [[5632, 2253], [4608, 1310]], box: [-70, 80, -42, 18] },
  look: [5, -7, 60], high: 80, milky: 0, reach: 0.12, glow: 0.02, stars: { gain: 0 }, alive: 3, when: () => ({ date: new Date() }), frame: () => ({ east: [1, 0, 0], north: [0, 1, 0], up: [0, 0, 1] }),
  views: [{ id: 'stay', look: [5, -7, 60] }, { id: 'along', look: [-52, -5, 62] }],
  back: true, land: true,
  glsl: `${NOISE}
const vec3 SUN=vec3(-.9354,-.1988,.2924);
// a sky full of fine dust: tan all over, paler near the ground, and cool white round the Sun, the opposite of Earth
vec3 sky(vec3 h){ float z=max(h.z,0.), m=clamp(dot(h,SUN),-1.,1.), d=acos(m); vec3 c=mix(vec3(.74,.535,.345),vec3(.36,.232,.137),1.-exp(-z*2.3)); c*=1.+.22*m; c+=vec3(.30,.30,.31)*exp(-d/.16)+vec3(.13,.115,.10)*exp(-d/.55);
  vec2 p=h.xy/(z+.13); float f=fb(p*vec2(.55,1.5)+vec2(uTime*.0016,0.)), g=fb(p*vec2(1.6,5.)+f*1.6+vec2(uTime*.0028,3.)); return c+vec3(.075,.080,.086)*smoothstep(.02,.75,f*.7+g*.55)*smoothstep(.05,.40,z)*(.6+.6*max(m,0.)); }
vec3 back(vec3 h,vec3 c,inout float hide){ hide=1.; float d=acos(clamp(dot(h,SUN),-1.,1.)); vec3 s=sky(h); return mix(s,vec3(1.6,1.57,1.5),1.-smoothstep(.0031,.0031+uPx*1.5,d))+vec3(.5,.5,.5)*exp(-d/.012); }
vec3 land(vec3 h,vec3 L,vec4 g){ float R=farOf(vec2(atan(h.x,h.y),asin(clamp(h.z,-1.,1.)))), t=1.-exp(-max(R-200.,0.)/78000.); vec3 a=sky(normalize(vec3(h.xy,.05)))*vec3(.80,.84,.95); L*=mix(vec3(1.),vec3(1.10,.98,.88),.5); return mix(L,a,t); }`,
  title: 'Coprates Chasma, Mars', light: 'Late afternoon, on a clear day', line: 'On the rim of Valles Marineris', still: 'The far wall is about 60 miles away. Tap it, the floor, the rock or the Sun.',
  facts: [
    { name: 'The far wall', at: [8, -3], r: 90, fact: 'The canyon’s other side, in the haze. Valles Marineris is about 2,500 miles long: on Earth it would reach from New York to Los Angeles.' },
    { name: 'The canyon floor', at: [6, -13], r: 100, fact: 'More than 4 miles below you in places, about four times deeper than the Grand Canyon. It was mostly pulled open as the crust stretched, not cut by a river.' },
    { name: 'Old lava', at: [5, -32], r: 110, fact: 'The high plains here are ancient lava, coated in rust-coloured dust. In the canyon walls the same lava shows as stacked layers, several miles thick.' },
    { name: 'The Sun', at: [258, 17], r: 70, fact: 'Two thirds as wide as it looks from Earth. Fine dust makes the Martian sky tan by day, and cool blue-white around the Sun.' },
  ],
})
