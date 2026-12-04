#!/usr/bin/env python3
"""Post grade for a raw Cycles panorama: gentle S-curve, warm highlights / violet-brown
shadows split tone, light unsharp mask.  Usage: grade.py in.png out.png"""
import sys
import numpy as np
from PIL import Image, ImageFilter

src, dst = sys.argv[1], sys.argv[2]
neutral = '--neutral' in sys.argv   # physically based renders: sharpen only, no colour grading
im = Image.open(src).convert('RGB')
sharp = im.filter(ImageFilter.UnsharpMask(radius=2.0, percent=60, threshold=2))
if neutral:
    sharp.save(dst)
    sys.exit(0)
a = np.asarray(sharp).astype(np.float32) / 255.0
lum = (a * [0.2126, 0.7152, 0.0722]).sum(-1, keepdims=True)
# S-curve on luminance
t = np.clip(lum, 0, 1)
curve = t * t * (3 - 2 * t)
lum2 = lum + (curve - lum) * 0.55
a = a * (lum2 / np.maximum(lum, 1e-4))
# split tone: shadows toward violet-brown, highlights toward cream
sh = np.clip(1 - lum2 * 2.2, 0, 1)
hi = np.clip(lum2 * 2.0 - 1.0, 0, 1)
a = a * (1 - sh * 0.35) + sh * 0.35 * a * np.array([1.08, 0.92, 1.05])
a = a + hi * 0.10 * np.array([0.05, 0.0, -0.06])
# saturation
g = a.mean(-1, keepdims=True)
a = g + (a - g) * 1.12
Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(dst)
