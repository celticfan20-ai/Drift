// Default observer: Long Island, NY (used when location is unavailable or denied).
export const DEFAULT_LOCATION = { lat: 40.79, lon: -73.13, name: 'Long Island, NY', isDefault: true }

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
      (pos) => { clearTimeout(timer); finish({ lat: pos.coords.latitude, lon: pos.coords.longitude, name: 'your sky', isDefault: false }) },
      () => { clearTimeout(timer); finish(DEFAULT_LOCATION) },
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 600000 },
    )
  })
}
