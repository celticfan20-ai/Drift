import { panoPlace } from './PanoPlace.js'
import { onWorld } from './onWorld.js'
import { NOISE } from './noise.js'

const P = '/watch/places/io-plume/', W = onWorld({ world: 'io', site: { lat: -47.5, lon: -65.3 }, sun: [294, 21], days: 2, disc: 'jupiter' })
const MOON = { Europa: 'Io’s neighbour, an icy moon about the size of ours, with an ocean inside.', Ganymede: 'The largest moon in the solar system, larger than Mercury.', Callisto: 'The outermost of Jupiter’s four big moons, covered in old craters.' }
export default panoPlace({
  ground: { front: `${P}front.webp`, back: `${P}back.webp`, depth: `${P}depth.webp`, sizes: [[5632, 2553], [4608, 1485]], box: [-4, 146, -34, 34] },
  look: [73, 9, 60], high: 80, milky: 0.05, reach: 0.1, glow: 0.03, stars: { gain: 0.32, cut: 5.2 }, when: W.when, frame: W.frame,
  disc: { tex: `${P}jupiter.webp`, k: .92, dark: 0.0006, at: (s) => W.disc(s) }, points: (s) => [...W.points(s), ...W.moons(s).map((m) => ({ name: m.name, dir: [m.dir[0], m.dir[2], m.dir[1]], mag: m.dark ? 9 : -3 - Math.log10(Math.max(m.phase, 0.02)) * -1.5, ci: 0.7 }))],
  soft: { scale: 0.4, every: 4, glsl: `${NOISE}
const float H=70., DIST=240.; const vec3 AHEAD=vec3(.9455,.3256,0.), SIDE=vec3(.3256,-.9455,0.);
// how much of a thin curved sheet a line of sight passes through: solved, not stepped, so it never shows bands
float sheet(float x){ float y=.5*(x+sqrt(x*x+2.2)); return 1.77/sqrt(y)*smoothstep(-2.,.6,x); }
float strands(vec3 p){ float r=length(p.xy)/H, f=atan(p.x,p.y); float o=smoothstep(.35,1.1,r), g=.5+.5*n2(vec2(f*2.3+4.,r*2.6-uTime*.011)); return max(.06,.70+o*(.38*n2(vec2(f*5.,r*1.6-uTime*.011))+.26*n2(vec2(f*13.+2.,r*3.4-uTime*.017))+.16*n2(vec2(f*29.,r*6.+9.-uTime*.02))))*mix(1.,.25+1.2*g*g,o)*(.8+.4*n2(p.xy*.055+p.z*.05)); }
// a fountain with no air to slow it: every grain flies its own arc, and all the arcs together draw an umbrella 43 miles high
vec4 soft(vec3 h){ float a=dot(h,AHEAD), b=dot(h,SIDE), c=h.z; if(a<.4||c>.5||c<-.06||abs(b)>.75) return vec4(0.);
  float K=DIST*DIST/3643., A=(a*a+b*b)/(4.*H*H), B=c/H-2.*a*DIST/(4.*H*H), C=K/H+DIST*DIST/(4.*H*H), s0=-B/(2.*A), q=1.-(C-B*B/(4.*A)), w=.05, half_=sqrt(max(q,0.)/A), sum=0.;
  for(int i=0;i<2;i++){ float s=s0+(i==0?-half_:half_); vec3 p=vec3(b*s,a*s-DIST,c*s+K); sum+=.5*sheet(q/w)*sqrt(w/A)*strands(p)*.36*(1.-.75*smoothstep(50.,150.,length(p.xy)))*smoothstep(-6.,4.,p.z); }
  for(int i=0;i<8;i++){ float s=s0+half_*((float(i)+.5)/4.-1.); vec3 p=vec3(b*s,a*s-DIST,c*s+K); sum+=strands(p)*.042*half_/4.*smoothstep(-6.,4.,p.z)*smoothstep(1.7,.2,length(p.xy)/H); }
  float sv=DIST*a/(a*a+b*b), z=c*sv+K, off=b*sv, zz=max(z,0.), cw=1.5+.05*zz+.0034*zz*zz, w1=off/cw; sum+=(62.*exp(-zz/(.30*H))+3.)*1.5/cw*exp(-w1*w1)*smoothstep(H*1.0,H*.6,z)*max(.1,1.+.55*n2(vec2(w1*1.1+3.,z*.05-uTime*.03))+.4*n2(vec2(w1*3.1,z*.13-uTime*.05))); // a narrow bright jet that slows and spreads as it climbs
  return vec4(vec3(1.-exp(-sum*.0125)),1.); }` },
  front: true,
  glsl: `vec3 front(vec3 h,vec3 c,inout float hide){ vec2 e=1./vec2(textureSize(uSoftPic,0)); float a=.25*(textureLod(uSoftPic,vUv+e*vec2(.5,1.),0.).r+textureLod(uSoftPic,vUv+e*vec2(-1.,.5),0.).r+textureLod(uSoftPic,vUv+e*vec2(-.5,-1.),0.).r+textureLod(uSoftPic,vUv+e*vec2(1.,-.5),0.).r); return c*(1.-.55*a)+vec3(.50,.60,.80)*a; }`,
  title: 'Io, near Masubi', light: 'Late afternoon', line: 'A volcano, with Jupiter behind it', still: 'The plume moves at its real speed. Tap Jupiter, the plume or the ground.',
  facts: [
    { name: 'The plume', at: [71, 6], r: 70, fact: 'Sulfur gas and frost, thrown about 40 miles up from the Masubi volcano, 150 miles from here. With no air to slow it, it falls back in one great umbrella. The vent itself is below the horizon.' },
    { name: 'Lava', at: [44, -3], r: 60, fact: 'Io has more than 400 active volcanoes, the most of any world we know. Its lava is hotter than most lava on Earth.' },
    { name: 'Sulfur frost', at: [84, -20], r: 90, fact: 'The pale ground is frozen sulfur dioxide that has snowed down from plumes. Yellow and red come from sulfur itself. It is about 230 degrees below zero here.' },
    { name: 'Mountains', at: [102, 2.5], r: 60, fact: 'Io’s mountains can stand more than 10 miles high, taller than Everest. They are blocks of crust, broken and tipped up as fresh lava weighs the surface down.' },
  ],
  more: (s) => [{ name: 'Jupiter', r: 110, at: s.discAt?.dir, fact: 'It looks nearly 40 times wider than our Moon does from Earth, and it never rises or sets here: Io always keeps the same side toward it. Its pull is what squeezes Io and keeps the volcanoes hot.' }, ...(s.points || []).filter((p) => MOON[p.name]).map((p) => ({ name: p.name, r: 34, at: p.dir[2] > 0.03 ? p.dir : null, fact: MOON[p.name] }))],
})
