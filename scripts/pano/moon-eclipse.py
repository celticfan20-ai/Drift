"""The Moon east of Mare Crisium (17 N, 64 E) with Earth 20 degrees up: lit only by the ring of light round Earth, so shadows are soft and nearly 2 degrees wide. White light here; the red is put on in the app. The ground is imagined, after Apollo photographs."""
from regolith import *
RAD = 1737400.; AZ = 263.; FRONT, BACK, SAMPLES = (5632, 2403), (4608, 1398), 40
def build(S, quick):
    a = np.radians(AZ)
    def height(x, y, px):
        u, v = x * np.sin(a) + y * np.cos(a), x * np.cos(a) - y * np.sin(a); z = dust(x, y, px, 3)
        for m in ((9500, -5200, 6200, 3600, 1750, 3), (16500, 7200, 8200, 5200, 2500, 8), (24000, -1500, 9000, 6000, 1250, 13), (5200, 5600, 2600, 2000, 520, 17), (-7000, 3000, 7000, 4000, 1500, 21), (-9000, -9000, 8000, 5000, 1900, 27), (2000, -13000, 6000, 6000, 2100, 31), (3000, 15000, 7000, 7000, 1800, 37)): z = z + massif(u, v, *m)
        return z
    def colour(x, y, z, px, slope):
        n = fbm(x / 60, y / 60, 6, 41, px=px / 60); n2 = fbm(x / .4, y / .4, 4, 42, px=px / .4); g = (.30 + .12 * (n - .5) + .10 * (n2 - .5)) * (1 + .5 * np.clip((slope - .28) / .3, 0, 1)); return np.stack([g * 1.03, g, g * .94], -1).reshape(-1, 3)
    o, z0 = ground(height, colour, material('dust', oren=.55, grain=(18., .006, .10)), eye=1.65, naz=2400 if quick else 6000, nr=800 if quick else 1500, near=1.25, far=60000, radius=RAD)
    rng = np.random.default_rng(6); prot = [rock(80 + i, material(f'm{i}', (.36 + .03 * (i % 4),) * 3, attr=False, oren=.8, grain=(9., .02, .10)), detail=4 if quick else 5, flat=.68, rough=.18, facets=6) for i in range(8)]
    x, y, s = stones(rng, 14000 if quick else 80000, 1.5, 700, .014, 2.4, .56, lambda x, y: (fbm(x / 24, y / 24, 4, 77) + .30 * rng.random(len(x))) > .53); h = height(x[None], y[None], np.full((1, len(x)), .03))[0] - z0 - 1.65; scatter(prot, np.c_[x, y, h], s, rng, sink=.12)
    sun(263.3, 20, 4.2, angle=1.9); world((.012, .012, .013)); return dict(front=((AZ - 75, AZ + 75), (-34, 30), 1.65, 0))
