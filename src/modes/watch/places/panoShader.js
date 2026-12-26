// The ground of a place, baked once as a picture that wraps round you, under a sky worked out live. Near things shift against far ones as your head moves.
export const panoShader = (c) => `precision highp float; in vec2 vUv; out vec4 o; const float PI=3.14159265;
uniform vec3 uR,uU,uF,uX,uY,uZ,uEye,uTint,uDiscS; uniform vec2 uTan,uFrontSize,uBackSize; uniform vec4 uFrontBox,uBackBox,uDiscP; uniform mat3 uDiscM; uniform float uMilkyK,uLandIn,uPx,uTime,uDiscK,uDiscDark; uniform vec4 uDiscAir;
uniform sampler2D uFront,uBack,uDepth,uMilky,uDisc,uSoftPic${c.mask ? ',uMask' : ''};
vec3 lin(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }
vec3 milky(vec3 d){ vec2 m=vec2(.5-atan(d.y,d.x)/(2.*PI),.5-asin(clamp(d.z,-1.,1.))/PI), z=vec2(textureSize(uMilky,0)), p=m*z-.5, f=fract(p), a=f*f, b=a*f; p-=f; vec2 w0=(1.-3.*f+3.*a-b)/6., w1=(4.-6.*a+3.*b)/6., w3=b/6., w2=1.-w0-w1-w3, g=w2+w3, s0=(p-.5+w1/(w0+w1))/z, s1=(p+1.5+w3/g)/z; // smooth between its picture dots however close you look
  return pow(mix(mix(textureLod(uMilky,s0,0.).rgb,textureLod(uMilky,vec2(s1.x,s0.y),0.).rgb,g.x),mix(textureLod(uMilky,vec2(s0.x,s1.y),0.).rgb,textureLod(uMilky,s1,0.).rgb,g.x),g.y),vec3(1.35)); }
// rounder and crisper than plain smoothing where the picture is magnified
vec4 crisp(sampler2D t,vec2 uv,vec2 size,float k){ if(k>.95) return textureLod(t,uv,max(0.,log2(k))); vec2 p=uv*size, c=floor(p-.5)+.5, q=p-c; vec2 w0=q*(-.5+q*(1.-.5*q)), w1=1.+q*q*(-2.5+1.5*q), w2=q*(.5+q*(2.-1.5*q)), w3=q*q*(-.5+.5*q), w=w1+w2, a=(c-1.)/size, b=(c+w2/w)/size, d=(c+2.)/size;
  float x0=w.x*w0.y,x1=w0.x*w.y,x2=w.x*w.y,x3=w3.x*w.y,x4=w.x*w3.y; vec4 r=(textureLod(t,vec2(b.x,a.y),0.)*x0+textureLod(t,vec2(a.x,b.y),0.)*x1+textureLod(t,b,0.)*x2+textureLod(t,vec2(d.x,b.y),0.)*x3+textureLod(t,vec2(b.x,d.y),0.)*x4)/(x0+x1+x2+x3+x4); return clamp(mix(r,textureLod(t,uv,0.),smoothstep(.75,.95,k)),0.,1.); }
vec2 inBox(vec2 p,vec4 b){ float a=p.x-b.x; a-=2.*PI*floor(a/(2.*PI)); return vec2(a/(b.y-b.x),(b.w-p.y)/(b.w-b.z)); }
float farOf(vec2 p){ return exp(textureLod(uDepth,vec2(p.x/(2.*PI)+.5,(uFrontBox.w-p.y)/(uFrontBox.w-uFrontBox.z)),0.).r*11.); }
vec2 uvF; // where in the front picture this look lands
vec4 ground(vec3 h){ vec2 p=vec2(atan(h.x,h.y),asin(clamp(h.z,-1.,1.))); if(p.y>uFrontBox.w) return vec4(0.); vec3 g=normalize(h*farOf(p)+uEye); p=vec2(atan(g.x,g.y),asin(clamp(g.z,-1.,1.))); uvF=inBox(p,uFrontBox); if(p.y>uFrontBox.w) return vec4(0.);
  float e=smoothstep(0.,.003,min(uvF.x,1.-uvF.x)); vec4 r=vec4(0.); uvF.y=min(uvF.y,.9995); if(e>0.) r=crisp(uFront,uvF,uFrontSize,uPx*uFrontSize.y/(uFrontBox.w-uFrontBox.z)); if(e<1.) r=mix(crisp(uBack,inBox(p,uBackBox),uBackSize,uPx*uBackSize.y/(uBackBox.w-uBackBox.z)),r,e); return vec4(lin(r.rgb),r.a); }
// a neighbour world: true size, lit by the real Sun, with its real map
vec4 disc(vec3 h){ if(uDiscP.w<=0.) return vec4(0.); float cd=dot(h,uDiscP.xyz), R=uDiscP.w, s=sin(R); vec3 q=h-uDiscP.xyz*cd; float r=length(q)/s, aa=uPx/R*.8; if(cd<0.||r>1.6) return vec4(0.);
  vec3 air=vec3(0.); float back=0.; if(uDiscAir.w>0.){ float up=dot(normalize(q+1e-9),uDiscS), day=smoothstep(-.25,.35,up*.9+.1*-cd); air=uDiscAir.rgb*exp(-max(r-1.,0.)/uDiscAir.w)*day*step(1.,r); }
  float a=1.-smoothstep(1.-aa,1.+aa,r); if(a<=0.) return vec4(air,0.); vec3 n=normalize(q/s-uDiscP.xyz*sqrt(max(0.,1.-min(r*r,1.)))); float c0=dot(n,uDiscS), l=${c.disc?.bare ? 'smoothstep(-.01,.04,c0)*max(c0,0.)*1.7/(max(c0,0.)+max(dot(n,-h),0.)+.02)' /* bare dusty ground is as bright at its edge as in its middle: a full Moon looks flat */ : 'smoothstep(-.04,.10,c0)*pow(max(c0,0.),.8)'}; vec3 m=uDiscM*n; vec2 uv=vec2(fract(atan(m.y,m.x)/(2.*PI)+.5),.5-asin(clamp(m.z,-1.,1.))/PI);
  float lod=log2(max(uPx/R*float(textureSize(uDisc,0).y)/2.2,1.)); vec3 t=lin(textureLod(uDisc,uv,lod).rgb); float rim=pow(1.-abs(dot(n,h)),2.6)*step(1e-4,uDiscAir.w); t=mix(t,uDiscAir.rgb*1.6,.5*rim); return vec4(t*(l*uDiscK+uDiscDark)*a+air*(1.-a),a); }
${c.glsl || ''}
void main(){ vec2 q=vUv*2.-1.; vec3 d=normalize(uF+uR*q.x*uTan.x+uU*q.y*uTan.y), h=vec3(dot(d,uX),dot(d,uY),dot(d,uZ)); vec3 col=uMilkyK>.002&&h.z>-.12?milky(d)*uMilkyK:vec3(0.); float hide=0.;
  ${c.back ? 'col=back(h,col,hide);' : ''} vec4 D=disc(h); col=col*(1.-D.a)+D.rgb; hide=max(hide,D.a); ${c.front ? 'col=front(h,col,hide);' : ''}
  vec4 g=ground(h); g.a*=uLandIn; if(g.a>0.){ vec3 L=g.rgb*uTint; ${c.land ? 'L=land(h,L,g);' : ''} col=mix(col,L,g.a); hide=max(hide,step(.35,g.a)); } ${c.over ? 'col=over(h,col,g.a);' : ''}
  o=vec4(max(col,vec3(0.)),step(.35,hide)); }`
/** Soft, slow things (aurora, plumes, rain) are drawn small and laid under the sharp picture. */
export const softShader = (glsl) => `precision highp float; in vec2 vUv; out vec4 o; const float PI=3.14159265; uniform vec3 uR,uU,uF,uX,uY,uZ; uniform vec2 uTan; uniform float uTime; ${glsl}
void main(){ vec2 q=vUv*2.-1.; vec3 d=normalize(uF+uR*q.x*uTan.x+uU*q.y*uTan.y); o=soft(vec3(dot(d,uX),dot(d,uY),dot(d,uZ))); }`
