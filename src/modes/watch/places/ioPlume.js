import { panoPlace } from './PanoPlace.js'
import { onWorld } from './onWorld.js'
import { NOISE } from './noise.js'

const P = '/watch/places/io-plume/', W = onWorld({ world: 'io', site: { lat: -47.5, lon: -65.3 }, sun: [294, 21], days: 2, disc: 'jupiter' })
const MOON = { Europa: 'Io’s neighbour, an icy moon about the size of ours, with an ocean inside.', Ganymede: 'The largest moon in the solar system, larger than Mercury.', Callisto: 'The outermost of Jupiter’s four big moons, covered in old craters.' }
export default panoPlace({
  ground: { front: `${P}front.webp`, back: `${P}back.webp`, depth: `${P}depth.webp`, sizes: [[5632, 2553], [6144, 1980]], box: [-4, 146, -34, 34] },
  look: [72, 6, 66], high: 80, milky: 0.05, reach: 0.1, glow: 0.03, stars: { gain: 0.32, cut: 5.2 }, when: W.when, frame: W.frame,
  disc: { tex: `${P}jupiter.webp`, k: .92, dark: 0.0006, at: (s) => W.disc(s) }, points: (s) => [...W.points(s), ...W.moons(s).map((m) => ({ name: m.name, dir: [m.dir[0], m.dir[2], m.dir[1]], mag: m.dark ? 9 : -3 - Math.log10(Math.max(m.phase, 0.02)) * -1.5, ci: 0.7 }))],
  soft: { scale: 0.4, every: 4, glsl: `${NOISE}
const float H=70., DIST=236.; const vec2 AHEAD=vec2(.9455,.3256), SIDE=vec2(.3256,-.9455);
// how many grains leave the vent at this lean from straight up (radians): few in the middle, most near 19 degrees, none past 23. That is what makes an umbrella
float spout(float a){ return .16+.95*exp(-pow((a-.325)/.055,2.))*(1.-smoothstep(.36,.41,a)); }
// one lot of grains passing a spot r miles out: c is the slope they left at. f: which way round the vent
float grains(float c,float r,float f){ if(c<.0) return 0.; float sn=1./sqrt(1.+c*c), a=atan(1./c); if(a>.42) return 0.; float t=r/sn*.0145-uTime*.0072; // they really fly at about a third of a mile a second
  float k=.62+.62*n2(vec2(f*7.,t*.55))+.34*n2(vec2(f*19.+3.,t*1.3)); return spout(a)*sn*max(k,.10); }
// A fountain with no air to slow it. Every grain flies its own arc; where the arcs turn over and crowd together they draw a bright canopy 43 miles high, which falls back all round. Added up along the line of sight.
vec4 soft(vec3 h){ float a=dot(h.xy,AHEAD), b=dot(h.xy,SIDE); if(a<.4||h.z>.5||h.z<-.06||abs(b)>.55*a) return vec4(0.); float x=b/a*DIST, z=h.z/a*DIST+DIST*DIST/3643., top=1.-z/H; if(top<0.||z<0.) return vec4(0.);
  float rim=2.*H*sqrt(top), half_=sqrt(max(min(rim,86.)*min(rim,86.)-x*x,0.)), sum=0., dy=half_/11.; if(half_<=0.) return vec4(0.);
  for(int i=0;i<22;i++){ float y=(float(i)+.5)*dy-half_, r=length(vec2(x,y)), q=top-r*r/(4.*H*H); r=max(r,1.2); if(q<=0.) continue; float S=sqrt(q), f=atan(x,y+.001), g=2.*H/r; sum+=(grains(g*(1.+S),r,f)+grains(g*(1.-S),r,f))/(r*r*max(S,.10))*dy; }
  float w=1.2+.055*z, jet=exp(-x*x/(w*w))*exp(-z/26.)*(1.+.35*n2(vec2(x/w*1.4+3.,z*.06-uTime*.03))); // the bright jet over the vent
  float v=1.-exp(-(sum*15.+1.5*jet)); return vec4(vec3(v),1.); }` },
  front: true,
  glsl: `vec3 front(vec3 h,vec3 c,inout float hide){ vec2 e=1./vec2(textureSize(uSoftPic,0)); float a=.25*(textureLod(uSoftPic,vUv+e*vec2(.5,1.),0.).r+textureLod(uSoftPic,vUv+e*vec2(-1.,.5),0.).r+textureLod(uSoftPic,vUv+e*vec2(-.5,-1.),0.).r+textureLod(uSoftPic,vUv+e*vec2(1.,-.5),0.).r); return c*(1.-.80*a)+mix(vec3(.30,.40,.62),vec3(.86,.90,.98),a)*a*.92; }`,
  title: 'Io, near Masubi', light: 'Late afternoon', line: 'A volcano, with Jupiter behind it', still: 'The plume moves at its real speed. Tap Jupiter, the plume or the ground.',
  facts: [
    { name: 'The plume', at: [71, 8], r: 90, fact: 'Sulfur gas and frost, thrown about 40 miles up from the Masubi volcano, 150 miles from here. With no air to slow it, every grain rises, turns over and falls back, and together they make one great umbrella. The vent itself is below the horizon.' },
    { name: 'Lava', at: [62, -4], r: 60, fact: 'Io has more than 400 active volcanoes, the most of any world we know. Its lava is hotter than most lava on Earth.' },
    { name: 'Sulfur plains', at: [68, -20], r: 90, fact: 'The pale ground is frozen sulfur dioxide that has snowed down from plumes. Yellow and red come from sulfur itself. It is about 230 degrees below zero here.' },
    { name: 'Mountains', at: [102, 2.5], r: 60, fact: 'Io’s mountains can stand more than 10 miles high, taller than Everest. They are blocks of crust, broken and tipped up as fresh lava weighs the surface down.' },
  ],
  more: (s) => [{ name: 'Jupiter', r: 110, at: s.discAt?.dir, fact: 'It looks nearly 40 times wider than our Moon does from Earth, and it never rises or sets here: Io always keeps the same side toward it. Its pull is what squeezes Io and keeps the volcanoes hot.' }, ...(s.points || []).filter((p) => MOON[p.name]).map((p) => ({ name: p.name, r: 34, at: p.dir[2] > 0.03 ? p.dir : null, fact: MOON[p.name] }))],
})
