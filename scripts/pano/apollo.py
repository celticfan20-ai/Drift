"""Tranquility Base (0.67 N, 23.47 E), looking north-west at the lander, Sun low in the east. This is only the ground round about, for apollo_photo.py to join to the real photograph AS11-40-5927; it is imagined, after the Apollo 11 pictures."""
from regolith import *
RAD = 1737400.; AZ = 325.; FRONT, BACK, SAMPLES = (5632, 3604), (6144, 1512), 26
def trails():
    """Boot prints of people who went to and fro here: middle x, y, heading, left or right."""
    P, rng = [], np.random.default_rng(1969)
    for az, r, turn, n in ((286, 3.1, 62, 10), (352, 3.6, -75, 9), (326, 2.6, 24, 5), (306, 5.0, 95, 8), (20, 4.4, 60, 9), (60, 3.6, 20, 9), (250, 4., 170, 8), (150, 3.4, 260, 9)):
        q = np.radians(az); x, y, h = r * np.sin(q), r * np.cos(q), np.radians(az + turn)
        for i in range(n): sd = 1 - 2 * (i % 2); P.append((x + .11 * sd * np.cos(h), y - .11 * sd * np.sin(h), h + .10 * sd + rng.normal(0, .07), rng.random())); d = rng.uniform(.38, .56); h += rng.normal(0, .10); x += d * np.sin(h); y += d * np.cos(h)
    return P
def prints(x, y):
    z = np.zeros(np.broadcast(x, y).shape)
    for cx, cy, h, sd in trails():
        dx, dy = x - cx, y - cy; k = dx * dx + dy * dy < .12
        if not k.any(): continue
        dx, dy = np.broadcast_to(dx, z.shape)[k], np.broadcast_to(dy, z.shape)[k]; v, u = dx * np.sin(h) + dy * np.cos(h), dx * np.cos(h) - dy * np.sin(h); w = .066 + .010 * np.clip(v / .16, -1, 1) - .010 * np.exp(-((v + .035) / .05) ** 2); r = (np.abs(u / w) ** 2.5 + np.abs(v / .165) ** 2.5) ** (1 / 2.5) + (.16 + .18 * sd) * (fbm(dx / .05, dy / .05, 3, 5) - .5); inside = np.clip((1.06 - r) / (.18 + .16 * sd), 0, 1)
        tread = .0019 * (1.1 - sd) * np.clip(1.6 * np.sin(v * 2 * np.pi / .036), -1, 1) * np.clip((.86 - r) / .1, 0, 1); z[k] = z[k] * (1 - inside) + inside * (-.0040 - .0030 * (sd * 5 % 1) - .003 * v / .16 + tread + .006 * (fbm(dx / .03, dy / .03, 3, 7) - .5) * sd) + .0035 * np.exp(-((r - 1.22) / .16) ** 2) * (.5 + 1. * fbm(dx / .04, dy / .04, 3, 8))
    return z
def scuffed(x, y):
    """0..1: soil kicked up by boots, a little darker than what the Sun has bleached, as the Apollo pictures show."""
    z = np.zeros(np.broadcast(x, y).shape)
    for cx, cy, h, sd in trails(): z = np.maximum(z, np.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (.18 + .10 * sd) ** 2))
    return np.clip(z * 1.5 + 1.6 * (fbm(x / .11, y / .11, 5, 58, .6) - .55), 0, 1) * (z > .02)
def bowls(x, y, px):
    """Shallow worn craters in the middle distance, and many small ones underfoot, as in the panoramas taken here."""
    z = np.zeros(np.broadcast(x, y).shape); w = .10 * (fbm(x / 1.4, y / 1.4, 4, 61, px=px / 1.4) - .5)
    for az, r, q, dep in ((262, 13, 2.1, .30), (250, 21, 3.6, .62), (270, 27, 3.2, .42), (241, 34, 5.0, .85), (258, 47, 8.0, 1.5), (228, 17, 2.4, .36), (281, 52, 7.0, 1.2), (205, 24, 3.6, .55)):
        t = np.radians(az); d = np.hypot(x - r * np.sin(t), y - r * np.cos(t)) / q + w; z = z + np.where(d < 1, dep * (d * d - 1) + .22 * dep * d ** 4, .22 * dep * np.exp(-(d - 1) * 3.2))
    for size, n, dep, sd in ((6., 2, .13, 63), (2.4, 2, .13, 64), (.8, 3, .13, 65), (.28, 3, .12, 66)): k = np.clip(1.6 - px / (size * .035), 0, 1); z = z + (craters(x + sd, y, n, size, sd, dep, dep * .25) * k * .8 if (k > 0).any() else 0)
    return z
def build(S, quick):
    def height(x, y, px): return prints(x, y) * 1. + bowls(x, y, px) + .020 * (fbm(x / .16, y / .16, 5, 53, .60, px=px / .16) - .5) * np.clip(fbm(x / 1.7, y / 1.7, 3, 54) * 4 - 1.2, .25, 1.5) + .62 * dust(x, y, px, 7, .75) + .055 * (fbm(x / .9, y / .9, 5, 51, .55, px=px / .9) - .5) * np.clip(fbm(x / 9, y / 9, 3, 52) * 3 - .7, .2, 1.4)
    def colour(x, y, z, px, slope):
        n = fbm(x / 60, y / 60, 6, 41, px=px / 60); n2 = fbm(x / .4, y / .4, 4, 42, px=px / .4); g = .24 + .06 * (n - .5) + .09 * (n2 - .5) + .10 * (fbm(x / 3.2, y / 3.2, 6, 44, .6, px=px / 3.2) - .5) + .10 * np.clip(fbm(x / .09, y / .09, 4, 46, px=px / .09) - .62, 0, 1); g = g * (1 - .30 * scuffed(x, y)); return np.stack([g * 1.05, g, g * .95], -1).reshape(-1, 3)
    o, z0 = ground(height, colour, material('dust', oren=1., grain=(24., .006, .12)), eye=1.6, naz=2400 if quick else 6400, nr=800 if quick else 1700, near=1.2, far=9000, radius=RAD)
    rng = np.random.default_rng(11); prot = [rock(80 + i, material(f'm{i}', (.27 + .04 * (i % 4),) * 3, attr=False, oren=.8, grain=(9., .02, .10)), detail=4 if quick else 5, flat=.82, rough=.26, facets=9) for i in range(8)]
    x, y, s = stones(rng, 16000 if quick else 60000, 1.6, 300, .012, .34, .56, lambda x, y: ((fbm(x / 9, y / 9, 4, 77) + .40 * rng.random(len(x))) > .58) & (rng.random(len(x)) < np.clip(np.hypot(x, y) / 9, .22, 1) * np.clip(45 / np.hypot(x, y), .2, 1))); h = height(x[None], y[None], np.full((1, len(x)), .03))[0] - z0 - 1.6; scatter(prot, np.c_[x, y, h], s, rng, sink=.34)
    sun(88, 14.5, 4.2, angle=.53); world((.010, .010, .011)); return dict(front=((AZ - 50, AZ + 50), (-34, 30), 1.6, 0))
