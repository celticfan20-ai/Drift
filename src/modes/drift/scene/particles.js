import * as THREE from 'three'

// Ice crystals and ammonia snow streaming past the camera. They give a strong sense of wind and
// depth for almost no cost: one draw call of additive point sprites in a box around the camera,
// positioned entirely in the vertex shader (no per-frame JS work per particle).

const COUNT = 700
const BOX = 0.6 // km on a side, centred on the camera

const vertexShader = /* glsl */ `
attribute vec4 aSeed;
uniform float uPhase, uBox, uPx, uAmount, uTime;
varying float vA;
void main() {
  vec3 p = aSeed.xyz;
  p.x = fract(p.x - uPhase / uBox);
  p.y = fract(p.y + uTime * 0.004 * (aSeed.w - 0.5));
  p.z = fract(p.z + uTime * 0.003 * (fract(aSeed.x * 7.3) - 0.5));
  vec3 pos = (p - 0.5) * uBox;
  float d = length(pos);
  vec3 e = min(p, 1.0 - p);
  float edge = smoothstep(0.0, 0.12, min(e.x, min(e.y, e.z)));
  float near = smoothstep(0.02, 0.07, d);
  float on = step(aSeed.w, uAmount);
  vA = edge * near * on * (0.25 + 0.75 * fract(aSeed.x * 13.7));
  float sz = (0.6 + 1.6 * fract(aSeed.y * 9.1)) * clamp(0.12 / max(d, 0.02), 0.5, 3.0);
  gl_PointSize = sz * uPx * 2.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`

const fragmentShader = /* glsl */ `
precision highp float;
uniform vec3 uTint;
varying float vA;
void main() {
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, r);
  gl_FragColor = vec4(uTint, a * a * vA * 0.55);
}
`

export class IceParticles {
  constructor() {
    const seeds = new Float32Array(COUNT * 4)
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random()
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4))
    this.u = {
      uPhase: { value: 0 },
      uBox: { value: BOX },
      uPx: { value: 1 },
      uAmount: { value: 0 },
      uTime: { value: 0 },
      uTint: { value: new THREE.Color(1, 1, 1) },
    }
    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: this.u,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    this.points = new THREE.Points(g, this.material)
    this.points.frustumCulled = false
    this.scene = new THREE.Scene()
    this.scene.add(this.points)
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.001, 5)
    this.phase = 0
  }

  // speed: km/s the air moves past the camera. amount: 0..1.2 density. day: 0..1 sun brightness.
  render(renderer, { yaw, pitch, fov, aspect, time, dt, speed, amount, day, px }) {
    this.phase += dt * speed
    if (amount <= 0.01) return
    const u = this.u
    u.uPhase.value = this.phase
    u.uAmount.value = amount
    u.uTime.value = time
    u.uPx.value = px
    u.uTint.value.setRGB(0.05 + 0.9 * day, 0.06 + 0.82 * day, 0.1 + 0.7 * day)
    const cam = this.cam
    cam.fov = (fov * 180) / Math.PI
    cam.aspect = aspect
    cam.updateProjectionMatrix()
    cam.position.set(0, 0, 0)
    cam.up.set(0, 1, 0)
    cam.lookAt(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw))
    const prev = renderer.autoClear
    renderer.autoClear = false
    renderer.render(this.scene, cam)
    renderer.autoClear = prev
  }

  dispose() {
    this.points.geometry.dispose()
    this.material.dispose()
  }
}
