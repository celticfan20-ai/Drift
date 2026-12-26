import * as Astronomy from 'astronomy-engine'
import { NOISE } from './noise.js'
import { panoPlace } from './PanoPlace.js'
import { mySky, horizonAt, sunAltAt, dirOf } from '../../../lib/astro/pleiades.js'
import { sceneFrame } from '../../globe/geo.js'
import { now as appNow } from '../../../lib/astro/clock.js'
import { compass } from '../../../lib/astro/sky.js'
import { mul, dot } from '../engine/look.js'

export const SALTO = { lat: 67.392, lon: 18.521 }
const P = '/watch/places/lapland/', D = Math.PI / 180
/** Tonight in Lapland, or, in the bright months, the first night that gets dark again. */
export function laplandNight(now) {
  const k = mySky(now, SALTO); if (k.dark) return { date: k.date, live: k.live }
  for (let n = 1; n < 150; n++) { const d = new Date(now.getTime() + n * 864e5); d.setUTCHours(22, 45, 0, 0); if (sunAltAt(d, SALTO) < -13) return { date: d, live: false, far: true } }
  return { date: now, live: false }
}
// Curtains of light 62 to 190 miles up, standing along the lines of Earth's magnetic field, which lean 12 degrees here. Worked out along each line of sight.
const AURORA = `${NOISE}vec2 bend(vec2 g,float t){ return g+vec2(26.*n2(g/70.+vec2(t*.011,3.)),24.*n2(g/84.+vec2(7.,t*.009))+8.5*n2(g/26.+vec2(t*.017,1.7))+3.0*n2(g/9.5+vec2(3.1,t*.026))); }
float phi(float x){ return tanh(1.13*x+.0*x); }
// how much of a curtain w thick lies in one step, if the distance to it goes evenly from a to b; x: how far into the step
float slab(float a,float b,float w,out float x){ float k=b-a; x=clamp(-a/(abs(k)<1e-3?1e-3:k),0.,1.); return abs(k)<.02*w ? exp(-a*a/(w*w)) : .886*w*(phi(b/w)-phi(a/w))/k; }
vec3 glow(float alt,float tall,float fire){ float a=alt-100.; return smoothstep(-3.,5.,a)*exp(-max(a-5.,0.)/tall)*mix(vec3(.10,1.,.36),vec3(.42,1.,.55),fire*.6)+smoothstep(20.,90.,a)*(1.-smoothstep(95.,168.,a))*exp(-max(a-100.,0.)/60.)*vec3(.044,.010,.016)+exp(-(a+1.)*(a+1.)/12.)*.42*fire*vec3(.9,.14,.80); }
float rays(vec2 q,float t){ return max(.22,.66+.24*n2(vec2(q.x/2.4+q.y*.05,t*.045))+.26*n2(vec2(q.x/7.-t*.016,4.+t*.02))+.22*n2(vec2(q.x/23.+t*.01,q.y/40.+8.))); }
// the nearest curtain comes up from the northwest, folds, and passes high over the northeast
float main_(vec2 q,float t){ vec2 g=q-vec2(10.,205.); float a=dot(g,vec2(.90,-.43)); return dot(g,vec2(.43,.90))-52.*sin(a/74.+.9+t*.008)-16.*sin(a/29.-t*.011+2.*sin(a/160.)); }
// curtains thin out toward their ends instead of stopping
float ends(float x,float a,float b){ return 1.-smoothstep(a,b,abs(x)); }
vec3 aurora(vec3 h,int N,float jit){ if(h.z<.015) return vec3(0.); float t=uTime, sR=6371.*h.z, tl=0., al=0.; vec3 sum=vec3(0.), ld=vec3(0.); vec2 lq=vec2(0.); bool on=false;
  for(int i=0;i<N;i++){ float k=(float(i)+jit)/float(N), alt=95.+175.*k*k, s=-sR+sqrt(sR*sR+2.*6371.*alt+alt*alt); vec2 g=h.xy*s; g.y+=(alt-95.)*.215; vec2 q=bend(g,t);
    vec3 d=vec3(main_(q,t),q.y-560.-85.*sin(q.x/165.+2.1-t*.004)-30.*sin(q.x/61.+t*.006),q.y+30.-34.*sin(q.x/150.+t*.005));
    if(on){ float ds=s-tl, x; vec3 c=vec3(0.);
      float e=slab(ld.x,d.x,1.7,x); if(e>.002){ vec2 p=mix(lq,q,x); float w=smoothstep(-.7,.6,n2(vec2(p.x/105.-t*.012,t*.012+2.))); c+=e*ends(p.x-20.,90.,300.)*(.12+w)*rays(p,t)*glow(mix(al,alt,x),13.+17.*w,w); }
      e=slab(ld.y,d.y,3.,x); if(e>.002){ vec2 p=mix(lq,q,x); float w=smoothstep(-.5,.7,n2(vec2(p.x/150.+t*.009,9.+t*.010))); c+=e*ends(p.x,230.,700.)*(.2+.6*w)*rays(p*.5,t)*glow(mix(al,alt,x),17.,w*.5)*.62; }
      e=slab(ld.z,d.z,1.8,x); if(e>.002){ vec2 p=mix(lq,q,x); float w=smoothstep(-.1,.9,n2(vec2(p.x/90.+t*.011,21.+t*.011))); c+=e*ends(p.x,60.,260.)*w*rays(p,t)*glow(mix(al,alt,x),20.,w)*.7; }
      // the faint wash of light behind every curtain
      vec3 m=max((ld+d)*.5,0.); c+=.0055*(exp(-m.x/30.)*smoothstep(0.,8.,m.x)+.5*exp(-m.y/50.)*smoothstep(0.,12.,m.y))*glow(alt,24.,0.)*ends(q.x,110.,420.);
      sum+=c*ds*exp(-.10/max(h.z,.03)); }
    ld=d; lq=q; tl=s; al=alt; on=true; }
  sum*=.40; return 1.-exp(-sum); }`
const S = (name, ra, dec, fact, r) => ({ name, r, fact, at: (s) => { const l = s.local(dirOf(ra, dec)); return l[2] > 0.02 ? l : null } })
export default panoPlace({
  ground: { front: `${P}front.webp`, back: `${P}back.webp`, depth: `${P}depth.webp`, sizes: [[5632, 2400], [6144, 1864]], box: [-75, 75, -34, 30] },
  look: [4, 13, 62], high: 88, milky: 0.16, turns: true, reach: 0.12, glow: 0.05, exposure: 1.05,
  stars: { air: 1, twinkle: 0.16, cut: 6.4, gain: 0.62 },
  when() { const k = laplandNight(appNow()), clock = k.date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: 'Europe/Stockholm' }), day = k.date.toLocaleDateString([], { month: 'long', day: 'numeric', timeZone: 'Europe/Stockholm' }); return { ...k, clock, day } },
  frame: (date) => { const h = horizonAt(date, SALTO); return { north: h.north, up: h.up, east: mul(h.west, -1) } },
  disc: { tex: '/watch/moon/disc.webp', k: 3.2, dark: 0.006, bare: true, at(s) {
    const o = new Astronomy.Observer(SALTO.lat, SALTO.lon, 0), J = (b) => { const q = Astronomy.Equator(b, s.when.date, o, false, true); return dirOf(q.ra * 15, q.dec) }, m = J('Moon'), dir = s.local(m); s.moonAt = dir; s.moonLit = Astronomy.Illumination('Moon', s.when.date).phase_fraction
    if (dir[2] < -0.01) return null; const F = sceneFrame('moon', s.when.date), col = [s.E, s.N, s.Z].map((v) => { const b = F(v); return [b[0], -b[2], b[1]] })
    return { dir, radius: 0.259 * D, sun: s.local(J('Sun')), map: [0, 1, 2].map((r) => col.map((c) => c[r])) }
  } },
  points(s) { const o = new Astronomy.Observer(SALTO.lat, SALTO.lon, 0); return (s.planets = [['Mercury', 0.8], ['Venus', 0.55], ['Mars', 1.45], ['Jupiter', 0.75], ['Saturn', 0.9]].map(([name, ci]) => { const q = Astronomy.Equator(name, s.when.date, o, false, true); return { name, ci, dir: s.local(dirOf(q.ra * 15, q.dec)), mag: Astronomy.Illumination(name, s.when.date).mag } })) },
  uniforms: (T) => ({ uMoonL: { value: 0 }, uMoonD: { value: new T.Vector3(0, 0, 1) }, uBeat: { value: 1 } }),
  tick(u, s) { const m = s.moonAt; if (m) { u.uMoonL.value = m[2] > 0 ? s.moonLit ** 2.5 * Math.min(1, m[2] * 4) : 0; u.uMoonD.value.set(...m); u.uDiscDark.value = 0.006 + 0.24 * u.uMoonL.value /* the bright air in front of its dark side */ } },
  live(u, s) { const b = u.uBeat.value = 0.85 + 0.15 * Math.sin(s.t * 0.05) * Math.sin(s.t * 0.031 + 1); const m = u.uMoonL.value; u.uTint.value.set(0.052 * b + 0.056 * m, 0.122 * b + 0.068 * m, 0.108 * b + 0.096 * m) },
  soft: { scale: 0.42, every: 3, glsl: `${AURORA} vec4 soft(vec3 h){ ivec2 p=ivec2(gl_FragCoord.xy)&1; float j=float((p.x*2)^(p.y*3))*.25+.125; return vec4(aurora(h,int(mix(104.,54.,smoothstep(.06,.45,h.z))),j),1.); }` },
  back: true, land: true,
  glsl: `uniform float uMoonL,uBeat; uniform vec3 uMoonD; ${AURORA}
vec3 night(vec3 h){ float z=max(h.z,0.), m=max(dot(h,uMoonD),0.); return vec3(.0026,.0042,.0082)+vec3(.0012,.0034,.0026)*exp(-z*7.)+uMoonL*(vec3(.0040,.0066,.0125)*(1.+.8*exp(-z*5.))+vec3(.030,.032,.036)*pow(m,90.)+vec3(.09,.09,.09)*pow(m,2200.)); }
vec3 veil(){ vec2 e=1.2/vec2(textureSize(uSoftPic,0)); return .25*(textureLod(uSoftPic,vUv+e*vec2(.5,1.),0.).rgb+textureLod(uSoftPic,vUv+e*vec2(-1.,.5),0.).rgb+textureLod(uSoftPic,vUv+e*vec2(-.5,-1.),0.).rgb+textureLod(uSoftPic,vUv+e*vec2(1.,-.5),0.).rgb); }
vec3 back(vec3 h,vec3 c,inout float hide){ return c*exp(-.12/max(h.z,.02))*(1.-.7*uMoonL)+night(h)+veil(); }
vec3 land(vec3 h,vec3 L,vec4 g){ float lum=max(g.r,max(g.g,g.b)); float away_=smoothstep(.95,-.35,h.y/length(h.xy)); L*=mix(1.35,.95,away_)*pow(lum/.36+.02,.55); // the aurora is the lamp: turned from it the snow is dimmer, and bluer, lit by the rest of the sky
  L=mix(L,dot(L,vec3(.3,.5,.2))*vec3(.62,.98,1.42),.6*away_); if(uMoonL>0.) L*=mix(1.,1.+.5*dot(normalize(vec3(h.xy,.001)),-normalize(vec3(uMoonD.xy,.001))),uMoonL); // snow and trees show their moonlit side when the Moon is behind you, their dark side under it
  float away=farOf(vec2(atan(h.x,h.y),asin(clamp(h.z,-1.,1.)))); L=mix(L,night(h)*1.6+uTint*.055,.62*(1.-exp(-away/5200.))); if(h.z>=-.0005) return L; float wet=clamp(1.-max(g.r,max(g.g,g.b))/.17,0.,1.)*smoothstep(.3,.7,textureLod(uDepth,vec2(atan(h.x,h.y)/(2.*PI)+.5,(uFrontBox.w-asin(h.z))/(uFrontBox.w-uFrontBox.z)),0.).g);
  if(wet<=.01) return L; vec3 r=vec3(h.xy,-h.z); float f=.018+.982*pow(1.-r.z,5.); // the mirror picture comes from the sky already on screen; only what is off the screen is worked out again
  vec3 w=uX*r.x+uY*r.y+uZ*r.z; float z=dot(w,uF); vec2 p=vec2(dot(w,uR),dot(w,uU))/(max(z,.05)*uTan)*.5+.5, e2=min(p,1.-p); float seen=smoothstep(0.,.06,min(e2.x,e2.y))*step(.05,z); vec3 a=vec3(0.);
  if(seen>0.) for(int i=0;i<5;i++) a+=textureLod(uSoftPic,p+vec2(float(i&1)-.5,float(i)-2.)*vec2(.006,.007),0.).rgb*.2; if(seen<1.) a=mix(aurora(r,18,.5),a,seen); vec3 s=night(r)+a; vec4 q=vec4(0.); for(int i=0;i<9;i++){ float k=(float(i)-4.)/4.; q+=(1.25-abs(k))/6.25*ground(normalize(r+vec3(0.,0.,k*.0078+.0010*sin(h.x/h.z*1.7+float(i)*2.)))); } s=mix(s,q.rgb*uTint*.62,q.a); return L+s*f*.85*wet; }`,
  title: 'Saltoluokta, Lapland', light: (s) => s.when.live ? `${s.when.clock} there, right now` : s.when.far ? `The night of ${s.when.day}` : `Tonight at ${s.when.clock}, once it is dark`,
  line: (s) => { const f = s.cam && [dot(s.cam.f, s.E), dot(s.cam.f, s.N)]; return `Facing ${compass((Math.atan2(f[0], f[1]) / D + 360) % 360)}` }, still: (s) => s.when.far ? 'It does not get truly dark here at this time of year, so this is the next dark night. The stars are real. The aurora is not live.' : 'The stars are where they really are. The aurora is not live. Tap the sky, or look around.',
  facts: [
    S('Pleiades', 56.75, 24.12, 'In Swedish, Sjustjärnorna: the seven stars. Farmers read the hours of the night from them, from autumn until Lent. In Sámi tradition they were pictured as reindeer calves, huddled close together.', 44),
    S('Frigg’s Distaff', 84.05, -1.2, 'Orion’s belt. In southern Sweden the three stars were Friggerocken, the stick that the goddess Frigg spins her thread from. Later some called it Mary’s distaff instead.', 50),
    S('Karlavagnen', 180, 56, 'The Big Dipper. The Swedish name means the men’s wagon, or Karl’s wagon, and is first written down in 1538. Old Icelandic writing simply calls it the wagon. A line through the two back wheels leads to the North Star.', 110),
    S('The North Star', 37.955, 89.264, 'Very high here, because you are so far north: 67 degrees up. In Sámi tradition it holds the sky in place.', 44),
    S('The Great Moose', 40, 53, 'Sarvva, a moose so large that it fills the sky. Cassiopeia is its antlers, and Perseus and part of Auriga its body. In Sámi tradition hunters on skis chase it all winter.', 80),
    S('The Skiers', 115, 30, 'Castor and Pollux. In Sámi tradition they are two hunters on skis, sons of Gállá, following the great moose.', 50),
    S('Arcturus', 213.915, 19.182, 'Fávdna, the hunter, in Sámi tradition. The Big Dipper is his bow. If his arrow ever struck the North Star, the sky would fall.', 44),
    S('Capella', 79.172, 45.998, 'From here this star never sets. It just circles.', 34),
    { name: 'Lulep Gierkav', at: [-17, 4], r: 60, fact: 'A real mountain across the lake, about 4 miles away, in its true shape from height measurements.' },
    { name: 'Lake Langas', at: [3, -2.2], r: 60, fact: 'A long, narrow lake, frozen for about half the year. Dark, clear ice shows wherever the wind has swept the snow away.' },
    { name: 'Scots pine', at: [27, 9], r: 70, fact: 'Old pine forest grows around Saltoluokta. A pine this far north grows very slowly and can live for hundreds of years.' },
    { name: 'Northern lights', at: [10, 32], r: 120, fact: 'Particles from the Sun strike thin air 60 miles up and more. Oxygen glows green, and red higher up. Nitrogen adds the violet edge. This one is made for Drift, not live.' },
  ],
  more: (s) => [...(s.planets || []).map((p) => ({ name: p.name, r: 36, at: p.dir[2] > 0.02 ? p.dir : null, fact: 'In its real place tonight, as seen from Lapland.' })), { name: 'The Moon', r: 40, at: s.moonAt?.[2] > 0 ? s.moonAt : null, fact: `In its real place and phase, ${Math.round((s.moonLit || 0) * 100)} percent lit. Near the winter solstice the full Moon can stay up here all day and night.` }],
})

