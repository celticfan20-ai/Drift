// The Drift belt/zone deck, reused as the "ground" of the lab scene. We pull the exact GLSL for
// Jupiter's real belt/zone layout out of the existing Drift shader (src/modes/drift) and wrap it in
// a small mesh material that outputs *albedo*; takram's aerial-perspective pass does the lighting.
import * as THREE from 'three'
import { commonGlsl } from '../drift/scene/shaderCommon.js'
import { fragmentShader as driftFrag } from '../drift/scene/jupiterShader.js'

function deckChunk() {
  const a = driftFrag.indexOf("// Jupiter's real belt/zone layout")
  const b = driftFrag.indexOf('vec3 shadeHit(')
  if (a < 0 || b < 0) throw new Error('deck shader markers not found in jupiterShader.js')
  return driftFrag.slice(a, b)
}

const vertexShader = /* glsl */ `
in vec3 position;
in vec2 deckXY; // planar deck coordinates in km (arc distance from the camera foot-point)
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
out vec2 vP;
out float vDist;
void main() {
  vP = deckXY;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`

const fragmentShader = /* glsl */ `
${commonGlsl}
in vec2 vP;
in float vDist;
layout(location = 0) out highp vec4 fragColor;
uniform float uPixelAngle; // radians per pixel
uniform vec3 uCamPos; // world, metres
${deckChunk()}
void main() {
  vec3 base; float relief;
  gEmit = vec3(0.0);
  float distKm = vDist / 1000.0;
  float graze = clamp((uCamAlt - 2.0) / max(distKm, 0.001), 0.04, 1.0);
  gGraze = graze;
  gFpx = distKm * uPixelAngle / graze;
  float fp = gFpx;
  layerSample(4, vP + vec2(uTime * 0.42, 0.0), fp, base, relief);
  // albedo with the deck's own lumpy self-shading folded in (the library does the sun/sky light)
  vec3 albedo = base * (0.86 + 0.22 * relief);
  fragColor = vec4(clamp(albedo, 0.0, 1.0), 1.0);
}
`

// Polar grid that follows the planet's curvature: ring i sits at arc distance s_i from the foot-point.
function deckGeometry(R, maxArc = 900e3, rings = 120, seg = 160) {
  const pos = [], xy = [], idx = []
  for (let i = 0; i <= rings; i++) {
    const t = i / rings
    const s = maxArc * (t * t * 0.85 + t * 0.15) // denser near the camera
    const th = s / R
    for (let j = 0; j <= seg; j++) {
      const phi = (j / seg) * Math.PI * 2
      pos.push(R * Math.sin(th) * Math.cos(phi), R * Math.cos(th) - R, R * Math.sin(th) * Math.sin(phi))
      xy.push((s * Math.cos(phi)) / 1000, (s * Math.sin(phi)) / 1000)
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1
    idx.push(a, b, a + 1, a + 1, b, b + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('deckXY', new THREE.Float32BufferAttribute(xy, 2))
  g.setIndex(idx)
  return g
}

export function makeDeck(R, uniforms) {
  const material = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader,
    fragmentShader,
    uniforms,
    side: THREE.DoubleSide,
  })
  const mesh = new THREE.Mesh(deckGeometry(R), material)
  mesh.frustumCulled = false
  return mesh
}
