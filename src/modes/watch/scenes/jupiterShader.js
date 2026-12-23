// Jupiter from close orbit: Cassini's map with grown detail, lit by the real Sun, with the moons and their shadows where they are. Body frame, unit = equatorial radius (71,492 km).
export const JUPITER = `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o;
uniform vec3 uP,uR,uU,uF,uSun,uMagN,uMagS; uniform vec2 uTan,uJit; uniform float uSeed,uPx,uShift,uTime,uAur,uSunR; uniform vec4 uWin,uMoon[4],uBolt[5]; uniform float uBoltR[5]; uniform vec3 uMoonC[4]; uniform int uBig; uniform sampler2D uMoonT; uniform vec3 uBigX; uniform float uDim,uStarN,uStarK; uniform mat3 uSky; uniform sampler2D uCol,uBase,uReady,uNoise;
const float PI=3.14159265, PO=.93513;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float shell(vec3 p,vec3 d,float s,out float t1){ vec3 k=vec3(1.,1.,1./PO)/s, a=p*k, b=d*k; float A=dot(b,b), B=dot(a,b), C=dot(a,a)-1., D=B*B-A*C; if(D<0.){ t1=-1.; return -1.; } D=sqrt(D); t1=(-B+D)/A; return (-B-D)/A; }
vec4 cloud(vec2 k,vec2 fx,vec2 fy){ vec2 t=k*vec2(32.,16.); vec3 b=vec3(0.); float dx=mod(t.x-uWin.x+32.,32.); vec2 e=min(vec2(dx,t.y-uWin.y),vec2(8.-dx,uWin.y+5.-t.y)); float w=smoothstep(.05,1.1,min(e.x,uWin.y<.5&&t.y<2.5?9.:(uWin.y>10.5&&t.y>13.5?9.:e.y))); if(w>0.){ vec2 u=t/vec2(8.,5.); w*=texture(uReady,(floor(mod(t,vec2(8.,5.)))+.5)/vec2(8.,5.)).r; if(w>0.) b=textureGrad(uCol,u,fx*vec2(4.,1.),fy*vec2(1.,3.2)).rgb; } if(w<.996) b=mix(textureGrad(uBase,k,fx,fy).rgb,b,w); return vec4(b,w); }
// faint background stars for the telescope view, fixed to the sky: typical in number and brightness, not a chart
float hash(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
vec3 stars(vec3 d){ vec3 j=d*uSky, a=abs(j); vec2 u; float f; if(a.x>a.y&&a.x>a.z){ u=j.yz/a.x; f=sign(j.x); } else if(a.y>a.z){ u=j.xz/a.y; f=sign(j.y)*2.; } else { u=j.xy/a.z; f=sign(j.z)*3.; }
  vec3 c=vec3(0.); for(float l=0.;l<2.;l++){ vec2 g=u*uStarN*(1.+l*.37)+l*7.3, id=floor(g); vec3 s=vec3(id,f*17.+l*5.); if(hash(s)>.55) continue; vec2 at=.12+.76*vec2(hash(s+11.7),hash(s+23.1)); float r=length(g-id-at)/(uStarN*(1.+l*.37)*uPx*1.6), h=hash(s+41.3), b=.10+1.1*pow(h,4.);
    c+=mix(vec3(1.,.82,.66),vec3(.78,.87,1.),hash(s+57.9))*b*exp(-r*r/(1.1+1.6*b)); } return c; }
vec3 aurora(vec3 p){ vec3 u=normalize(p*vec3(1.,1.,1./PO)); float r=length(p*vec3(1.,1.,1./PO))-1.; float h=(r*71492.-150.)/900.; if(h<0.||h>1.) return vec3(0.); vec3 m=u.z>0.?uMagN:uMagS; float R0=u.z>0.?.235:.175; vec3 e=normalize(cross(vec3(0.,0.,1.),m)), n=cross(m,e); float an=atan(dot(u,n),dot(u,e)), c=acos(clamp(dot(u,m),-1.,1.)); R0*=1.+.20*cos(an-1.1)+.07*cos(2.*an+.6);
  vec4 q=texture(uNoise,vec2(an*.9+uTime*.0016,.2+uTime*.0011)), q2=texture(uNoise,vec2(an*4.5-uTime*.004,.7+uTime*.0021)); float x=(c-R0+(q.g-.5)*.022)/.0085; float ray=.35+1.5*q2.b*q2.b; float main=exp(-x*x)*ray*(.35+1.3*q.a);
  float in1=smoothstep(0.,.05,R0-c)*(1.-smoothstep(.05,.17,R0-c)); float patchy=in1*pow(texture(uNoise,u.xy*3.1+uTime*.0009).r,3.)*.42; float out1=exp(-pow((c-R0-.045)/.012,2.))*.13; float pr=exp(-h*3.2)*smoothstep(0.,.06,h); vec3 cl=mix(vec3(.62,.34,1.),vec3(1.,.30,.62),smoothstep(.05,.7,h)); return cl*(main*1.25+patchy+out1)*pr; }
void main(){
  vec2 q=vUv*2.-1.+uJit; vec3 d=normalize(uF+uR*q.x*uTan.x+uU*q.y*uTan.y); float n=ign(gl_FragCoord.xy+uSeed*5.588238); float tx, t=shell(uP,d,1.,tx); vec3 col=vec3(0.); float dist=0.;
  if(t<=0.){ // sky: the moons, then the Sun
    float sd=length(d-uSun); if(dot(d,uSun)>0.) col+=vec3(1.,.97,.93)*(smoothstep(uSunR+uPx*.8,uSunR-uPx*.4,sd)*500.+.8*exp(-sd*80.)+.05*exp(-sd*13.));
    if(uStarK>0.) col+=stars(d)*uStarK;
    for(int i=0;i<4;i++){ vec3 m=uMoon[i].xyz-uP; float D=length(m); m/=D; float a=uMoon[i].w/D, c=dot(d,m); if(c<.9) continue; vec3 k=(d-m*c)/a; float l=length(k), aa=uPx/a; if(l<1.+aa){ float w=smoothstep(1.+aa*.7,1.-aa*.7,l); vec3 nn=k-m*sqrt(max(0.,1.-min(1.,l*l))); float nl=max(0.,dot(nn,uSun)); vec3 al; if(i==uBig){ vec3 bz=vec3(0.,0.,1.), by=normalize(cross(bz,uBigX)); float mz=clamp(dot(nn,bz),-1.,1.); vec2 tk=vec2(atan(dot(nn,by),dot(nn,uBigX))/(2.*PI)+.5,.5-asin(mz)/PI); al=textureLod(uMoonT,tk,max(0.,log2(aa*326./max(.25,-dot(nn,d))))).rgb; } else { vec4 z=texture(uNoise,nn.xy*.23+nn.z*.31+float(i)*.17); al=uMoonC[i]*(.75+.5*z.a); }
      vec3 q3=uMoon[i].xyz+nn*uMoon[i].w, sk=vec3(1.,1.,1./PO), e=uSun*sk; float el=length(e); e/=el; vec3 a3=q3*sk; float b3=dot(a3,e); vec3 su=vec3(1.); if(b3<0.){ float g=(length(a3-e*b3)-1.)/(uSunR*-b3/el); float f=smoothstep(-1.,1.,g); su=mix(vec3(1.,.55,.32)*f,vec3(f),f)+vec3(.030,.026,.024); } // Jupiter's shadow, soft as the Sun is wide
      vec3 lit=al*su*(pow(nl,.8)*.85+.0015); if(i==uBig){ float g=dot(al,vec3(.3,.6,.1)); lit+=mix(al,vec3(g),.55)*vec3(1.16,.96,.80)*uDim*(.42+.58*pow(nl,.6)); if(w>.5) dist=D; } // in the shadow: brightened, coppery grey, so the ground can still be read
      col=mix(col,lit,w); } }
  } else {
    vec3 p=uP+d*t; dist=t; vec3 u=normalize(p*vec3(1.,1.,1./PO)), nn=normalize(u*vec3(1.,1.,1./PO)); float la=asin(clamp(u.z,-1.,1.)), lo=atan(u.y,u.x); float mu=max(.03,dot(nn,-d)), w=t*uPx, cl=max(.02,cos(la)); vec2 k=vec2((lo-uShift)/(2.*PI)+.5,.5-la/PI);
    // the picture's footprint on the map, east and north
    vec3 ea=normalize(vec3(-u.y,u.x,1e-6)), no=cross(nn,ea); vec3 vp=normalize(d+nn*mu); float a=dot(vp,ea), b=dot(vp,no); float st=min(1./mu,14.); vec2 f1=vec2(a/(2.*PI*cl),-b/PI)*w*st, f2=vec2(-b/(2.*PI*cl),-a/PI)*w; 
    vec4 nz=textureGrad(uNoise,k*vec2(46.,23.),f1*46.,f2*46.), ny=textureGrad(uNoise,k*vec2(210.,105.)+nz.rg*.35,f1*210.,f2*210.); vec2 wob=(nz.rg-.5)*vec2(.00055,.00055);
    vec4 cw=cloud(k+wob,f1,f2); vec3 c=cw.rgb; float lum=dot(c,vec3(.3,.6,.1)); 
    float e=max(w*1.3,.0011); vec3 L3=vec3(.3,.6,.1); vec2 dx=vec2(e/(2.*PI*cl),0.), dy=vec2(0.,-e/PI); float gx=dot(cloud(k+wob+dx,f1,f2).rgb,L3)-lum, gy=dot(cloud(k+wob+dy,f1,f2).rgb,L3)-lum; vec2 sl=vec2(gx,gy)/e*.0009+(ny.gb-.5)*.05*smoothstep(.0010,.00015,w);
    vec3 nb=normalize(nn-ea*sl.x-no*sl.y); c*=1.+(ny.r-.5)*.16*smoothstep(.0012,.0002,w); { // added detail, finer than the map (about 36 km a pixel): thin streaks drawn out along the way the cloud bands run
      float near=smoothstep(.0019,.0004,w); if(near>0.){ vec2 fl=vec2(-gy,gx)+vec2(.012,0.)*e/.0011; fl/=length(fl)+1e-5; vec2 dk=vec2(fl.x/(2.*PI*cl),-fl.y/PI)*.0015; float s=0., lo2=max(0.,log2(w*sqrt(st)*62000.)); vec2 kk=k+wob*2.+(nz.gb-.5)*.0011; for(int i=-1;i<=1;i++) s+=textureLod(uNoise,(kk+dk*float(i))*vec2(620.,310.),lo2).g; s=s/3.-.5; float s2=textureLod(uNoise,kk*vec2(1700.,850.),lo2+1.45).r-.5;
        float busy=.45+.55*smoothstep(.004,.05,length(vec2(gx,gy))*.0011/e); c*=1.+(s*.62+s2*.20*smoothstep(.0009,.0002,w))*near*busy; } }
    float l2=dot(c,L3); c=mix(vec3(l2),c,1.30)*vec3(1.06,1.,.90); c=max(c,vec3(0.)); c=mix(c,vec3(l2)*vec3(1.05,1.,.92),.0)*.98; 
    float m0=dot(nn,uSun), mb=dot(nb,uSun); float day=smoothstep(-.045,.12,m0); float lit=max(0.,mix(m0,mb,.85)+.012*smoothstep(-.08,.03,m0)); vec3 warm=mix(vec3(1.,.50,.26),vec3(1.),smoothstep(-.02,.20,m0));
    float sh=1.; for(int i=0;i<4;i++){ vec3 m=uMoon[i].xyz-p; float D=length(m); m/=D; if(dot(m,uSun)<.99) continue; float r=uMoon[i].w/D, s=length(m-uSun); sh*=mix(1.-min(1.,r*r/(uSunR*uSunR)),1.,smoothstep(max(0.,r-uSunR),r+uSunR,s)); }
    float ld=pow(max(mu*max(m0,.02),.001),-.10); col=c*lit*day*warm*ld*sh*1.05;
    float hz=1.-exp(-.030/mu); float fw=pow(max(0.,dot(d,uSun)),6.); col=mix(col,vec3(.66,.72,.80)*(.75+2.*fw)*max(0.,m0+.05)*day*sh*warm,hz*.8);
    // lightning: a flash deep down, seen as a glow through the cloud above it
    for(int i=0;i<5;i++) if(uBolt[i].w>0.){ float s=length(u-uBolt[i].xyz)/uBoltR[i]; if(s>9.) continue; float bd=.12+1.5*pow(lum,1.7)+1.3*nz.r*nz.r*nz.r+.5*(ny.g-.5); vec3 g=(vec3(.86,.93,1.)*exp(-s*s*1.3)*.42+vec3(.50,.68,1.)*(exp(-s*1.25)*.30+exp(-s*.5)*.030))*max(.08,bd)*uBolt[i].w; col+=g*(1.-day); }
    col+=c*vec3(.55,.62,.8)*.0045; if(uAur>0.){ vec3 mg=u.z>0.?uMagN:uMagS; float x=(acos(clamp(dot(u,mg),-1.,1.))-(u.z>0.?.235:.175))/.055; col+=c*vec3(.62,.36,1.)*exp(-x*x)*.045*(1.-day); } // light from the moons and stars, brightened
  }
  // thin haze over the edge, and the aurora standing on it
  float s1, s0=shell(uP,d,1.0165,s1); if(s1>0.){ s0=max(s0,0.); float en=t>0.?t:s1; vec3 cp=uP+d*max(0.,min(-dot(uP,d)/1.,en)); vec3 cn=normalize(cp*vec3(1.,1.,1./PO)); float h=(length(cp*vec3(1.,1.,1./PO))-1.)*71492.; if(t<=0.){ float m0=dot(cn,uSun), fw=pow(max(0.,dot(d,uSun)),5.); vec3 hc=mix(vec3(1.,.45,.22),vec3(.62,.75,1.),smoothstep(-.02,.16,m0+h*.0002)); col+=hc*(exp(-h/60.)*.42+exp(-h/190.)*.055)*(smoothstep(-.10,.10,m0)+fw*1.6*smoothstep(-.22,.0,m0)); }
    if(uAur>0.&&max(abs(uP.z+d.z*s0),abs(uP.z+d.z*en))>.55){ vec3 L=vec3(0.); float len=en-s0; float N=14.; for(float i=0.;i<N;i++){ float f=(i+n)/N; vec3 p=uP+d*(s0+len*f); if(abs(p.z)>.55){ vec3 u=normalize(p*vec3(1.,1.,1./PO)); float dk=smoothstep(.16,-.06,dot(u,uSun)); if(dk>0.) L+=aurora(p)*dk; } } col+=L*min(len,.6)/N*uAur; } }
  o=vec4(max(col,vec3(0.)),dist); }`
