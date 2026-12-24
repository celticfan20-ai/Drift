#!/usr/bin/env python3
"""The dust of /watch/pleiades, from a real photograph: public/watch/pleiades/nebula.webp and faint.bin.

  python3 scripts/build-pleiades-nebula.py STScI-01EVVEYWX1TA3MGBK5F6EFQVGQ.jpg

Photo: NASA, ESA and AURA/Caltech (Palomar Schmidt telescope), 4877 x 3513, from NASA's page "TESS Triples Size of Pleiades Star Cluster"
(science.nasa.gov/svs/tess-triples-size-of-pleiades-star-cluster).
1. Lined up with the star catalogue: a straight-line fit through the member stars found in the photo (median miss about 1 arcsecond).
2. Turned into a flat map: tangent plane at RA 56.75, Dec +24.12 (J2000), in degrees, X east, Y north. Column 0 = west, row 0 = south. BOX below.
3. The stars are taken out: the round reflections and glow around the brightest (the part that is the same all the way round), their spikes,
   then every small star; the holes are filled from what surrounds them. Grain is softened a little. What is left is the light of the dust.
4. The faint stars that were taken out and are not in the catalogue go to faint.bin: Float32 rows X, Y (degrees), brightness (magnitude, rough), colour B-V (rough).
Needs numpy and opencv."""
import json, math, re, sys, numpy as np, cv2
W, BOX = 3072, (-.721, -.452, .646, .518) # west, south, east, north (degrees on the tangent plane)
src = open('src/lib/astro/pleiades.data.js').read(); S = json.loads(re.search(r'NAMED = (\{.*\})', src).group(1)); members = int(re.search(r'MEMBERS = (\d+)', src).group(1))
im = cv2.imread(sys.argv[1]); g = im.astype(np.float32).mean(2); debug = sys.argv[2] if len(sys.argv) > 2 else None
def plane(ra, dec, ra0=56.75, dec0=24.12):
    a, d, d0 = map(math.radians, (ra - ra0, dec, dec0)); c = math.sin(d0) * math.sin(d) + math.cos(d0) * math.cos(d) * math.cos(a)
    return math.degrees(math.cos(d) * math.sin(a) / c), math.degrees((math.cos(d0) * math.sin(d) - math.sin(d0) * math.cos(d) * math.cos(a)) / c)
def centre(x, y, r=18):
    for _ in range(6):
        x0, y0 = int(x) - r, int(y) - r; w = g[y0:y0 + 2 * r + 1, x0:x0 + 2 * r + 1]; w = np.clip(w - np.percentile(w, 80), 0, None) ** 2; Y, X = np.mgrid[0:w.shape[0], 0:w.shape[1]]; x, y = x0 + (w * X).sum() / w.sum(), y0 + (w * Y).sum() / w.sum()
    return x, y
# ---- 1. where each part of the photo is on the sky
f = np.fromfile('public/watch/pleiades/stars.bin', '<f4').reshape(-1, 5)[:members]; d = np.linalg.norm(f[:, :3], axis=1)
cat = np.array([plane(math.degrees(math.atan2(y, x)) % 360, math.degrees(math.asin(z / r))) for (x, y, z), r in zip(f[:, :3], d)]); mag = f[:, 3] + 5 * np.log10(d / 10)
seed = {'Alcyone': (1927, 1920), 'Atlas': (560, 2090), 'Electra': (4050, 1910), 'Maia': (3284, 997), 'Merope': (2864, 2490), 'Taygeta': (3787, 643)} # where they are in the photo, by eye
M = np.linalg.lstsq(np.array([[*plane(S[n]['ra'], S[n]['dec']), 1] for n in seed]), np.array([centre(*v, 26) for v in seed.values()]), rcond=None)[0]
for _ in range(5):
    P, Q = [], []
    for u in cat:
        x, y = u @ M[:2] + M[2]
        if not (60 < x < 4816 and 60 < y < 3452): continue
        c = centre(x, y)
        if math.hypot(c[0] - x, c[1] - y) < 16: P.append([*u, 1]); Q.append(c)
    P, Q = np.array(P), np.array(Q); M = np.linalg.lstsq(P, Q, rcond=None)[0]
miss = np.hypot(*(P @ M - Q).T); print(len(P), 'stars matched, median miss %.2f px of the photo (%.1f arcsec)' % (np.median(miss), np.median(miss) / 3570 * 3600))
# ---- 2. the flat map, in linear light
k = W / (BOX[2] - BOX[0]); H = round((BOX[3] - BOX[1]) * k); y, x = np.mgrid[0:H, 0:W].astype(np.float32); X, Y = BOX[0] + (x + .5) / k, BOX[1] + (y + .5) / k
mx, my = X * M[0, 0] + Y * M[1, 0] + M[2, 0], X * M[0, 1] + Y * M[1, 1] + M[2, 1]
a = cv2.remap(cv2.GaussianBlur(im, (0, 0), .6), mx.astype(np.float32), my.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).astype(np.float32) / 255
lin = lambda c: np.where(c < .04045, c / 12.92, ((np.maximum(c, 0) + .055) / 1.055) ** 2.4); a = lin(a)[..., ::-1].astype(np.float32); whole = a.copy()
px = lambda u: ((u[0] - BOX[0]) * k - .5, (u[1] - BOX[1]) * k - .5)
# ---- 3. the stars out
LUM = np.array([.3, .4, .3], np.float32); blur = lambda i, s: cv2.GaussianBlur(i, (0, 0), s)
enc, dec = (lambda v: np.sqrt(np.maximum(v, 0))), (lambda v: v * v)
def lines(i, L, turns): # what survives a short line laid in the best direction: wisps and smooth light do, round stars do not
    out = np.zeros_like(i)
    for t in range(turns):
        th = math.pi * t / turns; K = np.zeros((L, L), np.uint8); c = L // 2; cv2.line(K, (round(c - c * math.cos(th)), round(c - c * math.sin(th))), (round(c + c * math.cos(th)), round(c + c * math.sin(th))), 1)
        out = np.maximum(out, cv2.morphologyEx(i, cv2.MORPH_OPEN, K))
    return out
l = enc(blur(a @ LUM, 1.1)); hole = np.zeros((H, W), np.uint8)
for L, turns, much, grow in ((19, 10, .034, 7), (45, 14, .10, 19)):
    m = (l - lines(l, L, turns) > much).astype(np.uint8); print('line', L, 'marks %.1f%%' % (m.mean() * 100))
    hole |= cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (grow, grow)))
bright = [(px(u), v) for u, v in zip(cat, mag) if v < 10] + [((W - 2 * i, H - 2 * j), v) for i, j, v in ((226, 876, 6.4), (652, 1023, 6.7), (1217, 1047, 7.6), (917, 497, 7.4))] # and four bright stars that only lie in the same direction
for (cx, cy), v in bright: # catalogue stars: core and spikes by brightness
    if not (-40 < cx < W + 40 and -40 < cy < H + 40): continue
    r, arm = 9 + (10 - v) ** 1.35 * 4.6, 24 + (10 - v) ** 1.75 * 10; c = (round(cx), round(cy)); cv2.circle(hole, c, round(r), 1, -1); w = 5 if v > 6 else 9
    cv2.line(hole, (round(cx - arm), c[1]), (round(cx + arm), c[1]), 1, w); cv2.line(hole, (c[0], round(cy - arm)), (c[0], round(cy + arm)), 1, w)
    if v < 4.5: cv2.circle(hole, c, 230, 1, 19) # the thin rim of the round reflection
cv2.line(hole, (W - 2 * 1120, H - 2 * 670), (W - 2 * 1325, H - 2 * 689), 1, 13) # one thin, ruler-straight line near Electra: with its surroundings gone it reads as a scratch
print('taken out: %.0f%% of the picture' % (hole.mean() * 100))
def fill(i, h): # holes filled from what surrounds them, coarse to fine, then relaxed so no edge shows
    w = (1 - h).astype(np.float32); lv = [(i * w[..., None], w)]
    while min(lv[-1][1].shape) > 8: lv.append((cv2.pyrDown(lv[-1][0]), cv2.pyrDown(lv[-1][1])))
    t = lv[-1][0] / np.maximum(lv[-1][1], 1e-3)[..., None]
    for c, v in lv[-2::-1]: v = v[..., None]; t = cv2.pyrUp(t, dstsize=(c.shape[1], c.shape[0])); k = np.clip(v * 1.6, 0, 1); t = c / np.maximum(v, 1e-3) * k + t * (1 - k)
    soft = t
    for q in (12, 6, 3): soft = np.where(h[..., None] > 0, blur(soft, q), t)
    return soft
a = fill(a, hole)
# the round reflections: a flat disc of light, 229 pixels in radius, laid over the picture. How much it adds is read at its rim, all the way round, and taken off again
lum = a @ LUM; L1 = lum.copy()
def rings(cx, cy, R): return cv2.warpPolar(blur(L1, 1.2), (R, 720), (cx, cy), R, cv2.INTER_LINEAR)
def wrap(v, s): return blur(np.tile(v.astype(np.float32), 3)[None], s)[0][len(v):2 * len(v)]
for n, s in S.items():
    if s['mag'] > 4.5: continue
    cx, cy = px(plane(s['ra'], s['dec'])); r = np.hypot(x - cx, y - cy); p = rings(cx, cy, 300); step = np.median(p[:, 200:217], axis=1) - np.median(p[:, 243:262], axis=1); step = wrap(np.clip(step, np.percentile(step, 15), np.percentile(step, 75)), 40)
    th = (np.arctan2(y - cy, x - cx) / (2 * np.pi) * 720) % 720; st = np.interp(th, np.arange(721), np.append(step, step[0])).astype(np.float32) * np.clip((236 - r) / 14, 0, 1); L1 = np.maximum(L1 - np.clip(st, 0, None), np.minimum(L1, .3 * lum))
# the glare round every bright star is turned down (the scene draws its own); round Merope and Maia much of it is real dust, so more is kept
for (cx, cy), v in sorted(bright, key=lambda q: -q[1]):
    if v > 8.3 or not (0 < cx < W and 0 < cy < H): continue
    R = int(min(200, 30 + (9.2 - v) ** 1.5 * 17)); who = next((n for n, s in S.items() if math.hypot(px(plane(s['ra'], s['dec']))[0] - cx, px(plane(s['ra'], s['dec']))[1] - cy) < 4), ''); keep = {'Merope': .62, 'Maia': .62, 'Alcyone': .30, 'Electra': .30, 'Taygeta': .25}.get(who, .14)
    p = np.median(rings(cx, cy, R + 14), axis=0); far = np.median(p[R:]); P = np.maximum(np.maximum.accumulate(blur(p[None], 2)[0][::-1])[::-1], far); r = np.hypot(x - cx, y - cy); c = np.interp(r, np.arange(R + 14) + .5, P).astype(np.float32); L1 = L1 * np.where(r < R, (far + keep * (c - far)) / np.maximum(c, 1e-5), 1)
    core = 9 + (10 - v) ** 1.35 * 4.6; t = np.clip((r - core) / 16, 0, 1); L1 = L1 * t + (far + keep * (c - far)) * (1 - t) # the middle, where the star was
rim = np.zeros((H, W), np.uint8)
for n, s in S.items():
    if s['mag'] < 4.5: cx, cy = px(plane(s['ra'], s['dec'])); cv2.circle(rim, (round(cx), round(cy)), 223, 1, 49)
L1 = fill(np.repeat(L1[..., None].astype(np.float32), 3, 2), rim)[..., 0]
for (cx, cy), v in bright: # no flat spots where the stars were
    if v < 8.3 and 0 < cx < W and 0 < cy < H: core = 9 + (10 - v) ** 1.35 * 4.6; r = np.hypot(x - cx, y - cy); q = int(core + 60); b = (slice(max(0, int(cy) - q), max(1, int(cy) + q)), slice(max(0, int(cx) - q), max(1, int(cx) + q))); rb = r[b]; t = np.clip((core + 34 - rb) / 30, 0, 1); t = t * t * (3 - 2 * t); L1[b] = (L1[b] * (1 - t) + blur(L1[b], core * .45) * t) * (1 + .22 * np.exp(-(rb / core) ** 2 * 1.2))
L1 = L1.astype(np.float32); cutall = np.abs(lum - L1)
# colour: the photo's own, but only its broad run. Where a star's glare had bleached it, the colour that dust of that brightness has elsewhere
ch = a / np.maximum(lum, 1e-4)[..., None]; far = cutall < .002; q = np.clip((enc(L1) * 60).astype(int), 0, 59); ramp = np.array([np.median(ch[far & (q == i)][::7], axis=0) if (far & (q == i)).sum() > 500 else [np.nan] * 3 for i in range(60)])
for i in range(3): ok = ~np.isnan(ramp[:, i]); ramp[:, i] = np.interp(np.arange(60), np.arange(60)[ok], ramp[ok, i])
w = np.clip(cutall / .02, 0, 1)[..., None]; ch = blur((ch * (1 - w) + ramp[q] * w).astype(np.float32), 14); ch /= (ch @ LUM)[..., None]
# grain: only a light blur where there is dust, so its texture stays the photo's own (every cleverer filter tried made it look painted); the empty dark is smoothed more
e = enc(L1).astype(np.float32); t = np.clip((blur(e, 10) - .13) / .15, 0, 1); d1 = blur(e, 3.4) * (1 - t) + blur(e, 1.25) * t; d1 = np.maximum(d1 + .7 * t * (blur(e, 2) - blur(e, 18)), 0)
L2 = dec(d1); neb = L2[..., None] * ch; sky = np.percentile(L2[::9, ::9], 14); print('dark sky %.4f' % sky); neb *= (np.logaddexp(0, (L2 - sky) / (sky * .3)) * sky * .3 / np.maximum(L2, 1e-5))[..., None]; print('brightest', np.percentile(neb @ LUM, 99.9).round(3))
out = np.where(neb < .0031308, neb * 12.92, 1.055 * np.maximum(neb, 1e-7) ** (1 / 2.4) - .055); rng = np.random.default_rng(45)
u8 = np.clip(out * 255 + rng.random(out.shape) - .5, 0, 255).astype(np.uint8); cv2.imwrite('public/watch/pleiades/nebula.webp', u8[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 90])
med = lambda i, s: cv2.resize(cv2.medianBlur((np.clip(np.sqrt(cv2.resize(i, (W // 4, H // 4), interpolation=cv2.INTER_AREA)), 0, 1) * 255).astype(np.uint8), s).astype(np.float32) / 255, (W, H), interpolation=cv2.INTER_CUBIC) ** 2
# ---- 4. the faint stars, as points
q = whole @ np.array([.3, .4, .3], np.float32); b = med(q, 15); s = blur(q, 1.4) - b; peak = (s == cv2.dilate(s, np.ones((13, 13)))) & (s > .035); py, pxx = np.nonzero(peak)
pos = np.stack([BOX[0] + (pxx + .5) / k, BOX[1] + (py + .5) / k], 1); near = np.min(np.hypot(pos[:, None, 0] - cat[None, :, 0], pos[:, None, 1] - cat[None, :, 1]), axis=1) * k
keep = near > 14
for n, st in S.items(): cx, cy = px(plane(st['ra'], st['dec'])); rr = np.hypot(pxx - cx, py - cy); keep &= (rr > (70 if st['mag'] < 4.5 else 40)) & ~((np.minimum(abs(pxx - cx), abs(py - cy)) < 9) & (rr < 330)) & (abs(rr - 226) > 7)
ap = lambda c: cv2.boxFilter(c, -1, (9, 9), normalize=False); C = np.stack([ap(whole[..., i] - med(whole[..., i], 15)) for i in range(3)], -1); flux = C @ np.array([.3, .4, .3])
cp = np.array([px(u) for u in cat]); ok = (cp[:, 0] > 20) & (cp[:, 0] < W - 20) & (cp[:, 1] > 20) & (cp[:, 1] < H - 20) & (mag > 9) & (mag < 12.5); zero = np.median(mag[ok] + 2.5 * np.log10(np.maximum(flux[cp[ok, 1].round().astype(int), cp[ok, 0].round().astype(int)], 1e-3))); print('brightness fitted on', ok.sum(), 'stars')
F = flux[py, pxx]; m = zero - 2.5 * np.log10(np.maximum(F, 1e-3)); rb = C[py, pxx, 0] / np.maximum(C[py, pxx, 2], 1e-3); ci = np.clip(.45 + 1.0 * np.log10(np.maximum(rb, .05)) * 2, -.1, 1.6)
o = np.argsort(m[keep])[:1400]; T = np.stack([pos[keep, 0][o], pos[keep, 1][o], m[keep][o], ci[keep][o]], 1).astype('<f4'); T.tofile('public/watch/pleiades/faint.bin')
import os; print(len(T), 'faint stars, magnitude %.1f to %.1f;' % (T[0, 2], T[-1, 2]), H, 'rows; nebula', os.path.getsize('public/watch/pleiades/nebula.webp') // 1024, 'KB, faint', T.nbytes // 1024, 'KB')
if debug: cv2.imwrite(debug, cv2.resize(u8[::-1, ::-1, ::-1], (1536, H // 2), interpolation=cv2.INTER_AREA)); cv2.imwrite(debug.replace('.png', '_hole.png'), (cv2.resize(hole[::-1, ::-1], (1536, H // 2)) * 255).astype(np.uint8))
