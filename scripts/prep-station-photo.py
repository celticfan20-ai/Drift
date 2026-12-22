# Builds the textures for the Station "photo" look from art/station-photo-src.jpg:
#   public/station/photo.webp  the painting with the painted lightning bolts painted out (they are added back during a flash)
#   public/station/aux.webp    R depth (parallax), G cloud-motion strength, B tower mask (billowing), A 1
#   public/station/bolts.webp  the painted bolts alone (additive layer for flashes)
# run: python3 scripts/prep-station-photo.py
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi

src = Image.open('art/station-photo-src.jpg').convert('RGB')
W, H = src.size
a = np.asarray(src).astype(np.float32) / 255

# ---- the painted Sun sits in a dark disc that reads as a hole, and two moons are painted in. Repaint all three:
# the app draws the Sun and the real moons itself. Each patch = the smooth colour around it + the cloud texture of a donor area.
def repaint(a, cx, cy, rx, ry, dx, dy, feather):
    hh, ww = a.shape[:2]
    gy, gx = np.mgrid[0:hh, 0:ww].astype(np.float32)
    d = np.hypot((gx - cx) / rx, (gy - cy) / ry)
    alpha = np.clip((1 + feather - d) / (2 * feather), 0, 1)
    alpha = alpha * alpha * (3 - 2 * alpha)
    keep = (d > 1 + feather).astype(np.float32)
    s = max(rx, ry) * 0.45
    num = np.stack([ndi.gaussian_filter(a[..., c] * keep, s) for c in range(3)], -1)
    low = num / (ndi.gaussian_filter(keep, s)[..., None] + 1e-5)
    donor = np.roll(a, (-dy, -dx), (0, 1))  # donor pixel = (x + dx, y + dy)
    detail = donor - np.stack([ndi.gaussian_filter(donor[..., c], s * 0.6) for c in range(3)], -1)
    fill = np.clip(low + detail, 0, 1)
    return a * (1 - alpha[..., None]) + fill * alpha[..., None]

a = repaint(a, 1750, 512, 182, 150, -430, -15, 0.28)  # the dark disc and the point Sun
a = repaint(a, 1409, 86, 24, 24, -70, 6, 0.3)         # large painted moon
a = repaint(a, 1468, 175, 10, 10, -30, 4, 0.4)        # small painted moon
lum = a @ np.array([0.3, 0.55, 0.15], np.float32)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
y, x = yy / H, xx / W
ss = lambda a0, a1, v: np.clip((v - a0) / (a1 - a0), 0, 1) ** 2 * (3 - 2 * np.clip((v - a0) / (a1 - a0), 0, 1))

# ---- painted bolts: bright and cool / purple, in the lower left
reg = (x < 0.21) & (y > 0.78) & (y < 0.96)
bolt = reg & (((a[..., 2] > a[..., 0] + 0.06) & (lum > 0.42)) | ((a[..., 0] > 0.55) & (a[..., 2] > 0.6) & (a[..., 1] < 0.55)))
bolt = ndi.binary_dilation(bolt, iterations=3)
w = (~bolt).astype(np.float32)
num = np.stack([ndi.gaussian_filter(a[..., c] * w, 9) for c in range(3)], -1)
den = ndi.gaussian_filter(w, 9)[..., None] + 1e-4
fill = num / den
base = np.where(bolt[..., None], fill, a)
layer = np.clip(a - base, 0, 1) * bolt[..., None]
layer = np.clip(layer * 1.6, 0, 1)

# ---- masks. texture detail = towers (cauliflower) vs smooth sky and streaks
hp = np.abs(lum - ndi.gaussian_filter(lum, 2.5))
det = ndi.gaussian_filter(hp, 24)
det = det / np.percentile(det, 99)
tower = ss(0.22, 0.55, det) * ss(0.28, 0.42, y)
tower = ndi.gaussian_filter(tower, 8)
deck = ss(0.80, 0.90, y)
motion = (1 - tower * 0.9) * (1 - deck * 0.85)
motion *= 0.30 + 0.70 * ss(0.78, 0.30, y)
motion = ndi.gaussian_filter(motion, 4)
depth = np.clip(ss(0.45, 0.97, y) * 0.62 + tower * 0.38, 0, 1)

def save(arr, path, **kw):
    Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8)).save(path, 'WEBP', **kw)
save(base, 'public/station/photo.webp', quality=90, method=6)
half = (W // 2, H // 2)
aux = np.stack([depth, motion, tower, np.ones_like(depth)], -1)
Image.fromarray((aux * 255).astype(np.uint8), 'RGBA').resize(half, Image.BILINEAR).save('public/station/aux.webp', 'WEBP', lossless=True)
# the bolts only live in a small box: crop it (x 0..0.21, y 0.78..0.96) to keep the file tiny
bx0, bx1, by0, by1 = 0, int(0.21 * W), int(0.78 * H), int(0.96 * H)
Image.fromarray((layer[by0:by1, bx0:bx1] * 255).astype(np.uint8)).save('public/station/bolts.webp', 'WEBP', quality=92)
print('size', W, H, 'bolt box', bx0, bx1, by0, by1, 'bolt px', int(bolt.sum()))

# ---- cloud cover for the "Accurate" colours: 1 = cloud, 0 = open sky (which the app then computes itself).
# Cloud = darker than the glowing sky, or textured, or a tower, or at and below the horizon.
soft = ndi.gaussian_filter(lum, 5)
cover = np.maximum.reduce([ss(0.66, 0.40, soft), ss(0.16, 0.50, ndi.gaussian_filter(hp, 9) / np.percentile(hp, 99) * 3.0), tower, ss(0.66, 0.74, y)])
cover = ndi.gaussian_filter(cover, 5)
Image.fromarray((np.clip(cover, 0, 1) * 255).astype(np.uint8)).resize(half, Image.BILINEAR).save('public/station/cloud.webp', 'WEBP', quality=90, method=6)
