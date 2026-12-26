// Shaders of the Pleiades scene. Space is in parsecs from the Sun, J2000 axes; the ground is in metres with z up.
// Nothing here marches through dust: the cloud is a photograph (three layers of it), the imagined ground is worked out once and kept.
const PI = 3.14159265
export const BOX = [-0.721, -0.452, 0.646, 0.518] // what the photo covers: west, south, east, north, in degrees on the plane tangent at RA 56.75, Dec +24.12

// ---- the photo's broad light, softened, for the layers behind. alpha: how deep the dust lies there (pc past the middle), near each bright star about where that star is
export const BROAD = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uNeb; uniform float uS, uLod; uniform vec3 uAt[9];
void main(){ vec3 c=vec3(0.); float w=0.; for(int y=-6;y<=6;y++) for(int x=-6;x<=6;x++){ vec2 d=vec2(x,y)/6.; float k=exp(-dot(d,d)*3.2); c+=k*textureLod(uNeb,vUv+d*uS*vec2(1.,${((BOX[2] - BOX[0]) / (BOX[3] - BOX[1])).toFixed(4)}),uLod).rgb; w+=k; }
  vec2 q=mix(vec2(${BOX[0]},${BOX[1]}),vec2(${BOX[2]},${BOX[3]}),vUv); float z=.02, a=.02; for(int i=0;i<9;i++){ vec2 e=q-uAt[i].xy; float k=exp(-dot(e,e)/.030); z+=k*uAt[i].z; a+=k; }
  o=vec4(c/w,z/a*.95); }`

const HEAD = `precision highp float; in vec2 vUv; out vec4 o; uniform vec3 uR,uU,uF,uX,uY,uZ,uSun; uniform vec2 uTan; uniform float uPx; uniform sampler2D uNoise,uGround; const float PI=${PI};
`
// ---- the ground of the imagined world: a real photograph of ropy lava, repeating every 60 degrees around you, lit again by this world's own low sun
const LAND = `uniform vec4 uLava; // top and bottom of the strip in radians, ready, width
float kea(float a){ float x=(a+.62)/1.9; if(x<=0.||x>=1.) return 0.; // the long outline of Mauna Kea, a real shield volcano
  const float H[16]=float[16](0.,.10,.24,.40,.45,.56,.71,.85,.93,1.,.90,.80,.62,.40,.17,0.); float k=x*15.; int i=int(k); float f=k-float(i); return mix(H[i],H[min(i+1,15)],f*f*(3.-2.*f))*.088; }
// the height of old gullies and flows on that mountain's side, as seen from here
float side(vec2 p){ return textureLod(uNoise,p*vec2(.55,1.7),0.).g+.5*textureLod(uNoise,p*vec2(1.7,4.3)+.37,0.).g+.25*textureLod(uNoise,p*vec2(5.1,11.)+.71,0.).g; }
vec4 land(vec3 rd,float lod){ float a=atan(rd.x,rd.y), el=asin(clamp(rd.z,-1.,1.)); vec3 S=vec3(dot(uSun,uX),dot(uSun,uY),dot(uSun,uZ)); float sa=a-atan(S.x,S.y); sa=atan(sin(sa),cos(sa)); float glow=exp(-acos(clamp(dot(rd,S),-1.,1.))*2.4); vec3 haze=vec3(.0035,.0060,.0125)+vec3(.050,.038,.029)*glow;
  float px=uPx*1.1, r=kea(a); if(r>.0005) r+=min(r*.10,.0045)*(textureLod(uNoise,vec2(a*1.3,.31),0.).g-.5+.4*(textureLod(uNoise,vec2(a*5.7,.77),0.).g-.5)); float far=clamp((r-el)/px+.5,0.,1.)*step(.0005,r); float up=clamp(el/max(r,.004),0.,1.); vec2 sp=vec2(a*1.2+.35*(1.-up)*sin(a*3.),el*2.6+a*.2); float h0=side(sp), dx=side(sp+vec2(.012,0.))-h0, dy=side(sp+vec2(0.,.012))-h0, sl=clamp(.5-2.6*dx*clamp(sa*3.,-1.,1.)+1.5*dy,0.,1.6);
  vec3 mt=haze*(.17+.50*smoothstep(.030,-.002,el)+.34*sl)+vec3(1.,.74,.50)*.0075*sl*sl*exp(-sa*sa*1.6)+vec3(.0007,.0013,.0027); vec2 uv=vec2(a*7./(2.*PI)+.36,(uLava.x-el)/(uLava.x-uLava.y)); if(el>uLava.x) return vec4(mt*far,far)*uLava.z;
  vec4 g=textureLod(uGround,vec2(uv.x,min(uv.y,.995)),lod); vec2 n=(g.gb-.5)*2.; float near=clamp(-el/.45,0.,1.), t=1.75/max(-el,.004); // metres away
  float b=g.r*2.4, lit=max(0.,S.z*1.2+(-n.y*cos(sa)*1.25+n.x*sin(sa)*1.25)+.03); lit=smoothstep(.02,1.5,lit)*1.5+.10; float face=.30+.70*exp(-sa*sa*1.3), wide=.82+.18*sin(a*2.3+1.)*sin(a*1.1);
  vec3 al=vec3(.0225,.0228,.0250)*pow(b,1.45)*.92*wide; vec3 L=al*(vec3(1.,.80,.58)*lit*3.5*(.35+.65*face)*face+vec3(.36,.60,1.)*1.45*(.9+.25*n.y)+vec3(1.,.84,.68)*.16);
  L+=vec3(1.,.86,.68)*pow(clamp(b-.95,0.,1.),2.)*lit*face*.035; // the glassy skin of fresh lava
  L*=1.-smoothstep(-.33,-.52,el)*.97; L=mix(L,haze,.80*(1.-exp(-t/170.))); return vec4(mix(mt*far,L,g.a),max(far,g.a))*uLava.z; }
`

// ---- everything behind the stars. Only drawn again when the view changes
export const SKY = `${HEAD}${LAND}uniform vec3 uP,uE,uN,uA,uBand,uMoon,uMoonSun; uniform float uRelief,uNebK,uMilkyK,uGrey,uLand,uDusk,uMoonK; uniform int uMode; uniform sampler2D uNeb,uMid,uLow,uMilky,uMoonMap; uniform mat3 uMoonM; uniform vec2 uSize;
const float ZM=134.7, DEG=57.29578; const vec4 BOX=vec4(${BOX.join()});
vec3 moonPic(vec3 n){ vec3 m=uMoonM*n; float lod=log2(max(uPx/.00455*float(textureSize(uMoonMap,0).y)/3.14,1.)); return textureLod(uMoonMap,vec2(fract(atan(m.y,m.x)/(2.*PI)+.5),.5-asin(clamp(m.z,-1.,1.))/PI),lod).rgb; }
vec3 milky(vec3 d){ vec2 m=vec2(.5-atan(d.y,d.x)/(2.*PI),.5-asin(clamp(d.z,-1.,1.))/PI), z=vec2(textureSize(uMilky,0)), p=m*z-.5, f=fract(p), a=f*f, b=a*f; p-=f; vec2 w0=(1.-3.*f+3.*a-b)/6., w1=(4.-6.*a+3.*b)/6., w3=b/6., w2=1.-w0-w1-w3, g=w2+w3, s0=(p-.5+w1/(w0+w1))/z, s1=(p+1.5+w3/g)/z; // smooth between its picture dots however close you look
  return pow(mix(mix(textureLod(uMilky,s0,0.).rgb,textureLod(uMilky,vec2(s1.x,s0.y),0.).rgb,g.x),mix(textureLod(uMilky,vec2(s0.x,s1.y),0.).rgb,textureLod(uMilky,s1,0.).rgb,g.x),g.y),vec3(1.35)); }


vec2 at(vec3 c,vec3 r,float z){ vec3 p=c+r*((z-c.z)/r.z); return p.xy/(p.z+ZM)*DEG; } // where the ray meets the layer at depth z, as a place on Earth's sky
// The cloud: the photo in three layers. Broad light lies deepest, the finest wisps nearest, so they slide past each other as the eye moves. From Earth they fall together into the photo again.
vec3 dust(vec3 d){
  vec3 c=vec3(dot(uP,uE),dot(uP,uN),dot(uP,uA)-ZM), r=vec3(dot(d,uE),dot(d,uN),dot(d,uA)); float turn=smoothstep(.10,.35,abs(r.z)); if(turn<=0.||r.z*c.z>0.) return vec3(0.); vec2 sz=BOX.zw-BOX.xy;
  float z=0.; for(int i=0;i<4;i++){ vec2 u=(at(c,r,z)-BOX.xy)/sz; z=mix(z,textureLod(uLow,u,0.).a*uRelief,.75); }
  vec2 q=at(c,r,z), qf=at(c,r,z-.20), ql=at(c,r,z+.32), u=(q-BOX.xy)/sz, uf=(qf-BOX.xy)/sz, ul=(ql-BOX.xy)/sz; vec2 dx=dFdx(uf), dy=dFdy(uf);
  vec2 e=min(q-BOX.xy,BOX.zw-q), el=min(ql-BOX.xy,BOX.zw-ql); vec2 wob=(textureLod(uNoise,q*.55+.2,2.).ga-.5)*.16;
  vec2 g=smoothstep(vec2(0.),vec2(.17),e+wob*.6-.02), gl=smoothstep(vec2(-.30),vec2(.20),el+wob); float in1=g.x*g.y, in2=gl.x*gl.y; if(in2<=0.) return vec3(0.); // past the edge of the photo only its broad light goes on, and dies away
  vec3 low=textureLod(uLow,ul,0.).rgb, lowh=textureLod(uLow,u,0.).rgb, mid=textureLod(uMid,u,0.).rgb, midf=textureLod(uMid,uf,0.).rgb, fine=textureGrad(uNeb,uf,dx,dy).rgb;
  vec3 L=low*in2*in2+((mid-lowh)+(fine-midf)*1.15)*in1; L=max(L,vec3(0.)); float l=dot(L,vec3(.3,.4,.3)); L+=vec3(.16,.10,.04)*l*smoothstep(.0,.22,l); return L*turn; }

// ---- the star of the imagined world and the dust that circles it: a faint, soft band of light along the planets' plane, like the zodiacal light at home, only stronger
vec3 zodi(vec3 d){ float e=acos(clamp(dot(d,uSun),-1.,1.)), b=asin(clamp(dot(d,uBand),-1.,1.)), w=.085+.13*e; float band=exp(-b*b/(w*w))*exp(-e*1.15)*.040, round=.020*exp(-e*7.);
  return vec3(1.,.86,.70)*(band+round)+vec3(1.,.96,.90)*(smoothstep(.0056,.0050,e)*26.+.026*exp(-e*26.)+.22*exp(-e*170.)); }

// ---- standing at home
float ridge(float a){ float x=a/(2.*PI); float h=textureLod(uNoise,vec2(x*2.,.37),1.).g*.055+textureLod(uNoise,vec2(x*7.,.81),1.).g*.020; float t=textureLod(uNoise,vec2(x*46.,.23),0.).b; return h*.9-.006+t*t*.013*smoothstep(.30,.62,textureLod(uNoise,vec2(x*5.,.11),1.).g); }
vec3 home(vec3 col,vec3 d,out float dist){
  float up=dot(d,uZ), el=asin(clamp(up,-1.,1.)), az=atan(dot(d,uX),dot(d,uY)); dist=0.; float X=1./(max(up,0.)+.05), T=mix(1.,exp(-.13*X),uLand);
  vec3 g=mix(vec3(.0011,.0016,.0030),vec3(.0052,.0062,.0078),exp(-max(el,0.)*4.6))*(1.+uMoonK*3.2); { // the last of dusk: a glow low where the Sun went down, and a deep blue that fades away from it
    vec2 a=normalize(vec2(dot(d,uX),dot(d,uY))+1e-6), s0=normalize(vec2(dot(uMoonSun,uX),dot(uMoonSun,uY))+1e-6); float k=.5+.5*dot(a,s0), e0=max(el,0.), side=mix(.5,k*k,smoothstep(1.4,.5,e0));
    vec3 w=uDusk*(vec3(.0075,.0145,.034)*(.45+1.5*side)*exp(-e0*1.1)+vec3(.030,.050,.082)*side*side*exp(-e0*4.5)+vec3(.115,.056,.022)*pow(k,6.)*exp(-e0*13.)); w.g=max(w.g,sqrt(w.r*w.b)); g+=w; } col=col*T+g*uLand;
  float dm=acos(clamp(dot(d,uMoon),-1.,1.)); if(uMoonK>0.){ col+=uLand*uMoonK*vec3(.80,.88,1.)*(.05*exp(-dm*9.)+.09*exp(-dm*45.))*(.12+.88*smoothstep(.00005,.0006,uPx)); if(dm<.0052){ vec3 r=normalize(cross(uMoon,uZ)),u=cross(r,uMoon); vec2 e=vec2(dot(d,r),dot(d,u))/.00455; float z=1.-dot(e,e); if(z>0.){ vec3 n=r*e.x+u*e.y-uMoon*sqrt(z); col+=uLand*T*(1.8*max(dot(n,uMoonSun),0.)/(max(dot(n,uMoonSun),0.)+sqrt(z)+.02)+.006)*moonPic(n)*1.7*smoothstep(0.,max(.03,3.*uPx/.00455),z); } } }
  float s=el>.085?0.:el<-.02?1.:smoothstep(uPx,-uPx,el-ridge(az)); vec3 earth=vec3(.0011,.0014,.0019)*(1.+2.*uMoonK)*(1.-.5*smoothstep(0.,-.35,el))+vec3(.0020,.0031,.0052)*uDusk*smoothstep(-.45,0.,el); col=mix(col,earth,s*uLand); if(s*uLand>.5) dist=1000.; return col; }


void main(){
  vec2 q=vUv*2.-1.; vec3 d=normalize(uF+uR*q.x*uTan.x+uU*q.y*uTan.y); float dist=0.;
  vec3 m=uMilkyK>.01?milky(d):vec3(0.); m=mix(m,vec3(dot(m,vec3(.3,.5,.2)))*vec3(.92,.98,1.08),uGrey); vec3 col=m*uMilkyK;
  if(uNebK>.004) col+=dust(d)*uNebK;
  if(uMode==1){ col+=zodi(d); vec4 g=land(vec3(dot(d,uX),dot(d,uY),dot(d,uZ)),max(0.,log2(uPx/uLava.w)-.35)); col=col*(1.-g.a)+g.rgb; dist=step(.5,g.a); }
  if(uMode==2) col=home(col,d,dist);
  o=vec4(min(col,vec3(600.)),dist); }`

// ---- the stars: drawn every frame. Size and light come from the real magnitude at the camera
export const STAR_V = `in vec2 aStar; out vec3 vT; out vec4 vS; uniform sampler2D uSoft; uniform vec3 uP,uR,uU,uF,uZ; uniform vec2 uTan; uniform float uPt,uM0,uG,uGain,uAir,uTwk,uSpike,uTime,uMaxPt,uCut; uniform vec4 uGlare;
vec3 tone(float c){ c=clamp(c,-.3,1.9); return c<.35 ? mix(vec3(.42,.62,1.),vec3(.94,.96,1.),smoothstep(-.22,.40,c)) : mix(vec3(1.,.97,.93),vec3(1.,.62,.34),smoothstep(.35,1.75,c)); }
void main(){ vec3 v=position-uP; float r=length(v); vec3 d=v/max(r,1e-6); float m=aStar.x+5.*log(max(r,1e-4)/10.)/2.302585, z=dot(d,uF), up=dot(d,uZ);
  vec4 p=vec4(dot(d,uR)/uTan.x,dot(d,uU)/uTan.y,0.,z); float f=0.;
  if(z>.02&&abs(p.x)<z*1.3&&abs(p.y)<z*1.3&&m<uCut){
    if(uAir>0.) m+=uAir*(.18*min(1./(max(up,0.)+.02),22.)); f=pow(10.,-.4*(m-uM0)*uG)*uGain;
    f*=1.+uTwk*(.25+.75*exp(-max(up,0.)*3.5))*sin(uTime*(3.1+mod(position.x*7.,3.))+position.x*91.)*sin(uTime*2.3+position.y*57.);
    if(uGlare.w>0.) f*=smoothstep(.004,.16,acos(clamp(dot(d,uGlare.xyz),-1.,1.))); if(textureLod(uSoft,clamp(p.xy/z*.5+.5,0.,1.),0.).a>.5) f=0.; }
  if(f<.006){ gl_Position=vec4(9.,9.,9.,1.); gl_PointSize=0.; vT=vec3(0.); vS=vec4(1.); return; }
  float sp=uSpike*smoothstep(6.,26.,f), s=min((3.4+13.*pow(f,.42)+sp*92.)*uPt,uMaxPt); gl_Position=p; gl_PointSize=s; vS=vec4(s/uPt*.5,f,sp,uPt); vT=tone(aStar.y); }`
export const STAR_F = `precision highp float; in vec3 vT; in vec4 vS; out vec4 o; void main(){ vec2 q=gl_PointCoord*2.-1.; float e=dot(q,q); if(e>=1.) discard; float r=sqrt(e)*vS.x, f=vS.y, w=.50+.22*log2(1.+f*.45); vec2 a=abs(q)*vS.x; float edge=1.-e; edge*=edge;
  float core=min(f,70.)*exp(-r*r/(2.*w*w)), halo=f*.085/(1.+pow(r/1.9,2.2))*edge, wide=vS.z*f*.0060*exp(-r/15.)*edge; vec3 c=mix(vT,vec3(1.),.35*smoothstep(1.,12.,f))*core+vT*vT*(halo*.9+wide);
  if(vS.z>0.){ float t=.30+.10*vS.w/2.4, len=vS.x*.27; vec2 k=exp(-a*a/(2.*t*t)); c+=vT*vS.z*min(f,60.)*.075*edge*(k.y*exp(-a.x/len)/(1.+a.x*.10)+k.x*exp(-a.y/len)/(1.+a.y*.10)); }
  o=vec4(c,1.); }`
