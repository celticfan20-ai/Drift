"""The Moon east of Mare Crisium (17 N, 64 E) with Earth 20 degrees up: lit only by the ring of light round Earth, so shadows are soft and nearly 2 degrees wide. White light here; the red is put on in the app. The ground is imagined, after Apollo photographs."""
from regolith import *
RAD = 1737400.; AZ = 263.; FRONT, BACK, SAMPLES = (6656, 2840), (6144, 1864), 36
def build(S, quick):
    a = np.radians(AZ)
    def height(x, y, px):
        u, v = x * np.sin(a) + y * np.cos(a), x * np.cos(a) - y * np.sin(a); z = dust(x, y, px, 3)
        for m in ((9500, -5200, 6200, 3600, 1750, 3), (16500, 7200, 8200, 5200, 2500, 8), (24000, -1500, 9000, 6000, 1250, 13), (5200, 5600, 2600, 2000, 520, 17), (-7000, 3000, 7000, 4000, 1500, 21), (-9000, -9000, 8000, 5000, 1900, 27), (2000, -13000, 6000, 6000, 2100, 31), (3000, 15000, 7000, 7000, 1800, 37)): z = z + massif(u, v, *m)
        R = np.hypot(x, y); z = z + 15 * (fbm(x / 520 + 9, y / 520, 5, 84, .5, px=px / 520) - .5) * np.clip((R - 60) / 260, 0, 1) + .05 * (fbm(x / .45, y / .45, 5, 85, .6, px=px / .45) - .5); hill = np.clip((z - 40) / 300, 0, 1) * np.clip((R - 2500) / 2500, 0, 1) # worn craters, benches and boulder tracks on the hills
        for size, n, dep, sd in ((1900., 3, .15, 71), (620., 4, .16, 72), (230., 4, .15, 73), (85., 4, .17, 76)): k = np.clip(1.6 - px / (size * .035), 0, 1); z = z + (craters(x + sd, y, n, size, sd, dep, dep * .25) * k * hill if (k > 0).any() else 0)
        z = z + hill * (150 * (fbm(x / 1500, y / 1500, 7, 74, .56, px=px / 1500) - .5) + 46 * (.5 - np.abs(2 * fbm(x / 520, y / 520, 6, 75, .55, px=px / 520) - 1)))
        for size, n, dep, sd in ((2.6, 3, .15, 81), (.9, 4, .15, 82), (.32, 4, .13, 83)): k = np.clip(1.6 - px / (size * .035), 0, 1); z = z + (craters(x + sd, y, n, size, sd, dep, dep * .25) * k if (k > 0).any() else 0)
        return z
    def colour(x, y, z, px, slope):
        n = fbm(x / 60, y / 60, 6, 41, px=px / 60); n2 = fbm(x / .4, y / .4, 4, 42, px=px / .4); g = (.30 + .22 * (n - .5) + .10 * (fbm(x / 900, y / 900, 6, 45, .6, px=px / 900) - .5) + .10 * (n2 - .5)) * (1 + .5 * np.clip((slope - .28) / .3, 0, 1)); return np.stack([g * 1.03, g, g * .94], -1).reshape(-1, 3)
    o, z0 = ground(height, colour, material('dust', oren=.55, grain=(18., .011, .16)), eye=1.65, naz=2400 if quick else 6000, nr=800 if quick else 1500, near=1.25, far=2520, radius=RAD); range_(height, colour, material('hills', oren=.55, grain=(.05, 2., .08)), 2500, 34000, radius=RAD, rows=500 if quick else 1600, naz=2000 if quick else 7200)
    rng = np.random.default_rng(6); prot = [rock(80 + i, material(f'm{i}', (.36 + .03 * (i % 4),) * 3, attr=False, oren=.8, grain=(9., .02, .10)), detail=4 if quick else 5, flat=.82, rough=.26, facets=9) for i in range(8)]
    x, y, s = stones(rng, 12000 if quick else 80000, 1.6, 900, .012, 1.8, .56, lambda x, y: (fbm(x / 24, y / 24, 4, 77) + .30 * rng.random(len(x))) > .53); h = height(x[None], y[None], np.full((1, len(x)), .03))[0] - z0 - 1.65; scatter(prot, np.c_[x, y, h], s, rng, sink=.32)
    sun(263.3, 20, 4.2, angle=1.9); world((.040, .040, .042)); return dict(front=((AZ - 75, AZ + 75), (-34, 30), 1.65, 0))
