// Shaders of the Pleiades scene. Space is in parsecs from the Sun, J2000 axes; the ground is in metres with z up.
const PI = 3.14159265
// ---- the ground of the imagined world, baked once: r = far hills, g = lava at arm's length (repeats)
export const GROUND = `precision highp float; in vec2 vUv; out vec4 o;
float h21(vec2 p,float w){ p=mod(p,w); vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p,float w){ vec2 i=floor(p),f=p-i; f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h21(i,w),h21(i+vec2(1,0),w),f.x),mix(h21(i+vec2(0,1),w),h21(i+1.,w),f.x),f.y); }
void main(){ float a=0.,w=.5,s=0.,c=9.; for(int i=0;i<8;i++){ float n=vn(vUv*c+float(i)*17.,c); n=1.-abs(n*2.-1.); a+=w*n*n; s+=w; w*=.47; c*=2.; } a/=s;
  float b=0.; w=.5; s=0.; c=6.; vec2 q=vUv+.035*vec2(vn(vUv*4.,4.)-.5,vn(vUv*4.+9.,4.)-.5); for(int i=0;i<7;i++){ float n=vn(q*c+float(i)*11.,c); n=i<4?abs(n*2.-1.):n; b+=w*n; s+=w; w*=.55; c*=2.; } o=vec4(a,b/s,0.,1.); }`

export const SOFT = `precision highp float; in vec2 vUv; out vec4 o;
uniform vec3 uP,uR,uU,uF,uE,uN,uA,uX,uY,uZ,uSun,uBand,uMoon,uMoonSun; uniform vec2 uTan,uJit; uniform float uSeed,uTime,uPx,uNebK,uMilkyK,uLand,uDusk,uMoonK; uniform int uMode; uniform vec4 uLamp[9]; // the bright stars: where (east, north, away from ZM; pc) and how much light
uniform sampler2D uNeb,uNoise,uMilky,uGround;
const float ZM=134.7, HALF=.0279325, PI=${PI};
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }

// The dust: the picture seen from Earth, given depth. Every point of space looks up where it stands on Earth's sky, and glows there if it lies near a crumpled sheet,
// lit by the bright stars from where they really are.
vec3 dust(vec3 d,float jit){
  vec3 c=vec3(dot(uP,uE),dot(uP,uN),dot(uP,uA)-ZM), r=vec3(dot(d,uE),dot(d,uN),dot(d,uA)); r=mix(r,vec3(1e-5),lessThan(abs(r),vec3(1e-5)));
  vec3 B=vec3(3.85,3.85,1.45), i1=(-B-c)/r, i2=(B-c)/r, lo=min(i1,i2), hi=max(i1,i2); float a=max(max(lo.x,lo.y),max(lo.z,0.)), b=min(hi.x,min(hi.y,hi.z)); if(b<=a) return vec3(0.);
  vec3 L=vec3(0.); const int N=26; float ds=(b-a)/float(N);
  for(int i=0;i<N;i++){ float s=a+ds*(float(i)+jit); vec3 p=c+r*s; vec2 q=p.xy/(p.z+ZM)/HALF;
    vec2 big=textureLod(uNoise,q*.21+.13,1.).ra; float lod=max(0.,log2(s*uPx/.0037));
    float n1=textureLod(uNoise,q*.37+vec2(p.z*.10,uTime*.00016),1.).g, z0=(big.x-.5)*1.25+(big.y-.5)*1.1+(n1-.5)*.55, w=.20+.20*big.y, k=(p.z-z0)/w; k=exp(-k*k)/(w*1.7725); if(k<.004) continue;
    float n2=textureLod(uNoise,q*1.7+vec2(uTime*.00023,p.z*.31),lod*.5).g, n3=textureLod(uNoise,q*vec2(4.6,4.1)+p.z*.4,lod*.5+.5).r;
    vec2 g=q+.010*(vec2(n1,n2)-.5); vec3 t=textureLod(uNeb,g*.5+.5,lod).rgb;
    float light=.86+.28*textureLod(uNoise,q*.5+vec2(-uTime*.0004,uTime*.0003),2.).a; // the slow change of light
    float lit=0.; for(int j=0;j<9;j++){ vec3 v=p-uLamp[j].xyz; float e=dot(v,v); lit+=uLamp[j].w/(e+.012)*exp(-e*.55); }
    float n4=textureLod(uNoise,q*vec2(9.7,10.9)+vec2(p.z*.7,.2),lod*.5+.5).g, tex=(.30+1.35*n2)*(.62+.76*n3)*(.70+.62*n4), hot=lit/(1.+lit*.035); L+=t*k*ds*light*tex*(vec3(.24,.27,.32)+hot*vec3(.30,.50,.92)*.34); }
  return L; }

vec3 milky(vec3 d){ vec2 m=vec2(.5-atan(d.y,d.x)/(2.*PI), .5-asin(clamp(d.z,-1.,1.))/PI), ax=dFdx(m), ay=dFdy(m); ax.x-=round(ax.x); ay.x-=round(ay.x); return pow(textureGrad(uMilky,m,ax,ay).rgb,vec3(1.35)); }

// ---- standing on the imagined world
float hills(vec2 p){ float r=length(p), far=smoothstep(60.,1500.,r); float h=texture(uGround,p/5200.+.31).r;
  float c1=length(p-vec2(-760.,3300.)), v=max(0.,1.-c1/1500.); v=v*v*(520.+(h-.45)*520.*(1.-v))-60.*smoothstep(170.,60.,c1);
  float c2=length(p-vec2(1900.,3900.)), v2=max(0.,1.-c2/1300.); return far*(h*165.-40.)+v+v2*v2*330.+3.*(h-.4)*smoothstep(8.,80.,r); }
float land(vec2 p,float t){ float h=hills(p); h+=(texture(uGround,p/47.).g-.45)*2.1; h+=(texture(uGround,mat2(.8,.6,-.6,.8)*p/6.7).g-.45)*.30; if(t<40.) h+=(textureLod(uGround,mat2(.28,.96,-.96,.28)*p/1.13,0.).g-.45)*.045; return h; }
vec3 zodi(vec3 d){ // dust close to that star, about 100,000 times what circles our Sun: a bright lens around the sun and a band along the planets' plane
  float e=acos(clamp(dot(d,uSun),-1.,1.)), b=abs(asin(clamp(dot(d,uBand),-1.,1.)));
  float lens=exp(-pow(e/.20,2.2))*exp(-b/.030)*.55, band=exp(-b/(.05+.10*e))*(.085/(e+.16)+.030)*exp(-e*.55);
  return vec3(1.,.83,.62)*lens+vec3(1.,.80,.60)*band*.62; }
vec3 stand(vec3 d,out float dist,float jit){
  vec3 rd=vec3(dot(d,uX),dot(d,uY),dot(d,uZ)), S=vec3(dot(uSun,uX),dot(uSun,uY),dot(uSun,uZ)); dist=0.; vec3 sky=zodi(d);
  float e=acos(clamp(dot(d,uSun),-1.,1.)); sky+=vec3(1.,.97,.93)*(smoothstep(.00535,.00495,e)*520.+.16*exp(-e*20.)+1.2*exp(-e*120.));
  if(rd.z>.26) return sky;
  float z=land(vec2(0.),1.)+1.75, t=1.3, h=0., was=1.3; bool hit=false;
  for(int i=0;i<76;i++){ vec3 p=vec3(0.,0.,z)+rd*t; h=p.z-land(p.xy,t); if(h<.0008*t){ hit=true; break; } was=t; t+=max(h*.6,t*mix(.016,.06,smoothstep(6.,160.,t))); if(t>420.) break; }
  if(!hit){ t=max(t,60.); float k=pow(6500./t,1./44.); was=t; t*=mix(1.,k,jit); for(int i=0;i<44;i++){ vec3 p=vec3(0.,0.,z)+rd*t; h=p.z-land(p.xy,t); if(h<0.){ hit=true; break; } was=t; t*=k; } } // the far plain and its mountains, in ever longer steps
  if(hit&&h<0.) for(int i=0;i<8;i++){ float m=.5*(was+t); vec3 p=vec3(0.,0.,z)+rd*m; if(p.z<land(p.xy,m)) t=m; else was=m; }
  if(!hit&&rd.z>-.004) return sky; dist=t;
  vec3 p=vec3(0.,0.,z)+rd*t; float ep=max(.006,t*uPx*1.3); float c=land(p.xy,t); vec3 n=normalize(vec3(c-land(p.xy+vec2(ep,0.),t),c-land(p.xy+vec2(0.,ep),t),ep));
  float sh=1., k=ep*3.+.05*jit; for(int i=0;i<26;i++){ vec3 q=p+S*k; float g=q.z+ep-land(q.xy,k*8.+t); sh=min(sh,.5+g/(.011*k)*.5); if(sh<=0.) break; k+=max(g*.8,k*.24); if(k>3200.) break; } sh=clamp(sh,0.,1.); sh=sh*sh*(3.-2.*sh);
  float fine=texture(uGround,p.xy/47.).g, grain=texture(uGround,p.xy/2.9).g; vec3 al=mix(vec3(.050,.047,.046),vec3(.105,.090,.080),fine*.7+grain*.4);
  float lam=max(dot(n,S),0.); vec3 hv=normalize(S-rd); vec3 L=vec3(1.,.965,.92)*sh*(al*lam*11.+.35*pow(max(dot(n,hv),0.),26.)*(.25+.75*grain)*exp(-t/45.));
  L+=al*(vec3(1.,.80,.60)*.30*max(0.,dot(n,normalize(vec3(S.xy,.35))))+vec3(.36,.56,1.)*.34*max(0.,.35+.65*n.z)); // light of the dust band, and of the cluster (brightened)
  float vein=smoothstep(.105,.02,texture(uGround,p.xy/173.+.4).g)*smoothstep(.40,.58,texture(uGround,p.xy/1900.+.7).r)*smoothstep(70.,190.,t); L+=vec3(1.,.20,.028)*vein*1.1*(.5+.6*grain); // lava still open in the plain
  float glow=exp(-acos(clamp(dot(rd,S),-1.,1.))*2.6); return mix(L,vec3(.003,.006,.013)+vec3(.060,.045,.033)*glow,.85*(1.-exp(-t/3600.))); }

// ---- standing at home
float ridge(float a){ float x=a/(2.*PI); float h=textureLod(uNoise,vec2(x*2.,.37),1.).g*.055+textureLod(uNoise,vec2(x*7.,.81),1.).g*.020; float t=textureLod(uNoise,vec2(x*46.,.23),0.).b; return h*.9-.006+t*t*.013*smoothstep(.30,.62,textureLod(uNoise,vec2(x*5.,.11),1.).g); }
vec3 home(vec3 col,vec3 d,out float dist){
  float up=dot(d,uZ), el=asin(clamp(up,-1.,1.)), az=atan(dot(d,uX),dot(d,uY)); dist=0.; float X=1./(max(up,0.)+.05), T=mix(1.,exp(-.13*X),uLand);
  vec3 g=mix(vec3(.0030,.0048,.0095),vec3(.0100,.0125,.0165),exp(-max(el,0.)*4.2))*(1.+uMoonK*3.2)+vec3(.05,.10,.26)*uDusk*exp(-max(el,0.)*2.4); col=col*T+g*uLand;
  float dm=acos(clamp(dot(d,uMoon),-1.,1.)); if(uMoonK>0.){ col+=uLand*uMoonK*vec3(.80,.88,1.)*(.05*exp(-dm*9.)+.09*exp(-dm*45.)); if(dm<.0052){ vec3 r=normalize(cross(uMoon,uZ)),u=cross(r,uMoon); vec2 e=vec2(dot(d,r),dot(d,u))/.00455; float z=1.-dot(e,e); if(z>0.){ vec3 n=r*e.x+u*e.y-uMoon*sqrt(z); col+=uLand*T*max(dot(n,uMoonSun),0.)*vec3(1.,.97,.9)*3.4*smoothstep(0.,.1,z)*(.72+.5*textureLod(uNoise,e*.13+.4,2.).a); } } }
  float s=smoothstep(uPx,-uPx,el-ridge(az)); vec3 earth=vec3(.0011,.0014,.0019)*(1.+2.*uMoonK)*(1.-.5*smoothstep(0.,-.35,el)); col=mix(col,earth,s*uLand); if(s*uLand>.5) dist=1000.; return col; }

void main(){
  vec2 q=vUv*2.-1.+uJit; vec3 d=normalize(uF+uR*q.x*uTan.x+uU*q.y*uTan.y); float jit=fract(ign(gl_FragCoord.xy)+uSeed*.61803399), dist=0.;
  vec3 col=milky(d)*uMilkyK; col+=dust(d,jit)*uNebK;
  if(uMode==1){ float t; vec3 s=stand(d,t,jit); col=t>0.?s:col+s; dist=t; }
  if(uMode==2) col=home(col,d,dist);
  o=vec4(min(col,vec3(600.)),dist); }`

// ---- the stars: sharp points, brighter the nearer you are to them. size and light come from the real magnitude at the camera
export const STAR_V = `in vec2 aStar; out vec3 vT; out vec2 vS; uniform sampler2D uSoft; uniform vec3 uP,uR,uU,uF,uZ; uniform vec2 uTan; uniform float uPt,uM0,uG,uGain,uAir,uTime,uMaxPt;
vec3 tone(float c){ c=clamp(c,-.3,1.9); return c<.35 ? mix(vec3(.50,.68,1.),vec3(.94,.96,1.),smoothstep(-.32,.35,c)) : mix(vec3(1.,.97,.93),vec3(1.,.62,.34),smoothstep(.35,1.75,c)); }
void main(){ vec3 v=position-uP; float r=length(v); vec3 d=v/max(r,1e-6); float m=aStar.x+5.*log(max(r,1e-4)/10.)/2.302585, z=dot(d,uF), up=dot(d,uZ);
  vec4 p=vec4(dot(d,uR)/uTan.x,dot(d,uU)/uTan.y,0.,z); float f=0.;
  if(z>.02&&abs(p.x)<z*1.25&&abs(p.y)<z*1.25&&m<11.){
    if(uAir>0.) m+=uAir*(.18*min(1./(max(up,0.)+.02),22.)); f=pow(10.,-.4*(m-uM0)*uG)*uGain;
    if(uAir>0.) f*=1.+uAir*.30*exp(-max(up,0.)*3.5)*sin(uTime*7.3+position.x*91.)*sin(uTime*4.1+position.y*57.);
    if(textureLod(uSoft,clamp(p.xy/z*.5+.5,0.,1.),0.).a>0.) f=0.; }
  if(f<.004){ gl_Position=vec4(9.,9.,9.,1.); gl_PointSize=0.; vT=vec3(0.); vS=vec2(1.); return; }
  float s=min((3.2+15.*pow(f,.44))*uPt,uMaxPt); gl_Position=p; gl_PointSize=s; vS=vec2(s/uPt*.5,f); vT=tone(aStar.y); }`
export const STAR_F = `precision highp float; in vec3 vT; in vec2 vS; out vec4 o; void main(){ vec2 q=gl_PointCoord*2.-1.; float e=dot(q,q); if(e>=1.) discard; float r=sqrt(e)*vS.x, f=vS.y, w=.62+.20*log2(1.+f*.5);
  float core=min(f,60.)*exp(-r*r/(2.*w*w)), edge=1.-e; float halo=f*.085/(1.+pow(r/1.9,2.2))*edge*edge; o=vec4(vT*core+vT*vT*vT*halo,1.); }`
