// Real stars (Hipparcos, brighter than magnitude 4.8) as points of light, hidden by whatever the scene says is in the way.
import * as THREE from 'three'
import { STARS } from '../../../lib/astro/stars.data.js'
const D = Math.PI / 180
const bv = (c) => { const t = Math.max(-0.3, Math.min(1.8, c)); return t < 0.4 ? [0.72 + t * 0.6, 0.82 + t * 0.4, 1] : [1, 0.98 - (t - 0.4) * 0.28, 0.95 - (t - 0.4) * 0.5] }
/** occlude: GLSL body of float seen(vec3 dir) (1 visible, 0 hidden), plus any uniforms it needs. Directions are J2000, turned by uSky into the scene's frame. */
export function makeStars({ uniforms = {}, decl = '', seen = 'return 1.;' } = {}) {
  const n = STARS.length, p = new Float32Array(n * 3), c = new Float32Array(n * 4)
  STARS.forEach(([ra, dec, mag, ci], i) => { const cd = Math.cos(dec * D); p.set([cd * Math.cos(ra * D), cd * Math.sin(ra * D), Math.sin(dec * D)], i * 3); c.set([...bv(ci), 10 ** (-0.4 * mag * 0.78)], i * 4) })
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('tint', new THREE.BufferAttribute(c, 4))
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, // adds light only: the picture's alpha is a distance and must stay as it is
    uniforms: { uSky: { value: new THREE.Matrix3() }, uR: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3() }, uF: { value: new THREE.Vector3() }, uTan: { value: new THREE.Vector2() }, uStar: { value: 1 }, uPx: { value: 1 }, ...uniforms },
    vertexShader: `in vec4 tint; out vec3 vC; uniform mat3 uSky; uniform vec3 uR,uU,uF; uniform vec2 uTan; uniform float uStar,uPx; ${decl}
      float seen(vec3 d){ ${seen} }
      void main(){ vec3 d=uSky*position; float z=dot(d,uF); gl_Position= z>0. ? vec4(dot(d,uR)/uTan.x, dot(d,uU)/uTan.y, 0., z) : vec4(9.,9.,9.,1.);
        float s=seen(d); if(s<=0.) gl_Position=vec4(9.,9.,9.,1.); vC=tint.rgb*tint.a*uStar*s; gl_PointSize=uPx*(1.7+1.5*sqrt(min(tint.a,3.))); }`,
    fragmentShader: 'precision highp float; in vec3 vC; out vec4 o; void main(){ vec2 q=gl_PointCoord*2.-1.; float k=exp(-dot(q,q)*3.2); o=vec4(vC*k,0.); }' })
  const pts = new THREE.Points(g, m); pts.frustumCulled = false
  const scene = new THREE.Scene(); scene.add(pts)
  return { scene, mat: m, dispose() { g.dispose(); m.dispose() } }
}
