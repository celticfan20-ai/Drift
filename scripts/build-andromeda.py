"""python3 scripts/build-andromeda.py <work folder> : three real pictures of the Andromeda galaxy joined, star matched to star, into public/watch/places/andromeda.
m31h Hubble mosaic (NASA, ESA, B. Williams, University of Washington), m31r T. Rector and B. Wolpa (NOAO/AURA/NSF), m31w Adam Evans (CC BY 2.0; only its soft outer light and the places of its stars are used).
Needs found/m31fit.npz and found/m31g.npz, the star matches (scripts/match-andromeda-*.py)."""
import sys, os, numpy as np, cv2
from PIL import Image
S = sys.argv[1]; OUT = f'{os.path.dirname(os.path.abspath(__file__))}/../public/watch/places/andromeda'; os.makedirs(OUT, exist_ok=True)
rd = lambda p: cv2.imread(f'{S}/dl/{p}')[..., ::-1].astype(np.float32) / 255
R, H, E = rd('m31r/m31r.tif'), rd('m31h/m31h.png'), rd('m31w/w1280.jpg'); z = np.load(f'{S}/found/m31fit.npz'); ps, ph = z['ps'], z['ph']; g3 = np.load(f'{S}/found/m31g.npz')
poly = lambda x, y: np.stack([np.ones_like(x), x, y, x*x, x*y, y*y], -1); C = np.linalg.lstsq(poly((ph[:, 0]-5276)/5000, (ph[:, 1]-1234)/5000), ps, rcond=None)[0]
K = 10552/6030.; W0, H0 = 6144, 3712
Hmask = (H.max(2) > .004).astype(np.uint8); Hmask = cv2.morphologyEx(Hmask, cv2.MORPH_CLOSE, np.ones((15, 15))); n, l, st, _ = cv2.connectedComponentsWithStats(Hmask); Hmask = (l == 1 + st[1:, 4].argmax()).astype(np.uint8); n, l, st, _ = cv2.connectedComponentsWithStats(1 - Hmask)
for i in range(1, n):
    if st[i, 4] < 60000: Hmask[l == i] = 1
Hpad = 8; Hd = cv2.distanceTransform(cv2.copyMakeBorder(Hmask, Hpad, Hpad, Hpad, Hpad, cv2.BORDER_CONSTANT), cv2.DIST_L2, 5)[Hpad:-Hpad, Hpad:-Hpad]; Hsoft = np.minimum(Hd, np.maximum(0, cv2.GaussianBlur(np.minimum(Hd, 900), (0, 0), 70) - 40)) # the mosaic's stepped edge must not show
Rm = np.ones(R.shape[:2], np.uint8); Rm[:12] = Rm[-12:] = 0; Rm[:, :12] = Rm[:, -12:] = 0; Rm[3990:, :2300] = 0; Rd = cv2.distanceTransform(Rm, cv2.DIST_L2, 5)
B = lambda a, s: cv2.GaussianBlur(a, (0, 0), s) if a.ndim == 2 else np.dstack([cv2.GaussianBlur(a[..., i], (0, 0), s) for i in range(a.shape[2])]); ss = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1)); med = lambda a, k: np.dstack([cv2.medianBlur((np.clip(a[..., i], 0, 1) * 255).astype(np.uint8), k) for i in range(3)]).astype(np.float32) / 255
def look(w, h, s, cx, cy, tilt): # where each pixel of an output picture falls in the three
    x, y = np.meshgrid((np.arange(w) + .5 - w/2) * s, (np.arange(h) + .5 - h/2) * s); c, d = np.cos(np.radians(tilt)), np.sin(np.radians(tilt)); X = cx + x*c - y*d; Y = cy + x*d + y*c; h_ = np.stack([(X - W0/2)*K + 5276, (Y - H0/2)*K + 1300], -1); r_ = poly((h_[..., 0]-5276)/5000, (h_[..., 1]-1234)/5000) @ C; e_ = np.stack([np.ones_like(X), X/3000, Y/3000], -1) @ g3['c2e']; return h_, r_, e_
samp = lambda im, q: cv2.remap(im, q[..., 0].astype(np.float32), q[..., 1].astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)
TILT, CX, CY = 57., 3010., 1960.
M110 = (np.array([1, 571/600, 587/600]) @ g3['e2c'])
def quilt(w, h, s, cx, cy, small=8):
    # broad light first, small: everything is brought to Hubble's tone and colour
    ws, hs = w // small, h // small; hq, rq, eq = look(ws, hs, s * small, cx, cy, TILT); q = small * s; bl = lambda im, k: cv2.GaussianBlur(im, (0, 0), max(k, .6))
    Hs, Rs, Es = samp(bl(H, q*K/2.2), hq), samp(bl(R, q*1.65/2.2), rq), samp(E, eq); k = 9 if q > 6 else 13; Hs, Rs = med(Hs, k), med(Rs, k); k2 = max(5, int(26 / (q / 8.9 * 1)) | 1); Es = B(med(med(Es, min(k2, 15)), min(k2, 15)), 40 / q)
    hm = ss(samp(Hd, hq) / 60); rm = ss((samp(Rd, rq) - 10) / 60)
    def match(a, m, reach): # a's tones turned into Hubble's, by what both show, then pulled to agree near the seam
        both = ((m > .98) & (hm > .98)); l = a.mean(2); e = np.quantile(l[both], np.linspace(0, 1, 20)); c = np.digitize(l[both], e[1:-1]); X = np.array([l[both][c == i].mean() for i in range(19)]); G = np.dstack([np.interp(l, X, np.maximum.accumulate([np.median(Hs[..., t][both][c == i]) for i in range(19)])) for t in range(3)]); lo = np.array([np.median(Hs[..., t][both][c == 0]) for t in range(3)]); G = np.where(l[..., None] < X[0], lo * np.clip((l - .035) / (X[0] - .035), 0, 1)[..., None], G)
        w_ = both.astype(np.float32); near = B(w_, reach); return B(G, 2) + B((Hs - G) * w_[..., None], reach) / np.maximum(near, .02)[..., None] * np.clip(near / .15, 0, 1)[..., None]
    Rw = match(Rs, rm, 150 / q); Ew = np.maximum(match(Es, np.ones_like(rm), 260 / q), 0)
    # the soft outer glow: only round the galaxy and its companion, and with a calmer colour the farther out it is
    x, y = np.meshgrid((np.arange(ws) + .5 - ws/2) * q, (np.arange(hs) + .5 - hs/2) * q); c, d = np.cos(np.radians(TILT)), np.sin(np.radians(TILT)); X = cx + x*c - y*d; Y = cy + x*d + y*c; far = np.hypot((X - 3010) / 2950, (Y - 1905 - .02 * (X - 3010)) / 980); m110 = np.hypot(*(np.stack([X, Y], -1) - M110).transpose(2, 0, 1)) / 420
    keep = np.maximum(ss((1.35 - far) / .75), ss((1.25 - m110) / .8)); grey = Ew.mean(2, keepdims=True) * np.array([.98, .97, 1.08], np.float32); k_ = (.75 * ss((far - .55) / .4) * (m110 > 1.2))[..., None]; Ew = (Ew * (1 - k_) + grey * k_) * keep[..., None]; up = lambda a: cv2.resize(a.astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
    # outside Hubble the telescope picture's broad light follows the wide photograph: its own fades and tints are the camera's, not the galaxy's
    Rw = Rw * .45 + Ew * .55; gain = up(np.clip((B(Rw, 2) + .012) / (B(Rs, 2) + .012), .05, 2.4))
    hq, rq, eq = look(w, h, s, cx, cy, TILT); hh = samp(bl(H, s*K/2.6), hq); rr = np.clip(samp(bl(R, s*1.65/2.6), rq) * gain, 0, 1); el = cv2.getStructuringElement
    op = np.dstack([cv2.morphologyEx(rr[..., i], cv2.MORPH_OPEN, el(cv2.MORPH_ELLIPSE, (11, 11))) for i in range(3)]); er = np.dstack([cv2.erode(rr[..., i], el(cv2.MORPH_ELLIPSE, (3, 3))) for i in range(3)]); t = np.clip(((rr - op).max(2) - .05) / .1, 0, 1)[..., None]; rr = rr * (1 - t) + np.maximum(er, op) * t
    a = ss((samp(Hsoft, hq) - 6) / 260)[..., None]; b = ss((samp(Rd, rq) - 14) / 420)[..., None]; ee = up(Ew); img = ee * (1 - b) + rr * b; img = img * (1 - a) + hh * a
    # the wide photograph's stars, drawn again as points in their places, where the sharper two do not reach
    have = np.maximum(a, b)[..., 0]; sx = np.c_[np.ones(len(g3['se'])), g3['se'] / 600] @ g3['e2c'] - [cx, cy]; c, d = np.cos(np.radians(TILT)), np.sin(np.radians(TILT)); px = (sx[:, 0]*c + sx[:, 1]*d) / s + w/2; py = (-sx[:, 0]*d + sx[:, 1]*c) / s + h/2; add = np.zeros((h, w, 3), np.float32); cnt = 0
    for x, y, f, (ex, ey) in zip(px, py, g3['ce'], g3['se']):
        i, j = int(x), int(y)
        if not (14 < i < w - 14 and 14 < j < h - 14) or f < .10: continue
        v = 1 - have[j, i]
        if v < .05: continue
        col = E[int(min(ey + .5, E.shape[0] - 1)), int(min(ex + .5, E.shape[1] - 1))]; col = .45 + .55 * col / max(col.max(), .01); sg = (1.0 + 1.5 * max(f - .15, 0)) * (1.31 / s) ** .5; yy, xx = np.mgrid[j-12:j+13, i-12:i+13]; add[j-12:j+13, i-12:i+13] += (np.exp(-((xx - x)**2 + (yy - y)**2) / (2*sg*sg)) * min(1, f * 1.9) ** 1.25 * v)[..., None] * col; cnt += 1
    print('stars drawn', cnt); return np.clip(1 - (1 - np.clip(img, 0, 1)) * (1 - np.clip(add, 0, 1)), 0, 1), ee
def save(a, name, q): p = f'{OUT}/{name}.webp'; d = (np.random.default_rng(3).random(a.shape[:2])[..., None] - .5); Image.fromarray((a * 255 + .5 + d).clip(0, 255).astype(np.uint8)).save(p, quality=q, method=5); print(name, a.shape, os.path.getsize(p) // 1024, 'kB')
W, Hh, s = 3584, 4480, 1.31; wide, glow = quilt(W, Hh, s, CX, CY); save(wide, 'photo', 86); cv2.imwrite(f'{S}/found/v.jpg', cv2.resize(wide, (1120, 1400), interpolation=cv2.INTER_AREA)[..., ::-1] * 255)
if '--fine' in sys.argv:
    fw, fs = 3600, .66; fine, _ = quilt(fw, fw, fs, CX - 60, CY + 40); save(fine, 'fine', 86); c, d = np.cos(np.radians(TILT)), np.sin(np.radians(TILT)); ox, oy = (-60*c + 40*d) / s, (60*d + 40*c) / s; e = fw * fs / s / 2; print('fine box', [round(v, 4) for v in ((W/2+ox-e)/W, (Hh/2+oy-e)/Hh, (W/2+ox+e)/W, (Hh/2+oy+e)/Hh)])
lum = cv2.resize(glow.mean(2), (410, 512), interpolation=cv2.INTER_AREA); y, x = np.mgrid[0:512, 0:410]; m = (lum - lum.min()) / (np.percentile(lum, 99.5) - lum.min()); near = np.clip(.35 * np.sqrt(np.clip(m, 0, 1)) + .3, 0, 1); near = B(near.astype(np.float32), 6); ed = np.minimum.reduce([x / 410, 1 - x / 410, y / 512, 1 - y / 512]); cw = Image.open(f'{OUT}/photo.webp').convert('RGB'); cw.crop((300, 1325, 3300, 3835)).resize((900, 753), Image.LANCZOS).save(f'{OUT}/../../cards/andromeda.webp', quality=86); Image.fromarray(np.dstack([near * 255, np.full_like(near, 255), near * 0]).astype(np.uint8)).save(f'{OUT}/depth.webp', quality=92)
