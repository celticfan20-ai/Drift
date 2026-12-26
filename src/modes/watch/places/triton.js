import { panoPlace } from './PanoPlace.js'
import { onBody } from './farBodies.js'
import { NOISE } from './noise.js'

const P = '/watch/places/triton/', W = onBody({ body: 'triton', site: { lat: -50, lon: 2 }, sun: [255, 25], days: 6 })
export default panoPlace({
  ground: { front: `${P}front.webp`, back: `${P}back.webp`, depth: `${P}depth.webp`, sizes: [[5632, 2403], [6144, 1864]], box: [277, 427, -34, 30] },
  look: [351, 14, 66], high: 86, maxZoom: 7, milky: 0.016, reach: 0.12, glow: 0.05, stars: { gain: 0.6, cut: 6.4 }, when: W.when, frame: W.frame,
  views: [{ id: 'stay', look: [351, 14, 66] }, { id: 'neptune', look: [357, 39.3, 20] }],
  disc: { tex: `${P}neptune.webp`, k: 1.25, dark: 0.0006, at: W.disc }, live(u, s) { u.uMilkyK.value *= Math.min(1, s.stage.look.fov / 30) },
  // a geyser 10 miles away: straight up for 5 miles, then the wind takes it west in a long flat cloud
  soft: { scale: 0.5, every: 4, glsl: `${NOISE}
const vec2 TO=vec2(-.2419,.9703), SIDE=vec2(.9703,.2419); const float DIST=16.;
vec4 soft(vec3 h){ float a=dot(h.xy,TO); if(a<.06||h.z<-.02||h.z>.8) return vec4(0.); float s=DIST/a, x=dot(h.xy,SIDE)*s, z=h.z*s+.095, t=uTime*.030; float wob=.10*n2(vec2(z*.55-t*.5,1.))*z*.6-1.9*pow(smoothstep(4.2,8.6,z),2.2);
  float w=.035+.066*z+.22*smoothstep(5.5,8.2,z), u=(x-wob)/w, e=fb(vec2(u*1.1+3.,z*1.5-t*2.)), f=fb(vec2(u*2.6,z*3.6-t*3.+9.)); float col=exp(-u*u*(1.25-.7*e))*(1.05+.65*e+.5*f)*smoothstep(8.35,7.3,z)*(1.-.35*z/8.+.7*exp(-z/1.3));
  float d=max(-x,0.), mid=7.62-.012*d+.10*n2(vec2(d*.28+t*.4,2.)), th=.30+.05*pow(d,.8), y=(z-mid)/th; float g=fb(vec2(x*.42+t*.30,y*.9+4.)), k=mix(.5,fb(vec2(x*1.3+t*.45,y*2.1)),1./(1.+pow(s/24.,4.))); g=mix(.5,g,1./(1.+pow(s/55.,4.))); float tail=exp(-y*y*(y<0.?.75-.4*g:1.7))*(.85+.55*g+.35*k)*smoothstep(-.5,-2.6,x)*exp(-d/46.)*(1.-smoothstep(70.,130.,d));
  float rain=smoothstep(mid,mid-.4,z)*smoothstep(0.,4.,d)*exp(-d/26.)*exp(-(mid-z)/1.9)*(.8+.4*n2(vec2(log(1.+d)*1.6+t*.05,z*.35+3.)))*.20; float A=1.-exp(-(1.5*col+1.05*tail+max(rain,0.)));
  float sun=.62+.38*clamp(-u*.55+.4+.5*f,0.,1.)*col/(col+tail+.05)+.30*smoothstep(-.6,1.,y+.8*k)*tail/(col+tail+.05); return vec4(A*sun,A,0.,1.); }` },
  back: true, front: true,
  glsl: `vec3 back(vec3 h,vec3 c,inout float hide){ float m=max(dot(h,vec3(-.8754,-.2346,.4226)),0.), d=acos(min(m,1.)), z=max(h.z,0.); return c+vec3(.020,.026,.036)*(exp(-pow((z-.012)/.012,2.))*.7+exp(-z/.03)*.4)*(.5+2.*pow(m,5.))+vec3(1.,.985,.95)*(6.*(1.-smoothstep(.0012,.0012+uPx,d))+.4*exp(-d/.0045)+.03*exp(-d/.03)); }
vec3 front(vec3 h,vec3 c,inout float hide){ vec2 e=1./vec2(textureSize(uSoftPic,0)); vec2 a=.25*(textureLod(uSoftPic,vUv+e*vec2(.5,1.),0.).rg+textureLod(uSoftPic,vUv+e*vec2(-1.,.5),0.).rg+textureLod(uSoftPic,vUv+e*vec2(-.5,-1.),0.).rg+textureLod(uSoftPic,vUv+e*vec2(1.,-.5),0.).rg); if(a.y>.5) hide=1.; return c*(1.-a.y)+vec3(.40,.335,.30)*a.x; }`,
  title: 'Near Mahilani, Triton', light: 'Afternoon in the southern summer', line: 'A geyser, with Neptune above it', still: 'The plume rises about 5 miles, then drifts west. Tap it, Neptune or the ice.',
  facts: [
    { name: 'The plume', at: [346, 15], r: 90, fact: 'Nitrogen gas and dark dust, shooting up about 5 miles before the thin wind bends it. Voyager 2 caught this one in the act in 1989. Sunlight warming clear ice from inside may be what drives it.' },
    { name: 'Long cloud', at: [315, 19], r: 90, fact: 'The dust drifts downwind for about 100 miles and settles in dark streaks. Voyager saw more than 100 such streaks on Triton’s southern cap.' },
    { name: 'Pink frost', at: [2, -20], r: 110, fact: 'Frozen nitrogen with a little methane, tinted pink by sunlight and swept into low drifts by the thin wind. At about 390 degrees below zero this is one of the coldest surfaces we have measured.' },
    { name: 'The Sun', at: [255, 25], r: 60, fact: 'About 2.8 billion miles away: a dazzling point, 900 times fainter than on Earth.' },
  ],
  more: (s) => [{ name: 'Neptune', r: 90, at: s.discAt?.dir, fact: 'Sixteen times wider than our Moon looks from Earth, and fixed in this sky. Triton circles it backwards, so it was probably captured long ago from beyond. Its true color is a pale blue, not the deep blue of older pictures.' }],
})
