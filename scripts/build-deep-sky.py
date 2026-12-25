"""python3 scripts/build-deep-sky.py <work folder> : the Milky Way for the desert, from NASA's Deep Star Maps 2020 (milkyway_2020_16k.exr: 1.7 billion stars measured by ESA's Gaia, without the brightest, which the app draws itself).
core.webp: the bright middle, RA 225-315, dec -62 to +28. north.webp: the band through Cygnus, RA 255-345, dec 10 to 70. west.webp: the emptier sky to the right of it, RA 155-245, dec -45 to 15. sky.webp: all of it, small and without grain, for the rest. Needs pip install OpenEXR. Stored as the fourth root, so faint light survives."""
import os, sys, numpy as np
import cv2; from PIL import Image
S = sys.argv[1]; OUT = f'{os.path.dirname(os.path.abspath(__file__))}/../public/watch/places/desert'; os.makedirs(OUT, exist_ok=True); half = f'{S}/dl/deepstar/mw16.npy'
if not os.path.exists(half): import OpenEXR; ch = OpenEXR.File(f'{S}/dl/deepstar/milkyway_2020_16k.exr').channels(); a = ch['RGB'].pixels if 'RGB' in ch else (ch['RGBA'].pixels[..., :3] if 'RGBA' in ch else np.dstack([ch[k].pixels for k in 'RGB'])); np.save(half, a.astype(np.float16)); del a, ch
A = np.load(half, mmap_mode='r'); H, W = A.shape[:2]; X = lambda ra: ((.5 - ra / 360) % 1) * W; Y = lambda dec: (.5 - dec / 180) * H
T = float(os.environ.get('TOP', .16)); enc = lambda c: (np.clip(c / T, 0, 1) ** .25 * 255 + np.random.default_rng(1).random(c.shape[:2])[..., None]).clip(0, 255).astype(np.uint8)
def save(c, n, q): Image.fromarray(enc(c)).save(f'{OUT}/{n}.webp', quality=q, method=5); print(n, c.shape, os.path.getsize(f'{OUT}/{n}.webp') // 1024, 'kB', np.percentile(c, [1, 50, 90, 99, 99.9, 100]).round(4))
x0, x1, y0, y1 = int(X(315)), int(X(225)), int(Y(28)), int(Y(-62)); c = np.asarray(A[y0:y1, x0:x1], np.float32) if x0 < x1 else np.concatenate([np.asarray(A[y0:y1, x0:], np.float32), np.asarray(A[y0:y1, :x1], np.float32)], 1); print('raw', c.shape); core = cv2.resize(c, (3072, 3072), interpolation=cv2.INTER_AREA); save(core, 'core', 86)
if len(sys.argv) > 2: cv2.imwrite(sys.argv[2], cv2.resize((np.clip(core[..., ::-1] * float(os.environ.get('G', 2.2)), 0, 1) ** (1 / 2.2) * 255).astype(np.uint8), (1500, 1500), interpolation=cv2.INTER_AREA))
def panel(n, r0, r1, d1, d0):
    x0, x1, y0, y1 = int(X(r0)), int(X(r1)), int(Y(d1)), int(Y(d0)); c = np.asarray(A[y0:y1, x0:x1], np.float32) if x0 < x1 else np.concatenate([np.asarray(A[y0:y1, x0:], np.float32), np.asarray(A[y0:y1, :x1], np.float32)], 1); save(cv2.resize(c, (3072, 2048), interpolation=cv2.INTER_AREA), n, 86)
panel('north', 345, 255, 70, 10); panel('west', 245, 155, 15, -45)
m = np.stack([cv2.resize(np.asarray(A[..., i], np.float32), (2048, 1024), interpolation=cv2.INTER_AREA) for i in range(3)], -1); m = np.concatenate([m[:, -16:], m, m[:, :16]], 1); m = np.minimum(m, 1.6 * np.dstack([cv2.medianBlur(m[..., i].copy(), 5) for i in range(3)])); save(cv2.GaussianBlur(m, (0, 0), 1.5)[:, 16:-16], 'sky', 92)
