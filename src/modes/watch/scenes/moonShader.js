// The Moon from low orbit: NASA's real heights and colours, ray marched, with real shadows; small craters below the map's detail are generated.
// Moon-fixed frame in km. Earth is drawn from its true direction, distance, phase and rotation.
export const MOON = `precision highp float; precision highp sampler2D; precision highp int; in vec2 vUv; out vec4 o;
uniform vec3 uP,uR,uU,uF,uSun,uEarth; uniform vec2 uTan,uJit; uniform float uSeed,uPx,uAng,uShine,uSunR; uniform vec4 uWin; uniform mat3 uToEarth;
uniform sampler2D uHi,uCol,uLow,uReadyH,uReadyC,uDay,uCloud,uNoise;
const float R=1737.4, PI=3.14159265, DX=.47384; // km per height dot at the equator
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec2 h2(vec2 p){ vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
vec2 ll(vec3 p,float r){ return vec2(atan(p.y,p.x),asin(clamp(p.z/r,-1.,1.))); }
vec2 tileOf(vec2 a){ return vec2((a.x/PI+1.)*16.,(.5-a.y/PI)*16.); }
float inWin(vec2 t){ float dx=mod(t.x-uWin.x+32.,32.); vec2 e=min(vec2(dx,t.y-uWin.y),vec2(8.-dx,uWin.y+5.-t.y)); return smoothstep(.02,.25,min(e.x,e.y)); }
float lowH(vec2 t){ vec2 v=texture(uLow,vec2(t.x/32.,t.y/16.)).rg; return v.r+v.g; }
float dec1(float v){ float x=(v*255.-128.)/127.; return 5.*sign(x)*pow(abs(x),1.3889); }
float height(vec2 a,float lod){ vec2 t=tileOf(a); float w=inWin(t); float h=lowH(t); if(w>0.){ vec2 u=t/vec2(8.,5.); h+=w*texture(uReadyH,(floor(mod(t,vec2(8.,5.)))+.5)/vec2(8.,5.)).r*dec1(textureLod(uHi,u,lod).r); } return h; }
// smooth height and slope from sixteen dots of the map: x height, yz slope east and north
vec3 surf(vec2 a){ vec2 t=tileOf(a); float w=inWin(t)*texture(uReadyH,(floor(mod(t,vec2(8.,5.)))+.5)/vec2(8.,5.)).r; float e=.02; float h=lowH(t), hx=(lowH(t+vec2(e,0.))-lowH(t-vec2(e,0.)))/(2.*e), hy=(lowH(t+vec2(0.,e))-lowH(t-vec2(0.,e)))/(2.*e);
  if(w>0.){ vec2 q=mod(t,vec2(8.,5.))*720.-.5, f=fract(q); ivec2 b=ivec2(floor(q)); vec4 X=vec4((1.-f.x)*(1.-f.x)*(1.-f.x),4.-6.*f.x*f.x+3.*f.x*f.x*f.x,1.+3.*f.x+3.*f.x*f.x-3.*f.x*f.x*f.x,f.x*f.x*f.x)/6., Y=vec4((1.-f.y)*(1.-f.y)*(1.-f.y),4.-6.*f.y*f.y+3.*f.y*f.y*f.y,1.+3.*f.y+3.*f.y*f.y-3.*f.y*f.y*f.y,f.y*f.y*f.y)/6.;
    vec4 dX=vec4(-(1.-f.x)*(1.-f.x),3.*f.x*f.x-4.*f.x,1.+2.*f.x-3.*f.x*f.x,f.x*f.x)*.5, dY=vec4(-(1.-f.y)*(1.-f.y),3.*f.y*f.y-4.*f.y,1.+2.*f.y-3.*f.y*f.y,f.y*f.y)*.5; float s=0.,sx=0.,sy=0.; ivec2 sz=ivec2(5760,3600);
    for(int j=0;j<4;j++) for(int i=0;i<4;i++){ ivec2 c=b+ivec2(i-1,j-1); c=(c+sz)%sz; float v=dec1(texelFetch(uHi,c,0).r); s+=v*X[i]*Y[j]; sx+=v*dX[i]*Y[j]; sy+=v*X[i]*dY[j]; }
    h+=w*s; hx+=w*sx*720.; hy+=w*sy*720.; }
  float k=PI/16.*R; return vec3(h,hx/(k*cos(a.y)),-hy/k); }
// one family of small craters: slope added, and how fresh (bright) the spot is
vec3 pits(vec2 p,float cell,float seed,float w){ vec2 q=p/cell, c=floor(q); vec3 a=vec3(0.); for(int j=0;j<=1;j++) for(int i=0;i<=1;i++){ vec2 id=c+vec2(i,j)-step(fract(q),vec2(.5)); vec2 r=h2(id+seed), r2=h2(id*1.7+seed+9.1); if(r2.x>.90) continue; float ra=mix(.10,.42,r2.y*r2.y); vec2 d=q-(id+.5+(r-.5)*.62); float l=length(d), x=l/ra; if(x>1.9) continue;
    float age=fract(r2.x*7.31), dep=mix(.35,1.,age*age); float s= x<1. ? .40*x*x*x+.10*x : -.62*exp(-(x-1.)*3.4)*smoothstep(1.9,1.2,x); a.xy+=s*dep*d/max(l,1e-4); a.z+=(x<1.?.25*age*age:.5*pow(age,6.)*exp(-(x-1.)*2.5)); } float f=smoothstep(cell*.5,cell*.10,w); return a*f; }
float hitGround(vec3 ro,vec3 d,float t,float t1,float n){ float prev=t; bool hit=false; float r; 
  for(int i=0;i<88;i++){ vec3 p=ro+d*t; r=length(p); float lod=clamp(log2(t*uPx/DX)+.3,0.,4.), dr=dot(p,d)/r; float c=r-R-height(ll(p,r),lod); if(c<t*uPx*.35){ hit=true; break; } if((r>R+10.8&&dr>0.)||t>t1) return -1.; prev=t; t+=max(c/(max(-dr,0.)+.75)*(i==0?n:1.),t*.0005); }
  if(!hit) return t; float a=prev,b=t; for(int i=0;i<5;i++){ float m=.5*(a+b); vec3 p=ro+d*m; r=length(p); if(r-R-height(ll(p,r),clamp(log2(m*uPx/DX),0.,4.))<0.) b=m; else a=m; } return b; }
float shadow(vec3 p,float t0,float n){ float t=.35*(.6+.8*n)+t0*uPx*1.5, v=1.; for(int i=0;i<30;i++){ vec3 q=p+uSun*t; float r=length(q); if(r>R+9.5) break; float c=r-R-height(ll(q,r),clamp(log2(t*.02/DX)+log2(max(t0*uPx,.1)/DX)*.5,0.,4.)); c+=.045*exp(-t*.55); v=min(v,.5+.5*c/(t*uSunR+.03)); if(v<=0.) return 0.; t+=clamp(c/.7,.28+t*.03,14.); } v=clamp(v,0.,1.); return v*v*(3.-2.*v); }
vec3 earth(vec3 d,out float cover){ float c=dot(d,uEarth); cover=0.; if(c<.99) return vec3(0.); vec3 q=(d-uEarth*c)/uAng; float l=length(q), aa=uPx/uAng*.7; float mu0c=dot(uEarth,uSun); vec3 col=vec3(0.);
  vec3 rim=q/max(l,1e-4), n=rim*min(l,.9995)-uEarth*sqrt(max(0.,1.-min(l*l,.999))); float s=dot(n,uSun);
  if(l<1.+aa){ cover=smoothstep(1.+aa,1.-aa,l); vec3 e=uToEarth*n; float la=asin(clamp(e.z,-1.,1.)), lo=atan(e.y,e.x); vec2 k=vec2(lo/(2.*PI)+.5,.5-la/PI); float mu=max(.04,dot(n,-uEarth)), lod=log2(max(1.,2048./(2.*PI)*uPx/uAng/mu)); vec3 g=textureLod(uDay,k,lod).rgb; float cl=smoothstep(.10,.80,textureLod(uCloud,k,lod+1.).r); float sea=smoothstep(.02,-.02,g.r-g.b*.72);
    vec3 a=mix(g*mix(vec3(1.15),vec3(.55,.85,1.25),sea),vec3(.86,.88,.90),cl); float day=smoothstep(-.10,.14,s); vec3 hv=normalize(uSun-d); float gl=pow(max(0.,dot(n,hv)),90.)*sea*(1.-cl)*1.5; float hz=1.-exp(-.13/mu); 
    col=a*(max(s,0.)*.96+.02*day)*mix(vec3(1.),vec3(1.05,.86,.66),smoothstep(.25,0.,s)*day)+gl*vec3(1.,.95,.85)*day; col=mix(col,vec3(.24,.46,.92)*day*(.28+.72*max(s,0.)),hz); col*=2.1; }
  float x=(l-1.)/.0075; if(l>1.-aa&&x<9.){ float fw=pow(max(0.,dot(d,uSun)),40.); float w=exp(-max(x,0.)*mix(1.,.8,fw)); vec3 g=vec3(.26,.50,1.)*w*.5*smoothstep(-.22,.2,s)+mix(vec3(1.,.55,.28),vec3(.55,.75,1.),clamp(x*.6,0.,1.))*w*fw*smoothstep(-.5,-.02,s)*2.; col+=g*(1.-cover*.6); }
  return col; }
void main(){
  vec2 q=vUv*2.-1.+uJit; vec3 d=normalize(uF+uR*q.x*uTan.x+uU*q.y*uTan.y); float n=ign(gl_FragCoord.xy+uSeed*5.588238), n2=ign(gl_FragCoord.yx*1.7+uSeed*3.1);
  float b=dot(uP,d), pp=dot(uP,uP); float D=b*b-pp+(R+10.8)*(R+10.8), Di=b*b-pp+(R-9.2)*(R-9.2); float t=-1.; if(D>0.&&b<0.){ float t0=max(0.,-b-sqrt(D)), t1=Di>0.?-b-sqrt(Di):-b+sqrt(D); t=hitGround(uP,d,t0,t1,.75+.25*n); }
  vec3 col=vec3(0.);
  if(t<0.){ float cov; vec3 e=earth(d,cov); float sd=length(d-uSun), cs=dot(d,uSun); vec3 s=vec3(0.); if(cs>0.) s=vec3(1.,.97,.92)*(smoothstep(uSunR*1.0+uPx,uSunR-uPx*.5,sd)*420.+1.0*exp(-sd*70.)+.035*exp(-sd*12.)); col=s*(1.-cov)+e; o=vec4(col,0.); return; }
  vec3 p=uP+d*t; float r=length(p); vec2 a=ll(p,r); vec3 up=p/r, ea=normalize(vec3(-p.y,p.x,0.)), no=cross(up,ea); float mv=max(.08,-dot(d,up)), w=t*uPx/sqrt(mv);
  vec3 s=surf(a); float far=smoothstep(.35,1.6,w); vec2 sl=s.yz; if(far>0.){ float lod=log2(w/DX)+.5, e=w*1.1/R; vec2 g=vec2(height(a+vec2(e/cos(a.y),0.),lod)-height(a-vec2(e/cos(a.y),0.),lod),height(a+vec2(0.,e),lod)-height(a-vec2(0.,e),lod))/(2.*e*R); sl=mix(sl,g,far); }
  // small craters and rough ground, finer than the map
  vec2 pl=vec2(a.x*cos(a.y),a.y)*R; pl.x=a.x*R*.985; mat2 ro=mat2(.8,.6,-.6,.8); vec3 pi=vec3(0.); vec2 z=pl; float cell=5.2; for(int i=0;i<6;i++){ if(w<cell*.5){ vec3 k=pits(z,cell,float(i)*17.3,w); vec2 g=k.xy; if((i&1)==1) g=vec2(.8*g.x+.6*g.y,-.6*g.x+.8*g.y); pi+=vec3(g,k.z)*(i==0?.55:.85); } z=(i&1)==0?ro*pl:pl; z+=float(i)*3.7; cell*=.52; }
  vec4 nz=(texture(uNoise,mat2(.79,.613,-.613,.79)*pl/11.)+texture(uNoise,mat2(.94,-.342,.342,.94)*pl/7.3+.37))*.5, ny=(texture(uNoise,mat2(.52,.854,-.854,.52)*pl/2.3)+texture(uNoise,mat2(.87,-.493,.493,.87)*pl/1.31+.61))*.5; vec2 rough=(nz.gb-.5)*.09+(ny.bg-.5)*.16; float rl=smoothstep(.0,.16,length(sl)); sl+=pi.xy*.72+rough*(.45+rl);
  vec3 nn=normalize(up-ea*sl.x-no*sl.y); nn=normalize(nn-d*max(0.,.10+dot(nn,d))*1.05); 
  vec2 tl=tileOf(a); float wc=inWin(tl)*texture(uReadyC,(floor(mod(tl,vec2(8.,5.)))+.5)/vec2(8.,5.)).r; vec3 al=vec3(.16,.150,.138); if(wc>0.) al=mix(al,textureGrad(uCol,tl/vec2(8.,5.),vec2(w/(341.*8.),0.),vec2(0.,w/(341.*5.))).rgb,wc); float lu=dot(al,vec3(.3,.6,.1)); al=mix(vec3(lu),al,1.35)*.62*pow(max(lu,.02)/.30,.55); al*=1.+.62*pi.z+(ny.b-.5)*.14+(nz.b-.5)*.10; 
  float m0=dot(nn,uSun), mu=max(.06,dot(nn,-d)), sun=dot(up,uSun); float vis=0.; if(m0>0.&&sun>-.12) vis=shadow(p+nn*.05+up*(.02+w*.15),t,n2);
  float al0=acos(clamp(-dot(d,uSun),-1.,1.)); float ph=exp(-al0*.62)*(1.+.7*exp(-al0*9.)); float m=max(m0,0.); float ls=m/(m+mu)*1.55*ph+m*.22; 
  col=al*ls*vis*2.35; col+=al*(.010+.020*smoothstep(-.05,.3,sun))*vec3(.98,1.,1.05)*(.5+.5*dot(nn,up))*smoothstep(-.06,.12,sun)*1.3; // light bounced from sunlit ground around
  float me=dot(nn,uEarth); col+=al*uShine*max(me*.8+.2,0.)*vec3(.72,.86,1.12)*step(-.08,dot(up,uEarth))+al*.00035;
  o=vec4(max(col,vec3(0.)),t); }`
