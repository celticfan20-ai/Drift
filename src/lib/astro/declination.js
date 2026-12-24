// How far a compass points from true north. The first eight orders of the World Magnetic Model 2025 (NOAA/NCEI and BGS, public domain),
// good to a fraction of a degree away from the poles, which is far better than a phone's compass.
const EPOCH = 2025, N = 8, D = Math.PI / 180
const G = [0, -29351.8, -1410.8, -2556.6, 2951.1, 1649.3, 1361, -2404.1, 1243.8, 453.6, 895, 799.5, 55.7, -281.1, 12.1, -233.2, 368.9, 187.2, -138.7, -142, 20.9, 64.4, 63.8, 76.9, -115.7, -40.9, 14.9, -60.7, 79.5, -77, -8.8, 59.3, 15.8, 2.5, -11.1, 14.2, 23.2, 10.8, -17.5, 2, -21.7, 16.9, 15, -16.8, 0.9]
const H = [0, 0, 4545.4, 0, -3133.6, -815.1, 0, -56.6, 237.5, -549.5, 0, 278.6, -133.9, 212, -375.6, 0, 45.4, 220.2, -122.9, 43, 106.1, 0, -18.4, 16.8, 48.8, -59.8, 10.9, 72.7, 0, -48.9, -14.4, -1, 23.4, -7.4, -25.1, -2.3, 0, 7.1, -12.6, 11.4, -9.7, 12.7, 0.7, -5.2, 3.9]
const DG = [0, 12, 9.7, -11.6, -5.2, -8, -1.3, -4.2, 0.4, -15.6, -1.6, -2.4, -6, 5.6, -7, 0.6, 1.4, 0, 0.6, 2.2, 0.9, -0.2, -0.4, 0.9, 1.2, -0.9, 0.3, 0.9, 0, -0.1, -0.1, 0.5, -0.1, -0.8, -0.8, 0.8, -0.1, 0.2, 0, 0.5, -0.1, 0.3, 0.2, 0, 0.2]
const DH = [0, 0, -21.5, 0, -27.7, -12.1, 0, 4, -0.3, -4.1, 0, -1.1, 4.1, 1.6, -4.4, 0, -0.5, 2.2, 0.4, 1.7, 1.9, 0, 0.3, -1.6, -0.4, 0.9, 0.7, 0.9, 0, 0.6, 0.5, -0.8, 0, -1, 0.6, -0.2, 0, -0.2, 0.5, -0.4, 0.4, -0.5, -0.6, 0.3, 0.2]

/** Degrees east of true north that a compass needle points, at a place and date. */
export function declination(lat, lon, date) {
  const years = Math.min(6, Math.max(-6, date.getTime() / 3.15576e10 + 1970 - EPOCH)), th = (90 - Math.min(89.5, Math.max(-89.5, lat))) * D, ph = lon * D, c = Math.cos(th), s = Math.sin(th)
  const P = [1], dP = [0], at = (n, m) => (n * (n + 1)) / 2 + m; let X = 0, Y = 0 // Schmidt-normalised Legendre functions and their slopes, built up order by order
  for (let n = 1; n <= N; n++) for (let m = 0; m <= n; m++) {
    const i = at(n, m)
    if (m === n) { const k = n === 1 ? 1 : Math.sqrt(1 - 1 / (2 * n)), j = at(n - 1, n - 1); P[i] = k * s * P[j]; dP[i] = k * (s * dP[j] + c * P[j]) } else {
      const a = (2 * n - 1) / Math.sqrt(n * n - m * m), b = Math.sqrt(((n - 1) ** 2 - m * m) / (n * n - m * m)), j = at(n - 1, m), l = at(n - 2, m), old = m <= n - 2
      P[i] = a * c * P[j] - (old ? b * P[l] : 0); dP[i] = a * (c * dP[j] - s * P[j]) - (old ? b * dP[l] : 0)
    }
    const g = G[i] + years * DG[i], h = H[i] + years * DH[i], cm = Math.cos(m * ph), sm = Math.sin(m * ph)
    X += (g * cm + h * sm) * dP[i]; Y += (m * (g * sm - h * cm) * P[i]) / s
  }
  return Math.atan2(Y, X) / D
}
