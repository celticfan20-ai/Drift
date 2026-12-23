"""Ring profile and band colours for the Saturn ride, from two Cassini natural-colour pictures (NASA/JPL/Space Science Institute).
Usage: python3 -I scripts/build-saturn.py <dir with PIA11142.jpg PIA11141.jpg> public/watch/saturn
rings.webp: 8192 x 1, colour of the sunlit face from 74,000 to 141,000 km. tau.webp: the same, how opaque (1 - exp(-tau/2)).
bands.webp: 1 x 1024, colour by latitude, north at the top."""
import sys, cv2, numpy as np
from scipy.interpolate import PchipInterpolator as P
from scipy.ndimage import gaussian_filter1d as G
src, out = sys.argv[1], sys.argv[2]
a = cv2.imread(f'{src}/PIA11142.jpg').astype(np.float32)[785:796].mean(0)
# pixel -> km, pinned to features with measured radii (Colombo, Maxwell and Dawes gaps, B edge, Encke gap, A edge, F ring)
X = [1693, 3317, 3768, 8105, 10581, 11073, 11600]; R = [77870, 87491, 90210, 117570, 133589, 136780, 140180]
X = [1000] + X + [11900]; R = [77870 - 693 * 5.92] + R + [140180 + 300 * 6.45]
N, r0, r1 = 8192, 74000, 141000
km = r0 + (np.arange(N) + .5) / N * (r1 - r0)
px = np.interp(km, P(X, R)(np.arange(1000, 11901)), np.arange(1000, 11901))
c = np.stack([np.interp(px, np.arange(a.shape[0]), G(a[:, k], .5)) for k in range(3)], 1)
c[km < 74600] = 0
g = c.mean(1)
# typical opacities by region, from Cassini star and radio occultations; brightness gives the fine structure inside each region
reg = [(74000, .06, .9), (84700, .10, 1.1), (91975, .13, 1.2), (92100, 1.0, 1.5), (99100, 1.35, 1.5), (99300, 2.0, 2.0), (104000, 2.6, 2.0), (104200, 4.2, 1.6), (110000, 4.6, 1.6), (110200, 3.0, 2.2), (117450, 2.6, 2.0), (117700, .10, 1.2), (122000, .14, 1.2), (122250, 1.0, 1.6), (124500, .62, 1.2), (133400, .50, 1.0), (133800, .58, 1.0), (136780, .62, 1.0), (137000, .08, 1.0), (141000, .08, 1.0)]
base = np.interp(km, [x[0] for x in reg], [x[1] for x in reg]); gam = np.interp(km, [x[0] for x in reg], [x[2] for x in reg])
mean = np.maximum(12, G(g, 260)); 
for lo, hi in [(74500, 91975), (91975, 117570), (117570, 122170), (122170, 136780), (136780, 141000)]:
    m = (km >= lo) & (km < hi); mean[m] = np.maximum(12, G(g[m], 260, mode='nearest'))
tau = base * np.clip(g / mean, 0, 2.2) ** gam
tau[g < 7] = 0
f = np.abs(km - 140180) < 500; tau[f] = np.clip(g[f] / 255, 0, 1) * .25
cv2.imwrite(f'{out}/rings.webp', np.clip(c, 0, 255).astype(np.uint8)[None], [cv2.IMWRITE_WEBP_QUALITY, 101])
cv2.imwrite(f'{out}/tau.webp', np.clip(255 * (1 - np.exp(-tau / 2)), 0, 255).round().astype(np.uint8)[None], [cv2.IMWRITE_WEBP_QUALITY, 101])
# bands: the middle strip of the disc, turned into latitude, the limb darkening taken out, the ring-covered part bridged
b = cv2.imread(f'{src}/PIA11141.jpg').astype(np.float32); gb = b.mean(2)
cols = np.where((gb[600:700] > 60).all(0))[0]; cx = int(cols.mean()); s = b[:, cx - 60:cx + 60].mean(1); sg = s.mean(1); ys = np.where(sg > 40)[0]; y0, y1 = ys[0], ys[-1]; cy, h = (y0 + y1) / 2, (y1 - y0) / 2
print('disc', cx, y0, y1)
lat = np.linspace(89.5, -89.5, 1024); y = cy - h * np.sin(np.radians(lat)); m = np.maximum(.12, np.cos(np.radians(lat)))
B = np.stack([np.interp(y, np.arange(b.shape[0]), s[:, k]) for k in range(3)], 1) / m[:, None] ** .42
bad = (lat < 19) & (lat > -1)                        # rings and their shadow
for k in range(3): B[bad, k] = np.interp(lat[bad][::-1], [-1.5, 19.5], [B[np.argmin(abs(lat + 1.5)), k], B[np.argmin(abs(lat - 19.5)), k]])[::-1]
for k in range(3):                                    # fade the poles to their last good colour
    for sgn in (1, -1):
        p = lat * sgn > 72; B[p, k] = B[np.argmin(abs(lat - 72 * sgn)), k] * (1 - .25 * (lat[p] * sgn - 72) / 18)
B = G(B, 1.2, axis=0); B *= 205 / np.percentile(B, 97)
cv2.imwrite(f'{out}/bands.webp', np.clip(B, 0, 255).astype(np.uint8)[:, None], [cv2.IMWRITE_WEBP_QUALITY, 101])
if len(sys.argv) > 3: cv2.imwrite(sys.argv[3], np.vstack([np.repeat(cv2.resize(c[None], (1600, 1), interpolation=cv2.INTER_AREA), 100, 0), np.repeat(cv2.resize(255 * (1 - np.exp(-tau / 2))[None, :, None].repeat(3, 2), (1600, 1), interpolation=cv2.INTER_AREA), 80, 0), np.repeat(cv2.resize(B[None], (1600, 1)), 160, 0)]))
