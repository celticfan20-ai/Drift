"""Jupiter for the Watch scene: Cassini's map (PIA07782, NASA/JPL/Space Science Institute, 0.1 degree a dot) with finer swirls grown by its own flow.
A stream function is read from the map (clouds line up along the flow), the measured winds shear it, and the map plus fine noise is carried along it for a while.
Usage: python3 -I scripts/build-jupiter-tiles.py <PIA07782.jpg> public/watch/jupiter [preview.png: only two samples]     tiles {c}-{r}.webp, 11.25 degrees, 384 px; base.webp 2048 x 1024"""
import sys, os, cv2, numpy as np
from concurrent.futures import ThreadPoolExecutor
src, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True); cv2.setNumThreads(1)
m = cv2.imread(src).astype(np.float32)[:1800, :3600] / 255
W, H = 12288, 6144
def up(a, w, h, P=24):  # wraps round the planet
    b = np.concatenate([a[:, -P:], a, a[:, :P]], 1); k = w / a.shape[1]; q = cv2.resize(b, (int(round(b.shape[1] * k)), h), interpolation=cv2.INTER_CUBIC); s = int(round(P * k)); return q[:, s:s + w]
def blur(a, s, sy=None): P = int(4 * s) + 8; b = np.concatenate([a[:, -P:], a, a[:, :P]], 1); return cv2.GaussianBlur(b, (0, 0), s, sigmaY=sy or s)[:, P:-P]
# flow on a half-size grid, in dots of the big map per step
w2, h2 = W // 4, H // 4; g = up(cv2.cvtColor(m, cv2.COLOR_BGR2GRAY), w2, h2); lat = np.linspace(90, -90, h2, dtype=np.float32)[:, None]
rng = np.random.default_rng(5)
def noise(w, h, s): n = blur(rng.standard_normal((h, w)).astype(np.float32), s); return n / n.std()
zon = g.mean(1, keepdims=True); eddy = blur(g - zon, 2.2) - blur(g - zon, 26); eddy /= eddy.std()
pol = np.clip((np.abs(lat) - 38) / 25, 0, 1)
def lens(w, h, s, k): n = blur(rng.standard_normal((h, w)).astype(np.float32), s * k, s); return n / n.std()
act = blur(np.abs(g - blur(g, 4.5)), 14); act = np.clip(act / np.percentile(act, 75), .35, 1.5)          # busy where the real clouds are busy
lon = np.linspace(-180, 180, w2, dtype=np.float32)[None]; gx, gy = (lon + 48.3) / 10.5, (lat + 20.8) / 5.6; rs = np.exp(-(gx * gx + gy * gy) ** 2 * .9)   # the Great Red Spot: one slow whirl, calm inside
wild = (lens(w2, h2, 4.2, 2.6) * 2.6 + lens(w2, h2, 9, 2.4) * 4.2) * (1 - pol) + (noise(w2, h2, 4.6) * 3.4 + noise(w2, h2, 11) * 8.5) * pol + noise(w2, h2, 2.4) * .6
psi = eddy * 5.0 * (1 - .75 * rs) + wild * act * (1 - .88 * rs) - 24 * np.exp(-(gx * gx + gy * gy) * .8)
uu = np.gradient(psi, axis=0); vv = -np.gradient(psi, axis=1); print('flow', uu.std(), vv.std())
band = np.gradient(cv2.GaussianBlur(zon, (0, 0), 5), axis=0); jet = cv2.GaussianBlur(np.sign(lat) * band, (0, 0), 3); jet = jet / np.abs(jet).max() * (1 - pol) * 3.2
edge = np.clip((90 - np.abs(lat)) / 8, 0, 1); uu = (uu + jet * (1 - rs)) * edge; vv = vv * edge
P2 = 40; pad = lambda a: np.concatenate([a[:, -P2:], a, a[:, :P2]], 1).astype(np.float32)
UV = pad(np.dstack([uu, vv])); G = 2048; grain = np.dstack([noise(G, G, s) for s in (1.1, 3.2, 8.0)]) @ np.array([.9, 1.0, .8], np.float32)
grain = np.pad(grain, 4, mode='wrap').astype(np.float32); MP = np.concatenate([m[:, -8:], m, m[:, :8]], 1); STEPS, K = 44, 1.0
gb = pad(g[..., None])[..., 0]; loc = cv2.GaussianBlur(np.abs(gb - cv2.GaussianBlur(gb, (0, 0), 4.5)), (0, 0), 5.5)
def render(x0, x1, y0, y1):
    X, Y = np.meshgrid(np.arange(x0 - .25, x1 - .25, .5, dtype=np.float32), np.arange(y0 - .25, y1 - .25, .5, dtype=np.float32)); # twice as fine, then averaged: thin filaments stay smooth
    ax, ay = X.copy(), Y.copy(); lic = np.zeros(X.shape, np.float32); tot = 0
    small = lambda a, x, y: cv2.remap(a, ((x % W) + .5) / 4 - .5 + P2, (y + .5) / 4 - .5, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    for i in range(STEPS):
        q = small(UV, ax, ay); ax = ax - K * q[..., 0]; ay = np.clip(ay - K * q[..., 1], 0, H - 1)
        k = 1. if i < 26 else .7; lic += k * cv2.remap(grain, ax % G + 4, ay % G + 4, cv2.INTER_LINEAR); tot += k * k
        if i == 24: mx, my = ax, ay
    lic /= tot ** .5 * 2.3
    f = lambda x, y: cv2.remap(MP, ((x % W) + .5) * 3600 / W - .5 + 8, (y + .5) * 1800 / H - .5, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    c = f(X, Y) * .45 + f(mx, my) * .55; d = lic[..., None]; amp = np.clip(.018 + small(loc, X, Y)[..., None] * 1.15, 0, .085)
    c = c * (1 + d * amp * 1.5) + d * amp * np.array([-.05, .0, .06], np.float32); c = cv2.resize(c, (x1 - x0, y1 - y0), interpolation=cv2.INTER_AREA); c = c + (c - cv2.GaussianBlur(c, (0, 0), 3)) * .5
    return (np.clip(c, 0, 1) * 255).round().astype(np.uint8)
if len(sys.argv) > 3: cv2.imwrite(sys.argv[3], np.hstack([render(4100, 4900, 3450, 4350), render(6000, 6800, 1300, 2200)])); sys.exit()
T = W // 32; base = np.zeros((1024, 2048, 3), np.uint8)
def go(k):
    x, r = k; e = 8; im = render(x * T - e, (x + 1) * T + e, r * T - e, (r + 1) * T + e)[e:-e, e:-e]
    cv2.imwrite(f'{out}/{x}-{r}.webp', im, [cv2.IMWRITE_WEBP_QUALITY, 78]); base[r * 64:(r + 1) * 64, x * 64:(x + 1) * 64] = cv2.resize(im, (64, 64), interpolation=cv2.INTER_AREA)
with ThreadPoolExecutor(4) as p: list(p.map(go, [(x, r) for x in range(32) for r in range(16)]))
cv2.imwrite(f'{out}/base.webp', base, [cv2.IMWRITE_WEBP_QUALITY, 88])
