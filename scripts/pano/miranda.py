"""Miranda, at the foot of Verona Rupes (18 S, 348 E). Voyager 2 saw the cliff only at about 300 yards a pixel; its height here, about 6 miles above you, is inside the published range. Everything smaller is imagined."""
from regolith import *
RAD = 235800.; SEE = (-22, 48); AZ = 36.; FRONT, BACK, SAMPLES = (4608, 2519), (4608, 1791), 26
def build(S, quick):
    a = np.radians(AZ); U, V = (lambda x, y: x * np.sin(a) + y * np.cos(a)), (lambda x, y: x * np.cos(a) - y * np.sin(a))
    def cliff(x, y, px):
        u, v = U(x, y), V(x, y); edge = 7600 + .16 * v + .000012 * v * v + 2600 * (fbm(v / 9000 + 3, u * 0 + 2, 5, 11, .45) - .5) + 1100 * (fbm(v / 2400 + 3, u / 9000, 5, 12, .5) - .5); t = (u - edge) / 5200 # 0 at the foot, 1 at the rim
        chute = 1 - np.abs(2 * fbm(v / 1500 + 2.2 * (fbm(u / 4000, v / 4000, 3, 14) - .5), u / 9000, 6, 15, .52, px=px / 1500) - 1); fine = 1 - np.abs(2 * fbm(v / 330 + .8 * fbm(u / 900, v / 900, 3, 17), u / 2600, 5, 16, .55, px=px / 330) - 1); H = 10800 * (.86 + .22 * fbm(v / 14000 + 5, u * 0, 4, 18))
        rg = lambda a_, b_, o, sd, size=1e9: 1 - np.abs(2 * fbm(a_, b_, o, sd, .5, px=3.2 * px / size) - 1); warp = 700 * (fbm(u / 1700, v / 1700, 4, 24) - .5)
        spur = rg((v + warp) / 3100, (u - .55 * v) / 5200, 3, 25, 3100); rough = rg((v + .5 * warp + .35 * u) / 900, u / 620, 5, 26, 760); crag = rg((v - .4 * u) / 270, u / 190, 5, 27, 230) * np.clip(2 - px / 40, 0, 1); body = np.clip(t * 4, 0, 1) * np.clip((1.25 - t) * 4, 0, 1)
        k = np.clip(t + body * (.24 * (spur - .72) + .115 * (rough - .7) + .040 * (crag - .7) + .035 * (chute - .7) + .012 * (fine - .7)), 0, 1.0); z = np.where(k < .26, .26 * (k / .26) ** 1.5 * .60, .156 + (k - .26) * 1.1405)
        return H * z, k, chute
    def height(x, y, px):
        u, v = U(x, y), V(x, y); R = np.hypot(x, y); c, k, _ = cliff(x, y, px); z = dust(x, y, px, 5, 1.6) * (1 - np.clip(k * 3, 0, .8)) + c; n = fbm(x / 7000 + 7, y / 7000, 6, 21, .5, px=px / 7000)
        return z + 900 * np.clip(n - .5, 0, 1) * np.clip((R - 2500) / 6000, 0, 1) * (k <= .02) + 45 * (np.abs(np.sin((x * .8 - y * .6) / 520 + 3 * fbm(x / 6000, y / 6000, 3, 23)))) * np.clip((R - 700) / 2000, 0, 1) * (k < .05)
    def colour(x, y, z, px, slope):
        c, k, ch = cliff(x, y, px); u, v = U(x, y), V(x, y); n = fbm(x / 90, y / 90, 6, 41, px=px / 90); n2 = fbm(x / .5, y / .5, 4, 42, px=px / .5); g = .42 + .16 * (n - .5) + .12 * (n2 - .5); face = np.clip((k - .16) * 9, 0, 1); streak = fbm(v / 420 + 1.4 * fbm(u / 2500, v / 2500, 3, 43), c / 6500, 6, 44, .55, px=px / 420)
        g = g * (1 - face) + face * (.30 + .20 * np.clip((streak - .42) * 3.2, 0, 1) + .10 * (ch - .6) + .10 * (n - .5)); g = np.clip(g, .12, .62); return np.stack([g * 1.0, g * .99, g * .975], -1).reshape(-1, 3)
    o, z0 = ground(height, colour, material('ice', oren=.7, grain=(16., .005, .09)), eye=1.65, naz=2400 if quick else 6000, nr=900 if quick else 1900, near=1.25, far=42000, radius=RAD)
    rng = np.random.default_rng(14); prot = [rock(170 + i, material(f'm{i}', (.40 + .035 * (i % 4), .397 + .035 * (i % 4), .39 + .034 * (i % 4)), attr=False, oren=.6, grain=(8., .02, .10)), detail=4 if quick else 5, flat=.78, rough=.2, facets=10) for i in range(8)]
    x, y, s = stones(rng, 8000 if quick else 24000, 1.6, 2600, .015, 4.2, .62, lambda x, y: (fbm(x / 40, y / 40, 4, 77) + .32 * rng.random(len(x))) > .60); h = height(x[None], y[None], np.full((1, len(x)), .04))[0] - z0 - 1.65 - (x * x + y * y) / (2 * RAD); scatter(prot, np.c_[x, y, h], s, rng, sink=.14)
    # the face is broken ice: blocks of every size, bedded into it
    m = 42000 if quick else 60000; big = [rock(340 + i, material(f'b{i}', (.37 + .05 * (i % 4), .367 + .05 * (i % 4), .36 + .049 * (i % 4)), attr=False, oren=.7, grain=(.05, 5., .16)), detail=5 if quick else 6, flat=1., rough=.34, facets=7) for i in range(9)]
    u, v = rng.uniform(5200, 17500, m), rng.uniform(-24000, 24000, m); xb, yb = u * np.sin(a) + v * np.cos(a), u * np.cos(a) - v * np.sin(a); c, k, _ = cliff(xb[None], yb[None], np.full((1, m), 90.)); size = np.clip(120 * rng.pareto(1.35, m) + 110, 110, 1500); ok = (k[0] > .05) & (k[0] < .995) & (rng.random(m) < np.where(k[0] < .2, .6, 1)); xb, yb, size = xb[ok], yb[ok], size[ok]
    h = height(xb[None], yb[None], np.full((1, len(xb)), 90.))[0] - z0 - 1.65 - (xb * xb + yb * yb) / (2 * RAD); scatter(big, np.c_[xb + .24 * size * np.sin(a), yb + .24 * size * np.cos(a), h], size, rng, tilt=.8, sink=.36)
    sun(169, 13.3, 3.0, angle=.06); world((.026, .029, .031)); return dict(front=((AZ - 75, AZ + 75), (-34, 48), 1.65, 0))
