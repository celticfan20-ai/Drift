// A hand-written single-scattering sky for Mars dust (no atmosphere library).
//
// Physics kept: a spherical planet, an exponential dust layer, the Sun's light attenuated along its
// slanted path (with the planet's shadow), and light scattered once toward the eye along the view ray.
// What makes Mars look like Mars is the dust particles (~1 micron): they scatter *forward* strongly,
// more so for blue light than for red (a larger asymmetry g), and they absorb blue (single-scatter
// albedo is low in blue, high in red). So away from the Sun the sky is the butterscotch of red light
// scattered at wide angles, and close to the Sun the narrow blue forward lobe wins: a blue glow, most
// obvious at sunrise/sunset when the rest of the sky has dimmed. Rayleigh scattering is negligible.
//
// Approximations (not hidden): multiple scattering is a fixed isotropic fraction of the phase function
// plus a delta-Eddington-style reduction of the Sun-path extinction; dust is one exponential layer
// with a fixed optical depth; the ground does not bounce light back into the sky.
//
// The sky only depends on (view elevation, angle between the view azimuth and the Sun's azimuth) for a
// given Sun altitude, so it is baked into a small 2-D table that is rebuilt when the Sun moves.

const R = 3389.5 // km, mean radius of Mars
export const DUST = {
  H: 13, // km, dust scale height
  TOP: 70, // km, top of the layer
  tau0: 0.55, // vertical optical depth (a fairly clear Mars day, tau about 0.5)
  ext: [1.0, 1.0, 1.02], // extinction is nearly grey; the colour comes from albedo and phase
  // omega, g and white were solved (not guessed) so that colour as a function of angle from the Sun is:
  // blue-dominant out to ~10 degrees at sunset (a tight halo, retuned after the first version was far too big), then red, with green always between them (no lime ring), and
  // G/R = 0.50, B/R = 0.20 at wide angles (the butterscotch ratio of Mars's daytime sky).
  omega: [0.953, 0.62, 0.16], // single-scatter albedo: dust absorbs blue and green more than red
  g: [0.3, 0.68, 0.84], // forward asymmetry: blue is by far the most forward-peaked
  white: 0.034, // small colour-neutral forward lobe (g 0.72)
  diffTint: 0.25, // how much of the slant-path colour shift the diffuse light keeps
  effShare: 0.95, // how far the slant-path extinction colours are pulled toward grey
  haloDeg: 6, // angular radius where the pale blue halo has faded to half
  iso: 0.12, // isotropic share of the phase function (stands in for multiple scattering)
}
const E_SUN = [1.0, 0.97, 0.9]
export const NIGHT_FLOOR = 6e-8 // dark-sky radiance (dust-scattered starlight / zodiacal light), same units
export const NIGHT_DISPLAY = 0.0026 // what that floor looks like on screen (a dark navy, ~16/255 after gamma)
const LUT_W = 96, LUT_H = 64

const PI = Math.PI
const hg = (g, c) => { const d = 1 + g * g - 2 * g * c; return (1 - g * g) / (4 * PI * d * Math.sqrt(d)) }
const lum = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]

// ---- Sun transmittance table: T(height, sun elevation at that point) per colour band ----
const NH = 20, NM = 48, MU0 = -0.35
function buildSunTable(P) {
  const tab = new Float32Array(NH * NM * 3)
  const rt = R + P.TOP
  const beta0 = P.tau0 / P.H
  for (let ih = 0; ih < NH; ih++) {
    const h = P.TOP * (ih / (NH - 1)) ** 2
    const r = R + h
    for (let im = 0; im < NM; im++) {
      const u = im / (NM - 1)
      const mu = MU0 + (1 - MU0) * u * u
      let blocked = false
      if (mu < 0) {
        const d = r * r * (mu * mu - 1) + R * R
        if (d > 0 && -r * mu - Math.sqrt(d) > 0) blocked = true // the ray hits the planet: shadow
      }
      const o = (ih * NM + im) * 3
      if (blocked) { tab[o] = tab[o + 1] = tab[o + 2] = 0; continue }
      const L = -r * mu + Math.sqrt(Math.max(0, r * r * mu * mu - r * r + rt * rt))
      let sum = 0
      const N = 14
      let e0 = 0
      for (let k = 0; k < N; k++) {
        const e1 = L * ((k + 1) / N) ** 2
        const s = (e0 + e1) / 2
        const rr = Math.sqrt(r * r + 2 * r * mu * s + s * s)
        sum += Math.exp(-(rr - R) / P.H) * (e1 - e0)
        e0 = e1
      }
      for (let c = 0; c < 3; c++) {
        // delta-Eddington: the forward peak is not "lost". Pulled toward the mean (effShare), because the
        // slant path's strong colour split is really softened by multiple scattering we do not trace.
        const eff = 1 - P.omega[c] * P.g[c] * P.g[c]
        const effM = 1 - (P.omega[0] * P.g[0] ** 2 + P.omega[1] * P.g[1] ** 2 + P.omega[2] * P.g[2] ** 2) / 3
        tab[o + c] = Math.exp(-beta0 * P.ext[c] * sum * (eff + (effM - eff) * P.effShare))
      }
    }
  }
  return tab
}
function sunT(tab, h, mu, out) {
  const fh = Math.sqrt(Math.min(1, Math.max(0, h / DUST.TOP))) * (NH - 1)
  const fm = Math.sqrt(Math.min(1, Math.max(0, (mu - MU0) / (1 - MU0)))) * (NM - 1)
  const h0 = Math.min(NH - 2, Math.floor(fh)), m0 = Math.min(NM - 2, Math.floor(fm))
  const th = fh - h0, tm = fm - m0
  for (let c = 0; c < 3; c++) {
    const a = tab[(h0 * NM + m0) * 3 + c], b = tab[(h0 * NM + m0 + 1) * 3 + c]
    const d = tab[((h0 + 1) * NM + m0) * 3 + c], e = tab[((h0 + 1) * NM + m0 + 1) * 3 + c]
    out[c] = (a * (1 - tm) + b * tm) * (1 - th) + (d * (1 - tm) + e * tm) * th
  }
  return out
}

/** Texel (j, i) -> view elevation (deg) and azimuth offset from the Sun (rad). Both axes are dense near 0. */
export const lutElev = (i) => 90 * (i / (LUT_H - 1)) ** 2
export const lutPhi = (j) => PI * (j / (LUT_W - 1)) ** 2

/**
 * Build the sky for a Sun altitude (deg). Returns:
 *   lut      Float32Array(W*H*4): display-space radiance (already times exposure), RGBA, row = elevation
 *   expo     exposure applied (adapts to the sky's brightness, partially, like an eye)
 *   sunColor tint of the Sun's disc (0..1), groundDirect / groundAmbient (display units)
 *   limMag   faintest star magnitude you could see against this sky
 *   lumMean  mean sky luminance (raw units)
 */
export function buildSky(sunAltDeg, opts = {}) {
  const P = { ...DUST, ...opts }
  const tab = buildSunTable(P)
  const sa = sunAltDeg * (PI / 180)
  const s = [Math.cos(sa), Math.sin(sa), 0]
  const beta0 = P.tau0 / P.H
  const rt = R + P.TOP
  const raw = new Float32Array(LUT_W * LUT_H * 3)
  const tmp = [0, 0, 0]
  const N = 24
  for (let i = 0; i < LUT_H; i++) {
    const el = lutElev(i) * (PI / 180)
    for (let j = 0; j < LUT_W; j++) {
      const phi = lutPhi(j)
      const v = [Math.cos(el) * Math.cos(phi), Math.sin(el), Math.cos(el) * Math.sin(phi)]
      const cosT = v[0] * s[0] + v[1] * s[1]
      const p0 = [0, R + 0.002, 0]
      const b = p0[1] * v[1]
      const tmax = -b + Math.sqrt(Math.max(0, b * b - (p0[1] * p0[1] - rt * rt)))
      const L = [0, 0, 0], tauV = [0, 0, 0]
      let e0 = 0
      const ph = [0, 0, 0]
      for (let c = 0; c < 3; c++) ph[c] = (1 - P.iso - P.white) * hg(P.g[c], cosT) + P.white * hg(0.72, cosT)
      const phIso = P.iso / (4 * PI)
      for (let k = 0; k < N; k++) {
        const e1 = tmax * ((k + 1) / N) ** 2
        const t = (e0 + e1) / 2, dt = e1 - e0
        e0 = e1
        const px = v[0] * t, py = p0[1] + v[1] * t, pz = v[2] * t
        const r = Math.hypot(px, py, pz)
        const rho = Math.exp(-(r - R) / P.H)
        const mu = (px * s[0] + py * s[1]) / r
        sunT(tab, r - R, mu, tmp)
        const seg = rho * dt * beta0
        // the diffuse (multiply-scattered) share is lit by sky light, not by the Sun's slant-path beam, so it
        // keeps only a fraction of that beam's colour shift; otherwise the whole low sky turns blue at sunset
        const tg = Math.cbrt(Math.max(tmp[0] * tmp[1] * tmp[2], 1e-30))
        for (let c = 0; c < 3; c++) {
          const segE = seg * P.ext[c]
          const Tv = Math.exp(-(tauV[c] + 0.5 * segE))
          const td = Math.pow(tg, 1 - P.diffTint) * Math.pow(tmp[c], P.diffTint)
          L[c] += E_SUN[c] * Tv * P.omega[c] * segE * (tmp[c] * ph[c] + td * phIso)
          tauV[c] += segE
        }
      }
      const o = (i * LUT_W + j) * 3
      raw[o] = L[0]; raw[o + 1] = L[1]; raw[o + 2] = L[2]
    }
  }

  // Colour direction is art-directed on top of the scattering model's brightness: Curiosity/Perseverance
  // sunset images show a SMALL pale cyan-blue halo (a few degrees to ~7 deg radius) in an otherwise tan,
  // grey-brown sky. Brightness comes from the model (so it dims and glows physically); the hue is blended
  // from tan to pale blue by angular distance from the Sun. (Fitting the dust parameters alone either made
  // the glow huge and violet or the sky lime green.)
  const TAN = [1.0, 0.53, 0.225] /* the daytime sky of PIA24264, sRGB 165 121 79 */, HALO = [0.42, 0.68, 1.0]
  // the light's path through dust is longest at a low Sun, so the blue halo is widest then
  const low = Math.min(1, Math.max(0, (16 - sunAltDeg) / 14)), halo = P.haloDeg * (1 + 1.1 * low)
  const nrm = (c) => { const l = lum(c); return [c[0] / l, c[1] / l, c[2] / l] }
  const tanN = nrm(TAN), haloN = nrm(HALO)
  for (let i = 0; i < LUT_H; i++) {
    const el = lutElev(i) * (PI / 180)
    for (let j = 0; j < LUT_W; j++) {
      const o = (i * LUT_W + j) * 3
      const cosT = Math.cos(el) * Math.cos(lutPhi(j)) * s[0] + Math.sin(el) * s[1]
      const th = Math.acos(Math.min(1, Math.max(-1, cosT))) * (180 / PI)
      const h = Math.exp(-((th / (halo * 1.25)) ** 1.25)) * (0.26 + 0.54 * low) /* by day the glow is nearly white: only a low Sun shines through enough dust to turn it blue */ + 0.12 * low * Math.exp(-((th / 34) ** 2))
      // the model's red forward lobe is broad; real Mars skies fall off faster, so tighten the brightness a little
      const l = lum([raw[o], raw[o + 1], raw[o + 2]]) * (0.5 + 0.5 * Math.exp(-((th / 16) ** 1.3)))
      for (let c = 0; c < 3; c++) raw[o + c] = l * (tanN[c] * (1 - h) + haloN[c] * h)
    }
  }
  // With the Sun down, single scattering leaves a black band along the horizon: in real dust, light scattered many times
  // fills it. Stand-in: below its brightest point, each column of sky keeps most of that light (no edge: the slope is 0 there).
  const fill = 0.85 * Math.min(1, Math.max(0, (5 - sunAltDeg) / 6))
  if (fill > 0) for (let j = 0; j < LUT_W; j++) {
    const at = (i) => (i * LUT_W + j) * 3, L = (i) => lum([raw[at(i)], raw[at(i) + 1], raw[at(i) + 2]])
    let top = 0
    for (let i = 1; i < LUT_H && lutElev(i) < 30; i++) if (L(i) > L(top)) top = i
    for (let i = 0; i < top; i++) for (let c = 0; c < 3; c++) raw[at(i) + c] += (raw[at(top) + c] - raw[at(i) + c]) * fill
  }
  // ---- statistics: mean luminance away from the Sun (what the eye adapts to), cos-weighted irradiance ----
  let sumL = 0, wL = 0, eAmb = [0, 0, 0]
  for (let i = 0; i < LUT_H; i++) {
    const el = lutElev(i) * (PI / 180)
    const dEl = i < LUT_H - 1 ? (lutElev(i + 1) - lutElev(i)) * (PI / 180) : (lutElev(i) - lutElev(i - 1)) * (PI / 180)
    for (let j = 0; j < LUT_W; j++) {
      const phi = lutPhi(j)
      const dPhi = j < LUT_W - 1 ? lutPhi(j + 1) - lutPhi(j) : lutPhi(j) - lutPhi(j - 1)
      const o = (i * LUT_W + j) * 3
      const cosT = Math.cos(el) * Math.cos(phi) * s[0] + Math.sin(el) * s[1]
      const dOmega = Math.cos(el) * dEl * dPhi * 2 // x2: the mirrored half of the azimuths
      for (let c = 0; c < 3; c++) eAmb[c] += raw[o + c] * Math.sin(el) * dOmega
      if (Math.acos(Math.min(1, Math.max(-1, cosT))) > 0.35) { const l = lum([raw[o], raw[o + 1], raw[o + 2]]) + NIGHT_FLOOR; sumL += l * dOmega; wL += dOmega }
    }
  }
  const lumMean = Math.max(sumL / wL, NIGHT_FLOOR)

  // Partial adaptation, like an eye: expo ~ L^-0.55, so dusk plays out as a real dimming rather than being adapted away.
  // (K picks the day look; the exponent keeps the night floor a dark navy rather than grey.)
  const dusk = Math.min(1, Math.max(0, (18 - sunAltDeg) / 16)) * Math.min(1, Math.max(0, (sunAltDeg + 14) / 10)) // a low Sun is not adapted away: the evening looks like evening
  const expo = 3.1 * (1 - 0.74 * dusk) * Math.pow(lumMean, -0.55)
  const lut = new Float32Array(LUT_W * LUT_H * 4)
  for (let k = 0, n = LUT_W * LUT_H; k < n; k++) {
    lut[k * 4] = raw[k * 3] * expo + NIGHT_DISPLAY * 0.9; lut[k * 4 + 1] = raw[k * 3 + 1] * expo + NIGHT_DISPLAY; lut[k * 4 + 2] = raw[k * 3 + 2] * expo + NIGHT_DISPLAY * 1.25; lut[k * 4 + 3] = 1
  }

  // Sun at the observer: transmitted colour and the ground's direct light
  const T0 = sunT(tab, 0.002, Math.sin(sa), [0, 0, 0])
  const sinA = Math.max(0, Math.sin(sa))
  const groundDirect = [0, 1, 2].map((c) => E_SUN[c] * T0[c] * sinA * expo)
  const groundAmbient = eAmb.map((e) => e * expo) // irradiance/pi * pi: ground radiance = albedo/pi * (direct + ambient)
  const mx = Math.max(T0[0], T0[1], T0[2], 1e-9)
  const sunColor = T0.map((t) => 0.55 + 0.45 * (t / mx)) // mostly white, a little of the path's tint
  const limMag = Math.max(-4.2, Math.min(6.4, 6.4 - 1.875 * Math.log10(lumMean / NIGHT_FLOOR) * 0.92))
  return { alt: sunAltDeg, lut, w: LUT_W, h: LUT_H, expo, sunColor, groundDirect, groundAmbient, limMag, lumMean, sunTransmit: T0 }
}

/** Nearest-texel lookup of the sky (display linear RGB) for tests and previews. */
export function skyAt(sky, elDeg, phiRad) {
  const i = Math.round(Math.sqrt(Math.max(0, Math.min(90, elDeg)) / 90) * (LUT_H - 1))
  const j = Math.round(Math.sqrt(Math.max(0, Math.min(PI, phiRad)) / PI) * (LUT_W - 1))
  const o = (i * LUT_W + j) * 4
  return [sky.lut[o], sky.lut[o + 1], sky.lut[o + 2]]
}

/** Same tone curve and gamma as the shader (so previews match): luminance Reinhard, glare toward white, then
 *  scale down by the largest channel if still above 1, which keeps the hue (the blue glow stays blue). */
export function toDisplay(c) {
  const L = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]
  let t = c.map((v) => v / (1 + 0.75 * L))
  // glare: very bright light washes toward white (the glow's core is pale, not pure blue)
  const M = Math.max(c[0], c[1], c[2]), sm = Math.min(1, Math.max(0, (M - 1.2) / 9))
  const k = 0.6 * sm * sm * (3 - 2 * sm), mx = Math.max(t[0], t[1], t[2])
  t = t.map((v) => v + (mx - v) * k)
  const Lt = 0.3 * t[0] + 0.59 * t[1] + 0.11 * t[2]
  t = t.map((v) => Lt + (v - Lt) * 0.95)
  const m = Math.max(t[0], t[1], t[2])
  if (m > 1) t = t.map((v) => v / m)
  return t.map((v) => Math.pow(v, 1 / 2.2))
}
