# Packs the raw bake into the greyscale .webp files the app loads. run: python3 scripts/station-sky/pack.py <bakeDir> [towers|deck]
#   public/station/sky/<layer>-<channel>.webp   4096 wide: light from e, n, w, s and up; sky = open sky; a = cover; d = log2(km) / 10
#   public/station/sky/<layer>-hd.webp          8192 wide: fine light and shade (0.5 = none); towers also get an 8192 cover, -ha
import json, os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, label, median_filter
src, out = sys.argv[1], 'public/station/sky'
os.makedirs(out, exist_ok=True)
def save(a, name, q):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).convert('RGB').save(f'{out}/{name}.webp', quality=q, method=4)
def blur(x, s):
    if s < 12: return gaussian_filter(x, s, mode=('nearest', 'wrap'))
    h, w = x.shape  # a wide blur loses nothing at an eighth of the size
    y = gaussian_filter(x.reshape(h // 8, 8, w // 8, 8).mean((1, 3)), s / 8, mode=('nearest', 'wrap'))
    return np.asarray(Image.fromarray(y).resize((w, h), Image.BILINEAR))
def fill(x, a):  # carry cloud values outwards past the edge so blending never picks up black
    v, w = x * a, a.copy()
    r = np.where(a > 0.5, x, 0); done = (a > 0.5).astype(np.float32)
    for s in (1.5, 4, 12, 40, 120):
        bw = blur(w, s); bv = blur(v, s) / np.maximum(bw, 1e-6)
        k = (1 - done) * np.clip(bw * 8, 0, 1); r += k * bv; done += k
    return r + (1 - done) * 0.4
for name in sys.argv[2:] or ('towers', 'deck'):
    j = json.load(open(f'{src}/{name}.json')); w, h = j['w'], j['h']
    A, B = [np.fromfile(f'{src}/{name}-{i}.raw', np.uint8).reshape(h, w, 4).astype(np.float32) / 255 for i in (0, 1)]
    a = B[..., 2]
    if name == 'towers':  # drop crumbs of cloud floating free of any tower
        lab, n = label(a > 0.08)
        size = np.bincount(lab.ravel()); keep = size >= 30000; keep[0] = True
        a = np.where(gaussian_filter((~keep[lab]).astype(np.float32), 2) > 0.02, 0, a).astype(np.float32)
    half = lambda x: x.reshape(h // 2, 2, w // 2, 2).mean((1, 3))
    ah = half(a)
    ch = {'e': A[..., 0], 'n': A[..., 1], 'w': A[..., 2], 's': A[..., 3], 'up': B[..., 0], 'sky': B[..., 1], 'd': B[..., 3]}
    for k, x in ch.items():
        lo = median_filter(half(x * a) / np.maximum(ah, 1e-3), 3, mode='wrap')
        ch[k] = fill(lo, np.where(ah > 0.02, ah, 0))
        save(ch[k], f'{name}-{k}', 84 if k != 'd' else 80)
    save(ah, f'{name}-a', 88)
    # detail the half-size channels lose: how much brighter or darker each full-size point is than its surroundings
    y = median_filter((B[..., 0] * 0.5 + A[..., 0:4].sum(-1) * 0.125), 3, mode='wrap')
    m = np.maximum(a, 1e-3); loc = blur(y * a, 2.2) / np.maximum(blur(m, 2.2), 1e-3)
    save(0.5 + 1.5 * np.where(a > 0.3, y / np.maximum(loc, 0.03) - 1, 0), f'{name}-hd', 78)
    if name == 'towers': save(blur(a, 0.6), 'towers-ha', 86)
print(sum(os.path.getsize(f'{out}/{f}') for f in os.listdir(out)) // 1024, 'KB')
