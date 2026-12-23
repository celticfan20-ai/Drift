"""Ground for the Earthrise scene: LRO colour (LROC WAC) and height (LOLA) from NASA's CGI Moon Kit (SVS 4720), a belt from 33.75 N to 33.75 S.
Usage: python3 -I scripts/build-moon-tiles.py <dir with the two .tif files> public/watch/moon
color/{c}-{r}.webp 512 px and high/{c}-{r}.webp 720 px, tiles of 11.25 degrees, c 0 at 180 W, r 0 at the north pole.
high = 128 + 127 (|h - low| / 5000)^0.72 with the sign of h - low, lossless (lossy blocks show up as lines under a low Sun); low.webp holds the broad heights, 16 bits in red and green, (h + 10000) * 3 metres."""
import sys, os, cv2, numpy as np
from concurrent.futures import ThreadPoolExecutor
src, out = sys.argv[1], sys.argv[2]
cv2.setNumThreads(2)
for d in ('color', 'high'): os.makedirs(f'{out}/{d}', exist_ok=True)
h = cv2.imread(f'{src}/ldem_64_uint.tif', cv2.IMREAD_UNCHANGED).astype(np.float32) * .5 - 10000   # half metres
print('height', h.shape, h.min(), h.max())
W, H = h.shape[1], h.shape[0]
pad = np.concatenate([h[:, -512:], h, h[:, :512]], 1)
low = cv2.resize(pad, None, fx=1 / 32, fy=1 / 32, interpolation=cv2.INTER_AREA); low = cv2.GaussianBlur(low, (0, 0), 1.0)[:, 16:-16]
q = np.clip((low + 10000) * 3, 0, 65535).round().astype(np.uint16); low = q.astype(np.float32) / 3 - 10000
cv2.imwrite(f'{out}/low.webp', np.dstack([np.zeros_like(q), q & 255, q >> 8]).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 101])
lp = np.concatenate([low[:, -8:], low, low[:, :8]], 1)
yy = (np.arange(H) + .5) / 32 - .5; xx = (np.arange(W) + .5) / 32 - .5 + 8
r0, r1, T = 5, 11, 720
big = cv2.remap(lp, *np.meshgrid(xx.astype(np.float32), yy[r0 * T:r1 * T].astype(np.float32)), cv2.INTER_LINEAR)
d = h[r0 * T:r1 * T] - big; del h, pad, big
v = np.clip(128 + 127 * np.sign(d) * (np.abs(d) / 5000) ** .72, 0, 255).round().astype(np.uint8); print('clipped', float((np.abs(d) > 5000).mean()), 'rms', float(d.std()))
c = cv2.imread(f'{src}/lroc_color_16bit_srgb_16k.tif', cv2.IMREAD_UNCHANGED); print('colour', c.shape, c.dtype)
c = c[r0 * 512:r1 * 512]; c = (c / 257).round().astype(np.uint8) if c.dtype == np.uint16 else c
def go(k):
    x, r = k; j = r - r0
    cv2.imwrite(f'{out}/high/{x}-{r}.webp', v[j * T:(j + 1) * T, x * T:(x + 1) * T], [cv2.IMWRITE_WEBP_QUALITY, 101])
    cv2.imwrite(f'{out}/color/{x}-{r}.webp', c[j * 512:(j + 1) * 512, x * 512:(x + 1) * 512], [cv2.IMWRITE_WEBP_QUALITY, 80])
with ThreadPoolExecutor(3) as p: list(p.map(go, [(x, r) for x in range(32) for r in range(r0, r1)]))
if len(sys.argv) > 3: cv2.imwrite(sys.argv[3], np.hstack([c[1024:1880, 12000:12800], cv2.cvtColor(v[1440:2296, 16875:17675], cv2.COLOR_GRAY2BGR)]))
