"""The Moon, on the eastern shore of Mare Crisium (17.096 N, 69.051 E), with Earth 20 degrees up over the mountains round it. The land is real: heights from NASA's Lunar Reconnaissance Orbiter and Japan's Kaguya, 59 m a pixel (fetch-usgs.py moon).
Craters and stones smaller than that are imagined, after Apollo photographs. Lit only by the ring of light round Earth, so shadows are soft and nearly 2 degrees wide. White light here; the red is put on in the app."""
from regolith import *
RAD = 1737400.; AZ = 264.; SEE = (-30, 32); FRONT, BACK, SAMPLES = (6656, 2840), (6144, 1864), 28; LAT, LON = 17.096, 69.051
def build(S, quick):
    from scipy.ndimage import map_coordinates, spline_filter
    A = np.load(f'{S}/dl/moon.npy', mmap_mode='r'); m = 2 * np.pi * RAD / 184320; r0, c0 = (22 - LAT) * 512 - .5, (LON - 60) * 512 - .5; hx = 62000.; n = 2 * int(hx / m) + 1; g = np.linspace(-hx, hx, n); X, Y = np.meshgrid(g, -g)
    H = map_coordinates(np.asarray(A, np.float32) * .5, [r0 - Y / m, c0 + X / m / np.cos(np.radians(LAT + np.degrees(Y / RAD)))], order=1, mode='nearest'); dem = Dem(spline_filter(H, 3), hx); base = float(H[n // 2, n // 2]); print('height here', base, flush=True); rg = lambda f: 1 - np.abs(2 * f - 1)
    fresh = [(-7.5, 17., 5.2), (9.5, 34., 9.), (-26., 62., 17.), (3.2, 7.6, 1.15), (31., 120., 26.)] # young craters ahead of you: to the right, ahead, radius
    a = np.radians(AZ); U, V = (lambda x, y: x * np.sin(a) + y * np.cos(a)), (lambda x, y: x * np.cos(a) - y * np.sin(a))
    def pits(x, y, px):
        z = 0.
        for size, n_, dep, sd in ((260., 3, .19, 61), (95., 4, .18, 62), (34., 4, .17, 63), (12., 4, .16, 64), (4.4, 4, .15, 65), (1.6, 4, .15, 66), (.6, 4, .14, 67), (.24, 3, .12, 68)):
            k = np.clip(1.6 - px / (size * .035), 0, 1); clear = np.clip((np.hypot(x, y) - size * .34) / (size * .4), 0, 1) if size > 5 else 1
            if (k > 0).any(): z = z + craters(x + sd, y - 2 * sd, n_, size, sd, dep, dep * .24) * k * clear
        u, v = U(x, y), V(x, y)
        for cv, cu, q in fresh: d = np.hypot(u - cu, v - cv) / q * (1 + .10 * (fbm(u / q * .9, v / q * .9, 4, 51) - .5) * 2); lump = fbm(u / q * 5, v / q * 5, 5, 52, .6, px=px / q * 5) - .5; z = z + q * np.where(d < 1, .24 * (d ** 2.2 - 1) + .06 * d ** 6 + .05 * lump * d, .06 * np.exp(-(d - 1) * 3.2) + .06 * lump * np.exp(-(d - 1) * 2.2))
        return z
    def height(x, y, px):
        R = np.hypot(x, y); z = dem(x, y) - base; far = np.clip((R - 60) / 500, 0, 1); z = z * far; hill = np.clip((np.abs(z) - 60) / 500, 0, 1) * np.clip((R - 2500) / 2500, 0, 1)
        z = z + pits(x, y, px) + 3.2 * (fbm(x / 95, y / 95, 4, 5, .42, px=px / 95) - .5) * np.clip(R / 40, .1, 1) + .10 * (fbm(x / 3.4, y / 3.4, 5, 6, .55, px=px / 3.4) - .5) + .022 * (fbm(x / .28, y / .28, 6, 7, .66, px=px / .28) - .5) # clods and dust
        return z + hill * (18 * (rg(fbm(x / 900, y / 900, 7, 74, .54, px=px / 900)) - .62) + sum(craters(x + 7 * q, y - 3 * q, 3, q, 80 + i, .13, .03) * np.clip(1.6 - px / (q * .05), 0, 1) for i, q in enumerate((2300., 1100., 520.))) + 20 * (fbm(x / 190, y / 190, 6, 75, .56, px=px / 190) - .5)) # between the real points: craters worn soft, finer than the map
    def colour(x, y, z, px, slope):
        n1 = fbm(x / 60, y / 60, 6, 41, px=px / 60); n2 = fbm(x / .4, y / .4, 4, 42, px=px / .4); g = (.30 + .16 * (n1 - .5) + .12 * (fbm(x / 1400, y / 1400, 6, 45, .6, px=px / 1400) - .5) + .10 * (n2 - .5)) * (1 + .75 * np.clip((slope - .22) / .35, 0, 1)); u, v = U(x, y), V(x, y)
        for cv, cu, q in fresh: d = np.hypot(u - cu, v - cv) / q; g = g * (1 + .30 * np.exp(-np.maximum(d - .4, 0) * 1.0) * (.3 + 1.4 * fbm(np.arctan2(v - cv, u - cu) * 5, d * .4, 4, 53))) # bright dust thrown out
        return np.stack([g * 1.03, g, g * .94], -1).reshape(-1, 3)
    o, z0 = ground(height, colour, material('dust', oren=.55, grain=(22., .008, .14)), eye=1.65, naz=2400 if quick else 6000, nr=800 if quick else 1500, near=1.25, far=2520, radius=RAD); range_(height, colour, material('hills', oren=.55, grain=(.05, 2., .08)), 2500, 60000, radius=RAD, rows=600 if quick else 2000, naz=2000 if quick else 6600)
    rng = np.random.default_rng(6); prot = [rock(80 + i, material(f'm{i}', (.38 + .035 * (i % 4),) * 3, attr=False, oren=.8, grain=(9., .02, .10)), detail=4 if quick else 5, flat=.8, rough=.24, facets=11, fine=.3) for i in range(9)]
    x, y, s = stones(rng, 14000 if quick else 90000, 1.5, 1100, .012, 1.2, .60, lambda x, y: (fbm(x / 24, y / 24, 4, 77) + .30 * rng.random(len(x))) > .56)
    for cv, cu, q in fresh: # blocks thrown out by the young craters
        k = int(70 * q ** .6); t = rng.uniform(0, 6.283, k); d = q * (.55 + 1.9 * rng.random(k) ** 1.6); u, v = cu + d * np.cos(t), cv + d * np.sin(t); w = np.minimum(q * .012 * np.maximum(rng.random(k), 1e-3) ** -.62, q * .045 + .06); ok = np.hypot(u, v) > 2.2 + 3 * w; x, y, s = np.r_[x, (u * np.sin(a) + v * np.cos(a))[ok]], np.r_[y, (u * np.cos(a) - v * np.sin(a))[ok]], np.r_[s, w[ok]]
    h = height(x[None], y[None], np.full((1, len(x)), .03))[0] - z0 - 1.65 - (x * x + y * y) / (2 * RAD); scatter(prot, np.c_[x, y, h], s, rng, sink=.26)
    sun(264.3, 20, 4.2, angle=1.9); world((.034, .034, .036)); return dict(front=((AZ - 75, AZ + 75), (-34, 30), 1.65, 0))
