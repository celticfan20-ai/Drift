// A tiny hook the scenes call every frame. With no recorder attached it does nothing
// (one null check), so the performance test costs nothing when it is not running.
export const probe = {
  rec: null,
  autoZoom: false, // the Globe tests also zoom in and out slowly
  autoPan: false, // the "looking around" test sets this: a slow simulated drag
  frameBegin(now, gl) { if (this.rec) this.rec.frame(now, gl) },
  frameEnd() { if (this.rec) this.rec.gpuEnd() },
  tier(info) { if (this.rec) this.rec.tier(info) },
  pass(cloudMs, mainMs) { if (this.rec) this.rec.pass(cloudMs, mainMs) },
  idle(on) { if (this.rec) this.rec.setIdle(on) },
  info(info) { if (this.rec) this.rec.setInfo(info) },
}
