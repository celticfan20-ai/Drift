import * as Astronomy from 'astronomy-engine'
import { panoPlace } from './PanoPlace.js'
import { horizonAt, sunAltAt, dirOf } from '../../../lib/astro/pleiades.js'
import { now as appNow } from '../../../lib/astro/clock.js'
import { compass } from '../../../lib/astro/sky.js'
import { mul, dot } from '../engine/look.js'

export const VALLEY = { lat: 36.9975, lon: -110.1105 }
const P = '/watch/places/desert/', D = Math.PI / 180, RISE = 228.4 - 6 // the sidereal time, in degrees, when the galaxy's middle has just climbed over the buttes
/** The next night when the middle of the Milky Way rises here with the Sun well down and no Moon in the sky. */
export function coreRise(now) {
  const o = new Astronomy.Observer(VALLEY.lat, VALLEY.lon, 1660), lst = (t) => (Astronomy.SiderealTime(t) * 15 + VALLEY.lon + 720) % 360
  for (let n = 0; n < 420; n++) {
    const t0 = new Date(now.getTime() + n * 86164090.5), d = new Date(t0.getTime() + ((RISE - lst(t0) + 360) % 360) / 360 * 86164090.5); if (sunAltAt(d, VALLEY) > -18) continue
    const q = Astronomy.Equator('Moon', d, o, true, true); if (Astronomy.Horizon(d, o, q.ra, q.dec, null).altitude < -1 || Astronomy.Illumination('Moon', d).phase_fraction < 0.04) return { date: d }
  }
  return { date: now }
}
const at = (ra, dec) => (s) => { const l = s.local(dirOf(ra, dec)); return l[2] > 0.03 ? l : null }
export default panoPlace({
  ground: { front: `${P}front.webp`, back: `${P}back.webp`, depth: `${P}depth.webp`, sizes: [[5632, 2403], [4608, 1398]], box: [53, 203, -34, 30] },
  look: [135, 15, 66], high: 88, maxZoom: 4, milky: 0, reach: 0.12, glow: 0.04, alive: 3, stars: { air: 1, twinkle: 0.16, cut: 6.5, gain: 0.62 },
  when() { const k = coreRise(appNow()), f = (o) => k.date.toLocaleString([], { ...o, timeZone: 'America/Denver' }); return { ...k, clock: f({ hour: 'numeric', minute: '2-digit' }), day: f({ month: 'long', day: 'numeric' }) } },
  frame: (date) => { const h = horizonAt(date, VALLEY); return { north: h.north, up: h.up, east: mul(h.west, -1) } },
  points(s) { const o = new Astronomy.Observer(VALLEY.lat, VALLEY.lon, 1660); return [['Mercury', 0.8], ['Venus', 0.55], ['Mars', 1.45], ['Jupiter', 0.75], ['Saturn', 0.9]].map(([name, ci]) => { const q = Astronomy.Equator(name, s.when.date, o, false, true); return { name, ci, dir: s.local(dirOf(q.ra * 15, q.dec)), mag: Math.max(-1.6, Astronomy.Illumination(name, s.when.date).mag) } }) },
  uniforms: () => ({ uCore: { value: null }, uSky: { value: null }, uNorth: { value: null }, uWest: { value: null } }), textures: [['uCore', `${P}core.webp`, {}], ['uNorth', `${P}north.webp`, {}], ['uWest', `${P}west.webp`, {}], ['uSky', `${P}sky.webp`, { wrapX: true }]],
  live(u) { u.uTint.value.set(0.092, 0.098, 0.112) },
  back: true, land: true,
  glsl: `uniform sampler2D uCore,uNorth,uWest,uSky; const float TOP=.16;
vec3 raise(vec3 c){ c*=c; return c*c*TOP; }
// the real Milky Way: three sharp pictures, of its middle, of the band through Cygnus and of the emptier sky in the southwest, laid into a soft one of the whole sky
vec3 galaxy(vec3 d){ float ra=atan(d.y,d.x), dec=asin(clamp(d.z,-1.,1.)); vec2 m=vec2(.5-ra/(2.*PI),.5-dec/PI), ax=dFdx(m), ay=dFdy(m); ax.x-=round(ax.x); ay.x-=round(ay.x); vec3 c=raise(textureGrad(uSky,m,ax,ay).rgb); float g=degrees(ra); if(g<0.) g+=360.; vec2 q=vec2((345.-g)/90.,(70.-degrees(dec))/60.), e=min(q,1.-q); float k=smoothstep(0.,.14,min(e.x,e.y)); if(k>0.) c=mix(c,raise(crisp(uNorth,q,vec2(3072.,2048.),length(ax*vec2(4.,0.))*3072.).rgb),k);
  q=vec2((245.-g)/90.,(15.-degrees(dec))/60.); e=min(q,1.-q); k=smoothstep(0.,.14,min(e.x,e.y)); if(k>0.) c=mix(c,raise(crisp(uWest,q,vec2(3072.,2048.),length(ax*vec2(4.,0.))*3072.).rgb),k);
  q=vec2((315.-g)/90.,(28.-degrees(dec))/90.); e=min(q,1.-q); k=smoothstep(0.,.14,min(e.x,min(e.y,1.))); if(k>0.) c=mix(c,raise(crisp(uCore,q,vec2(3072.),length(ax*vec2(4.,0.))*3072.).rgb),k); return c; }
vec3 back(vec3 h,vec3 c,inout float hide){ float z=max(h.z,.02); vec3 g=galaxy(normalize(uX*h.x+uY*h.y+uZ*h.z)); float l=dot(g,vec3(.3,.5,.2)); g=max(mix(vec3(l),g,1.25),0.)*7.5; g=pow(g,vec3(1.12))*exp(-vec3(.10,.13,.19)/(z+.03));
  float low=exp(-max(h.z,0.)*5.5); return g+vec3(.0024,.0033,.0056)+vec3(.0052,.0062,.0046)*low+vec3(.0022,.0016,.0010)*exp(-max(h.z,0.)*22.); }
vec3 land(vec3 h,vec3 L,vec4 g){ float R=farOf(vec2(atan(h.x,h.y),asin(clamp(h.z,-1.,1.)))); float l=dot(L,vec3(.3,.5,.2)); L=mix(vec3(l)*vec3(.92,.98,1.12),L,.72); return mix(L,vec3(.0072,.0082,.0088),(1.-exp(-R/42000.))*.9); }`,
  title: 'Monument Valley, Arizona and Utah', light: (s) => `Next seen like this ${s.when.day}, at ${s.when.clock} there`,
  line: (s) => { const f = s.cam && [dot(s.cam.f, s.E), dot(s.cam.f, s.N)]; return f ? `Facing ${compass((Math.atan2(f[0], f[1]) / D + 360) % 360)}` : 'The Milky Way rising' }, still: 'The middle of our galaxy, coming up over the desert. Tap it, the dark lanes or the rocks.',
  facts: [
    { name: 'West Mitten Butte', at: [119, 5], r: 60, fact: 'About 1,000 feet from its base to its top, a mile from where you stand. From the side it looks like a hand in a mitten; you see it edge-on. This is Navajo land, and its name in Navajo is Tsé Biiʼ Ndzisgaii: white streaks in the rocks.' },
    { name: 'Merrick Butte', at: [131, 3], r: 60, fact: 'The cliffs are old desert sand dunes, pressed to stone about 270 million years ago. Softer red shale beneath them wears away, and the cliffs break off in slabs.' },
    { name: 'The middle of the galaxy', at: at(266.42, -29.01), r: 80, fact: 'About 27,000 light years away. A black hole of 4 million Suns sits right there, hidden behind dust. The glow around it is billions of old stars.' },
    { name: 'The Great Rift', at: at(277, -5), r: 80, fact: 'The dark lane is not empty sky. It is cold dust, a few hundred to a few thousand light years from us, blocking the stars behind it.' },
    { name: 'Antares', at: at(247.35, -26.43), r: 44, fact: 'A red supergiant in Scorpius, about 550 light years away. In place of our Sun, it would reach past the orbit of Mars.' },
    { name: 'Vega', at: at(279.23, 38.78), r: 44, fact: 'Only 25 light years away. Earth’s axis slowly wobbles, and in about 12,000 years this will be the North Star.' },
  ],
  more: (s) => (s.points || []).filter((p) => p.dir[2] > 0.03).map((p) => ({ name: p.name, r: 40, at: p.dir, fact: 'A planet, where it will really be that night.' })),
})
