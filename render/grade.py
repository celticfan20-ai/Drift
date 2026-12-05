#!/usr/bin/env python3
"""Post grade for a raw Cycles panorama.  Usage: grade.py in.png out.png [--neutral]

Default (art direction, not physics): S-curve for tone separation, shadows pushed toward warm amber-brown
(standing in for the deck bounce the render under-delivers), highlights toward cream, light unsharp mask.
Far haze stays blue/violet because it is bright (the shadow push only acts on dark tones).
--neutral: sharpen only (physically based result untouched)."""
import sys
import numpy as np
from PIL import Image, ImageFilter

src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGB')
sharp = im.filter(ImageFilter.UnsharpMask(radius=1.4, percent=90, threshold=1))
if '--neutral' in sys.argv:
    sharp.save(dst)
    sys.exit(0)
a = np.asarray(sharp).astype(np.float32) / 255.0
W = np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
lum = (a * W).sum(-1, keepdims=True)
# S-curve on luminance (keeps hue)
t = np.clip(lum, 0, 1)
lum2 = lum + (t * t * (3 - 2 * t) - lum) * 0.6
a = a * (lum2 / np.maximum(lum, 1e-4))
lum = lum2
# warm amber shadows
w = np.clip(1.0 - lum * 1.55, 0, 1) ** 1.15
tint = np.array([1.40, 0.92, 0.50], dtype=np.float32)
tint = tint / (tint * W).sum()
a = a * (1 - 0.85 * w) + 0.85 * w * lum * tint
# cream highlights
hi = np.clip((lum - 0.62) / 0.38, 0, 1) ** 1.2
a = a * (1 - 0.35 * hi) + 0.35 * hi * lum * np.array([1.06, 0.99, 0.86], dtype=np.float32)
# saturation
g = (a * W).sum(-1, keepdims=True)
a = g + (a - g) * 1.12
Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(dst)
