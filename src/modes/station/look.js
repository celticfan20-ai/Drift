// Free look, as plain numbers: all the way round, down 30 degrees and up to straight overhead. The view stays where a drag leaves it.
export const PITCH = [-30, 89.5]
export const clampPitch = (p) => Math.min(PITCH[1], Math.max(PITCH[0], p))
/** The view after a drag of dx, dy CSS px, at degPerPx degrees for each. Yaw is not wrapped, so it never jumps at north. */
export const turnDrag = (look, dx, dy, degPerPx) => ({ yaw: look.yaw - dx * degPerPx, pitch: clampPitch(look.pitch + dy * degPerPx) })
