import { ATMO, RE_KM } from '../engine/atmosphere.js'
const K = (km) => (km / RE_KM).toFixed(7)
export const EARTH = /* glsl */`
precision highp float; precision highp sampler2D; precision highp int;
in vec2 vUv; out vec4 o;
uniform vec3 uUp,uR,uU,uF,uSun,uMoon,uPole,uMid; uniform float uH,uMoonE,uAur,uTime,uCity,uNight,uSeed; uniform vec2 uTan,uJit;
uniform sampler2D uDay,uDayB,uLit,uLitB,uCloud,uNoise,uMilky,uReadyD,uReadyL; uniform vec4 uWin; uniform mat3 uToSky; uniform vec4 uBolt[4];
${ATMO}
const float PI=3.14159265;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec2 geo(vec3 p){ return vec2(atan(p.y,p.x)/(2.*PI)+.5, acos(clamp(p.z,-1.,1.))/PI); }
vec2 gx,gy; // how fast the map runs across the screen here
float win(vec2 uv,sampler2D ready){ // 1 where the sharp tile is in memory
  vec2 t=uv*vec2(32.,16.); float dx=mod(t.x-uWin.x,32.), dy=t.y-uWin.y;
  if(dx>8.||dy<0.||dy>5.) return 0.;
  return texelFetch(ready,ivec2(int(mod(floor(t.x),8.)),int(mod(floor(t.y),5.))),0).r;
}
vec3 land(vec2 uv){
  vec3 a=textureGrad(uDayB,uv,gx,gy).rgb; float k=win(uv,uReadyD);
  if(k>0.) a=mix(a,textureGrad(uDay,uv*vec2(4.,3.2),gx*vec2(4.,3.2),gy*vec2(4.,3.2)).rgb,k); return a; }
float city(vec2 uv){
  float a=textureGrad(uLitB,uv,gx,gy).r; float k=win(uv,uReadyL);
  if(k>0.) a=mix(a,textureGrad(uLit,uv*vec2(4.,3.2),gx*vec2(4.,3.2),gy*vec2(4.,3.2)).r,k); return a; }
vec4 nz(vec2 uv,float k){ vec2 s=vec2(2.,1.)*k; return textureGrad(uNoise,uv*s,gx*s,gy*s); }
// cloud cover 0..1: the satellite picture gives the systems, noise gives them edges finer than its 10 km pixels
float cover(vec2 uv,float fine){
  float c=textureGrad(uCloud,uv,gx,gy).r; c=max(0.,c-.05)*1.06;
  if(fine>.5){ vec4 b=nz(uv,43.), e=nz(uv+.11,610.);
    if(c>.012){ vec4 a=nz(uv+.37,170.); float w=min(1.,.16+2.2*c*(1.-c)); c+=w*((a.g-.5)*.70+(b.g-.5)*.34+(e.g-.5)*.62+(a.r-.55)*.20); }
    // fair-weather puffs, a kilometre or two across, in loose fields the satellite picture is too coarse to hold
    float field=smoothstep(.50,.78,b.a*.5+nz(uv+.6,9.).g*.55); if(field>0.){ vec2 q=mat2(.83,.56,-.56,.83)*uv; float f=nz(q,283.).g*.55+e.g*.5; c=max(c,field*smoothstep(.56,.80,f)*.60); } }
  return smoothstep(.12,.92,c);
}
float shell(float c0,float b,float h){ return b*b-c0+h*(2.+h); }

vec3 aurora(vec3 ro,vec3 rd,float c0,float b,float tG,float jit){
  vec3 L=vec3(0.);
  for(int i=0;i<18;i++){
    float km=98.+pow((float(i)+jit)/18.,1.5)*230., h=km/${RE_KM}., D=shell(c0,b,h); if(D<=0.) continue; float s=sqrt(D);
    float prof=exp(-max(0.,km-112.)/42.)*smoothstep(97.,110.,km), hi=smoothstep(170.,250.,km)*exp(-(km-170.)/90.);
    float slab=mix(6.,22.,float(i)/17.)/${RE_KM}., path=slab/max(.09,s/(1.+h)); path=min(path,.045);
    for(int j=0;j<2;j++){ float t=-b+(j==0?-s:s); if(t<=0.||t>tG) continue;
      vec3 p=(ro+rd*t)/(1.+h); float ml=dot(p,uPole); vec3 q=normalize(p-uPole*ml); float mlt=dot(q,uMid); // 1 = magnetic midnight
      vec3 e=cross(uPole,uMid); float az=atan(dot(q,e),mlt); float lat=asin(clamp(ml,-1.,1.))*57.29578;
      float cen=67.2+3.8*(1.-mlt)*.5; vec4 n=texture(uNoise,vec2(az*1.3+uTime*.0009,uTime*.0006)), m=texture(uNoise,vec2(az*4.7-uTime*.0016,.37+uTime*.0011));
      float y=lat-cen-(n.a-.5)*5.-(m.g-.5)*1.7, act=smoothstep(.25,.8,n.g*.6+m.a*.6)*smoothstep(-.35,.5,mlt);
      float c=0.; for(int k=0;k<3;k++){ float d=(y-float(k)*1.15+.8)/(.13+.09*float(k)); c+=exp(-d*d)*(1.-.28*float(k)); }
      c+=.20*exp(-y*y/3.2);
      float ray=.45+1.1*texture(uNoise,vec2(az*31.+m.g*.5,uTime*.004)).r;
      vec3 col=vec3(.16,1.,.36)*prof+vec3(.95,.10,.22)*hi*.34+vec3(.42,.16,.75)*smoothstep(108.,98.,km)*.25;
      L+=col*c*act*ray*path; } }
  return L*uAur;
}

void main(){
  vec2 q=vUv*2.-1.+uJit; vec3 rd=normalize(uF+uR*q.x*uTan.x+uU*q.y*uTan.y), ro=uUp*(1.+uH);
  float jit=fract(ign(gl_FragCoord.xy)+uSeed*.61803399);
  float c0=uH*(2.+uH), b=dot(ro,rd), D0=b*b-c0; bool hit=b<0.&&D0>0.;
  float DT=shell(c0,b,TOP), tG=hit?-b-sqrt(D0):1e9;
  // map coordinates (of the closest point too, so they stay smooth over the horizon)
  vec3 pg=normalize(ro+rd*(hit?tG:-b)); vec2 uv=geo(pg); gx=dFdx(uv); gy=dFdy(uv); gx.x-=round(gx.x); gy.x-=round(gy.x);
  float gl=max(length(gx),length(gy)); if(gl>.02){ gx*=.02/gl; gy*=.02/gl; }
  vec3 col=vec3(0.), T=vec3(1.); float tEnd=0., cloudA=0.;
  float nd=dot(pg,uSun), nm=dot(pg,uMoon);
  if(hit){
    // clouds: walk down through the weather layer until the ray meets one, so tall systems hide what is behind them
    float hT=${K(13)}, tC=-b-sqrt(max(0.,shell(c0,b,hT))); vec3 cc=vec3(0.); float tHit=tG;
    float far=smoothstep(.10,.30,tG); const int M=9; float cov=0.;
    vec3 sH=uSun-pg*nd; float sl=length(sH); sH/=max(sl,1e-4); vec3 mH=uMoon-pg*nm; float ml=length(mH); mH/=max(ml,1e-4);
    float A=0.; vec3 pc=pg; float top=0.;
    for(int i=0;i<M;i++){ float f=(float(i)+jit)/float(M), t=mix(tC,tG,f), h=hOf(c0,b,t)/hT; vec3 p=ro+rd*t; p/=length(p);
      float c=cover(geo(p),1.), a=smoothstep(0.,.13,c-h*1.02)*(.42+.58*c); a=1.-pow(1.-a*.96,mix(1.4,2.4,far));
      if(a>.003){ float w=(1.-A)*a; top+=w*h; cov+=w*c; tHit=mix(tHit,t,w/max(A+w,1e-4)); pc=mix(pc,p,w/max(A+w,1e-4)); A+=w; if(A>.985) break; } }
    if(A>0.){ top/=A; cov/=A; } A*=smoothstep(0.,.0022,D0);
    // ground and sea
    float sha=1.; { vec3 s=normalize(pg+sH*min(.010,.0009*sl/max(nd,.06))); sha=1.-.82*cover(geo(s),0.)*smoothstep(-.02,.05,nd); }
    vec3 al=land(uv); float sea=smoothstep(.010,.028,al.b-al.r*1.15)*smoothstep(.10,.045,al.r);
    vec4 nA=nz(uv,190.), nB=nz(uv,23.); al*=1.+(nA.g-.5)*.22*(1.-sea);
    al=mix(pow(al,vec3(.93))*1.02,vec3(.0035,.013,.030)*(1.+.7*(nB.a-.5)+.35*(nz(uv,5.).g-.5)),sea);
    vec3 st=sunT(0.,nd), sky=vec3(.16,.27,.48)*sunT(${K(6)},nd+.12)*smoothstep(-.12,.25,nd)*.55;
    vec3 g=al*(st*max(nd,0.)*sha+sky);
    { vec3 v=-rd, hv=normalize(uSun+v); float nh=max(dot(pg,hv),1e-3), nv=max(dot(pg,v),.04), m2=.016+.030*nB.a+.012*(nA.g-.5), t2=(1.-nh*nh)/(nh*nh);
      float F=.02+.98*pow(1.-max(dot(hv,v),0.),5.), sp=F*exp(-t2/m2)/(4.*m2*nh*nh*nh*nh*max(nv,.12)); sp*=.75+.5*nA.r;
      g+=sea*st*min(sp,40.)*sha*step(-.02,nd);
      vec3 hm=normalize(uMoon+v); float nq=max(dot(pg,hm),1e-3), tq=(1.-nq*nq)/(nq*nq); g+=sea*sunT(0.,nm)*uMoonE*min(.03*exp(-tq/m2)/(4.*m2*nq*nq*nq*nq*max(nv,.12)),30.)*(1.-A);
      g+=sea*(.02+.98*pow(1.-nv,5.))*sky*.55; }
    float dark=smoothstep(.03,-.09,nd);
    g+=al*uMoonE*vec3(.72,.86,1.12)*max(nm,0.)*sunT(0.,nm)*(1.-.7*A)+al*uNight*vec3(.35,.45,.6);
    float L=city(uv); L=max(0.,L-.12)*1.14; float grid=nz(uv,900.).b, core=L*L*(.45+1.3*grid*grid*1.6); vec3 lc=mix(vec3(1.,.47,.15),vec3(1.,.74,.44),smoothstep(.3,.95,L));
    g+=lc*core*uCity*dark;
    // clouds
    if(A>.003){ vec2 cu=geo(pc); float el=dot(pc,uSun), here=cover(cu,1.);
      float s1=cover(geo(normalize(pc+sH*.0007)),1.), s2=cover(geo(normalize(pc+sH*.0035)),1.);
      float rise=max(0.,s1-here-.02)*1.5+max(0.,s2-here-.05)*1.1*smoothstep(.6,.1,el), relief=clamp(1.0-rise*mix(1.3,3.2,smoothstep(.75,.08,el)),.14,1.)+clamp((here-s1)*1.1,0.,.35)*smoothstep(.95,.2,el);
      vec3 ct=sunT(${K(1.5)}+top*hT,el); float raw=textureGrad(uCloud,cu,gx,gy).r, lum=.34+.66*smoothstep(.05,.85,raw*.75+here*.32+(nz(cu,210.).r-.5)*.30);
      cc=lum*(ct*max(el,0.)*1.02*relief+ct*.045*smoothstep(-.06,.05,el)+sky*1.05);
      cc+=lum*uMoonE*vec3(.72,.86,1.12)*max(dot(pc,uMoon),0.)*mix(.40,1.25,lum*lum)*clamp(1.-3.*max(0.,cover(geo(normalize(pc+mH*.0010)),1.)-here-.01)-1.4*max(0.,cover(geo(normalize(pc+mH*.0040)),1.)-here),.22,1.)*sunT(.001,dot(pc,uMoon))+lum*uNight*vec3(.5,.75,.8);
      cc+=lc*city(cu)*.10*uCity*dark; // towns glow up through thin cloud
      for(int i=0;i<4;i++) if(uBolt[i].w>0.){ float d=length(pc-uBolt[i].xyz)*${RE_KM}.; float n=nz(cu,120.).r; cc+=vec3(.62,.72,1.)*uBolt[i].w*(exp(-d*d/90.)*2.2+exp(-d/14.)*.55*(.3+1.4*n*here)); }
    }
    col=mix(g,cc,A); tEnd=mix(tG,tHit,A); cloudA=A;
  }
  if(DT>0.){ float s=sqrt(DT), t0=max(0.,-b-s), t1=hit?tEnd:-b+s; vec3 L=air(ro,rd,c0,b,t0,t1,hit,uSun,jit,T); L.g=max(L.g,.97*sqrt(max(L.r*L.b,0.))); // three colours are too few for the long red path at dusk: the green between them is filled in, so red goes to blue through yellow and white, not purple
    col=col*T+L; 
    vec3 T2; if(uMoonE>0.&&dot(pg,uSun)<.05) col+=air(ro,rd,c0,b,t0,t1,hit,uMoon,jit,T2)*uMoonE*.9; }
  // airglow: air 90 km up shining faintly green by itself, seen edge-on as a thin line
  { float ng=smoothstep(.02,-.20,nd); if(ng>0.&&uNight>0.){ float a=0.,r=0.; for(int i=0;i<4;i++){ float h=(87.+float(i)*4.+jit*4.)/${RE_KM}.; a+=max(0.,sqrt(max(0.,shell(c0,b,h+${K(4)})))-sqrt(max(0.,shell(c0,b,h)))); }
      for(int i=0;i<4;i++){ float h=(150.+(float(i)+jit)*38.)/${RE_KM}.; r+=(sqrt(max(0.,shell(c0,b,h+${K(38)})))-sqrt(max(0.,shell(c0,b,h))))*exp(-float(i)*.35); }
      float two=hit?1.:2.; col+=ng*two*uNight*(vec3(.50,1.,.40)*a*13.+vec3(1.,.48,.30)*r*1.1)*(hit?1.-cloudA*.3:1.); } }
  if(uAur>0.) col+=aurora(ro,rd,c0,b,tG,jit);
  if(!hit){
    vec3 s=uToSky*rd; vec2 m=vec2(.5-atan(s.y,s.x)/(2.*PI), .5-asin(clamp(s.z,-1.,1.))/PI); vec2 ax=dFdx(m), ay=dFdy(m); ax.x-=round(ax.x); ay.x-=round(ay.x);
    col+=pow(textureGrad(uMilky,m,ax,ay).rgb,vec3(1.35))*uNight*4.*T*(1.-smoothstep(-.56,-.43,dot(uUp,uSun))); // lost in the glare once the Sun nears the horizon
    float d=acos(clamp(dot(rd,uSun),-1.,1.)); col+=vec3(1.,.97,.92)*T*(smoothstep(.0052,.0042,d)*700.+.10*exp(-d*22.)+.9*exp(-d*140.));
    float dm=acos(clamp(dot(rd,uMoon),-1.,1.)); if(dm<.0052){ vec3 mr=normalize(cross(uMoon,vec3(0.,0.,1.))), mu=cross(mr,uMoon); vec2 e=vec2(dot(rd,mr),dot(rd,mu))/.00452; float z=1.-dot(e,e); if(z>0.){ vec3 n=mr*e.x+mu*e.y-uMoon*sqrt(z); col+=T*1.8*max(dot(n,uSun),0.)/(max(dot(n,uSun),0.)+sqrt(z)+.02)*vec3(.95,.93,.88)*.55*smoothstep(0.,.12,z); } }
  }
  o=vec4(max(col,vec3(0.)),hit?tEnd:0.);
}`
