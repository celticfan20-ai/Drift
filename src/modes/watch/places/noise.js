/** Smooth noise for the places' shaders. */
export const NOISE = `
float hh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n2(vec2 p){ vec2 i=floor(p), f=p-i; f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(hh(i),hh(i+vec2(1.,0.)),f.x),mix(hh(i+vec2(0.,1.)),hh(i+vec2(1.,1.)),f.x),f.y)*2.-1.; }
float fb(vec2 p){ return n2(p)*.5+n2(p*2.03+7.1)*.26+n2(p*4.1+3.3)*.14+n2(p*8.3+1.7)*.08; }
`
