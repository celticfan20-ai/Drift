"""python3 scripts/build-saturn-shadow.py <work folder> : Cassini's mosaic from Saturn's shadow, July 19, 2013 (PIA17172, NASA/JPL-Caltech/SSI), turned to stand upright on a phone. Nothing is redrawn: only its outer edge is faded into the sky.
Prints where Earth and the moons land, for the facts."""
import sys, os, numpy as np, cv2
from PIL import Image
S = sys.argv[1]; OUT = f'{os.path.dirname(os.path.abspath(__file__))}/../public/watch/places/saturn-shadow'; os.makedirs(OUT, exist_ok=True)
a = cv2.imread(f'{S}/dl/PIA17172/PIA17172.jpg')[..., ::-1].astype(np.float32); H, W = a.shape[:2]; TURN = 62.; CX, CY = 4500, 1840; FULL = (6400, 8000) # native pixels
x, y = np.meshgrid(np.arange(W), np.arange(H)); e = np.minimum(np.minimum(x, W - 1 - x) / 900, np.minimum(y, H - 1 - y) / 520); e = np.clip(e, 0, 1); a *= (e * e * (3 - 2 * e))[..., None]
c, s = np.cos(np.radians(TURN)), np.sin(np.radians(TURN))
def cut(w, h, k, cx=0, cy=0): # k: native pixels per output pixel; the middle is (cx, cy) in turned native pixels
    M = np.array([[c * k, s * k, CX + c * (cx - w * k / 2 + k / 2) + s * (cy - h * k / 2 + k / 2)], [-s * k, c * k, CY - s * (cx - w * k / 2 + k / 2) + c * (cy - h * k / 2 + k / 2)]], np.float32); src = a if k < 1.3 else cv2.GaussianBlur(a, (0, 0), k / 2.6); return cv2.warpAffine(src, M, (w, h), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_CONSTANT)
def save(im, n, q): im = np.clip(im + np.random.default_rng(2).random(im.shape[:2])[..., None] * .9, 0, 255).astype(np.uint8); Image.fromarray(im).save(f'{OUT}/{n}.webp', quality=q, method=6); print(n, im.shape, os.path.getsize(f'{OUT}/{n}.webp') // 1024, 'kB'); return im
w = 3584; h = w * FULL[1] // FULL[0]; k = FULL[0] / w; p = save(cut(w, h, k), 'photo', 88); fw, fh = 3200, 4096; save(cut(fw, fh, 1.), 'fine', 94); print('fine box', [round(v, 5) for v in (.5 - fw / 2 / FULL[0], .5 - fh / 2 / FULL[1], .5 + fw / 2 / FULL[0], .5 + fh / 2 / FULL[1])], 'size', (w, h))
def at(X, Y): dx, dy = X - CX, Y - CY; return round((dx * c - dy * s) / FULL[0] + .5, 4), round((dx * s + dy * c) / FULL[1] + .5, 4)
for n, q in dict(earth=(5526, 2530), enceladus=(1379, 2036), tethys=(3083, 2831), ball=(4500, 2000), rings=(5700, 1900), backring=(3300, 1650), ering=(4430, 700), limb=(3700, 2150), fring=(2570, 1840), glow=(4300, 2690)).items(): print(n, at(*q))
# depth: the globe a little nearer than the rings; the near side of the rings is the side that crosses in front of it
dw, dh = 512, 640; X, Y = np.meshgrid((np.arange(dw) + .5) / dw - .5, (np.arange(dh) + .5) / dh - .5); X *= FULL[0]; Y *= FULL[1]; u, v = X * c + Y * s, -X * s + Y * c; r = np.hypot(u / 3400, v / 1150); d = -v / 1150 * .5 * np.clip(1.3 - r, 0, 1) ; ball = np.clip(1.25 - np.hypot(u / 1150, (v - 50) / 1150), 0, 1) ** 1.0; d = d * (1 - ball) + .22 * ball
d = cv2.GaussianBlur(d.astype(np.float32), (0, 0), 9); Image.fromarray(np.dstack([np.clip(128 + 127 * d, 0, 255), np.full_like(d, 255), d * 0]).astype(np.uint8)).save(f'{OUT}/depth.webp', lossless=True)
