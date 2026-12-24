"""python3 scripts/build-map.py <work folder> : pictures for finding your way.
public/home/globes/<world>.webp: small real globes, from the same maps the app's globes use. public/home/map.webp: the sky along the Milky Way for the star map
(galactic longitude 240 at the left edge falling to -120 at the right, latitude +42 to -42), from NASA's Deep Star Maps with the app's own bright stars on top."""
import os, sys, numpy as np, cv2
from PIL import Image
S = sys.argv[1]; R = f'{os.path.dirname(os.path.abspath(__file__))}/../public'; os.makedirs(f'{R}/home/globes', exist_ok=True)
lin = lambda a: (a / 255.) ** 2.2
def globe(name, a, lon=0, lat=8, n=176, gain=1.15):
    y, x = (np.mgrid[0:n * 3, 0:n * 3] + .5) / (n * 1.5) - 1; y = -y; r2 = x * x + y * y; z = np.sqrt(np.clip(1 - r2, 0, 1)); t = np.radians(lat); Y, Z = y * np.cos(t) + z * np.sin(t), z * np.cos(t) - y * np.sin(t); H, W = a.shape[:2]
    u = ((np.arctan2(x, Z) + np.radians(lon)) / (2 * np.pi) + .5) % 1 * W; v = (.5 - np.arcsin(np.clip(Y, -1, 1)) / np.pi) * H; c = cv2.remap(np.pad(lin(np.clip(a, 0, 255).astype(np.float32)), ((0, 0), (0, 2), (0, 0)), 'wrap'), u.astype(np.float32), v.astype(np.float32), cv2.INTER_LINEAR)
    L = np.array([-.55, .48, .68]); L = L / np.linalg.norm(L); d = np.clip(x * L[0] + y * L[1] + z * L[2], 0, 1) ** .85; c = c * d[..., None] * gain * 1.5; al = np.clip((1 - np.sqrt(r2)) * n * 1.5 / 3 + .5, 0, 1)
    c, al = cv2.resize(c, (n, n), interpolation=cv2.INTER_AREA), cv2.resize(al, (n, n), interpolation=cv2.INTER_AREA); Image.fromarray((np.dstack([np.clip(c, 0, 1) ** (1 / 2.2), al]) * 255).astype(np.uint8), 'RGBA').save(f'{R}/home/globes/{name}.webp', quality=88, method=6)
def plain(c): return np.broadcast_to(np.array(c, np.uint8), (64, 128, 3)).copy()
grey = lambda a: a.astype(np.float32).mean(-1, keepdims=True) # some maps are radar or false colour: here each world gets the colour it has to the eye
TINT = {'mercury': lambda a: grey(a) * [1.02, .97, .90], 'europa': lambda a: grey(a) * [1.05, 1., .92], 'titan': lambda a: (grey(a) * .10 + 150) * [1.28, .92, .46], 'venus': lambda a: (grey(a) * .14 + 185) * [1.12, 1.04, .84]}
for w, lon in dict(mars=-70, moon=0, jupiter=0, venus=60, mercury=20, io=180, europa=180, titan=0, saturn=0).items():
    f = f'{R}/globe/{w}-color-2k.webp'; f = f if os.path.exists(f) else f'{R}/globe/{w}-color.webp'; a = np.asarray(Image.open(f).convert('RGB')); a = TINT[w](a) if w in TINT else a; globe(w, a, lon, gain=1.6 if w in ('mercury', 'moon') else 1.1)
globe('uranus', plain((176, 214, 219))); globe('neptune', plain((164, 196, 214))) # their true colours are close: pale blue-green, Neptune a little bluer (Irwin and others, 2024)

# the sky along the Milky Way
A = np.load(f'{S}/dl/deepstar/mw16.npy', mmap_mode='r'); H, W = A.shape[:2]; w, h = 2880, 672
M = np.array([[-.0548755604, -.8734370902, -.4838350155], [.4941094279, -.4448296300, .7469822445], [-.8676661490, -.1980763734, .4559837762]]) # J2000 to galactic
l = np.radians(240 - (np.arange(w) + .5) / w * 360)[None, :]; b = np.radians(42 - (np.arange(h) + .5) / h * 84)[:, None]; g = np.stack([np.cos(b) * np.cos(l), np.cos(b) * np.sin(l), np.sin(b) * np.ones_like(l)], -1); e = g @ M
ra = np.degrees(np.arctan2(e[..., 1], e[..., 0])) % 360; dec = np.degrees(np.arcsin(e[..., 2])); small = np.stack([cv2.resize(np.asarray(A[..., i], np.float32), (4096, 2048), interpolation=cv2.INTER_AREA) for i in range(3)], -1)
c = cv2.remap(small, (((.5 - ra / 360) % 1) * 4096).astype(np.float32), ((.5 - dec / 180) * 2048).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP); c = np.clip((c - .0012) * 3.8, 0, 1)
f = np.frombuffer(open(f'{R}/watch/pleiades/stars.bin', 'rb').read(), '<f4').reshape(-1, 5); d = np.linalg.norm(f[:, :3], axis=1); m = f[:, 3] + 5 * np.log10(np.maximum(d, 1e-3) / 10);  v = f[:, :3] / np.maximum(d, 1e-6)[:, None]; k = (m < 5.2) & (d > .1); v, m, ci = v[k], m[k], f[k, 4]; p = v @ M.T
x = ((240 - np.degrees(np.arctan2(p[:, 1], p[:, 0]))) % 360) / 360 * w; y = (42 - np.degrees(np.arcsin(np.clip(p[:, 2], -1, 1)))) / 84 * h; yy, xx = np.mgrid[-7:8, -7:8]
for X, Y, mm, cc in zip(x, y, m, ci):
    i, j = int(X), int(Y)
    if 8 <= i < w - 8 and 8 <= j < h - 8:
        s = .75 + .32 * max(0, 3.2 - mm); t = np.clip(cc / 1.6, -.2, 1); tint = np.array([.82 + .18 * min(1, t + .5), .9, 1 - .42 * max(t, 0)]); c[j - 7:j + 8, i - 7:i + 8] += (np.exp(-((xx - (X - i)) ** 2 + (yy - (Y - j)) ** 2) / (2 * s * s)) * 1.3 * 10 ** (-.10 * max(mm, 0)))[..., None] * tint
Image.fromarray((np.clip(c, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(f'{R}/home/map.webp', quality=84, method=5); print('map', os.path.getsize(f'{R}/home/map.webp') // 1024, 'kB')
# the full Moon as we see it, for the phase picture on the Now page
def full_moon():
    import cv2
    t = cv2.imread('public/watch/moon/disc.webp').astype(np.float32); n = 960; y, x = np.mgrid[0:n, 0:n]; x = (x + .5) / n * 2 - 1; y = 1 - (y + .5) / n * 2; r2 = x * x + y * y; z = np.sqrt(np.clip(1 - r2, 0, 1)); lon, lat = np.arctan2(x, z), np.arcsin(np.clip(y, -1, 1))
    c = cv2.remap(t, ((lon / (2 * np.pi) + .5) * t.shape[1]).astype(np.float32), ((.5 - lat / np.pi) * t.shape[0]).astype(np.float32), cv2.INTER_CUBIC); c = np.clip(c / 255, 0, 1) ** 2.1 * 1.12 * (.80 + .20 * z[..., None]) * np.float32([.90, .97, 1.])
    c = cv2.resize(np.clip(c, 0, 1), (300, 300), interpolation=cv2.INTER_AREA); cv2.imwrite('public/home/moon.webp', (c * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 86])
full_moon()
