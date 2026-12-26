import * as Astronomy from 'astronomy-engine'
import { now as appNow } from '../../../lib/astro/clock.js'
import { panoPlace } from './PanoPlace.js'
import { galaxy } from './galaxy.js'
import { onWorld } from './onWorld.js'

const P = '/watch/places/moon-eclipse/', W = onWorld({ world: 'moon', site: { lat: 17.096, lon: 69.051 }, sun: [264, 20], days: 1, disc: 'earth' })
const G = galaxy(['core']) // at the next total eclipse Earth stands in front of the middle of the Milky Way
let memo = null
/** The middle of the next total eclipse of the Moon, which from here is a total eclipse of the Sun by Earth. */
export function nextTotal(now) { if (memo && memo.date > now) return memo; let e = Astronomy.SearchLunarEclipse(now); while (e.kind !== 'total') e = Astronomy.NextLunarEclipse(e.peak); return memo = { date: e.peak.date, minutes: Math.round(e.sd_total * 2) } }
export default panoPlace({
  ground: { front: `${P}front.webp`, back: `${P}back.webp`, depth: `${P}depth.webp`, sizes: [[6656, 2840], [6144, 1864]], box: [189, 339, -34, 30] },
  look: [269, 10, 54], high: 85, maxZoom: 9, views: [{ id: 'stay', look: [269, 10, 54] }, { id: 'ring', look: [264, 20, 6] }], milky: 0, uniforms: G.uniforms, textures: G.textures, reach: 0.12, glow: 0.05, stars: { gain: 0.8 }, frame: W.frame, when: () => nextTotal(appNow()),
  disc: { tex: '/watch/earth/night-base.webp', k: 0, dark: 0.5, at: (s) => W.disc(s) }, points: (s) => W.points(s),
  back: true, front: true, land: true,
  glsl: `${G.glsl}vec3 back(vec3 h,vec3 c,inout float hide){ if(h.z<-.12) return c; vec3 g=galaxy(normalize(uX*h.x+uY*h.y+uZ*h.z)); return pow(g*2.7,vec3(1.15))*smoothstep(1.,9.,length(h-uDiscP.xyz)/max(uDiscP.w,1e-4)*.5+1.)*clamp(uPx/2e-4,.2,1.); }
// Sunlight bent through the edge of Earth's air: every sunrise and sunset in the world at once. Behind it, the Sun's own outer air, the corona.
vec3 front(vec3 h,vec3 c,inout float hide){ float R=uDiscP.w; if(R<=0.) return c; vec3 q=h-uDiscP.xyz*dot(h,uDiscP.xyz), w=uDiscS-uDiscP.xyz*dot(uDiscS,uDiscP.xyz); float r=length(q)/R, off=length(w)/R; if(r>14.||dot(h,uDiscP.xyz)<0.) return c; float side=dot(normalize(q+1e-7),normalize(w+1e-7)), px=uPx/R;
  float rs=length(h-uDiscS)/R; if(r<1.) c*=vec3(.74,.55,.34); float a=atan(dot(q,cross(uDiscP.xyz,normalize(w+1e-7))),dot(q,normalize(w+1e-7))); float cor=.05*pow(max(rs,.3),-2.6)*(1.+.18*sin(a*3.+1.)+.12*sin(a*7.+2.)); c+=vec3(.95,.96,1.)*cor*smoothstep(1.-px,1.+px,r);
  float bright=exp(1.9*off*(side-1.)*1.6)*.80+.20, cl=max(.12,.62+.34*sin(a*3.+.8)*sin(a*7.+2.)+.30*sin(a*17.+1.)*sin(a*5.+.4)+.12*sin(a*41.)), s=max(.010,px*.75), x=(r-1.004)/s; float ring=exp(-x*x)*min(1.,.010/s*1.6); vec3 hue=mix(vec3(1.,.16,.035),vec3(1.,.46,.16),smoothstep(-.8,.7,x)); hue=mix(hue,vec3(.55,.62,.85),.5*smoothstep(.9,2.,x)); c+=hue*ring*bright*cl*3.4; float t=(r-1.)/.05; c+=vec3(1.,.24,.06)*bright*(.26*exp(-abs(t))+.045*exp(-abs(r-1.)*2.2)); return c; }
// the ground facing the ring is lit more fully than what stands against it; as an eye would, keep both nearly as dark and as red
vec3 land(vec3 h,vec3 L,vec4 g){ float away=smoothstep(.75,-.3,dot(normalize(h.xy),vec2(-.9945,-.1045))); float l=dot(L,vec3(.33)), t=smoothstep(.12,.75,l)*(1.-.55*away), k=1.22*pow(l,mix(1.6,2.2,away))/(1.+.55*l)*(1.-.18*away); return L/max(l,1e-4)*k*mix(vec3(.23,.034,.015),vec3(.40,.105,.046),t)+L*vec3(.012,.0042,.0036); }`,
  title: 'By the Sea of Crises, the Moon', light: (s) => `As it will be on ${s.when.date.toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })}`, line: 'Earth covers the Sun', still: 'Pinch in on Earth to see the ring. Tap Earth, the ground or the stars.',
  facts: [
    { name: 'Red ground', at: [268, -14], r: 110, fact: 'The only light left is the red ring, spread over the whole plain. People on Earth, looking up at the same moment, see a “blood moon”.' },
    { name: 'Mountains', at: [259, 3], r: 90, fact: 'A real mountain, in its true shape from height measurements: about a mile and a half high and 8 miles away. Peaks like this ring the Sea of Crises. Billions of years of tiny impacts have rounded them.' },
    { name: 'The cold', at: [240, -10], r: 90, fact: 'When Earth takes the Sun away, the ground here can cool by several hundred degrees Fahrenheit in a couple of hours, since there is no air to hold the warmth.' },
  ],
  more: (s) => [{ name: 'Earth', r: 70, at: s.discAt?.dir, fact: `Earth’s night side, with city lights. The ring is sunlight bent through our air: all the world’s sunrises and sunsets at once. Totality lasts about ${s.when.minutes} minutes. Earth is nearly four times as wide as the Sun from here.` }, ...(s.points || []).slice(0, 6).map((p) => ({ name: p.name, r: 34, at: p.dir[2] > 0.02 && p.mag < 3 ? p.dir : null, fact: 'In its real place at that moment.' }))],
})
