// The south of Enceladus with its jets, Saturn and the Sun behind. Enceladus' own frame, unit = its radius (252.1 km); up over the south pole is -z.
// The ground's height, drawn once into a texture. Cassini's map gives where the ridges and cracks run; its brightness is not height, so how tall each stretch is
// is ours: some tracts are rough, some almost smooth, wide swells and a few big broken scarps lie across them.
export const RELIEF = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uSouth,uTint,uNoise;
const float E=.649408; float g(vec2 k,float l){ return textureLod(uSouth,k,l).r; }
vec4 n(vec2 s,float f,float a){ float c=cos(a), e=sin(a); return textureLod(uNoise,mat2(c,e,-e,c)*s*f+a,0.); }
float ridged(vec2 s,float f,float a){ vec4 q=n(s,f,a); return 1.-abs(q.g*2.-1.); }
void main(){ vec2 s=(vUv*2.-1.)*E; vec4 w=n(s,3.1,.7); vec2 k=vUv+(w.rg-.5)*.0016; float g0=g(k,0.), g2=g(k,2.), g4=g(k,3.6), g6=g(k,5.2);
  float r1=smoothstep(.34,.72,n(s,1.9,2.3).a), r2=smoothstep(.30,.75,n(s,2.7,4.1).g), r3=smoothstep(.36,.70,n(s,4.3,5.2).a);
  float h=(g0-g2)*.0013*mix(.10,1.3,r1*r3)+(g2-g4)*.0044*mix(.06,1.25,r2)*mix(.45,1.,r3)+(g4-g6)*.0070*mix(.35,1.3,r1);
  float sc=pow(ridged(s,2.3,1.1),9.)*smoothstep(.42,.70,n(s,3.7,3.3).a)+.55*pow(ridged(s,5.1,2.7),8.)*smoothstep(.45,.72,n(s,6.1,.4).g); h+=sc*.0017;
  h+=(n(s,.9,.3).a-.5)*.0026+(n(s,2.6,1.9).g-.5)*.0010+(n(s,9.,3.6).b-.5)*.00016*r2;
  vec4 t=textureLod(uTint,k,1.); h-=smoothstep(.02,.16,t.g-t.r)*.0013; o=vec4(clamp(h,-.0031,.0031),0.,0.,1.); }`
export const ENCELADUS = `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o;
uniform vec3 uP,uR,uU,uF,uSun; uniform vec2 uTan,uJit; uniform float uSeed,uPx,uLit,uSunR,uGlow; uniform sampler2D uSouth,uTint,uNoise,uBand,uTau,uRing,uHgt;
const float PI=3.14159265, E=.649408, SR=239.064, SD=944.24, PO=.90204, HM=.0032;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec2 st(vec3 n){ return n.xy/(1.-n.z); }
float ridge(float x){ return 1.-abs(x*2.-1.); }
// the height of the ice, worked out once at the start (RELIEF below) and read back here
float low(vec2 s,float w){ return textureLod(uHgt,s/E*.5+.5,max(0.,log2(max(1.,w*1300.)))).r; }
float fineH(vec2 s,float w){ float h=0., T=70., A=.00020; mat2 m=mat2(.79,.613,-.613,.79); for(int i=0;i<4;i++){ s=m*s; float f=1.-smoothstep(.08,.5,w*T*8.); if(f<=0.) break; vec4 n=textureLod(uNoise,s*T+float(i)*.37,max(0.,log2(w*T*512.))); h+=(n.r*.5+n.b*.9-.7)*A*f; T*=3.1; A*=.36; } return h; }
vec2 ball(vec3 p,vec3 d,float R){ float b=dot(p,d), c=dot(p,p)-R*R, D=b*b-c; if(D<0.) return vec2(-1.); D=sqrt(D); return vec2(-b-D,-b+D); }
float tauAt(float r){ if(r<74500.||r>140700.) return 0.; return -2.*log(max(.004,1.-textureLod(uTau,vec2((r-74000.)/67000.,.5),2.).r)); }
vec3 saturn(vec3 d,out float hit){ // seen from Enceladus: true size, true light, its rings' shadow on it
  vec3 q=vec3(-SD,0.,0.)/SR, s=vec3(1.,1.,1./PO), e=d*s; float l=length(e); e/=l; float b=dot(q,e), c=dot(q,q)-1., D=b*b-c; hit=0.; if(b>0.) return vec3(0.); float near=sqrt(max(0.,dot(q,q)-b*b)); float pa=uPx*SD/SR; hit=smoothstep(1.+pa*.7,1.-pa*.7,near); if(hit<=0.) return vec3(0.);
  float t=-b-sqrt(max(D,0.)); vec3 u=q+e*t, n=normalize(u*s), p=u/s; float mu=max(.02,dot(n,-d)), m0=dot(n,uSun), la=asin(clamp(n.z,-1.,1.)); vec3 c0=textureLod(uBand,vec2(atan(p.y,p.x)/(2.*PI)+.5,.5-la/PI),1.5).rgb;
  float k=-p.z/uSun.z, sh=1.; if(k>0.){ vec2 x=p.xy+uSun.xy*k; sh=exp(-tauAt(length(x)*60268.)/max(.05,abs(uSun.z))); }
  float day=smoothstep(-.035,.09,m0); vec3 warm=mix(vec3(1.,.62,.34),vec3(1.),smoothstep(0.,.25,m0)); float fw=pow(max(0.,dot(d,uSun)),12.);
  vec3 r=c0*max(m0+.02,0.)*day*warm*pow(max(mu*max(m0,.02),.0004),-.12)*mix(.06,1.,sh)*1.2; r+=vec3(1.,.82,.58)*exp(-mu/.035)*smoothstep(-.10,.05,m0)*(.12+.9*fw); // light through its upper air
  r+=c0*vec3(1.,.93,.80)*.020*(.45+.55*smoothstep(0.,.35,abs(n.z)))*smoothstep(0.,.25,mu); return r; } // the rings light its night
void main(){
  vec2 q=vUv*2.-1.+uJit; vec3 d=normalize(uF+uR*q.x*uTan.x+uU*q.y*uTan.y); float j=ign(gl_FragCoord.xy+uSeed*5.588238); vec3 col=vec3(0.); float dist=0.;
  vec2 a=ball(uP,d,1.+HM), b=ball(uP,d,1.-HM); float t=-1.;
  if(a.x>0.){ float t0=a.x, t1=b.x>0.?b.x:a.y, pt=t0; const int N=26; for(int i=0;i<N;i++){ float x=mix(t0,t1,(float(i)+j)/float(N)); vec3 p=uP+d*x; float l=length(p); if(l-1.<low(st(p/l),x*uPx)){ float lo=pt, hi=x; for(int k=0;k<5;k++){ float m=(lo+hi)*.5; vec3 p2=uP+d*m; float l2=length(p2); if(l2-1.<low(st(p2/l2),m*uPx)) hi=m; else lo=m; } t=hi; break; } pt=x; } if(t<0.&&b.x>0.) t=t1; }
  if(t>0.){ dist=t; vec3 p=uP+d*t, n=normalize(p); float w=t*uPx; vec2 s=st(n); vec3 ea=normalize(vec3(-n.y,n.x,1e-6)), no=cross(n,ea);
    float e=max(w*1.2,.00035); float h0=low(s,w)+fineH(s,w); vec2 sa=st(normalize(p+ea*e)), sb=st(normalize(p+no*e)); float ga=(low(sa,w)+fineH(sa,w)-h0)/e, gb=(low(sb,w)+fineH(sb,w)-h0)/e; vec3 nb=normalize(n-ea*ga-no*gb);
    vec2 k=s/E*.5+.5; vec3 tn=textureLod(uTint,k,max(0.,log2(w*520.))).rgb; float g=textureLod(uSouth,k,max(0.,log2(w*2100.))).r; float cut=smoothstep(.02,.18,tn.g-tn.r); vec3 al=mix(vec3(.93,.955,.98),vec3(.70,.88,.95),cut)*(.80+.42*g);
    float el=dot(n,uSun), lit=max(0.,dot(nb,uSun)); float sh=smoothstep(-.012,.022,el+h0*4.); if(lit>0.&&sh>0.){ float x=.0012; for(int i=0;i<6;i++){ vec3 ps=p+uSun*x*(.7+.6*j); float l=length(ps); sh*=smoothstep(-.00022,.00012,l-1.-low(st(ps/l),.0006)); x*=1.75; } }
    float cg=max(0.,dot(d,uSun)); col=al*(lit*sh*1.5+.10*pow(cg,10.)*smoothstep(-.02,.1,el)*sh)*uLit; // ice sends a little extra light forward
    float up=.5+.5*dot(nb,n); col+=al*vec3(1.,.90,.74)*max(0.,dot(nb,vec3(1.,0.,0.))*.75+.25)*.012*up; col+=al*vec3(.60,.80,1.)*uGlow*.016*exp(-dot(s,s)*30.)*max(0.,dot(nb,n))*uLit; }
  else {
    float hit; vec3 sa=saturn(d,hit); float sd=length(d-uSun); vec3 su=vec3(0.); if(dot(d,uSun)>0.) su=vec3(1.,.975,.94)*(smoothstep(uSunR+uPx*.9,uSunR-uPx*.5,sd)*900.*(1.-hit)+(.5*exp(-sd*120.)+.018*exp(-sd*17.))*uLit); col=sa*hit+su;
    // the rings, exactly edge-on: a hairline from the plane they lie in
    float az=atan(d.y,d.x), rr=abs(sin(az))*238042.; if(d.x>0.&&rr<136780.){ float el=asin(d.z), wd=uPx*.62; float inner=max(rr,74500.); float dens=0.; for(int i=0;i<4;i++) dens+=min(1.,tauAt(mix(inner,136780.,(float(i)+.5)/4.))); float off=-uP.z/600.; float x=(el-off*.0)/wd; col+=vec3(1.,.93,.82)*exp(-x*x)*.16*(dens*.25+.15)*smoothstep(136780.,134500.,rr)*uLit; } }
  // the plume as a whole: fine ice spread wide over the pole
  vec3 c=vec3(0.,0.,-1.10)-uP; float tc=dot(c,d); float r2=dot(c,c)-tc*tc; float fr=t>0.?smoothstep(-.25,.35,t-tc):1.; float cs=dot(d,uSun); float ph=.018+.55*pow(max(0.,1.0+.6*.6-2.*.6*cs),-1.5)*.03; col+=vec3(.80,.90,1.)*exp(-r2/.055)*ph*uGlow*.11*fr*uLit*step(0.,tc);
  o=vec4(max(col,vec3(0.)),dist); }`

// One jet: a thin, slowly widening spray of ice drawn on its own strip of the picture. Where a ray passes the middle line decides how much ice it crosses.
export const JET_V = `precision highp float; in vec3 position; in vec3 aBase, aDir; in vec4 aJ; uniform vec3 uP,uR,uU,uF; uniform vec2 uTan,uJit; out vec2 vN; flat out vec3 vB,vD; flat out vec4 vJ;
vec4 pr(vec3 p){ vec3 v=p-uP; return vec4(dot(v,uR)/uTan.x,dot(v,uU)/uTan.y,0.,dot(v,uF)); }
void main(){ float L=aJ.x*4.2, s=position.y*L; vec3 ax=aBase+aDir*s; vec3 sd=normalize(cross(aDir,ax-uP)); float w=(aJ.y+s*aJ.z)*2.5+.004; vec4 c=pr(ax+sd*position.x*w-aDir*(1.-position.y)*.004); gl_Position= c.w>.02?vec4(c.xy-uJit*c.w,0.,c.w):vec4(9.,9.,9.,1.); vN=c.xy/max(c.w,.02); vB=aBase; vD=aDir; vJ=aJ; gl_Position.z=0.; }`
export const JET_F = `precision highp float; precision highp sampler2D; in vec2 vN; flat in vec3 vB,vD; flat in vec4 vJ; out vec4 o; uniform vec3 uP,uR,uU,uF,uSun; uniform vec2 uTan,uJit; uniform float uLit,uFlow,uGlow,uCount; uniform sampler2D uNoise; uniform vec2 uRes;
void main(){ vec2 q=gl_FragCoord.xy/uRes*2.-1.+uJit; vec3 d=normalize(uF+uR*q.x*uTan.x+uU*q.y*uTan.y); vec3 w=uP-vB; float b=dot(d,vD), D=dot(d,w), E=dot(vD,w), k=max(1e-4,1.-b*b); float s=max(0.,(E-b*D)/k), t=b*s-D; if(t<0.) discard; vec3 A=vB+vD*s, Q=uP+d*t; float wd=vJ.y+s*vJ.z, x=length(Q-A)/wd; if(x>2.6) discard;
  float bb=dot(uP,d), c=dot(uP,uP)-1., g=bb*bb-c; if(g>0.&&-bb-sqrt(g)<t-.004) discard;
  float side=dot(Q-A,normalize(cross(vD,d)))/wd; 
  // the flow: a grain's age for its height. It leaves fast and slows as it climbs, so clumps bunch up and fade on the way. Every jet has its own pace.
  float h1=fract(vJ.w*17.31), h2=fract(vJ.w*43.7), pace=.058+.042*h1, age=-log(max(.06,1.-s/(vJ.x*4.9))), y=age-uFlow*pace, f=exp(-age*.9);
  vec4 n=texture(uNoise,vec2(side*.050+vJ.w*7.31,y*1.05+h2)), m=texture(uNoise,vec2(side*.11+vJ.w*3.7,y*1.9+h1)), gr=texture(uNoise,vec2(side*.17+h2*5.,y*1.15-uFlow*.007*h2));
  float swell=1.+.24*sin(y*3.1+h1*40.)+.12*sin(y*7.3+h2*40.), clump=smoothstep(.34,.66,n.a*.45+n.g*.55), grain=smoothstep(.56,.86,gr.b); float st=swell*((.22+1.25*clump)*(1.+(m.g-.5)*1.5*f)+grain*(.35+.9*clump)*f); st=max(st,.05);
  float sl=dot(A,uSun), lit=sl>0.?1.:smoothstep(.9975,1.0050,length(A-uSun*sl)); float cs=dot(d,uSun); float ph=.030+.012*pow(1.+.66*.66-2.*.66*cs,-1.5);
  float I=(vJ.z>.2?.16:1.)*exp(-x*x)*pow(vJ.y/wd,.80)*(exp(-s/vJ.x)*.85+.15*exp(-s/(vJ.x*2.6)))*st*lit*ph*uGlow*uLit*smoothstep(0.,.0035,s+.001)*(1.-smoothstep(vJ.x*3.2,vJ.x*4.1,s)); o=vec4(mix(vec3(1.,.985,.95),vec3(.72,.86,1.),smoothstep(0.,.5,s))*I,0.); }`
