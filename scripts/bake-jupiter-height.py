#!/usr/bin/env python3
"""Fake cloud height for the Jupiter globe, derived from the colour map's luminance.
bright, low-saturation cloud = high (ammonia ice); dark, orange cloud = low (deep).
Reads public/globe/jupiter-color.webp, writes public/globe/jupiter-height.webp (2048x1024, gray).
GRS_UV is where the Great Red Spot sits in the stored (vertically flipped) map; check with --debug."""
import sys, numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import gaussian_filter
GRS_UV = (0.368, 0.383)
im = Image.open('public/globe/jupiter-color.webp').convert('RGB').resize((2048, 1024), Image.LANCZOS)
a = np.asarray(im).astype(np.float32) / 255
lum = a @ np.array([0.299, 0.587, 0.114], np.float32)
sat = (a.max(2) - a.min(2)) / np.maximum(a.max(2), 1e-3)
h = 0.7 * lum + 0.3 * (1 - sat)
lo, hi = np.percentile(h, [2, 98]); h = np.clip((h - lo) / (hi - lo), 0, 1)
h = gaussian_filter(h, 1.1, mode=('nearest', 'wrap'))
H, W = h.shape
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
cx, cy = GRS_UV[0] * W, GRS_UV[1] * H
if '--debug' in sys.argv:
    red = a[..., 0] - a[..., 2]; red[:H//4] = 0; red[3*H//4:] = 0
    y, x = np.unravel_index(np.argmax(gaussian_filter(red, 8)), red.shape); print('reddest at uv', x / W, y / H)
# Great Red Spot: a raised dome with a swirling collar (ring) around it
dx, dy = (xx - cx) / 44, (yy - cy) / 28
r = np.sqrt(dx * dx + dy * dy); th = np.arctan2(dy, dx)
dome = 0.32 * np.exp(-(r / 0.8) ** 2)
collar = 0.22 * np.exp(-((r - 1.25) / 0.28) ** 2) * (0.75 + 0.25 * np.sin(3 * th + 5 * r))
h = np.clip(h + dome + collar, 0, 1.2)
# the poles are hazy and low
lat = np.abs((yy / H - 0.5) * 180)
h = h * (1 - 0.5 * np.clip((lat - 60) / 25, 0, 1)) + 0.0
h = (h / h.max() * 255).astype(np.uint8)
Image.fromarray(h, 'L').save('public/globe/jupiter-height.webp', quality=88, method=6)
print('ok')
