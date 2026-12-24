#!/usr/bin/env python3
"""Bakes the photographs behind the Watch places. Originals are not in the repo (hundreds of MB): put them in SRC/<name>/<name>.<ext>, urls in docs/PLACES.md.
   python3 -I scripts/build-places.py SRC [place ...]
Writes public/watch/places/<place>/{photo,fine,depth}.webp and public/watch/cards/<place>.webp. depth: red = how near, green = where the photo covers the sky."""
import sys, os, glob
import numpy as np, cv2
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
SRC, WANT = sys.argv[1], sys.argv[2:]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'watch')

def load(name):
    f = [x for x in glob.glob(f'{SRC}/{name}/{name}.*') if not x.endswith('.json')][0]
    return np.asarray(Image.open(f).convert('RGB'))
def size(a, w, h=None): h = h or round(a.shape[0] * w / a.shape[1]); return cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA if w < a.shape[1] else cv2.INTER_CUBIC)
def save(a, place, name, q=88):
    d = f'{OUT}/places/{place}'; os.makedirs(d, exist_ok=True); p = f'{d}/{name}.webp'
    Image.fromarray(a).save(p, quality=q, method=5); print(place, name, a.shape[1], a.shape[0], os.path.getsize(p) // 1024, 'kB')
def card(a, place, box):
    h, w = a.shape[:2]; x0, y0, x1, y1 = [int(v) for v in (box[0]*w, box[1]*h, box[2]*w, box[3]*h)]
    Image.fromarray(size(a[y0:y1, x0:x1], 900)).save(f'{OUT}/cards/{place}.webp', quality=82, method=5)
def heal(a, big=70):
    """Takes out stray camera pixels: tiny spots of pure colour that nothing around them has."""
    m = cv2.medianBlur(a, 5); d = np.abs(a.astype(int) - m).max(2) ; c = a.astype(int); sat = c.max(2) - c.min(2); ms = m.astype(int); bad = (d > big) & (sat - (ms.max(2) - ms.min(2)) > big)
    bad = cv2.dilate(bad.astype(np.uint8), np.ones((3, 3), np.uint8)); print('  healed', int(bad.sum()), 'pixels'); return np.where(bad[..., None] > 0, cv2.medianBlur(a, 11), a)
def pack(z, cover): z = np.clip(z, 0, 1); return np.dstack([(z*255).round(), (np.clip(cover, 0, 1)*255).round(), z*0]).astype(np.uint8)

def jupiter():
    a = dots(load('PIA22946')); h = a.shape[0]; n = cv2.fastNlMeansDenoisingColored(a, None, 5, 8, 5, 15); k = np.clip((np.arange(h) / h - .58) / .2, 0, 1)[:, None, None]; save((a * (1 - k) + n * k).astype(np.uint8), 'jupiter', 'marble', 90)
    b = np.rot90(load('PIA25015'), -1).copy(); b = dots(b); f = cv2.fastNlMeansDenoisingColored(b, None, 7, 9, 5, 15).astype(np.float32) # the published picture is sharpened hard: take the crackle down and the colours back toward the eye's
    lo = cv2.GaussianBlur(f, (0, 0), 9); f = lo + (f - lo) * .72; g = f.mean(2, keepdims=True); save(np.clip(g + (f - g) * .66, 0, 255).astype(np.uint8), 'jupiter', 'shadow', 90)
def dots(a):
    """Single dead camera pixels grew into small dark or coloured dots when the picture was processed."""
    m = cv2.medianBlur(a, 21); d = a.astype(int) - m; c = a.astype(int); sat = c.max(2) - c.min(2); dark = (m.mean(2) > 60) & (d.mean(2) < -75); odd = (np.abs(d).max(2) > 60) & (sat > 90)
    n, lab, st, _ = cv2.connectedComponentsWithStats((dark | odd).astype(np.uint8)); ok = np.isin(lab, [i for i in range(1, n) if st[i, 4] < 160 and max(st[i, 2], st[i, 3]) < 18]); k = cv2.dilate(ok.astype(np.uint8), np.ones((7, 7), np.uint8)); print('  dots', int(ok.sum())); return cv2.inpaint(a, k, 5, cv2.INPAINT_TELEA)

def lum(a): return a.astype(np.float32).mean(2) / 255
def soft(x, s): return cv2.GaussianBlur(x.astype(np.float32), (0, 0), s)
def quiet(a):
    """The photograph without its stars, small: for working out depth only."""
    b = size(a, 700); k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)); return cv2.GaussianBlur(cv2.morphologyEx(b, cv2.MORPH_OPEN, k), (0, 0), 3)
def even(z): lo, hi = np.percentile(z, [2, 98]); return np.clip((z - lo) / (hi - lo), 0, 1)
def small(z, cover=None, w=512): h = round(z.shape[0] * w / z.shape[1]); z = cv2.resize(z.astype(np.float32), (w, h)); return pack(z, np.ones_like(z) if cover is None else cv2.resize(cover.astype(np.float32), (w, h)))
def cut(a, box): h, w = a.shape[:2]; return a[int(box[1]*h):int(box[3]*h), int(box[0]*w):int(box[2]*w)]

def specks(a):
    """Fills tiny black flecks that sit in bright gas: dust on the camera, not in the sky."""
    g = cv2.cvtColor(a, cv2.COLOR_RGB2GRAY); m = cv2.medianBlur(g, 31).astype(int); bad = ((m - g > 38) & (m > 120)).astype(np.uint8); n, lab, st, _ = cv2.connectedComponentsWithStats(bad); ok = np.r_[False, st[1:, 4] < 420]; bad = cv2.dilate(ok[lab].astype(np.uint8), np.ones((5, 5), np.uint8)); print('  specks', int(ok.sum())); f = cv2.medianBlur(a, 31); w = cv2.GaussianBlur(bad.astype(np.float32), (0, 0), 1.2)[..., None]; w = np.maximum(w, bad[..., None]); return (a * (1 - w) + f * w).astype(np.uint8)
def still(a, h=8, lo=1.4, hi=5.):
    """Takes the grain out of smooth, dark gas and leaves every edge and star alone."""
    q = cv2.fastNlMeansDenoisingColored(a, None, h, h + 3, 5, 13).astype(np.float32); g = cv2.cvtColor(a, cv2.COLOR_RGB2GRAY).astype(np.float32); busy = cv2.GaussianBlur(np.abs(cv2.GaussianBlur(g, (0, 0), 2.2) - cv2.GaussianBlur(g, (0, 0), 9)), (0, 0), 5); k = np.clip((busy - lo) / (hi - lo), 0, 1)[..., None]; return (q * (1 - k) + a * k).astype(np.uint8)
def tone(a, gamma, top): x = a.astype(np.float32) / 255; l = x.max(2, keepdims=True); m = l ** gamma; m = m * (1 - (1 - top) * m ** 3); return (np.clip(x * m / np.maximum(l, 1e-3), 0, 1) * 255).astype(np.uint8)
def orion():
    a = size(load('orion'), 6000); a = tone(specks(a), 1.16, .84); save(size(a, 4096), 'orion', 'photo', 86); save(size(cut(a, (.32, .27, .62, .57)), 3600), 'orion', 'fine', 84)
    q = lum(quiet(a)); z = 1 - even(soft(q, 14)); z = .5 * z + .5 * even(np.hypot(*np.meshgrid(np.linspace(-1, 1, z.shape[1]) + .1, np.linspace(-1, 1, z.shape[0]) + .12))) # a bright hollow, its walls coming toward you
    save(small(soft(z, 10)), 'orion', 'depth', 92); card(a, 'orion', (.2, .2, .75, .66))
def warm(a, s): q = quiet(a).astype(np.float32); return soft(even(soft(q[..., 0] - q[..., 2], 4)), s)
def pillars():
    a = load('pillars'); o = cv2.morphologyEx(a, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))).astype(np.float32); d = a - o; l = cv2.dilate(d.max(2), np.ones((7, 7), np.uint8)); a = (o + d * (.55 + .45 * np.clip((l - 70) / 110, 0, 1))[..., None]).astype(np.uint8) # the thousands of faintest stars a little quieter, so the pillars stand out
    save(size(a, 2365), 'pillars', 'photo', 88); save(size(cut(a, (.36, .13, .98, .56)), 3000), 'pillars', 'fine', 84)
    save(small(warm(a, 9), w=400), 'pillars', 'depth', 92); card(a, 'pillars', (.1, .14, 1, .56))
def carina():
    a = load('carina'); save(size(a, 4096), 'carina', 'photo', 86); save(size(cut(a, (.2, .1, .68, .9)), 3900), 'carina', 'fine', 84)
    y = np.linspace(0, 1, 405)[:, None]; w = warm(a, 10); save(small(np.clip(.65 * w + .45 * cv2.resize(y, (w.shape[1], w.shape[0])) - .05, 0, 1), w=600), 'carina', 'depth', 92); card(a, 'carina', (.1, .1, .75, .82))
def horsehead():
    a = still(load('horseir'), 9, 1.6, 6.); save(a, 'horsehead', 'photo', 90); q = quiet(a).astype(np.float32); z = even(soft(q[..., 0] - .55 * q[..., 2], 6)); save(small(soft(z, 12)), 'horsehead', 'depth', 92); card(a, 'horsehead', (.05, .05, .98, .8))
def crab():
    a, n = load('crabs'), load('crabn'); inside = cv2.morphologyEx((n.max(2) > 8).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((41, 41), np.uint8))
    line = cv2.dilate(inside, np.ones((9, 9), np.uint8)) - cv2.erode(inside, np.ones((9, 9), np.uint8)); line[8:-8, 8:-8] |= 0 # the seams where the pictures were joined show as thin lines
    m = cv2.medianBlur(a, 25); on = (line > 0) & (np.abs(a.astype(int) - m).max(2) < 60); b = np.where(cv2.dilate(on.astype(np.uint8), np.ones((3, 3), np.uint8))[..., None] > 0, m, a).astype(np.uint8)
    b = cv2.fastNlMeansDenoisingColored(b, None, 5, 8, 5, 13).astype(np.float32); 
    q = cv2.fastNlMeansDenoisingColored(b.astype(np.uint8), None, 13, 16, 5, 15).astype(np.float32); g = cv2.cvtColor(b.astype(np.uint8), cv2.COLOR_RGB2GRAY).astype(np.float32); busy = cv2.GaussianBlur(np.abs(cv2.GaussianBlur(g, (0, 0), 2.2) - cv2.GaussianBlur(g, (0, 0), 9)), (0, 0), 16); k = np.clip((busy - 1.) / 9., 0, 1); k = (.12 + .88 * k * k * (3 - 2 * k))[..., None]; b = q * (1 - k) + b * k # grain goes where there is only haze; the threads keep their detail
    k = np.clip((busy - 3.) / 12., 0, 1)[..., None]; k = .25 + .75 * k * k * (3 - 2 * k); b = q * (1 - k) + b * k; b = np.clip((b - 24) / 231, 0, 1); b = b ** 1.5; l = b @ np.float32([.3, .5, .2]); b = l[..., None] + (b - l[..., None]) * .80; b = (np.clip(b, 0, 1) * 255).astype(np.uint8); save(b, 'crab', 'photo', 88); h = 512; yy, xx = np.mgrid[0:h, 0:h] / h - .5; t = np.radians(-38); u, v = xx * np.cos(t) - (yy + .02) * np.sin(t), xx * np.sin(t) + (yy + .02) * np.cos(t)
    save(small(np.sqrt(np.clip(1 - (u / .47) ** 2 - (v / .36) ** 2, 0, 1))), 'crab', 'depth', 92); card(b, 'crab', (.08, .1, .95, .8))

def lava():
    """Real ropy lava (Craters of the Moon, Idaho) as ground for an imagined night world: a strip that repeats seven times around you.
    red = brightness, green / blue = which way the surface leans (worked out from the photo), alpha = ground."""
    a = load('cotm').astype(np.float32)[:2702, :3150]; H, W = a.shape[:2]; f = 3759 / 2 / np.tan(np.radians(35)); hor = 1003.; PER, LAP, TOPE, LOWE, PX = 360 / 7, 7, 1., -27., 3072 / (360 / 7)
    g = a[..., 1] - np.maximum(a[..., 0] * .93, a[..., 2]); E = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))
    gs = cv2.GaussianBlur(g, (0, 0), 4); ys = cv2.GaussianBlur(np.minimum(a[..., 0], a[..., 1]) - a[..., 2], (0, 0), 4); m = ((gs > 8) | (ys > 20) | ((ys > 13) & (gs > 4.5))).astype(np.uint8); m[:int(hor) + 60] = 0
    m = cv2.dilate(cv2.morphologyEx(m, cv2.MORPH_OPEN, E(9)), E(45)); m = cv2.erode(cv2.dilate(m, E(31)), E(31))
    r = a.mean(2).astype(np.float32); bad = m > 0; full = ~bad; print('  plants cover', round(bad[int(hor):].mean() * 100, 1), '%'); B, ST, F = 88, 44, 10; todo = bad.copy(); used = np.zeros((H, W), np.float32); n = 0; e1 = np.clip(np.minimum(np.arange(B), np.arange(B)[::-1]) / 14, 0, 1); tap = np.minimum.outer(e1, e1)
    lo = cv2.GaussianBlur(np.where(bad, 0, r), (0, 0), 40) / (cv2.GaussianBlur((~bad).astype(np.float32), (0, 0), 40) + 1e-3); cell = [(y, x) for y in range(int(hor) - 20, H - B + 1, ST) for x in range(0, W - B + 1, ST)] + [(H - B, x) for x in range(0, W - B + 1, ST)]
    cell = [c for c in cell if todo[c[0]:c[0]+B, c[1]:c[1]+B].any()] # each piece is covered by the bare rock, from about the same distance, that fits what is already round it best
    while cell:
        cell.sort(key=lambda c: todo[c[0]:c[0]+B, c[1]:c[1]+B].mean()); y, x = cell.pop(0); q = todo[y:y+B, x:x+B]
        if not q.any(): continue
        y0, y1 = max(int(hor) + 4, y - 60), min(H, y + B + 60); y0 = min(y0, y1 - B); T, K = r[y:y+B:2, x:x+B:2], full[y:y+B:2, x:x+B:2].astype(np.float32); K = K if K.sum() > 40 else np.ones_like(K); R = r[y0:y1:2, ::2]
        e = cv2.matchTemplate(R, T, cv2.TM_SQDIFF, mask=K) / max(K.sum(), 1); ov = cv2.boxFilter(bad[y0:y1:2, ::2].astype(np.float32), -1, (B // 2, B // 2), anchor=(0, 0), borderType=cv2.BORDER_CONSTANT)[:e.shape[0], :e.shape[1]]
        e = e + ov * 4e5 + used[y0:y1:2, ::2][:e.shape[0], :e.shape[1]]; _, _, (X, Y), _ = cv2.minMaxLoc(e); X, Y = min(X * 2, W - B), min(y0 + Y * 2, H - B); src = r[Y:Y+B, X:X+B]
        k = np.clip(cv2.GaussianBlur(cv2.dilate(q.astype(np.uint8), E(2 * F + 1)).astype(np.float32), (0, 0), F / 2.2), 0, 1); k = np.maximum(np.maximum(k, q) * tap, ~full[y:y+B, x:x+B]); r[y:y+B, x:x+B] = r[y:y+B, x:x+B] * (1 - k) + src * k; full[y:y+B, x:x+B] = True; todo[y:y+B, x:x+B] &= tap < .999; used[max(0, Y-50):Y+50, max(0, X-50):X+50] += 900; n += 1
    print('  pieces', n)
    w = round((PER + LAP) * PX); h = round((TOPE - LOWE) * PX); az = np.radians((np.arange(w) + .5) / PX - (PER + LAP) / 2 - 5.8); el = np.radians(TOPE - (np.arange(h) + .5) / PX); az, el = np.meshgrid(az, el)
    p = np.arctan((H / 2 - hor) / f); d = np.stack([np.sin(az) * np.cos(el), np.cos(az) * np.cos(el), np.sin(el)]); z = d[1] * np.cos(p) - d[2] * np.sin(p); y = d[1] * np.sin(p) + d[2] * np.cos(p)
    t = cv2.remap(r, (3759 / 2 + f * d[0] / z).astype(np.float32), (H / 2 - f * y / z).astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    n = round(LAP * PX); L, R = t[:, :n], t[:, -n:]; e = cv2.GaussianBlur(np.abs(L - R), (0, 0), 2) # the cheapest wandering line through the overlap, so the join cannot be seen
    c = e.copy()
    for i in range(1, h): q = np.pad(c[i-1], 1, constant_values=1e9); c[i] += np.minimum(np.minimum(q[:-2], q[1:-1]), q[2:])
    x = np.zeros(h, int); x[-1] = c[-1].argmin()
    for i in range(h - 2, -1, -1): lo = max(0, x[i+1] - 1); x[i] = lo + c[i, lo:x[i+1] + 2].argmin()
    k = np.clip((np.arange(n)[None] - x[:, None]) / 14 + .5, 0, 1); t = np.hstack([R * (1 - k) + L * k, t[:, n:-n]]); t = cv2.resize(t, (3072, h))
    big = np.hstack([t] * 3); lo = cv2.GaussianBlur(big, (0, 0), 160); t3 = big / np.maximum(lo, 20) # even light: the day's sun and shade go, the rock stays
    t3 = np.clip(t3, 0, 2.4).astype(np.float32); hh = .5 * cv2.GaussianBlur(t3, (0, 0), 3) + 1.4 * cv2.GaussianBlur(t3, (0, 0), 9) + 3.5 * cv2.GaussianBlur(t3, (0, 0), 28); gx = cv2.Sobel(hh, cv2.CV_32F, 1, 0, ksize=3) / 8; gy = -cv2.Sobel(hh, cv2.CV_32F, 0, 1, ksize=3) / 8
    s = slice(3072, 6144); near = np.clip(-(TOPE - (np.arange(h) + .5) / PX) / 6, .12, 1)[:, None]; amp = 14 * near # far slopes are finer than the photo can show
    edge = .28 + .10 * np.interp(np.arange(3072), np.linspace(0, 3072, 65), np.random.default_rng(4).normal(size=65) * .6) ; edge[-64:] = np.linspace(edge[-65], edge[0], 64); edge = cv2.GaussianBlur(edge[None].astype(np.float32), (0, 0), 14)[0]
    ele = TOPE - (np.arange(h)[:, None] + .5) / PX; al = np.clip((edge[None] - ele) * PX / 1.6 + .5, 0, 1)
    o = np.dstack([np.clip(t3[:, s] / 2.4, 0, 1), np.clip(.5 + gx[:, s] * amp, 0, 1), np.clip(.5 + gy[:, s] * amp, 0, 1), al]); o = (o * 255).round().astype(np.uint8); o[..., :3][al < .01] = (100, 128, 128)
    q = f'{OUT}/pleiades/ground.webp'; Image.fromarray(o, 'RGBA').save(q, quality=80, method=5, exact=True); print('lava', o.shape, os.path.getsize(q) // 1024, 'kB')

JOBS = {k: v for k, v in globals().items() if k in ('jupiter', 'orion', 'pillars', 'carina', 'horsehead', 'crab', 'lava')}
for k in WANT or JOBS: print(JOBS[k]() or '')
