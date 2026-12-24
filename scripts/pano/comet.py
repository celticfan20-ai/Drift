"""Comet 67P/Churyumov-Gerasimenko: in Hapi, the smooth neck between the two lobes, at the foot of the Hathor cliffs (about 900 m high, set of straight fractures crossed by layers, after Rosetta's OSIRIS and NAVCAM pictures).
Boulder strings, dust ripples and fractured cliff follow those pictures; this exact ground is imagined. The real surface is as dark as charcoal: the picture is brightened."""
from regolith import *
RAD = 2600.; SEE = (-26, 44); AZ = 30.; FRONT, BACK, SAMPLES = (5632, 3080), (4608, 1791), 26
def build(S, quick):
    a = np.radians(62.); U, V = (lambda x, y: x * np.sin(a) + y * np.cos(a)), (lambda x, y: x * np.cos(a) - y * np.sin(a)); rg = lambda a_, b_, o, sd, size=1e9, px=0: 1 - np.abs(2 * fbm(a_, b_, o, sd, .5, px=3.2 * px / size) - 1)
    def cliff(x, y, px):
        u, v = U(x, y), V(x, y); edge = 330 + .0011 * v * v + 170 * (fbm(v / 420 + 3, u * 0 + 2, 5, 11, .5) - .5); t = (u - edge) / 400; H = 780 * (.72 + .56 * fbm(v / 520 + 5, u * 0, 4, 18)) * np.clip(1.35 - np.abs(v + 60) / 1500, .15, 1); w = 60 * (fbm(u / 160, v / 160, 4, 24) - .5); body = np.clip(t * 5, 0, 1) * np.clip((1.3 - t) * 4, 0, 1)
        spur = rg((v + w) / 210, (u - .4 * v) / 520, 4, 25, 210, px); rough = rg((v + .5 * w + .3 * u) / 62, u / 48, 5, 26, 58, px); crag = rg((v - .4 * u) / 17, u / 13, 5, 27, 16, px); k = np.clip(t + body * (.24 * (spur - .72) + .13 * (rough - .7) + .045 * (crag - .7)), 0, 1.); z = np.where(k < .2, .2 * (k / .2) ** 1.6 * .5, .1 + (k - .2) * 1.125)
        s = z * 13 + 1.1 * fbm(v / 260, u / 260, 4, 28); st = np.floor(s) + np.clip((s - np.floor(s)) * 2.1 - .55, 0, 1); z = z + body * .75 * (st - s) / 13 * np.clip(2 * fbm(v / 130, z * 4, 3, 29) - .2, 0, 1); return H * np.clip(z, 0, 1.03), k # layers, stepping back as they rise
    def height(x, y, px):
        u, v = U(x, y), V(x, y); R = np.hypot(x, y); c, k = cliff(x, y, px); f = np.clip(1 - k * 5, 0, 1); z = c + 1.5 * (fbm(x / 26, y / 26, 6, 5, .5, px=px / 26) - .5) + 9 * (fbm(x / 170, y / 170, 5, 6, .5, px=px / 170) - .5) * np.clip(R / 60, 0, 1)
        q = (x * .86 + y * .5) / 2.3 + 1.6 * fbm(x / 8, y / 8, 4, 31); rip = (1 - np.abs(((q % 1) ** .75) * 2 - 1)) ** 1.35 * .17 * np.clip(3 * fbm(x / 15 + 4, y / 15, 3, 32) - .80, 0, 1); z = z + f * rip * np.clip(1.4 - px / .5, 0, 1)
        z = z + .035 * (fbm(x / .5, y / .5, 5, 35, px=px / .5) - .5) * f + .16 * (fbm(x / 3.4, y / 3.4, 5, 37, px=px / 3.4) - .5) * f
        hills = 170 * np.clip(fbm(x / 520 + 9, y / 520, 6, 36, .52, px=px / 520) - .42, 0, 1) * np.clip((R - 160) / 500, 0, 1) * (1 - np.clip(k * 9, 0, 1)); return z + hills * 1.4
    def colour(x, y, z, px, slope):
        n = fbm(x / 7, y / 7, 6, 41, px=px / 7); n2 = fbm(x / .35, y / .35, 4, 42, px=px / .35); far = fbm(x / 120, y / 120, 5, 43, px=px / 120); g = .24 + .10 * (n - .5) + .08 * (n2 - .5) + .10 * (far - .5); rock_ = np.clip((slope - .5) * 1.6, 0, 1); g = g * (1 - .22 * rock_); ice = np.clip((fbm(x / 38 + 4, y / 38, 5, 45, px=px / 38) - .70) * 9, 0, 1) * rock_; g = np.clip(g, .1, .4)
        return np.moveaxis(np.stack([g * 1.045 + ice * .20, g + ice * .23, g * .93 + ice * .27]), 0, -1).reshape(-1, 3)
    o, z0 = ground(height, colour, material('dust', oren=.8, grain=(22., .006, .13)), eye=1.65, naz=2400 if quick else 6000, nr=900 if quick else 1900, near=1.25, far=2400, radius=RAD)
    rng = np.random.default_rng(67); prot = [rock(300 + i, material(f'm{i}', (.225 + .03 * (i % 4), .214 + .03 * (i % 4), .198 + .028 * (i % 4)), attr=False, oren=.7, grain=(7., .035, .16)), detail=4 if quick else 5, flat=.8, rough=.30, facets=8) for i in range(9)]
    x, y, s = stones(rng, 12000 if quick else 40000, 1.7, 620, .018, 9., .62, lambda x, y: (fbm(x / 28, y / 28, 4, 77) + .36 * rng.random(len(x)) + .16 * np.clip((U(x, y) - 90) / 200, 0, 1)) > .62); near = np.hypot(x, y) < 14; s = np.where(near, np.minimum(s, .75), s); h = height(x[None], y[None], np.full((1, len(x)), .04))[0] - z0 - 1.65 - (x * x + y * y) / (2 * RAD); scatter(prot, np.c_[x, y, h], s, rng, sink=.18)
    # the cliff itself is broken rock: blocks of every size, bedded into the face
    m = 42000 if quick else 60000; big = [rock(340 + i, material(f'b{i}', (.235 + .035 * (i % 4), .224 + .034 * (i % 4), .206 + .032 * (i % 4)), attr=False, oren=.75, grain=(1.1, .30, .22)), detail=5 if quick else 6, flat=.86, rough=.42, facets=7) for i in range(9)]
    u, v = rng.uniform(250, 900, m), rng.uniform(-1300, 900, m); xb, yb = u * np.sin(a) - 0 * v + v * np.cos(a), u * np.cos(a) - v * np.sin(a); c, k = cliff(xb[None], yb[None], np.full((1, m), 6.)); size = np.clip(5.5 * rng.pareto(1.35, m) + 5, 5, 74); ok = (k[0] > .035) & (rng.random(m) < np.where(k[0] < .16, .8, 1)) & (np.hypot(xb, yb) > 5 * size)
    xb, yb, size = xb[ok], yb[ok], size[ok]; h = height(xb[None], yb[None], np.full((1, len(xb)), 6.))[0] - z0 - 1.65 - (xb * xb + yb * yb) / (2 * RAD); scatter(big, np.c_[xb + .22 * size * np.sin(a), yb + .22 * size * np.cos(a), h], size, rng, tilt=.8, sink=.34)
    sun(322, 21, 4.6, angle=.3); world((.0085, .009, .010)); return dict(front=((AZ - 75, AZ + 75), (-34, 48), 1.65, 0))
