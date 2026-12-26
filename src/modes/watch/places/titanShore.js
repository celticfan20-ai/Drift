import { panoPlace } from './PanoPlace.js'
import { onWorld } from './onWorld.js'
import { NOISE } from './noise.js'

const P = '/watch/places/titan-shore/', W = onWorld({ world: 'titan', site: { lat: 77, lon: -249 }, sun: [200, 8], days: 16 })
export default panoPlace({
  ground: { front: `${P}front.webp`, back: `${P}back.webp`, depth: `${P}depth.webp`, sizes: [[5632, 2403], [6144, 1864]], box: [-55, 95, -34, 30] },
  look: [20, -3, 60], high: 80, milky: 0, reach: 0.12, glow: 0.02, stars: { gain: 0 }, when: W.when, frame: W.frame, alive: 2,
  back: true, land: true, over: true,
  glsl: `${NOISE}
const float LEVEL=4.09; // your eyes above the lake, metres
// daylight on Titan: no Sun to be seen, only orange haze, a little brighter on one side, with cloud drifting in it
vec3 haze(vec3 h){ float z=max(h.z,0.), a=atan(h.x,h.y)+.35, g=exp(-a*a/1.3); vec2 p=h.xy/(z+.16); float n=fb(p*.42+vec2(uTime*.0011,uTime*.0006)), m=fb(p*1.15+n*.8+vec2(uTime*.0019,4.)); float b=.27+.15*g*exp(-z*.9)+.13*exp(-z*5.)-.10*z; b*=1.+(.30*n+.17*m)*smoothstep(.015,.30,z);
  float sh=smoothstep(.05,.5,n2(vec2(a*2.6+3.,uTime*.002)))*exp(-z*3.2)*smoothstep(-.01,.03,h.z); b*=1.-.16*sh; return b*mix(vec3(1.10,.655,.275),vec3(1.02,.50,.160),clamp(z*1.5,0.,1.)); }
vec3 air(vec3 h){ return haze(normalize(vec3(h.xy,.03))); }
// rings where slow drops land on the lake
vec2 rings(vec2 p,float px){ vec2 s=vec2(0.); for(int l=0;l<2;l++){ float k=l==0?.62:1.13; vec2 q=p/k+float(l)*7.3, c=floor(q); for(int i=-1;i<2;i++) for(int j=-1;j<2;j++){ vec2 n=c+vec2(float(i),float(j)); float a=hh(n), t=uTime*(.10+.05*a)+a*9., e=fract(t), id=floor(t); vec2 o=n+.5+.7*(vec2(hh(n+id),hh(n+id+31.))-.5)-q; float r=length(o), R=e*.85, w=.030+.055*e; float x=(r-R)/w; s+=o/max(r,.02)*x*exp(-x*x)*(1.-e)*(1.-e)*smoothstep(0.,.04,e)*1.2; } } return s*exp(-px*14.); }
vec3 lake(vec3 h){ vec2 p=h.xy/max(-h.z,.0015)*LEVEL; float dist=length(p), fade=exp(-dist/34.); vec2 sw=.0035*vec2(n2(p*vec2(.9,1.6)+uTime*.10),n2(p*vec2(1.5,.8)-uTime*.08))*exp(-dist/60.)+.0011*vec2(n2(p*.05+uTime*.02),n2(p*.06-uTime*.02)); vec3 n=normalize(vec3(-sw-rings(p,dist*uPx*8.)*.13*fade,1.)), r=reflect(h,n); r.z=max(r.z,.002);
  float f=.0145+.9855*pow(1.-max(dot(-h,n),0.),5.); vec3 s=haze(r); vec4 q=ground(r); s=mix(s,mix(q.rgb*vec3(.66,.64,.62),air(r),1.-exp(-farOf(vec2(atan(r.x,r.y),asin(r.z)))/21000.)),q.a); return mix(vec3(.016,.0085,.0034)+s*min(f*1.25,1.),air(h),1.-exp(-dist/30000.)); }
vec3 back(vec3 h,vec3 c,inout float hide){ hide=1.; return h.z<0.?lake(h):haze(h); }
vec3 land(vec3 h,vec3 L,vec4 g){ return mix(pow(L,vec3(1.06))*1.05,air(h),1.-exp(-max(farOf(vec2(atan(h.x,h.y),asin(clamp(h.z,-1.,1.))))-40.,0.)/21000.)); }
// methane rain: drops up to four tenths of an inch wide, falling at walking pace in thick air and weak gravity
vec3 over(vec3 h,vec3 c,float ga){ if(abs(h.z)>.93) return c; float az=atan(h.x,h.y), t=h.z/length(h.xy); vec3 lit=haze(normalize(vec3(h.xy,.5)));
  for(int i=0;i<7;i++){ float d=.95*pow(1.5,float(i)), wide=.085/pow(d,.45); float n=floor(2.*PI/wide+.5); float u=(az/(2.*PI)+.5)*n+float(i)*.37, col=floor(u); float s=hh(vec2(col,float(i)*17.)), v=1.5+.35*s; float y=t+uTime*v/d+s*9., H=(.55+.35*s)*.85/pow(d,.35), row=floor(y/H), k=hh(vec2(col+3.,row+float(i)*9.)); if(k>.86) continue;
    vec2 q=vec2((fract(u)-.5-.6*(hh(vec2(row,col+5.))-.5))*2.*PI/n,(fract(y/H)-.5-.5*(k-.5))*H)*d; float r=.0017+.0013*k, e=uPx*d*1.2, l=.026; r=max(r,e); q.y/=l+r; float a=exp(-1.8*q.x*q.x/(r*r))*smoothstep(1.25,.2,abs(q.y))*min(1.,.0026/e); float m=q.x/r; c=mix(c,max(c*1.02,lit*(.80+.75*smoothstep(.1,-.6,m))),a*.50*smoothstep(-.94,-.7,-abs(t))); }
  return c; }`,
  title: 'Ligeia Mare, Titan', light: 'Daytime, in haze', line: 'Methane rain on a methane sea', still: 'The rain falls at its real speed. Tap the lake, the rain, the stones or the sky.',
  facts: [
    { name: 'Ligeia Mare', at: [16, -3], r: 90, fact: 'A sea of liquid methane and ethane, larger than Lake Superior, at about 290 degrees below zero. Cassini’s radar found it glassy calm, with waves less than an inch high.' },
    { name: 'Methane rain', at: [26, 14], r: 90, fact: 'Titan’s gravity is weaker than our Moon’s and its air is thicker than ours, so drops up to four tenths of an inch wide drift down at about 3 to 4 miles an hour, the speed of a walk.' },
    { name: 'Pebbles of ice', at: [22, -24], r: 90, fact: 'At this cold, water ice is as hard as rock. The lander Huygens photographed rounded pebbles like these in 2005, most of them 1 to 6 inches wide, worn smooth by flowing methane.' },
    { name: 'Orange haze', at: [-14, 22], r: 110, fact: 'Sunlight breaks up methane high in the air and makes a fine smog. It hides the Sun and Saturn, and lets through about as much light as a deep twilight on Earth.' },
    { name: 'Far shore', at: [48, 1], r: 60, fact: 'Titan’s northern seas have drowned valleys and long bays, like Norway’s coast. These headlands and islands have the outlines that Cassini’s radar mapped. How high they stand is a guess.' },
  ],
})
