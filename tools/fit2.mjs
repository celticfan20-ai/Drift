import * as A from 'astronomy-engine'
const AU=149597870.7, yr=365.25*86400e3
const earth=(d)=>{const v=A.HelioVector(A.Body.Earth,A.MakeTime(new Date(d)));return [v.x,v.y,v.z]}
const unit=(ra,dec)=>{ra*=Math.PI/180;dec*=Math.PI/180;return [Math.cos(dec)*Math.cos(ra),Math.cos(dec)*Math.sin(ra),Math.sin(dec)]}
const Dd=(u,R,d)=>{const e=earth(d);return Math.hypot(R*u[0]-e[0],R*u[1]-e[1],R*u[2]-e[2])}
function fit(R0,t0,vr,obs,ra0,dec0){
  const R=(d)=>R0+vr*(d-t0)/yr
  const cost=(ra,dec)=>{const u=unit(ra,dec);let s=0;for(const [d,x] of obs)s+=(Dd(u,R(d),d)-x)**2;return s}
  let ra=ra0,dec=dec0,s=cost(ra,dec)
  for(let st=2;st>1e-5;st/=2)for(let k=0;k<200;k++){let moved=false
    for(const [a,b] of [[st,0],[-st,0],[0,st],[0,-st]]){const c=cost(ra+a,dec+b);if(c<s){s=c;ra+=a;dec+=b;moved=true}}
    if(!moved)break}
  console.log('RA',ra.toFixed(3),'Dec',dec.toFixed(3))
  const u=unit(ra,dec);for(const [d,x] of obs)console.log(' ',new Date(d).toISOString().slice(0,16),(Dd(u,R(d),d)-x).toFixed(4),'AU resid')
  return [ra,dec]
}
const T=(y,m,d,h=0,mi=0,s=0)=>Date.UTC(y,m-1,d,h,mi,s)
console.log('V1');fit(171.99,T(2026,10,8),3.56,[[T(2026,10,8),172.37],[T(2026,11,18,10,16,7),25.902e9/AU]],257,12)
console.log('V2 (2 pts)');fit(144.15,T(2026,10,8),3.17,[[T(2026,10,8),144.06],[T(2026,12,3,18,3,19),21727061621/AU]],300,-65)
console.log('V2 + NASA 2025 copy (date ~Oct 4 2025)');fit(144.15,T(2026,10,8),3.17,[[T(2026,10,8),144.06],[T(2026,12,3,18,3,19),21727061621/AU],[T(2025,10,4,5,14),140.81264388]],300,-65)
