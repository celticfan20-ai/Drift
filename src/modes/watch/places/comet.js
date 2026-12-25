import { panoPlace } from './PanoPlace.js'
import { NOISE } from './noise.js'

const P = '/watch/places/comet/', J = [-0.32, 0.52, 0.79], n = Math.hypot(...J), up = J.map((v) => v / n), h = Math.hypot(up[0], up[1]), north = [-up[2] * up[0] / h, -up[2] * up[1] / h, h], east = [north[1] * up[2] - north[2] * up[1], north[2] * up[0] - north[0] * up[2], north[0] * up[1] - north[1] * up[0]]
export default panoPlace({
  ground: { front: `${P}front.webp`, back: `${P}back.webp`, depth: `${P}depth.webp`, sizes: [[5632, 3080], [4608, 1791]], box: [-45, 105, -34, 48] },
  look: [28, 12, 66], high: 86, maxZoom: 4, milky: 0.03, reach: 0.12, glow: 0.05, stars: { gain: 0.55, cut: 6.2 }, when: () => ({ date: new Date() }), frame: () => ({ east, north, up }),
  views: [{ id: 'stay', look: [28, 12, 66] }, { id: 'jets', look: [6, 21, 58] }],
  soft: { scale: 0.42, every: 3, glsl: `${NOISE}
// one jet: a narrow spray of dust in sunlight, wider and thinner as it climbs, with streamers sliding outward
float jet(vec2 p,vec2 o,float lean,float open,float s){ vec2 q=p-o, a=vec2(sin(lean),cos(lean)); float l=dot(q,a), t=dot(q,vec2(a.y,-a.x)); if(l<=0.) return 0.; t+=.028*l*(fb(vec2(l*2.6-uTime*.012,s))-.5)*2.; float w=.008+open*l*(.85+.4*fb(vec2(l*3.1-uTime*.016+s,s*2.))), x=t/w;
  float f=fb(vec2(x*1.3+s,l*2.6-uTime*.024+s)), g=fb(vec2(x*2.7+s*3.,l*6.5-uTime*.045)), k=fb(vec2(t*26.+s,l*14.-uTime*.07));
  float puff=.42+1.5*smoothstep(.22,.74,.55*f+.29*g+.16*k); return exp(-abs(x)*sqrt(abs(x))*(1.35-.7*f))*mix(1.,puff,smoothstep(0.,.10,l))*(.012/(.010+w))*exp(-l*1.35)*smoothstep(0.,.012,l)*2.0; }
vec4 soft(vec3 h){ float a=atan(h.x,h.y)-.10; if(abs(a)>1.35||h.z<-.2) return vec4(0.); vec2 p=vec2(a*sqrt(max(0.,1.-h.z*h.z*.4)),asin(clamp(h.z,-1.,1.)));
  float v=jet(p,vec2(-.055,-.082),.13,.105,2.)*1.35+jet(p,vec2(-.23,-.082),-.17,.080,5.)*.62+jet(p,vec2(.075,-.082),.30,.070,9.)*.50+jet(p,vec2(-.40,-.082),-.42,.12,13.)*.34+jet(p,vec2(-.01,-.082),-.02,.045,17.)*.46;
  v+=.012*exp(-max(p.y,0.)*2.6)*exp(-a*a*.8); return vec4(v,v,0.,1.); }` },
  back: true, front: true, over: true, alive: 2,
  glsl: `${NOISE}
const vec3 SUN=vec3(-.5748,.7357,.3584);
vec3 back(vec3 h,vec3 c,inout float hide){ float d=acos(clamp(dot(h,SUN),-1.,1.)); return c+vec3(1.,.985,.95)*(9.*(1.-smoothstep(.0038,.0038+uPx,d))+.55*exp(-d/.010)+.055*exp(-d/.07)+.012*exp(-d/.35)); }
vec3 front(vec3 h,vec3 c,inout float hide){ vec2 e=1./vec2(textureSize(uSoftPic,0)); float a=.25*(textureLod(uSoftPic,vUv+e*vec2(.5,1.),0.).r+textureLod(uSoftPic,vUv+e*vec2(-1.,.5),0.).r+textureLod(uSoftPic,vUv+e*vec2(-.5,-1.),0.).r+textureLod(uSoftPic,vUv+e*vec2(1.,-.5),0.).r); return c*exp(-.8*a)+vec3(.43,.415,.385)*(1.-exp(-1.25*a)); }
// dust and flakes of ice, drifting off into space all round you
vec3 over(vec3 h,vec3 c,float ga){ if(abs(h.z)>.95) return c; float az=atan(h.x,h.y), t=h.z/length(h.xy); for(int i=0;i<4;i++){ float k=float(i), nn=18.+10.*k, sp=.0075/(1.+.55*k); vec2 g=vec2((az/(2.*PI)+.5)*nn,t*nn/(2.*PI)-uTime*sp*nn/6.283); g.x+=.12*sin(g.y*1.3+k); vec2 q=floor(g), f=fract(g)-.5; float r=hh(q+k*31.); if(r>.36) continue; vec2 o=.62*(vec2(hh(q+7.+k),hh(q+19.+k))-.5); float d=length((f-o)*2.*PI/nn), R=(.0011+.0016*hh(q+3.))/(1.+.35*k), e=max(R,uPx*1.1); c+=vec3(.52,.51,.48)*exp(-d*d/(e*e))*min(1.,R*R/(e*e))*(.45+.55*hh(q+41.)); } return c; }`,
  title: 'Hapi, Comet 67P', light: 'Near the Sun, summer 2015', line: 'Between the two halves of a comet', still: 'Tap a jet, the cliffs or the dust.',
  facts: [
    { name: 'Jets', at: [3, 14], r: 130, fact: 'Sunlight turns ice just under the surface straight into gas, which carries dust away with it. At its busiest, 67P lost more than a ton of dust and gas every second. Jets like these feed the comet’s tail.' },
    { name: 'Cliffs of Hathor', at: [52, 22], r: 130, fact: 'About 3,000 feet high, on the comet’s smaller lobe. Gravity here is so weak that a person would weigh less than a sheet of paper, and a good jump would send you off into space.' },
    { name: 'Boulders', at: [28, -9], r: 80, fact: 'Fallen from the cliffs above. Rosetta watched part of a cliff collapse in 2015 and saw fresh, bright ice behind it.' },
    { name: 'Dust', at: [24, -26], r: 110, fact: 'Soft, dry dust, as dark as charcoal and rich in carbon. It covers a mix of ice and dust so full of holes that the whole comet would float in water.' },
    { name: 'The Sun', at: [322, 21], r: 60, fact: 'In August 2015, at its closest, the comet was about 115 million miles from the Sun, a little farther than Earth. One day here lasts about 12 hours.' },
  ],
})
