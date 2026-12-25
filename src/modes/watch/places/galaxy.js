const P = '/watch/places/desert/', PARTS = { // where each sharp picture lies: right ascension of its left edge, declination of its top (degrees), and its size in degrees and dots
  north: ['uNorth', 345, 70, 90, 60, 3072, 2048], west: ['uWest', 245, 15, 90, 60, 3072, 2048], core: ['uCore', 315, 28, 90, 90, 3072, 3072],
}
const f = (x) => x.toFixed(1)
/** The real Milky Way for a place's sky: the named sharp pictures laid into a soft one of the whole sky. Gives the uniforms and textures to load, and galaxy(direction in the sky) for its shader. */
export function galaxy(names) {
  const use = names.map((n) => PARTS[n]), all = [...use.map((p) => p[0]), 'uSky']
  return {
    uniforms: () => Object.fromEntries(all.map((k) => [k, { value: null }])), textures: [...names.map((n) => [PARTS[n][0], `${P}${n}.webp`, {}]), ['uSky', `${P}sky.webp`, { wrapX: true }]],
    glsl: `uniform sampler2D ${all.join(',')}; const float TOP=.16;
vec3 raise(vec3 c){ c*=c; return c*c*TOP; }
vec3 galaxy(vec3 d){ float ra=atan(d.y,d.x), dec=asin(clamp(d.z,-1.,1.)), k; vec2 m=vec2(.5-ra/(2.*PI),.5-dec/PI), ax=dFdx(m), ay=dFdy(m), q, e; ax.x-=round(ax.x); ay.x-=round(ay.x); vec3 c=raise(textureGrad(uSky,m,ax,ay).rgb); float g=degrees(ra); if(g<0.) g+=360.;
${use.map(([u, a, t, w, h, W, H]) => `  q=vec2((${f(a)}-g)/${f(w)},(${f(t)}-degrees(dec))/${f(h)}); e=min(q,1.-q); k=smoothstep(0.,.14,min(e.x,e.y)); if(k>0.) c=mix(c,raise(crisp(${u},q,vec2(${f(W)},${f(H)}),length(ax*vec2(4.,0.))*3072.).rgb),k);`).join('\n')}
  return c; }
`,
  }
}
