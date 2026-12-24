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

def orion():
    a = load('orion'); save(size(a, 4096), 'orion', 'photo', 86); save(size(cut(a, (.32, .27, .62, .57)), 3600), 'orion', 'fine', 84)
    q = lum(quiet(a)); z = 1 - even(soft(q, 14)); z = .5 * z + .5 * even(np.hypot(*np.meshgrid(np.linspace(-1, 1, z.shape[1]) + .1, np.linspace(-1, 1, z.shape[0]) + .12))) # a bright hollow, its walls coming toward you
    save(small(soft(z, 10)), 'orion', 'depth', 92); card(a, 'orion', (.2, .2, .75, .66))
def warm(a, s): q = quiet(a).astype(np.float32); return soft(even(soft(q[..., 0] - q[..., 2], 4)), s)
def pillars():
    a = load('pillars'); save(size(a, 2365), 'pillars', 'photo', 88); save(size(cut(a, (.36, .13, .98, .56)), 3000), 'pillars', 'fine', 84)
    save(small(warm(a, 9), w=400), 'pillars', 'depth', 92); card(a, 'pillars', (.1, .14, 1, .56))
def carina():
    a = load('carina'); save(size(a, 4096), 'carina', 'photo', 86); save(size(cut(a, (.2, .1, .68, .9)), 3900), 'carina', 'fine', 84)
    y = np.linspace(0, 1, 405)[:, None]; w = warm(a, 10); save(small(np.clip(.65 * w + .45 * cv2.resize(y, (w.shape[1], w.shape[0])) - .05, 0, 1), w=600), 'carina', 'depth', 92); card(a, 'carina', (.1, .1, .75, .82))
def horsehead():
    a = load('horseir'); save(a, 'horsehead', 'photo', 90); q = quiet(a).astype(np.float32); z = even(soft(q[..., 0] - .55 * q[..., 2], 6)); save(small(soft(z, 12)), 'horsehead', 'depth', 92); card(a, 'horsehead', (.05, .05, .98, .8))
def crab():
    a, n = load('crabs'), load('crabn'); inside = cv2.morphologyEx((n.max(2) > 8).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((41, 41), np.uint8))
    line = cv2.dilate(inside, np.ones((9, 9), np.uint8)) - cv2.erode(inside, np.ones((9, 9), np.uint8)); line[8:-8, 8:-8] |= 0 # the seams where the pictures were joined show as thin lines
    m = cv2.medianBlur(a, 25); on = (line > 0) & (np.abs(a.astype(int) - m).max(2) < 60); b = np.where(cv2.dilate(on.astype(np.uint8), np.ones((3, 3), np.uint8))[..., None] > 0, m, a).astype(np.uint8)
    b = cv2.fastNlMeansDenoisingColored(b, None, 5, 8, 5, 13).astype(np.float32); b = np.clip((b - 17) * 255 / 238, 0, 255).astype(np.uint8); save(b, 'crab', 'photo', 88); h = 512; yy, xx = np.mgrid[0:h, 0:h] / h - .5; t = np.radians(-38); u, v = xx * np.cos(t) - (yy + .02) * np.sin(t), xx * np.sin(t) + (yy + .02) * np.cos(t)
    save(small(np.sqrt(np.clip(1 - (u / .47) ** 2 - (v / .36) ** 2, 0, 1))), 'crab', 'depth', 92); card(b, 'crab', (.08, .1, .95, .8))

JOBS = {k: v for k, v in globals().items() if k in ('jupiter', 'orion', 'pillars', 'carina', 'horsehead', 'crab')}
for k in WANT or JOBS: print(JOBS[k]() or '')
