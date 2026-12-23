#!/usr/bin/env python3
"""The dust light of /watch/pleiades: public/watch/pleiades/nebula.webp. ARTISTIC: no photograph is used.

A square 3.2 degrees wide on the sky as seen from Earth, tangent plane at RA 56.75, Dec +24.12 (J2000). Column 0 = west, row 0 = south.
What is real: which stars light the dust and how strongly (catalogue brightness), and the broad facts from the literature: brightest and
most ragged around Merope, then Maia, Electra and Alcyone, fine parallel streaks, blue because dust scatters blue best.
What is invented: every wisp. Needs numpy and opencv."""
import json, math, re, numpy as np, cv2
N, HALF = 2048, math.tan(math.radians(1.6))
src = open('src/lib/astro/pleiades.data.js').read(); S = json.loads(re.search(r'NAMED = (\{.*\})', src).group(1))
rng = np.random.default_rng(45)
def plane(ra, dec, ra0=56.75, dec0=24.12):
    a, d, d0 = map(math.radians, (ra - ra0, dec, dec0)); c = math.sin(d0) * math.sin(d) + math.cos(d0) * math.cos(d) * math.cos(a)
    return math.cos(d) * math.sin(a) / c / HALF, (math.cos(d0) * math.sin(d) - math.sin(d0) * math.cos(d) * math.cos(a)) / c / HALF
def fbm(cells, octaves, gain=0.55, ridged=False):
    out, w, tot = np.zeros((N, N), np.float32), 1.0, 0.0
    for i in range(octaves):
        c = int(cells * 2 ** i)
        if c > N: break
        g = cv2.resize(rng.random((c + 3, c + 3), np.float32), (N, N), interpolation=cv2.INTER_CUBIC)
        out += w * ((1 - np.abs(2 * g - 1)) if ridged else g); tot += w; w *= gain
    out /= tot; lo, hi = np.percentile(out, [1, 99]); return np.clip((out - lo) / (hi - lo), 0, 1)
y, x = np.mgrid[0:N, 0:N].astype(np.float32); X, Y = (x + .5) / N * 2 - 1, (y + .5) / N * 2 - 1
# streaks: noise smeared along a gently curving direction
ang = np.radians(62 + 46 * (fbm(2, 3) - .5) + 16 * (fbm(7, 2) - .5)); dx, dy = np.cos(ang).astype(np.float32), np.sin(ang).astype(np.float32)
def smear(src, length, step):
    acc, wt = src.copy(), 1.0
    for s in (1, -1):
        px, py = x.copy(), y.copy()
        for k in range(1, length):
            vx = cv2.remap(dx, px, py, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT); vy = cv2.remap(dy, px, py, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
            px += s * step * vx; py += s * step * vy; w = .5 + .5 * math.cos(math.pi * k / length)
            acc += w * cv2.remap(src, px, py, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT); wt += w
    return acc / wt
def norm(a, lo=1, hi=99): l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / (h - l), 0, 1)
fine = norm(smear(fbm(150, 3, .8), 34, 2.4)); mid = norm(smear(fbm(46, 4, .7), 40, 4)); broad = norm(smear(fbm(11, 5, .62), 26, 7))
cloud = fbm(3, 7, .56); torn = fbm(6, 6, .6, True)
dust = np.clip(.16 + 1.25 * (cloud * .55 + broad * .6 - .28), .03, 2) * (.42 + .85 * mid) * (.62 + .70 * fine) * (.60 + .65 * torn)
R = np.zeros((N, N), np.float32); HUG = {'Merope': 1.9, 'Maia': 1.45, 'Electra': 1.1, 'Alcyone': .9, 'Taygeta': .75, 'Celaeno': .8, 'Asterope': .7, 'Atlas': .5, 'Pleione': .5}
for k, s in S.items(): # only the broad light: the glow close to each star is worked out in the scene, in three dimensions
    u, v = plane(s['ra'], s['dec']); r = np.hypot(X - u, Y - v); L = 10 ** (-.25 * (s['mag'] - 4))
    fan = 1 + (.55 * np.cos(np.arctan2(Y - v, X - u) + math.radians(100)) if k == 'Merope' else 0)
    R += HUG[k] * L * fan * np.exp(-(r / .42) ** 1.5)
R *= dust
edge = np.clip((1 - np.hypot(X, Y)) / .45, 0, 1); edge = edge * edge * (3 - 2 * edge)
veil = .35 * np.clip(cloud * 1.3 - .25, 0, 1) * (.6 + .6 * broad) * (.7 + .5 * mid)
I = (R + veil) * edge; I /= np.percentile(I, 99.7); I = I ** 1.45
t = np.clip(I, 0, 1)[..., None] ** .5; warm = (.35 * torn * (1 - np.clip(I * 2.2, 0, 1)))[..., None]
col = np.array([.13, .30, .92]) * (1 - t) + np.array([.42, .68, 1.0]) * t + warm * np.array([.16, .02, -.10])
rgb = np.clip(I[..., None] * col, 0, 1.3) / 1.3
srgb = np.where(rgb < .0031308, rgb * 12.92, 1.055 * np.maximum(rgb, 1e-6) ** (1 / 2.4) - .055)
im = np.clip(srgb * 255 + rng.random(srgb.shape) - .5, 0, 255).astype(np.uint8)
cv2.imwrite('public/watch/pleiades/nebula.webp', im[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 88])
import os; print(os.path.getsize('public/watch/pleiades/nebula.webp') // 1024, 'KB')
