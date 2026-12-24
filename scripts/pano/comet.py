"""Comet 67P/Churyumov-Gerasimenko: in Hapi, the smooth neck between the two lobes, at the foot of the Hathor cliffs (about 900 m high, set of straight fractures crossed by layers, after Rosetta's OSIRIS and NAVCAM pictures).
Boulder strings, dust ripples and fractured cliff follow those pictures; this exact ground is imagined. The real surface is as dark as charcoal: the picture is brightened."""
from regolith import *
import core
RAD = 2600.; SEE = (-26, 44); AZ = 30.; FRONT, BACK, SAMPLES = (5632, 3080), (4608, 1791), 26
def build(S, quick):
    a = np.radians(62.); U, V = (lambda x, y: x * np.sin(a) + y * np.cos(a)), (lambda x, y: x * np.cos(a) - y * np.sin(a)); rg = lambda a_, b_, o, sd, size=1e9, px=0: 1 - np.abs(2 * fbm(a_, b_, o, sd, .5, px=3.2 * px / size) - 1)
    foot = lambda v: 330 + .0011 * v * v + 170 * (fbm(v / 420 + 3, v * 0 + 2, 5, 11, .5) - .5); tallness = lambda v: 780 * (.72 + .56 * fbm(v / 520 + 5, v * 0, 4, 18)) * np.clip(1.35 - np.abs(v + 60) / 1500, .15, 1)
    def cliff(x, y, px): # only the slope of fallen dust at the foot of the wall
        u, v = U(x, y), V(x, y); t = np.clip((u - foot(v) + 120) / 170, 0, 1); return 34 * t ** 1.7, np.clip(t * .19, 0, 1)
    def height(x, y, px):
        u, v = U(x, y), V(x, y); R = np.hypot(x, y); c, k = cliff(x, y, px); f = np.clip(1 - k * 5, 0, 1); z = c + 1.5 * (fbm(x / 26, y / 26, 6, 5, .5, px=px / 26) - .5) + 9 * (fbm(x / 170, y / 170, 5, 6, .5, px=px / 170) - .5) * np.clip(R / 60, 0, 1)
        q = (x * .86 + y * .5) / 2.3 + 1.6 * fbm(x / 8, y / 8, 4, 31); rip = (1 - np.abs(((q % 1) ** .75) * 2 - 1)) ** 1.35 * .17 * np.clip(3 * fbm(x / 15 + 4, y / 15, 3, 32) - .80, 0, 1); z = z + f * rip * np.clip(1.4 - px / .5, 0, 1)
        z = z + .035 * (fbm(x / .5, y / .5, 5, 35, px=px / .5) - .5) * f + .16 * (fbm(x / 3.4, y / 3.4, 5, 37, px=px / 3.4) - .5) * f
        hills = 170 * np.clip(fbm(x / 520 + 9, y / 520, 6, 36, .52, px=px / 520) - .42, 0, 1) * np.clip((R - 160) / 500, 0, 1) * (1 - np.clip(k * 9, 0, 1)) * (u < foot(v) - 60); return z + hills * 1.4
    def colour(x, y, z, px, slope):
        n = fbm(x / 7, y / 7, 6, 41, px=px / 7); n2 = fbm(x / .35, y / .35, 4, 42, px=px / .35); far = fbm(x / 120, y / 120, 5, 43, px=px / 120); g = .24 + .10 * (n - .5) + .08 * (n2 - .5) + .10 * (far - .5); rock_ = np.clip((slope - .5) * 1.6, 0, 1); g = g * (1 - .22 * rock_); ice = np.clip((fbm(x / 38 + 4, y / 38, 5, 45, px=px / 38) - .70) * 9, 0, 1) * rock_; g = np.clip(g, .1, .4)
        return np.moveaxis(np.stack([g * 1.045 + ice * .20, g + ice * .23, g * .93 + ice * .27]), 0, -1).reshape(-1, 3)
    o, z0 = ground(height, colour, material('dust', oren=.8, grain=(22., .006, .13)), eye=1.65, naz=2400 if quick else 6000, nr=900 if quick else 1900, near=1.25, far=2400, radius=RAD)
    rng = np.random.default_rng(67); prot = [rock(300 + i, material(f'm{i}', (.225 + .03 * (i % 4), .214 + .03 * (i % 4), .198 + .028 * (i % 4)), attr=False, oren=.7, grain=(7., .035, .16)), detail=4 if quick else 5, flat=.8, rough=.30, facets=8) for i in range(9)]
    x, y, s = stones(rng, 12000 if quick else 40000, 1.7, 620, .018, 9., .62, lambda x, y: (fbm(x / 28, y / 28, 4, 77) + .36 * rng.random(len(x)) + .16 * np.clip((U(x, y) - 90) / 200, 0, 1)) > .62); near = np.hypot(x, y) < 14; s = np.where(near, np.minimum(s, .75), s); h = height(x[None], y[None], np.full((1, len(x)), .04))[0] - z0 - 1.65 - (x * x + y * y) / (2 * RAD); scatter(prot, np.c_[x, y, h], s, rng, sink=.18)
    # the cliff: a wall of layered rock cut by joints into blocks of every size
    sink_ = lambda x, y: (x * x + y * y) / (2 * RAD)
    def place(v, s): H = tallness(v); q = s / H; over = np.clip(q - 1, 0, 9); u = foot(v) + .20 * np.minimum(s, H) + H * 2.2 * over; return u * np.sin(a) + v * np.cos(a), u * np.cos(a) - v * np.sin(a), np.minimum(s, H + .05 * H * over) - z0 - 1.65 + 8, -np.sin(a), -np.cos(a)
    def relief(v, s):
        w = 60 * (fbm(v / 160, s / 160, 4, 24) - .5); big = 120 * (rg((v + w) / 230, s / 1500, 4, 25) - .62) + 60 * (rg((v + .35 * s + w) / 120, s / 420, 4, 26) - .62); q = s / 62 + 1.2 * fbm(v / 300, s / 300, 4, 28); f = q - np.floor(q); ledge = 17 * (np.clip(f * 5, 0, 1) - f) * np.clip(3 * fbm(v / 150, s / 60, 4, 29) - .9, 0, 1)
        b1, n1, c1 = blocks(v, s, 58, .5, 5, .40, .30); b2, n2, c2 = blocks(v + .3 * b1, s, 19, .5, 6, .42, .32); F = lambda size, sd, tall=1.2: size * (facets(v, s / tall, size, sd) - .5); m2, m3 = np.clip(3 * fbm(v / 90, s / 90, 4, 30) - .7, .25, 1), np.clip(3 * fbm(v / 40, s / 40, 4, 31) - .8, .15, 1); return np.stack([big + ledge + b1 + b2 * m2 + 1.25 * m3 * F(8.5, 53) + 1.15 * F(3.6, 54) + .9 * F(1.7, 55) + 2.4 * (fbm(v / 9, s / 9, 6, 32, .6) - .5), np.maximum(c1, c2 * m2 * .6), n1, n2])
    def tint(v, s, d, gv, gs, c, n1, n2):
        g = .245 + .05 * (n1 - .5) + .05 * (n2 - .5) + .12 * (fbm(v / 40, s / 22, 6, 41) - .5) + .10 * np.clip(-gs - .3, 0, .6); g = g * (1 - .45 * c); ice = np.clip((fbm(v / 38 + 4, s / 38, 5, 45) - .69) * 7, 0, 1) * .8; return np.stack([g * 1.045 + ice * .18, g + ice * .21, g * .93 + ice * .25], -1)
    wall(place, relief, tint, material('cliff', oren=.8, grain=(.9, .16, .20)), (-1300, 900), (-70, 1500), (2200, 1500) if quick or (core.SECTOR and not core.FULL) else (4000, 2600), drop=sink_)
    # and what has fallen from it
    m = 26000; big = [rock(340 + i, material(f'b{i}', (.235 + .035 * (i % 4), .224 + .034 * (i % 4), .206 + .032 * (i % 4)), attr=False, oren=.75, grain=(1.1, .30, .22)), detail=5 if quick else 6, flat=.86, rough=.30, facets=8) for i in range(9)]
    v = rng.uniform(-1300, 900, m); u = foot(v) - 95 + 130 * rng.random(m) ** .7; xb, yb = u * np.sin(a) + v * np.cos(a), u * np.cos(a) - v * np.sin(a); size = np.clip(1.6 * rng.pareto(1.25, m) + 1.2, 1.2, 34); ok = (np.hypot(xb, yb) > 6 * size) & (rng.random(m) < .75); xb, yb, size = xb[ok], yb[ok], size[ok]; h = height(xb[None], yb[None], np.full((1, len(xb)), 1.))[0] - z0 - 1.65 - sink_(xb, yb); scatter(big, np.c_[xb, yb, h], size, rng, tilt=.5, sink=.2)
    sun(322, 21, 4.6, angle=.3); world((.0085, .009, .010)); return dict(front=((AZ - 75, AZ + 75), (-34, 48), 1.65, 0))
