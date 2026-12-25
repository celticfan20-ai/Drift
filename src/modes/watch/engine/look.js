// The Watch camera's head: a scene gives it a frame to sit in, it drifts by itself until you drag.
// Dragging adds an offset that stays where you leave it; recenter() eases it back and the drifting starts again.
import { TiltView } from '../../../lib/tilt.js'
import { Flick } from '../../../lib/motionFeel.js'
const D = Math.PI / 180
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

export class Look {
  constructor({ pitch = 0, fov = 60, minPitch = -89, maxPitch = 60, sway = {} } = {}) {
    Object.assign(this, { basePitch: pitch, baseFov: fov, minPitch, maxPitch })
    this.sway = { yaw: 6, pitch: 1.6, yawT: 97, pitchT: 61, ...sway }
    this.dyaw = 0; this.dpitch = 0; this.vy = 0; this.vp = 0; this.zoom = 1
    this.held = false; this.t = 0; this.auto = 0; this.back = 0; this.swayYaw = 0; this.swayPitch = 0; this.tilt = new TiltView(); this.tilted = null; this.roll = 0; this.flick = new Flick()
  }
  get moved() { return this.held }
  get fov() { return this.baseFov / this.zoom }
  grab() { this.held = true; this.back = 0; this.vy = this.vp = 0; this.flick.start() }
  drag(dx, dy, h, t = performance.now()) { const k = this.fov / h; this.dyaw -= dx * k; this.dpitch += dy * k; this.flick.add(-dx * k, dy * k, t); this.vy = this.vp = 0; this._limit() }
  /** The finger has left: glide on at its speed (deg a second). */
  release(t = performance.now()) { const [x, y] = this.flick.end(t); this.vy = clamp(x, -160, 160); this.vp = clamp(y, -110, 110) }
  zoomBy(f) { this.held = true; this.zoom = clamp(this.zoom * f, 0.7, this.maxZoom || 4) }
  recenter() { this._keep(); this.tilt.rebase(); this.tilted = null; this.back = 1; this.held = false; this.dyaw = ((this.dyaw + 180) % 360 + 360) % 360 - 180 }
  /** Straight to a new view, with nothing left of the old one. */
  reset({ pitch = 0, fov = this.baseFov } = {}) { this.tilt.rebase(); this.tilted = null; this.basePitch = pitch; this.baseFov = fov; this.held = false; this.zoom = 1; this.back = this.dyaw = this.dpitch = this.vy = this.vp = this.auto = 0 }
  /** What tilting has added becomes part of where the view was left. */
  _keep() { if (this.tilted) { this.dyaw += this.tilted.yaw; this.dpitch += this.tilted.pitch } }
  _limit() { this.dpitch = clamp(this.dpitch, this.minPitch - this.basePitch - this.swayPitch, this.maxPitch - this.basePitch - this.swayPitch) }
  /** dt in seconds, never negative. `target` is the heading (deg) the scene would like to face. */
  update(dt, target = 0, fingerDown = false) {
    dt = clamp(dt, 0, 0.1)
    const t = this.tilt.read(); if (!t && this.tilted) { this._keep(); this._limit() } this.tilted = t; if (t && !this.back) this.held = true // tilting: the view follows the phone and stops drifting by itself
    if (!this.held) {
      this.t += dt
      this.auto += (target - this.auto) * (1 - Math.exp(-dt / 14))
      this.swayYaw = this.sway.yaw * Math.sin(this.t * 2 * Math.PI / this.sway.yawT)
      this.swayPitch = this.sway.pitch * Math.sin(this.t * 2 * Math.PI / this.sway.pitchT)
    } else if (!fingerDown) {
      this.dyaw += this.vy * dt; this.dpitch += this.vp * dt
      const f = Math.exp(-dt * 4.5); this.vy *= f; this.vp *= f
      this._limit()
    }
    if (this.back) {
      const f = Math.exp(-dt * 2.4); this.dyaw *= f; this.dpitch *= f; this.zoom += (1 - this.zoom) * (1 - f)
      if (Math.abs(this.dyaw) + Math.abs(this.dpitch) + Math.abs(this.zoom - 1) < 0.02) { this.dyaw = this.dpitch = 0; this.zoom = 1; this.back = 0 }
    }
    this.yaw = (this.auto + this.swayYaw + this.dyaw + (t ? t.yaw : 0)) * D
    this.pitch = clamp(this.basePitch + this.swayPitch + this.dpitch + (t ? t.pitch : 0), this.minPitch, this.maxPitch) * D; this.roll = t ? t.roll * D : 0
  }
  /** Camera axes in the scene's world, from the frame the scene sits in (unit vectors, fwd level, up). Yaw turns right. */
  axes(fwd, up) {
    const r = cross(fwd, up), cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch)
    const h = add(mul(fwd, cy), mul(r, sy))
    const f = add(mul(h, cp), mul(up, sp)), right = norm(cross(h, up))
    const upright = cross(right, f); if (!this.roll) return { f, r: right, u: upright }
    const c = Math.cos(this.roll), s = Math.sin(this.roll); return { f, r: add(mul(right, c), mul(upright, -s)), u: add(mul(upright, c), mul(right, s)) }
  }
}
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
export const len = (a) => Math.hypot(a[0], a[1], a[2])
export const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
/** Compass-like heading of a direction seen in a frame: 0 along fwd, positive to the right (deg). */
export function headingOf(dir, fwd, up) { return Math.atan2(dot(dir, cross(fwd, up)), dot(dir, fwd)) / D }
