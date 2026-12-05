#!/usr/bin/env python3
"""Post grade for a raw Cycles panorama.  Usage: grade.py in.png out.png [--neutral]

Default (art direction, not physics): S-curve for tone separation, shadows pushed toward warm amber-brown
(standing in for the deck bounce the render under-delivers), highlights toward cream, light unsharp mask.
Far haze stays blue/violet because it is bright (the shadow push only acts on dark tones).
--neutral: sharpen only (physically based result untouched).
--mood [--mask alpha.png]: the "calm golden" look (v3). The physical render has a plain Earth-blue sky and cool grey-blue
cloud shadows (no ground bounce, Rayleigh sky). This recolours the SKY (cut out with the alpha of a film-transparent render of the
same scene: render.py --set film_transparent=True) to deep indigo overhead -> lavender -> warm tan at the horizon, keeping the real
sun glow and cirrus as brightness; and warms and lifts the cloud shadows to amber-brown with cream sunlit tops. Art direction, not physics."""
import sys
import numpy as np
from PIL import Image, ImageFilter

src, dst = sys.argv[1], sys.argv[2]
MOOD = '--mood' in sys.argv
SOFT = '--soft' in sys.argv   # input was already graded once (the shipped v2): gentler cloud pass
MASK = sys.argv[sys.argv.index('--mask') + 1] if '--mask' in sys.argv else None
im = Image.open(src).convert('RGB')
sharp = im.filter(ImageFilter.UnsharpMask(radius=1.4, percent=90, threshold=1))
if MOOD:
    from PIL import ImageFilter as IF
    a = np.asarray(im).astype(np.float32) / 255.0
    H, W = a.shape[:2]
    Wt = np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    if MASK:
        al = Image.open(MASK).convert('RGBA').split()[3].resize((W, H), Image.LANCZOS).filter(IF.GaussianBlur(max(2.0, W / 450)))
        al = np.asarray(al).astype(np.float32)[..., None] / 255.0
    else:
        al = np.ones((H, W, 1), np.float32)
    sk = 1.0 - np.clip((al - 0.12) / 0.5, 0, 1)                      # 1 = open sky
    sk = sk * sk * (3 - 2 * sk)
    if '--refine' in sys.argv:
        # the alpha came from a low-res render, so its edges are soft; snap them to the full-res image: inside a dilated sky region,
        # a pixel is sky only if it is actually blue (b - r), clouds being cream or grey-brown
        k = int(W / 130) | 1
        dil = np.asarray(Image.fromarray((sk[..., 0] * 255).astype(np.uint8)).filter(IF.MaxFilter(k))).astype(np.float32)[..., None] / 255.0
        d = a[..., 2:3] - a[..., 0:1]
        colsky = np.clip((d - 0.04) / 0.10, 0, 1)
        sk = np.where(sk > 0.97, sk, dil * colsky)
        sk = np.asarray(Image.fromarray((sk[..., 0] * 255).astype(np.uint8)).filter(IF.GaussianBlur(0.9))).astype(np.float32)[..., None] / 255.0
    def blur(x, r):
        c = x.shape[-1]
        return np.stack([np.asarray(Image.fromarray((x[..., i] * 255).astype(np.uint8)).filter(IF.GaussianBlur(r))) for i in range(c)], -1).astype(np.float32) / 255.0
    # ---- sky ----
    el = (0.5 - (np.arange(H, dtype=np.float32) + 0.5) / H) * 180.0     # degrees above the horizon, per row
    stops_el = np.array([-90, -2, 0, 4, 12, 30, 60, 90], np.float32)
    stops = np.array([[0.80, 0.62, 0.46], [0.84, 0.66, 0.48], [0.86, 0.68, 0.50], [0.74, 0.56, 0.54], [0.46, 0.36, 0.56], [0.25, 0.21, 0.50], [0.14, 0.12, 0.38], [0.09, 0.08, 0.31]], np.float32)
    grad = np.stack([np.interp(el, stops_el, stops[:, i]) for i in range(3)], -1)[:, None, :]   # H x 1 x 3
    Ls = (a * Wt).sum(-1, keepdims=True)
    big = blur(Ls, max(8, W / 32))
    wsk = blur(sk, max(8, W / 32)) + 1e-3
    low = blur(Ls * sk, max(8, W / 32)) / wsk                              # sky brightness, smooth
    row = np.array([np.median(low[y, :, 0][sk[y, :, 0] > 0.5]) if (sk[y, :, 0] > 0.5).sum() > 8 else np.nan for y in range(H)], np.float32)
    good = ~np.isnan(row)
    rowm = np.interp(np.arange(H), np.arange(H)[good], row[good]) if good.any() else np.full(H, 0.7, np.float32)
    glow = np.clip(low / rowm[:, None, None] - 1.0, 0, 3)                   # excess over the row's usual brightness = sun glow
    detail = np.clip(Ls / np.maximum(low, 1e-3) - 1.0, -0.5, 0.8)           # cirrus / fine structure
    warm = np.array([1.0, 0.72, 0.42], np.float32)
    sky_new = grad * (1 + 1.5 * glow) * (1 + 0.9 * detail) + warm * np.clip(glow, 0, 1) * 0.35
    # ---- clouds and deck ----
    sky_est = blur(a * sk, max(8, W / 32)) / wsk                            # the sky's own raw colour, to un-mix thin edges
    alc = np.clip(al, 0.15, 1.0)
    cl = np.clip((a - sky_est * (1 - al)) / alc, 0, 1)
    cl = a + (cl - a) * 0.45
    cl = np.where(al > 0.9, a, cl)
    L = (cl * Wt).sum(-1, keepdims=True)
    t = np.clip(L, 0, 1)
    L2 = L + (t * t * (3 - 2 * t) - L) * (0.0 if SOFT else 0.35)                    # a gentler S-curve than v2
    L2 = np.power(np.clip(L2, 1e-4, 1), 0.92 if SOFT else 0.78)                               # lift the shadows
    cl = cl * (L2 / np.maximum(L, 1e-4))
    L = L2
    amber = np.array([1.42, 0.90, 0.46], np.float32); amber = amber / (amber * Wt).sum()
    ws = np.clip((0.72 - L) / 0.5, 0, 1); ws = ws * ws * (3 - 2 * ws)
    k_a = 0.45 if SOFT else 0.88
    cl = cl * (1 - k_a * ws) + k_a * ws * L * amber
    mid = np.clip(1 - np.abs(L - 0.6) / 0.3, 0, 1)
    cl = cl * (1 + mid * (np.array([1.07, 1.0, 0.86], np.float32) - 1))     # take the blue out of the mid tones
    wb = np.clip((cl[..., 2:3] / np.maximum(cl[..., 0:1], 1e-3) - 1.0) / 0.3, 0, 1) * np.clip((L - 0.35) / 0.3, 0, 1)
    cl = cl * (1 + wb * (np.array([1.10, 1.0, 0.80], np.float32) - 1))      # far blue haze over the deck goes cream, not cold
    hi = np.clip((L - 0.6) / 0.4, 0, 1) ** 1.1
    cl = cl * (1 - (0.15 if SOFT else 0.45) * hi) + (0.15 if SOFT else 0.45) * hi * L * np.array([1.07, 0.99, 0.84], np.float32)
    out = sky_new * sk + cl * (1 - sk)
    g = (out * Wt).sum(-1, keepdims=True)
    out = g + (out - g) * 1.08
    sharp = Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)).filter(ImageFilter.UnsharpMask(radius=1.2, percent=70, threshold=1))
    sharp.save(dst)
    sys.exit(0)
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
