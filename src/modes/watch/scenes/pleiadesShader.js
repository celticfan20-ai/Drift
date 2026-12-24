// Shaders of the Pleiades scene. Space is in parsecs from the Sun, J2000 axes; the ground is in metres with z up.
// Nothing here marches through dust: the cloud is a photograph (three layers of it), the imagined ground is worked out once and kept.
const PI = 3.14159265
export const BOX = [-0.721, -0.452, 0.646, 0.518] // what the photo covers: west, south, east, north, in degrees on the plane tangent at RA 56.75, Dec +24.12

// ---- the photo's broad light, softened, for the layers behind. alpha: how deep the dust lies there (pc past the middle), near each bright star about where that star is
export const BROAD = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uNeb; uniform float uS, uLod; uniform vec3 uAt[9];
void main(){ vec3 c=vec3(0.); float w=0.; for(int y=-6;y<=6;y++) for(int x=-6;x<=6;x++){ vec2 d=vec2(x,y)/6.; float k=exp(-dot(d,d)*3.2); c+=k*textureLod(uNeb,vUv+d*uS*vec2(1.,${((BOX[2] - BOX[0]) / (BOX[3] - BOX[1])).toFixed(4)}),uLod).rgb; w+=k; }
  vec2 q=mix(vec2(${BOX[0]},${BOX[1]}),vec2(${BOX[2]},${BOX[3]}),vUv); float z=.02, a=.02; for(int i=0;i<9;i++){ vec2 e=q-uAt[i].xy; float k=exp(-dot(e,e)/.030); z+=k*uAt[i].z; a+=k; }
  o=vec4(c/w,z/a*.95); }`

// ---- pieces of the imagined ground, repeating: r = far hills, g = broken lava (plates, cracks, clinker)
export const GROUND = `precision highp float; in vec2 vUv; out vec4 o;
float h21(vec2 p,float w){ p=mod(p,w); vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p,float w){ vec2 i=floor(p),f=p-i; f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h21(i,w),h21(i+vec2(1,0),w),f.x),mix(h21(i+vec2(0,1),w),h21(i+1.,w),f.x),f.y); }
float plates(vec2 p,float w){ vec2 i=floor(p),f=p-i,b1=vec2(0.),id=vec2(0.); float d1=9.,d2=9.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), c=i+g; vec2 r=g+vec2(h21(c,w),h21(c+37.,w))*.9-f; float d=dot(r,r); if(d<d1){ d2=d1; d1=d; b1=r; id=c; } else if(d<d2) d2=d; }
  float gap=sqrt(d2)-sqrt(d1); vec2 t=vec2(h21(id+5.,w),h21(id+71.,w))-.5; return smoothstep(0.,.26,gap)*(.55+.35*h21(id+11.,w)+dot(t,b1)*.75); }
void main(){ float a=0.,w=.5,s=0.,c=9.; for(int i=0;i<8;i++){ float n=vn(vUv*c+float(i)*17.,c); n=1.-abs(n*2.-1.); a+=w*n*n; s+=w; w*=.47; c*=2.; } a/=s;
  vec2 q=vUv+.022*vec2(vn(vUv*9.,9.)-.5,vn(vUv*9.+9.,9.)-.5)+.006*vec2(vn(vUv*40.,40.)-.5,vn(vUv*40.+9.,40.)-.5);
  float b=.42*plates(q*7.,7.)+.26*plates(q*17.+3.,17.)+.15*plates(q*41.,41.)+.09*plates(vUv*97.,97.); float r=0.; w=.5; s=0.; c=5.; for(int i=0;i<7;i++){ float n=vn(vUv*c+float(i)*11.,c); r+=w*abs(n*2.-1.); s+=w; w*=.62; c*=2.; } o=vec4(a,b*.86+r/s*.30,0.,1.); }`

const HEAD = `precision highp float; in vec2 vUv; out vec4 o; uniform vec3 uR,uU,uF,uX,uY,uZ,uSun; uniform vec2 uTan; uniform float uPx; uniform sampler2D uNoise,uGround; const float PI=${PI};
`
// The panorama of the ground: all the way round, from straight down to 16 degrees up, with most of its rows spent near the horizon
const TOP = 0.28, SPAN = PI / 2 + TOP
const MAP = `const float TOP=${TOP}, SPAN=${SPAN}; float rowOf(float el){ float k=(TOP-el)/SPAN; return (-.22+sqrt(.0484+3.12*k))/1.56; } float elOf(float v){ return TOP-SPAN*(v*.22+v*v*.78); }
`
// ---- standing on the imagined world. Worked out once for the panorama, and once more at full sharpness when the view has come to rest
export const STAND = `${HEAD}${MAP}uniform vec2 uJit; uniform int uPano; uniform float uPart;
float seed(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float gP=.001; // the width of one look, so far ground uses softer copies of its picture instead of glittering
float bump(vec2 p,float per,float t){ return textureLod(uGround,p/per,max(0.,log2(t*gP*1024./per)+.3)).g-.45; }
float hills(vec2 p,float t){ float r=length(p), far=smoothstep(60.,1500.,r); float h=textureLod(uGround,p/5200.+.31,max(0.,log2(t*gP*1024./5200.)+.6)+1.5*far).r;
  float c1=length(p-vec2(-760.,3300.)), v=max(0.,1.-c1/1500.); v=v*v*(520.+(h-.45)*620.*(1.-v))-60.*smoothstep(170.,60.,c1);
  float c2=length(p-vec2(1900.,3900.)), v2=max(0.,1.-c2/1300.); float h2=textureLod(uGround,mat2(.6,.8,-.8,.6)*p/2300.,max(0.,log2(t*gP*1024./2300.)+1.)).r; return far*(h*165.-40.+(h2-.4)*52.)+v+v2*v2*330.+3.*(h-.4)*smoothstep(8.,80.,r); }
float land(vec2 p,float t){ float h=hills(p,t); if(t<1500.) h+=(bump(p,61.,t)*1.75+bump(mat2(.8,.6,-.6,.8)*p,8.3,t)*.36)*smoothstep(1500.,500.,t); if(t<60.) h+=bump(mat2(.28,.96,-.96,.28)*p,1.13,t)*.045*smoothstep(60.,30.,t); return h; }
vec4 stand(vec3 rd,float jit,float px){
  vec3 S=vec3(dot(uSun,uX),dot(uSun,uY),dot(uSun,uZ)); if(rd.z>.27) return vec4(0.); gP=px;
  float z=land(vec2(0.),1.)+1.75, t=1.0, h=0., was=1.0; bool hit=false;
  for(int i=0;i<110;i++){ vec3 p=vec3(0.,0.,z)+rd*t; h=p.z-land(p.xy,t); if(h<.0008*t){ hit=true; break; } was=t; t+=max(h*.5,t*mix(.010,.05,smoothstep(6.,160.,t))); if(t>420.) break; }
  if(!hit){ t=max(t,60.); float k=pow(6500./t,1./96.); was=t; t*=mix(1.,k,jit); for(int i=0;i<96;i++){ vec3 p=vec3(0.,0.,z)+rd*t; h=p.z-land(p.xy,t); if(h<0.){ hit=true; break; } was=t; t*=k; } } // the far plain and its mountains, in ever longer steps
  if(hit&&h<0.) for(int i=0;i<9;i++){ float m=.5*(was+t); vec3 p=vec3(0.,0.,z)+rd*m; if(p.z<land(p.xy,m)) t=m; else was=m; }
  if(!hit&&rd.z>-.004) return vec4(0.);
  vec3 p=vec3(0.,0.,z)+rd*t; float ep=max(.004,t*px*1.2)+34.*smoothstep(500.,3000.,t), c=land(p.xy,t); vec3 n=normalize(vec3(c-land(p.xy+vec2(ep,0.),t),c-land(p.xy+vec2(0.,ep),t),ep));
  float sh=1., k=ep*3.+.04*jit; for(int i=0;i<32;i++){ vec3 q=p+S*k; float g=q.z+ep-land(q.xy,t>400.?t:k*8.+t); sh=min(sh,.5+g/(.011*k)*.5); if(sh<=0.) break; k+=max(g*.8,k*.2); if(k>3200.) break; } sh=clamp(sh,0.,1.); sh=sh*sh*(3.-2.*sh);
  // how open to the sky: hollows and cracks are darker
  float open=1.; if(t<300.){ float lo=0.; for(int i=0;i<6;i++){ float a=(float(i)+jit)*1.0472, r=.05+t*.012+.22*fract(float(i)*.618+jit); lo+=max(0.,land(p.xy+vec2(cos(a),sin(a))*r,t)-c)/r; } open=1./(1.+lo*.42); }
  float grain=mix(.45,.45+bump(p.xy,1.9,t),1.), patchy=mix(textureLod(uNoise,p.xy/37.,max(0.,log2(t*gP*512./37.))).a,textureLod(uNoise,p.xy/2900.,1.).g,smoothstep(120.,700.,t)), near=exp(-t/70.);
  // basalt: nearly black, a little rust where it is old, a little gloss where the skin is fresh glass
  vec3 al=mix(vec3(.018,.0185,.021),vec3(.040,.034,.031),smoothstep(.35,.8,patchy)*.8+.2*grain); al*=mix(1.,.55+.9*grain,.7);
  float lam=max(dot(n,S),0.); vec3 hv=normalize(S-rd); float fr=pow(1.-max(dot(n,-rd),0.),4.), gl=(1.-smoothstep(.3,.75,patchy))*(.35+.65*near);
  vec3 L=vec3(1.,.93,.84)*sh*mix(1.,.45,smoothstep(300.,1500.,t))*(al*lam*13.+.09*gl*pow(max(dot(n,hv),0.),24.)*lam);
  L+=open*al*(vec3(1.,.84,.68)*.42*max(0.,dot(n,normalize(vec3(S.xy,.45))))+vec3(.34,.56,1.)*2.*max(0.,.35+.65*n.z)); // light of the dust and of the cluster (brightened)
  L+=open*vec3(.30,.52,1.)*fr*gl*.03;
  float vein=smoothstep(.13,.03,texture(uGround,p.xy/211.+.4).g)*smoothstep(.42,.60,texture(uGround,p.xy/1900.+.7).r)*smoothstep(90.,230.,t); L+=vec3(1.,.17,.02)*vein*.75*(.4+.8*grain); // lava still open in the plain
  float glow=exp(-acos(clamp(dot(rd,S),-1.,1.))*2.4); return vec4(mix(L,vec3(.0035,.0060,.0125)+vec3(.050,.038,.029)*glow,.86*(1.-exp(-t/3800.))),1.); }
void main(){ float jit=fract(seed(gl_FragCoord.xy)+uJit.x*911.); vec3 d; float px=uPx;
  if(uPano==1){ float a=(vUv.x-.5)*2.*PI, e=elOf(vUv.y); d=vec3(sin(a)*cos(e),cos(a)*cos(e),sin(e)); }
  else { vec2 q=vUv*2.-1.+uJit; d=normalize(uF+uR*q.x*uTan.x+uU*q.y*uTan.y); d=vec3(dot(d,uX),dot(d,uY),dot(d,uZ)); }
  vec4 c=stand(d,jit,px); o=uPano==1 ? vec4(sqrt(min(c.rgb*.5,1.)),c.a) : c*uPart; }`

// ---- everything behind the stars. Only drawn again when the view changes
export const SKY = `${HEAD}${MAP}uniform vec3 uP,uE,uN,uA,uBand,uMoon,uMoonSun; uniform float uRelief,uNebK,uMilkyK,uGrey,uLand,uDusk,uMoonK,uSharp; uniform int uMode; uniform sampler2D uNeb,uMid,uLow,uMilky,uPan,uExact; uniform vec2 uSize;
const float ZM=134.7, DEG=57.29578; const vec4 BOX=vec4(${BOX.join()});
vec3 milky(vec3 d){ vec2 m=vec2(.5-atan(d.y,d.x)/(2.*PI), .5-asin(clamp(d.z,-1.,1.))/PI), ax=dFdx(m), ay=dFdy(m); ax.x-=round(ax.x); ay.x-=round(ay.x); return pow(textureGrad(uMilky,m,ax,ay).rgb,vec3(1.35)); }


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
  return vec3(1.,.86,.70)*(band+round)+vec3(1.,.96,.90)*(smoothstep(.0050,.0044,e)*420.+.045*exp(-e*30.)+.85*exp(-e*150.)); }

// ---- standing at home
float ridge(float a){ float x=a/(2.*PI); float h=textureLod(uNoise,vec2(x*2.,.37),1.).g*.055+textureLod(uNoise,vec2(x*7.,.81),1.).g*.020; float t=textureLod(uNoise,vec2(x*46.,.23),0.).b; return h*.9-.006+t*t*.013*smoothstep(.30,.62,textureLod(uNoise,vec2(x*5.,.11),1.).g); }
vec3 home(vec3 col,vec3 d,out float dist){
  float up=dot(d,uZ), el=asin(clamp(up,-1.,1.)), az=atan(dot(d,uX),dot(d,uY)); dist=0.; float X=1./(max(up,0.)+.05), T=mix(1.,exp(-.13*X),uLand);
  vec3 g=mix(vec3(.0011,.0016,.0030),vec3(.0052,.0062,.0078),exp(-max(el,0.)*4.6))*(1.+uMoonK*3.2)+vec3(.05,.10,.26)*uDusk*exp(-max(el,0.)*2.4); col=col*T+g*uLand;
  float dm=acos(clamp(dot(d,uMoon),-1.,1.)); if(uMoonK>0.){ col+=uLand*uMoonK*vec3(.80,.88,1.)*(.05*exp(-dm*9.)+.09*exp(-dm*45.)); if(dm<.0052){ vec3 r=normalize(cross(uMoon,uZ)),u=cross(r,uMoon); vec2 e=vec2(dot(d,r),dot(d,u))/.00455; float z=1.-dot(e,e); if(z>0.){ vec3 n=r*e.x+u*e.y-uMoon*sqrt(z); col+=uLand*T*max(dot(n,uMoonSun),0.)*vec3(1.,.97,.9)*3.4*smoothstep(0.,.1,z)*(.72+.5*textureLod(uNoise,e*.13+.4,2.).a); } } }
  float s=el>.085?0.:el<-.02?1.:smoothstep(uPx,-uPx,el-ridge(az)); vec3 earth=vec3(.0011,.0014,.0019)*(1.+2.*uMoonK)*(1.-.5*smoothstep(0.,-.35,el)); col=mix(col,earth,s*uLand); if(s*uLand>.5) dist=1000.; return col; }


void main(){
  vec2 q=vUv*2.-1.; vec3 d=normalize(uF+uR*q.x*uTan.x+uU*q.y*uTan.y); float dist=0.;
  vec3 m=uMilkyK>.01?milky(d):vec3(0.); m=mix(m,vec3(dot(m,vec3(.3,.5,.2)))*vec3(.92,.98,1.08),uGrey); vec3 col=m*uMilkyK;
  if(uNebK>.004) col+=dust(d)*uNebK;
  if(uMode==1){ col+=zodi(d); vec3 rd=vec3(dot(d,uX),dot(d,uY),dot(d,uZ)); float el=asin(clamp(rd.z,-1.,1.)); if(el<TOP-.004){ vec2 u=vec2(atan(rd.x,rd.y)/(2.*PI)+.5,rowOf(el)); vec4 g=textureLod(uPan,u,0.); g.rgb=g.rgb*g.rgb*2.; if(uSharp>0.) g=mix(g,textureLod(uExact,vUv,0.),uSharp); col=mix(col,g.rgb/max(g.a,1e-3),g.a); dist=step(.5,g.a); } }
  if(uMode==2) col=home(col,d,dist);
  o=vec4(min(col,vec3(600.)),dist); }`

// ---- the stars: drawn every frame. Size and light come from the real magnitude at the camera
export const STAR_V = `in vec2 aStar; out vec3 vT; out vec4 vS; uniform sampler2D uSoft; uniform vec3 uP,uR,uU,uF,uZ; uniform vec2 uTan; uniform float uPt,uM0,uG,uGain,uAir,uTwk,uSpike,uTime,uMaxPt,uCut;
vec3 tone(float c){ c=clamp(c,-.3,1.9); return c<.35 ? mix(vec3(.42,.62,1.),vec3(.94,.96,1.),smoothstep(-.22,.40,c)) : mix(vec3(1.,.97,.93),vec3(1.,.62,.34),smoothstep(.35,1.75,c)); }
void main(){ vec3 v=position-uP; float r=length(v); vec3 d=v/max(r,1e-6); float m=aStar.x+5.*log(max(r,1e-4)/10.)/2.302585, z=dot(d,uF), up=dot(d,uZ);
  vec4 p=vec4(dot(d,uR)/uTan.x,dot(d,uU)/uTan.y,0.,z); float f=0.;
  if(z>.02&&abs(p.x)<z*1.3&&abs(p.y)<z*1.3&&m<uCut){
    if(uAir>0.) m+=uAir*(.18*min(1./(max(up,0.)+.02),22.)); f=pow(10.,-.4*(m-uM0)*uG)*uGain;
    f*=1.+uTwk*(.25+.75*exp(-max(up,0.)*3.5))*sin(uTime*(3.1+mod(position.x*7.,3.))+position.x*91.)*sin(uTime*2.3+position.y*57.);
    if(textureLod(uSoft,clamp(p.xy/z*.5+.5,0.,1.),0.).a>.5) f=0.; }
  if(f<.006){ gl_Position=vec4(9.,9.,9.,1.); gl_PointSize=0.; vT=vec3(0.); vS=vec4(1.); return; }
  float sp=uSpike*smoothstep(6.,26.,f), s=min((3.4+13.*pow(f,.42)+sp*92.)*uPt,uMaxPt); gl_Position=p; gl_PointSize=s; vS=vec4(s/uPt*.5,f,sp,uPt); vT=tone(aStar.y); }`
export const STAR_F = `precision highp float; in vec3 vT; in vec4 vS; out vec4 o; void main(){ vec2 q=gl_PointCoord*2.-1.; float e=dot(q,q); if(e>=1.) discard; float r=sqrt(e)*vS.x, f=vS.y, w=.50+.22*log2(1.+f*.45); vec2 a=abs(q)*vS.x; float edge=1.-e; edge*=edge;
  float core=min(f,70.)*exp(-r*r/(2.*w*w)), halo=f*.085/(1.+pow(r/1.9,2.2))*edge, wide=vS.z*f*.0060*exp(-r/15.)*edge; vec3 c=mix(vT,vec3(1.),.35*smoothstep(1.,12.,f))*core+vT*vT*(halo*.9+wide);
  if(vS.z>0.){ float t=.30+.10*vS.w/2.4, len=vS.x*.27; vec2 k=exp(-a*a/(2.*t*t)); c+=vT*vS.z*min(f,60.)*.075*edge*(k.y*exp(-a.x/len)/(1.+a.x*.10)+k.x*exp(-a.y/len)/(1.+a.y*.10)); }
  o=vec4(c,1.); }`
