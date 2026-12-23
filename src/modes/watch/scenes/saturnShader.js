// Saturn and its rings, ray traced. The camera sits at (uRc, 0, uH) km: x points away from Saturn, y along the orbit, z to the sunlit side.
// Ring colour and gaps come from Cassini's scan, how much light passes from measured opacities, both by true distance from Saturn.
// From far to near the same ring turns from bands, into streaks, clumps, and at last single blocks of ice.
export const SATURN = `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o;
uniform vec3 uR,uU,uF,uSun; uniform vec2 uTan,uJit; uniform float uRc,uH,uSeed,uTime,uFlip,uIce; uniform sampler2D uRing,uTau,uBand,uNoise;
uniform vec4 uOff[8]; uniform vec3 uCellF; uniform vec2 uCellI;
const float RS=60268., PO=.90204, R0=74000., R1=141000., HS=.009, PI=3.14159265;
float h1(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
vec3 h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float tauAt(float r,float w){ if(r<74500.||r>140700.) return 0.; float x=textureLod(uTau,vec2((r-R0)/(R1-R0),.5),log2(max(1.,w/8.18))).r; return -2.*log(max(.004,1.-x)); }
vec3 colAt(float r,float w){ return textureLod(uRing,vec2((r-R0)/(R1-R0),.5),log2(max(1.,w/8.18))).rgb; }
// where a ray meets Saturn (km); -1 for a miss. near: how close it passes, 1 = at the edge
float globe(vec3 p,vec3 d,out float near){ vec3 s=vec3(1.,1.,1./PO), q=p*s/RS, e=d*s; float l=length(e); e/=l; float b=dot(q,e), k=sqrt(max(0.,dot(q,q)-b*b)); near=b<0.?k:9.; float D=1.-k*k; return D<0.||b>0.?-1.:(-b-sqrt(D))*RS/l; }
// Saturn's shadow with the soft edge the Sun's own width and Saturn's air give it
float sunlit(vec3 p){ float n; globe(p,uSun,n); return smoothstep(.9988,1.0022,n); }
float throughRing(vec3 p,float w){ float t=-p.z/uSun.z; if(t<=0.) return 1.; vec2 q=p.xy+uSun.xy*t; return exp(-tauAt(length(q),w)/abs(uSun.z)); }
// light sent on by one icy body, by the angle between Sun and eye: strongest straight back
float bodyPhase(float c){ float a=acos(clamp(-c,-1.,1.)); float f=(sin(a)+(PI-a)*cos(a))/PI; return 2.5*pow(max(f,0.),1.25)+.55*exp(-a*28.)+.10; }
float dustPhase(float c){ return .055*pow(max(0.,1.0004-.97*c),-1.05); }
vec4 layer(int i,vec2 d,mat2 m,vec2 st,float T,float w){ vec2 q=m*d/(T*st)+uOff[i].xy; return textureGrad(uNoise,q,dFdx(d)*0.+vec2(w/T/st.x,0.),vec2(0.,w/T/st.y)); }
// texture finer than the picture: ringlets, then clumps trailing at the angle gravity gives them, then loose heaps. Returns a multiplier for how much ice there is.
float fine(vec2 d,float w,float t0,out float br){ float T=65.536, s=0., b=0.; d+=.06*(textureLod(uNoise,d/.9+uOff[3].xy*.0,2.).rg-.5)*step(w,.3)*smoothstep(.0002,.02,w); float cl=smoothstep(.25,.8,t0);
  for(int i=0;i<8;i++){ if(w<T*.35){ float f=1.-smoothstep(T*.05,T*.35,w), g=smoothstep(T*3e-5,T*3e-4,w)*.75+.25; vec4 n;
      if(i<3){ n=layer(i,d,mat2(1.),vec2(1.,40.),T,w); s+=(n.r*.6+n.b*.4-.5)*.95*f*g; b+=(n.g*.5+n.b*.5-.5)*.85*f*g; }
      else if(i<5){ mat2 m=i==3?mat2(.927,-.375,.375,.927):mat2(.951,-.309,.309,.951); n=layer(i,d,m,vec2(1.,5.),T,w); s+=(n.g*.8+n.r*.2-.5)*(.4+1.*cl)*f*g; b+=(n.g*.85+n.b*.15-.44)*.8*f*g; }
      else { n=layer(i,d,mat2(.927,-.375,.375,.927),vec2(1.,1.7),T,w); s+=(n.r*.4+n.b*.6-.5)*1.15*f*g; b+=(pow(n.b,2.2)*1.3-.42)*1.35*f*g; } }
    T*=.25; }
  br=exp(clamp(b,-1.5,1.2)); return exp(clamp(s,-1.6,1.3)); }
// ---- single blocks of ice (metres) ----
const float CS=3.6;
float lump(vec3 p,vec3 s){ vec3 q=p*vec3(1.,1.18,1.32); float l=length(q); vec3 e=q/max(l,1e-3); float n=sin(e.x*3.1+s.x*9.)*sin(e.y*3.7+s.y*9.)*sin(e.z*3.3+s.z*9.)*.27+sin(e.x*7.3+s.y*20.)*sin(e.y*6.7+s.z*20.)*sin(e.z*8.1+s.x*20.)*.055; return (l-.80-n)*.62; }
bool block(ivec3 c,float dens,out vec3 ce,out float ra,out vec3 rn){ vec3 id=vec3(mod(vec2(c.xy)+uCellI,2048.),float(c.z)+40.); float z=(float(c.z)+.5)*CS/(HS*1000.); float a=h1(id); if(a>dens*exp(-z*z*2.)) return false; rn=h3(id+17.); ra=mix(.16,1.35,pow(rn.x,3.2)); ce=(vec3(c)+.5+(h3(id+5.)-.5)*max(0.,1.-2.5*ra/CS))*CS; return true; }
mat3 spin(vec3 s){ float a=s.x*6.28+uTime*(.05+.1*s.z)*(s.y>.5?1.:-1.), c=cos(a), n=sin(a), b=s.y*3.1, d=cos(b), e=sin(b); return mat3(c,n,0.,-n,c,0.,0.,0.,1.)*mat3(1.,0.,0.,0.,d,e,0.,-e,d); }
float shade(vec3 p,float dens,ivec3 me){ // is another block in the way of the Sun?
  vec3 q=p/CS; ivec3 c=ivec3(floor(q)); vec3 iv=1./max(abs(uSun),vec3(1e-4)), sg=sign(uSun), tm=((step(0.,uSun)+floor(q)-q)*sg)*iv; float v=1.;
  for(int i=0;i<9;i++){ if(any(notEqual(c,me))){ vec3 ce,rn; float ra; if(block(c,dens,ce,ra,rn)){ vec3 k=ce-p; float b=dot(k,uSun); if(b>0.) v=min(v,smoothstep(.72,1.02,length(k-uSun*b)/ra)); } }
    if(tm.x<tm.y&&tm.x<tm.z){ tm.x+=iv.x; c.x+=int(sg.x);} else if(tm.y<tm.z){ tm.y+=iv.y; c.y+=int(sg.y);} else { tm.z+=iv.z; c.z+=int(sg.z);} }
  return v; }
vec4 ice(vec3 ro,vec3 d,float dens,float tau,vec3 tint,float lit,vec3 glow,float t0,float t1,out float th){ // ro in metres from the middle of the ring, cell-aligned
  th=-1.; vec3 a=ro+d*t0, q=a/CS; ivec3 c=ivec3(floor(q)); vec3 iv=1./max(abs(d),vec3(1e-4)), sg=sign(d), tm=((step(0.,d)+floor(q)-q)*sg)*iv; float t=0.;
  for(int i=0;i<64;i++){ if(t0+t*CS>t1) break;
    vec3 ce,rn; float ra; if(abs(c.z)<4&&block(c,dens,ce,ra,rn)){ vec3 k=ro-ce; float near=length(k); ra*=smoothstep(1.2,5.,near-ra); float R=ra*1.22, b=dot(k,d), D=b*b-dot(k,k)+R*R;
      if(ra>.02&&D>0.&&b<0.){ float x=(-b-sqrt(D))/ra, x1=(-b+sqrt(D))/ra; mat3 M=spin(rn); vec3 lo=k/ra*M, ld=d*M; bool hit=false; for(int j=0;j<9;j++){ float s=lump(lo+ld*x,rn); if(s<.012){ hit=true; break; } x+=s; if(x>x1) break; }
        if(hit){ vec3 p=lo+ld*x; vec2 e=vec2(.03,0.); float s0=lump(p,rn); vec3 n=normalize(vec3(lump(p+e.xyy,rn),lump(p+e.yxy,rn),lump(p+e.yyx,rn))-s0);
          vec3 g=textureLod(uNoise,p.xy*.21+rn.xy,2.).rgb-.5+textureLod(uNoise,p.yz*.23+rn.yz,2.).rgb-.5; vec3 g2=textureLod(uNoise,p.zx*.8+rn.zx,2.5).rgb-.5; n=normalize(n+g*.42+g2*.30); n=M*n; vec3 w=ce+M*p*ra;
          float z=w.z/(HS*1000.), above=.5-.5*clamp(z,-1.,1.); float deep=exp(-tau*above*1.1/max(uSun.z,.1)*.55); float vis=lit*deep*shade(w+n*.06,dens,c);
          float nl=max(dot(n,uSun),0.), nv=max(dot(n,-d),.05); float lam=nl*mix(1.,1.6*nl/(nl+nv+.02),.35); float rim=pow(1.-nv,2.5), fw=max(dot(d,uSun),0.);
          vec3 al=mix(tint,vec3(1.),.62)*(.90+.28*(g.g+g2.r)); 
          float wrap=max(0.,(dot(n,uSun)+.45)/1.45); vec3 L=al*vis*(lam*1.15+vec3(.10,.12,.14)*wrap)*1.25; L+=al*vec3(.80,.92,1.06)*lit*deep*(.085+1.5*pow(fw,3.)*(rim*1.1+.16+.3*max(0.,g.r+g2.g))+.05*(1.-nl))*(.4+.6*vis); L+=al*glow*(.5+.5*dot(n,normalize(vec3(-1.,0.,.1))));
          th=t0+t*0.+x*ra; th=dot(w-ro,d); return vec4(L,1.); } } }
    if(tm.x<tm.y&&tm.x<tm.z){ t=tm.x; tm.x+=iv.x; c.x+=int(sg.x);} else if(tm.y<tm.z){ t=tm.y; tm.y+=iv.y; c.y+=int(sg.y);} else { t=tm.z; tm.z+=iv.z; c.z+=int(sg.z);} }
  return vec4(0.); }
// how much of the layer lies below height z (0..1): thick in the middle, thinning out both ways
float below(float z){ return .5+.5*tanh(z*2.1); }
// ---- Saturn ----
vec3 saturn(vec3 p,vec3 d,float w){ vec3 q=p*vec3(1.,1.,1./PO)/RS; q=normalize(q); vec3 n=normalize(q*vec3(1.,1.,1./PO)); float la=asin(clamp(q.z*uFlip,-1.,1.)), lo=atan(q.y,q.x)+uTime*2e-5;
  vec2 k=vec2(lo/6.2831853,la/PI); float fl=w/RS; vec4 a=textureGrad(uNoise,k*vec2(6.,9.),vec2(fl*1.,0.),vec2(0.,fl*3.)), b=textureGrad(uNoise,k*vec2(18.,40.)+a.rg*.05,vec2(fl*3.,0.),vec2(0.,fl*13.)), z=textureGrad(uNoise,k*vec2(1.,52.)+vec2(.3,a.a*.02),vec2(fl*.2,0.),vec2(0.,fl*17.));
  float mid=cos(la); float y=.5-la/PI+(a.g-.5)*.006*mid+(b.r-.5)*.0025; vec3 c=texture(uBand,vec2(.5,y)).rgb; float lu=dot(c,vec3(.33)); c=mix(vec3(lu),c,1.12);
  c*=1.+(z.g-.5)*.16+(b.g-.5)*.07+(a.r-.5)*.05; 
  float mu=max(dot(n,-d),0.), m0=dot(n,uSun); float day=smoothstep(-.03,.10,m0)*max(m0,0.)+.012*smoothstep(-.10,.05,m0);
  float sh=throughRing(p,max(w,80.)); float lam=day*pow(max(m0*mu,.003),-.12)*.92; vec3 L=c*lam*mix(vec3(.030,.034,.045),vec3(1.),sh);
  float side=smoothstep(-.25,.35,uSun.z*n.z>0.?abs(n.z):-abs(n.z)); L+=c*vec3(1.,.93,.80)*.016*(.25+side)*(1.-smoothstep(0.,.2,m0)); // light from the rings on the night side
  float rim=pow(1.-mu,5.); L+=vec3(.75,.82,1.)*rim*day*.10; return L*1.05; }
void main(){
  vec2 q=vUv*2.-1.+uJit; vec3 d=normalize(uF+uR*q.x*uTan.x+uU*q.y*uTan.y); vec3 ro=vec3(uRc,0.,uH); float px=2.*uTan.y/float(textureSize(uNoise,0).x)*0.+uTan.y*2./uIce; 
  float n9=ign(gl_FragCoord.xy+uSeed*5.588238), near; float tp=globe(ro,d,near); vec3 bg=vec3(0.); float dist=0., cs=dot(d,uSun), sd=length(d-uSun);
  if(tp>0.){ vec3 p=ro+d*tp; float mu=max(.05,abs(dot(normalize(p),d))); bg=saturn(p,d,tp*px/mu); dist=tp; }
  else { bg+=vec3(1.,.96,.9)*(900.*exp(-pow(sd/max(px*.8,.0006),2.))+.55*exp(-sd*75.)+.09*exp(-sd*11.))*step(0.,cs)*smoothstep(.999,1.001,near); float e=(near-1.)*RS/420.; if(e>0.&&e<9.){ vec3 cp=normalize(ro+d*max(0.,-dot(ro,d))); bg+=vec3(.95,.86,.66)*exp(-e*1.6)*.12*(smoothstep(-.05,.3,dot(cp,uSun))+.9*pow(max(cs,0.),8.)*smoothstep(-.35,.0,dot(cp,uSun))); } }
  // the ring as a layer HS km thick on each side of its middle
  float tm=abs(d.z)<1e-7?1e9:-uH/d.z, top=(HS-uH)/d.z, bot=(-HS-uH)/d.z, a=max(0.,min(top,bot)), b=max(top,bot); if(tp>0.) b=min(b,tp); 
  bool inside=abs(uH)<HS; float reach=.17; vec3 col=bg;
  if(b>a){
    float t=clamp(tm,a,b); if(inside) t=clamp(t,a,max(a,min(b,30.))); vec2 xy=d.xy*t; float x2=xy.x*(2.*uRc+xy.x)+xy.y*xy.y, r=sqrt(uRc*uRc+x2), dr=x2/(r+uRc); vec2 dl=vec2(dr,uRc*atan(xy.y,uRc+xy.x));
    float mu=max(abs(d.z),1e-4), w=t*px; vec2 rad=vec2(uRc+xy.x,xy.y)/r; float ex=min(1./mu,60.); vec2 hd=normalize(d.xy+1e-6); float wr=w*sqrt(1.+(ex*ex-1.)*pow(dot(hd,rad),2.)); float wa=w*sqrt(1.+(ex*ex-1.)*pow(dot(hd,vec2(-rad.y,rad.x)),2.)); float wf=sqrt(wr*wa);
    float T0=tauAt(r,wr), part0=smoothstep(3.,.05,abs(uH)); 
    if(T0>.003){
      vec3 tint=colAt(r,wr); tint*=.52+.48*smoothstep(.2,1.,dot(tint,vec3(.33))/.75); float lu=max(.02,dot(tint,vec3(.33))); vec3 hue=mix(tint/lu,vec3(1.),.14+part0*.5); float br=1.; float f=wf<22.?fine(dl,wf,T0,br):1.; float tau=T0*f;
      float m0=max(abs(uSun.z),.02); vec3 pr=ro+d*t; float lit=sunlit(pr);
      vec3 gd=normalize(-pr); float full=.5+.5*dot(normalize(pr),uSun); vec3 glow=vec3(1.,.88,.66)*.030*full*pow(RS/r,2.)*2.;
      float part=inside?1.:smoothstep(.75,.30,abs(uH)); float th=-1.; vec4 blk=vec4(0.);
      if(part>0.&&a<reach){ vec3 rm=vec3(uCellF.xy,uH*1000.); blk=ice(rm,d,clamp(.62*T0*(.35+.65*clamp(f,.3,2.)),.015,.85),T0,tint/max(.4,lu),lit,glow,a*1000.,min(b,reach)*1000.,th); blk.a*=part*(1.-smoothstep(reach*600.,reach*1000.,th)); }
      // what lies beyond the blocks, or the whole ring from afar
      float a2=part>0.?mix(a,max(a,min(reach*.8,b)),part):a; float z0=(uH+d.z*a2)/HS, z1=(uH+d.z*b)/HS; float zz=(uH+d.z*min(a2+.12,b))/HS; float rest=abs(d.z)>2e-4?abs(below(z1)-below(z0))/abs(d.z):(b-a2)/HS*exp(-z0*z0*2.); if(part>0.&&a2>a) rest*=mix(1.,.25+1.5*textureLod(uNoise,vec2(atan(d.y,d.x)*5.,zz*.10),1.5).r,part*smoothstep(3.,.4,tau*rest+.4)); rest+=.5*part*abs(below((uH+d.z*b)/HS)-below((uH+d.z*a)/HS))/max(abs(d.z),.05); float path=tau*rest;
      float P=bodyPhase(cs), alb=.92*lu; float refl=m0/(m0+mu)*(1.-exp(-tau*(1./mu+1./m0)));
      float den=mu-m0; float tr=abs(den)<.004?tau/mu*exp(-tau/mu):m0/den*(exp(-tau/mu)-exp(-tau/m0)); tr=max(tr,0.);
      float s=smoothstep(-1.1,1.1,inside?zz:uH/HS); float up=d.z<0.?1.:0.; float face=inside?s:(uH>0.?1.:0.);
      float ms=1.+.55*(1.-exp(-tau)); vec3 A=hue*alb*br; vec3 R1=A*refl*P*ms*1.15, Tr=A*tr*P*1.3; 
      float dust=dustPhase(cs)*(.25+.75*smoothstep(1.2,.05,T0)); R1+=hue*refl*dust*lu; Tr+=hue*tr*dust*1.2*sqrt(lu)+A*vec3(1.,.93,.84)*.030*exp(-tau*.55)*(1.-exp(-tau/mu))*m0*6.;
      vec3 lay=mix(Tr,R1,face)*lit+A*glow*(1.-exp(-tau/mu))*1.6; float op=exp(-path); 
      lay*=(1.-op)/max(1e-4,1.-exp(-tau/mu)); 
      col=bg*op+min(lay,vec3(40.)); col=mix(col,blk.rgb,blk.a); 
      if(tp<0.||op<.6) dist=t; if(blk.a>.5) dist=th*.001; } }
  o=vec4(max(col,vec3(0.)),dist); }`
