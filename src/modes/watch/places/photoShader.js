// A real photograph hung around you as part of a sphere. A small depth picture (worked out from the photo, artistic) lets near parts slide
// against far ones as your head moves. Past the photo's edge its broad light dies away into the real Milky Way.
export const PHOTO = `precision highp float; in vec2 vUv; out vec4 o; const float PI=3.14159265;
uniform vec3 uR,uU,uF,uX,uY,uZ; uniform vec2 uTan,uSpan,uEye,uSize,uFineSize; uniform vec4 uFineBox, uBall; uniform float uDeep,uFineK,uMilkyK,uEdge,uGain,uSpill;
uniform sampler2D uPhoto,uFine,uDepth,uMilky;
// how near (r) and how much the photo covers the sky (g): from the depth picture, or worked out exactly for a photographed globe
float far2(vec2 s){ vec2 q=(s-uBall.xy)/uBall.zw; return dot(q,q); }
float near(vec2 s){ return uBall.z>0. ? max(0.,1.-far2(s)) : textureLod(uDepth,clamp(s,0.,1.),0.).r-.5; }
vec3 lin(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }
vec3 milky(vec3 d){ vec2 m=vec2(.5-atan(d.y,d.x)/(2.*PI),.5-asin(clamp(d.z,-1.,1.))/PI), z=vec2(textureSize(uMilky,0)), p=m*z-.5, f=fract(p), a=f*f, b=a*f; p-=f; vec2 w0=(1.-3.*f+3.*a-b)/6., w1=(4.-6.*a+3.*b)/6., w3=b/6., w2=1.-w0-w1-w3, g=w2+w3, s0=(p-.5+w1/(w0+w1))/z, s1=(p+1.5+w3/g)/z; // smooth between its picture dots however close you look
  return pow(mix(mix(textureLod(uMilky,s0,0.).rgb,textureLod(uMilky,vec2(s1.x,s0.y),0.).rgb,g.x),mix(textureLod(uMilky,vec2(s0.x,s1.y),0.).rgb,textureLod(uMilky,s1,0.).rgb,g.x),g.y),vec3(1.35)); }
// Catmull-Rom where the photo is magnified: rounder and crisper than plain smoothing, never blocky
vec3 look(sampler2D t,vec2 uv,vec2 size,vec2 gx,vec2 gy){ float f=max(length(gx*size),length(gy*size)); vec3 soft=textureGrad(t,uv,gx,gy).rgb; if(f>.95) return lin(soft);
  vec2 p=uv*size, c=floor(p-.5)+.5, q=p-c; vec2 w0=q*(-.5+q*(1.-.5*q)), w1=1.+q*q*(-2.5+1.5*q), w2=q*(.5+q*(2.-1.5*q)), w3=q*q*(-.5+.5*q), w=w1+w2, a=(c-1.)/size, b=(c+w2/w)/size, d=(c+2.)/size;
  float x0=w.x*w0.y,x1=w0.x*w.y,x2=w.x*w.y,x3=w3.x*w.y,x4=w.x*w3.y; vec3 r=(textureLod(t,vec2(b.x,a.y),0.).rgb*x0+textureLod(t,vec2(a.x,b.y),0.).rgb*x1+textureLod(t,b,0.).rgb*x2+textureLod(t,vec2(d.x,b.y),0.).rgb*x3+textureLod(t,vec2(b.x,d.y),0.).rgb*x4)/(x0+x1+x2+x3+x4);
  return lin(clamp(mix(r,soft,smoothstep(.75,.95,f)),0.,1.)); }
void main(){ vec2 q=vUv*2.-1.; vec3 d=normalize(uF+uR*q.x*uTan.x+uU*q.y*uTan.y), l=vec3(dot(d,uX),dot(d,uY),dot(d,uZ)); vec3 sky=uMilkyK>.003?milky(d)*uMilkyK:vec3(0.);
  vec2 a=vec2(atan(l.x,l.y),asin(clamp(l.z,-1.,1.))), p=vec2(a.x/uSpan.x+.5,.5-a.y/uSpan.y), s=p; vec2 eye=vec2(uEye.x,-uEye.y); for(int i=0;i<6;i++){ float z=near(s); s=mix(s,p+eye*z*uDeep/uSpan,.8); }
  vec2 e=min(s,1.-s)*uSpan; float in1=smoothstep(0.,uEdge,e.x)*smoothstep(0.,uEdge,e.y); { float r=sqrt(far2(s)), w=max(fwidth(r),1e-4)*1.2; in1*= uBall.z>0. ? 1.-smoothstep(1.-w,1.+w,r) : textureLod(uDepth,clamp(s,0.,1.),0.).g; } float off=length(max(-e,0.)+max(uEdge-e,0.)*.5);
  vec3 col=sky; float spill=uSpill*exp(-off*off/(uEdge*uEdge*5.)); if(spill>.002) { float lod=log2(max(uSize.x,uSize.y))-2.6; vec2 c=clamp(s,.13,.87); vec3 g=vec3(0.); for(int i=0;i<4;i++) g+=lin(textureLod(uPhoto,clamp(c+vec2(i&1,i>>1)*.16-.08,.1,.9),lod).rgb); col+=g*.25*spill*(1.-in1)*.1; }
  if(in1>0.){ vec2 gx=dFdx(s),gy=dFdy(s); if(max(abs(gx.x),abs(gy.x))>.4){ gx=gy=vec2(0.); } vec3 c=look(uPhoto,s,uSize,gx,gy);
    if(uFineK>0.){ vec2 fs=uFineBox.zw-uFineBox.xy, fu=(s-uFineBox.xy)/fs, fe=min(fu,1.-fu); float k=smoothstep(0.,.05,min(fe.x,fe.y))*uFineK; if(k>0.) c=mix(c,look(uFine,fu,uFineSize,gx/fs,gy/fs),k); }
    col=mix(col,c*uGain,in1); }
  o=vec4(col,step(.35,in1)); }`
