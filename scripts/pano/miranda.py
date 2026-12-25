"""Miranda, at the foot of Verona Rupes (18 S, 348 E). Voyager 2 saw the cliff only at about 300 yards a pixel; its height here, about 6 miles above you, is inside the published range. Everything smaller is imagined."""
from regolith import *
import core
RAD = 235800.; SEE = (-22, 48); AZ = 36.; FRONT, BACK, SAMPLES = (4608, 2519), (4608, 1791), 26
def build(S, quick):
    a = np.radians(AZ); U, V = (lambda x, y: x * np.sin(a) + y * np.cos(a)), (lambda x, y: x * np.cos(a) - y * np.sin(a))
    rg = lambda a_, b_, o, sd: 1 - np.abs(2 * fbm(a_, b_, o, sd, .5) - 1)
    foot = lambda v: 7600 + .16 * v + .000012 * v * v + 2600 * (fbm(v / 9000 + 3, v * 0 + 2, 5, 11, .45) - .5); tallness = lambda v: 10800 * (.86 + .22 * fbm(v / 14000 + 5, v * 0, 4, 18))
    def cliff(x, y, px): # only the slope of broken ice at the foot of the wall
        u, v = U(x, y), V(x, y); t = np.clip((u - foot(v) + 1900) / 2600, 0, 1); return 900 * t ** 1.8, np.clip(t * .2, 0, 1), t * 0 + .6
    def height(x, y, px):
        u, v = U(x, y), V(x, y); R = np.hypot(x, y); c, k, _ = cliff(x, y, px); z = dust(x, y, px, 5, 1.6) * (1 - np.clip(k * 3, 0, .8)) + c; z = z + (.016 * (fbm(x / .22, y / .22, 5, 91, .6, px=px / .22) - .5) + .10 * (fbm(x / 2.6, y / 2.6, 5, 92, .55, px=px / 2.6) - .5)) * np.clip(1.5 - R / 400, 0, 1); n = fbm(x / 7000 + 7, y / 7000, 6, 21, .5, px=px / 7000)
        return z + 900 * np.clip(n - .5, 0, 1) * np.clip((R - 2500) / 6000, 0, 1) * (k <= .02) + 45 * (np.abs(np.sin((x * .8 - y * .6) / 520 + 3 * fbm(x / 6000, y / 6000, 3, 23)))) * np.clip((R - 700) / 2000, 0, 1) * (k < .05)
    def colour(x, y, z, px, slope):
        c, k, ch = cliff(x, y, px); u, v = U(x, y), V(x, y); n = fbm(x / 90, y / 90, 6, 41, px=px / 90); n2 = fbm(x / .5, y / .5, 4, 42, px=px / .5); g = .42 + .16 * (n - .5) + .12 * (n2 - .5); face = np.clip((k - .16) * 9, 0, 1); streak = fbm(v / 420 + 1.4 * fbm(u / 2500, v / 2500, 3, 43), c / 6500, 6, 44, .55, px=px / 420)
        g = g * (1 - face) + face * (.30 + .20 * np.clip((streak - .42) * 3.2, 0, 1) + .10 * (ch - .6) + .10 * (n - .5)); g = np.clip(g, .12, .62); return np.stack([g * 1.0, g * .99, g * .975], -1).reshape(-1, 3)
    o, z0 = ground(height, colour, material('ice', oren=.7, grain=(16., .009, .13)), eye=1.65, naz=2400 if quick else 6000, nr=900 if quick else 1900, near=1.25, far=42000, radius=RAD)
    rng = np.random.default_rng(14); prot = [rock(170 + i, material(f'm{i}', (.40 + .035 * (i % 4), .397 + .035 * (i % 4), .39 + .034 * (i % 4)), attr=False, oren=.6, grain=(8., .02, .10)), detail=4 if quick else 5, flat=.78, rough=.2, facets=10) for i in range(8)]
    x, y, s = stones(rng, 8000 if quick else 24000, 1.6, 2600, .015, 4.2, .62, lambda x, y: (fbm(x / 40, y / 40, 4, 77) + .32 * rng.random(len(x))) > .60); h = height(x[None], y[None], np.full((1, len(x)), .04))[0] - z0 - 1.65 - (x * x + y * y) / (2 * RAD); scatter(prot, np.c_[x, y, h], s, rng, sink=.14)
    # the face: a wall of ice cut by joints, with long chutes down it (the streaks Voyager saw) and blocks of every size
    sink_ = lambda x, y: (x * x + y * y) / (2 * RAD)
    def place(v, s): H = tallness(v); q = s / H; over = np.clip(q - 1, 0, 9); u = foot(v) + .42 * np.minimum(s, H) + H * 2.2 * over; return u * np.sin(a) + v * np.cos(a), u * np.cos(a) - v * np.sin(a), np.minimum(s, H + .05 * H * over) - z0 - 1.65, -np.sin(a), -np.cos(a)
    def relief(v, s):
        w = 700 * (fbm(v / 1700, s / 1700, 4, 24) - .5); chute = rg((v + 1.4 * w) / 900, s / 9000, 5, 15); big = 1300 * (rg((v + 1.5 * w) / 3100, s / 16000, 4, 25) - .62) + 560 * (rg((v + .3 * s + w) / 1300, s / 4200, 4, 26) - .62) + 260 * (chute - .7)
        F = lambda size, sd, tall=1.5: size * (facets(v, s / tall, size, sd) - .5); m2, m3 = np.clip(3 * fbm(v / 2600, s / 3200, 4, 33) - .8, .25, 1), np.clip(3 * fbm(v / 900, s / 900, 4, 30) - .7, .2, 1)
        b1, n1, c1 = blocks(v, s, 640, 9, 5, .34, .26, 1.9); b2, n2, c2 = blocks(v + .3 * b1, s, 215, 9, 6, .40, .30, 1.7); m1 = np.clip(3 * fbm(v / 2600, s / 3200, 4, 33) - .8, .2, 1)
        d = big + b1 * m1 + b2 * m2 + 1.1 * m3 * F(170, 53, 1.3) + 1.1 * F(84, 54, 1.25) + 1.0 * F(40, 55, 1.1); return np.stack([d + 20 * (fbm(v / 90 + .37, s / 120 + 7.61, 6, 32, .62) - .5), np.maximum(c1 * m1, c2 * m2 * .6), n1, n2, chute])
    def tint(v, s, d, gv, gs, c, n1, n2, ch):
        streak = fbm(v / 420 + 1.4 * fbm(s / 2500, v / 2500, 3, 43), s / 6500, 6, 44, .55); g = .33 + .20 * np.clip((streak - .42) * 3.2, 0, 1) + .10 * (ch - .6) + .05 * (n1 - .5) + .05 * (n2 - .5) + .10 * (fbm(v / 90 + .37, s / 90 + 5.43, 6, 41) - .5) + .12 * np.clip(-gs - .3, 0, .6); g = np.clip(g * (1 - .25 * c), .1, .64); return np.stack([g, g * .99, g * .975], -1)
    wall(place, relief, tint, material('cliff', oren=.7, grain=(.05, 3., .16)), (-24000, 24000), (-700, 21000), (2400, 1000) if quick or (core.SECTOR and not core.FULL) else (5400, 2400), drop=sink_)
    m = 60000; big = [rock(340 + i, material(f'b{i}', (.37 + .05 * (i % 4), .367 + .05 * (i % 4), .36 + .049 * (i % 4)), attr=False, oren=.7, grain=(.05, 5., .16)), detail=5 if quick else 7, flat=1., rough=.22, facets=10, fine=1.1) for i in range(9)]
    v = np.r_[rng.uniform(-24000, 24000, 42000), rng.uniform(-24000, -3000, 18000)]; u = foot(v) - 1700 + 2300 * rng.random(m) ** .7; xb, yb = u * np.sin(a) + v * np.cos(a), u * np.cos(a) - v * np.sin(a); size = np.clip(24 * rng.pareto(1.3, m) + 13, 13, 420); ok = rng.random(m) < .8; xb, yb, size = xb[ok], yb[ok], size[ok]
    h = height(xb[None], yb[None], np.full((1, len(xb)), 20.))[0] - z0 - 1.65 - sink_(xb, yb); scatter(big, np.c_[xb, yb, h], size, rng, tilt=.6, sink=.2)
    sun(169, 13.3, 3.0, angle=.06); world((.026, .029, .031)); return dict(front=((AZ - 75, AZ + 75), (-34, 48), 1.65, 0))
