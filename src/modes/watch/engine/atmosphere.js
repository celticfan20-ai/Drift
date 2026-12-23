// How much sunlight is left after crossing the air, for every height and Sun angle: Rayleigh (air), Mie (haze) and ozone.
// The numbers are the standard ones for Earth (Hillaire 2020, Bruneton 2017). Distances are in Earth radii.
import * as THREE from 'three'
export const RE_KM = 6371, TOP = 100 / RE_KM
const K = RE_KM * 1e3 // per metre -> per radius
export const BETA = { ray: [5.802e-6, 13.558e-6, 33.1e-6].map((v) => v * K), mieS: 3.996e-6 * K, mieE: 4.44e-6 * K, oz: [0.65e-6, 1.881e-6, 0.085e-6].map((v) => v * K) }
const HR = 8 / RE_KM, HM = 1.2 / RE_KM
export const W = 256, H = 64

export function buildTransmittance() {
  const data = new Uint16Array(W * H * 4), half = THREE.DataUtils.toHalfFloat
  for (let j = 0; j < H; j++) {
    const h = TOP * ((j + 0.5) / H) ** 2, r = 1 + h, muH = -Math.sqrt(1 - 1 / (r * r))
    for (let i = 0; i < W; i++) {
      const s = ((i + 0.5) / W) * 2 - 1, mu = Math.max(-1, Math.min(1, muH + Math.sign(s) * s * s * 1.1))
      // the Sun is a disc half a degree wide: near the edge of the Earth only part of it shows
      const seen = Math.max(0, Math.min(1, 0.5 + (Math.asin(mu) - Math.asin(muH)) / (2 * 0.00465)))
      const g = Math.max(mu, muH + 1e-5), b = r * g, tEnd = -b + Math.sqrt(Math.max(0, b * b + (1 + TOP) ** 2 - r * r))
      let R = 0, M = 0, O = 0; const N = 40
      for (let k = 0; k < N; k++) { const u0 = k / N, u1 = (k + 1) / N, tm = b < 0 ? tEnd * (k + 0.5) / N : tEnd * ((u0 + u1) / 2) ** 2, dt = b < 0 ? tEnd / N : tEnd * (u1 * u1 - u0 * u0)
        const hh = Math.max(0, Math.sqrt(r * r + 2 * b * tm + tm * tm) - 1)
        R += Math.exp(-hh / HR) * dt; M += Math.exp(-hh / HM) * dt; O += Math.max(0, 1 - Math.abs(hh * RE_KM - 25) / 15) * dt }
      const o = (j * W + i) * 4
      for (let c = 0; c < 3; c++) data[o + c] = half(seen * Math.exp(-(BETA.ray[c] * R + BETA.mieE * M + BETA.oz[c] * O)))
      data[o + 3] = half(1)
    }
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType)
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true
  return t
}
const v3 = (a) => `vec3(${a.map((x) => x.toFixed(5)).join(',')})`

/** GLSL: sunT(h, mu) and air(...), for a ray outside or inside a planet of radius 1. c0 = |ro|^2 - 1, b = dot(ro, rd). */
export const ATMO = /* glsl */`
const float TOP=${TOP.toFixed(7)}; const vec3 bR=${v3(BETA.ray)}, bO=${v3(BETA.oz)}; const float bMs=${BETA.mieS.toFixed(5)}, bMe=${BETA.mieE.toFixed(5)};
uniform sampler2D uTr;
float hOf(float c0,float b,float t){ float x=c0+t*(2.*b+t); return max(0.,x/(1.+sqrt(1.+x))); }
vec3 sunT(float h,float mu){ float r=1.+h, m=-sqrt(max(0.,1.-1./(r*r))), d=mu-m; float s=sign(d)*sqrt(min(1.,abs(d)/1.1)); return texture(uTr,vec2(s*.5+.5,sqrt(clamp(h/TOP,0.,1.)))).rgb; }
vec3 dens(float h){ float k=h*${RE_KM}.; return vec3(exp(-k/8.),exp(-k/1.2)*.55,max(0.,1.-abs(k-25.)/15.)); }
// light scattered into the view between t0 and t1, and what is left of the light from behind (T)
vec3 air(vec3 ro,vec3 rd,float c0,float b,float t0,float t1,bool ground,vec3 sun,float jit,out vec3 T){
  const int N=16; vec3 L=vec3(0.); T=vec3(1.); if(t1<=t0) return L;
  float nu=dot(rd,sun), pR=.0596831*(1.+nu*nu), g=.8, pM=.0795775*(1.-g*g)/pow(1.+g*g-2.*g*nu,1.5);
  float tm=.5*(t0+t1), hw=.5*(t1-t0), prev=t0;
  for(int i=0;i<N;i++){
    float u=(float(i)+1.)/float(N), t;
    if(ground){ float q=1.-u; t=t1-(t1-t0)*q*q; } else { float s=2.*u-1.; t=tm+hw*sign(s)*pow(abs(s),1.6); }
    float dt=t-prev, ts=prev+dt*jit; prev=t;
    float h=hOf(c0,b,ts); vec3 p=ro+rd*ts; float mu=dot(p,sun)/(1.+h);
    vec3 d=dens(h), sR=bR*d.x; float sM=bMs*d.y; vec3 e=sR+bMe*d.y+bO*d.z, tr=exp(-e*dt);
    vec3 st=sunT(h,mu), ms=(sR+sM)*(st*.55+.45*sunT(h,mu+.09))*.0795775*.34;
    vec3 S=(sR*pR+sM*pM)*st+ms;
    L+=T*S*(1.-tr)/max(e,vec3(1e-6)); T*=tr;
  }
  return L*3.14159*3.14159;
}
`
