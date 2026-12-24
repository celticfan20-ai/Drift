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
    a = load('PIA22946'); save(a, 'jupiter', 'marble', 90)
    b = heal(np.rot90(load('PIA25015'), -1).copy()); save(b, 'jupiter', 'shadow', 88)
    return b.shape

JOBS = {k: v for k, v in globals().items() if k in ('jupiter',)}
for k in WANT or JOBS: print(JOBS[k]() or '')
