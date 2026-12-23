// Default observer: Long Island, NY (used when location is unavailable or denied).
export const DEFAULT_LOCATION = { lat: 40.79, lon: -73.13, name: 'Long Island, NY', isDefault: true }

const KEY = 'drift.here'
/** The last place this phone gave us, to about 10 km, or the default. Kept on this device only; never asks. */
export function lastLocation() {
  try { const v = JSON.parse(localStorage.getItem(KEY)); if (Number.isFinite(v?.lat) && Number.isFinite(v?.lon)) return { lat: v.lat, lon: v.lon, name: 'your sky', isDefault: false } } catch { /* nothing kept */ }
  return DEFAULT_LOCATION
}
const keep = (lat, lon) => { try { localStorage.setItem(KEY, JSON.stringify({ lat: Math.round(lat * 10) / 10, lon: Math.round(lon * 10) / 10 })) } catch { /* private mode */ } }

/**
 * Ask the browser for the user's position. Never rejects: on denial, timeout or no support
 * it resolves to DEFAULT_LOCATION. Coordinates are only used on-device for the sky calculation.
 */
export function getObserverLocation({ timeoutMs = 8000 } = {}) {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve(DEFAULT_LOCATION)
    let done = false
    const finish = (v) => { if (!done) { done = true; resolve(v) } }
    const timer = setTimeout(() => finish(DEFAULT_LOCATION), timeoutMs + 500)
    navigator.geolocation.getCurrentPosition(
      (pos) => { clearTimeout(timer); keep(pos.coords.latitude, pos.coords.longitude); finish({ lat: pos.coords.latitude, lon: pos.coords.longitude, name: 'your sky', isDefault: false }) },
      () => { clearTimeout(timer); finish(DEFAULT_LOCATION) },
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 600000 },
    )
  })
}
