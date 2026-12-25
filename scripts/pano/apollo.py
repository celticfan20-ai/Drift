"""Tranquility Base (0.67 N, 23.47 E), looking north-west at the lander, Sun low in the east. This is only the ground round about, for apollo_photo.py to join to the real photograph AS11-40-5927; it is imagined, after the Apollo 11 pictures."""
from regolith import *
RAD = 1737400.; AZ = 325.; FRONT, BACK, SAMPLES = (5632, 3604), (4608, 1134), 26
def build(S, quick):
    def height(x, y, px): return .62 * dust(x, y, px, 7, .75) + .055 * (fbm(x / .9, y / .9, 5, 51, .55, px=px / .9) - .5) * np.clip(fbm(x / 9, y / 9, 3, 52) * 3 - .7, .2, 1.4)
    def colour(x, y, z, px, slope):
        n = fbm(x / 60, y / 60, 6, 41, px=px / 60); n2 = fbm(x / .4, y / .4, 4, 42, px=px / .4); g = .24 + .06 * (n - .5) + .09 * (n2 - .5); return np.stack([g * 1.05, g, g * .95], -1).reshape(-1, 3)
    o, z0 = ground(height, colour, material('dust', oren=1., grain=(24., .006, .12)), eye=1.6, naz=2400 if quick else 6400, nr=800 if quick else 1700, near=1.2, far=9000, radius=RAD)
    rng = np.random.default_rng(11); prot = [rock(80 + i, material(f'm{i}', (.27 + .025 * (i % 4),) * 3, attr=False, oren=.8, grain=(9., .02, .10)), detail=4 if quick else 5, flat=.82, rough=.26, facets=9) for i in range(8)]
    x, y, s = stones(rng, 16000 if quick else 34000, 1.6, 300, .010, .20, .50, lambda x, y: (fbm(x / 9, y / 9, 4, 77) + .40 * rng.random(len(x))) > .60); h = height(x[None], y[None], np.full((1, len(x)), .03))[0] - z0 - 1.6; scatter(prot, np.c_[x, y, h], s, rng, sink=.34)
    sun(88, 14.5, 4.2, angle=.53); world((.010, .010, .011)); return dict(front=((AZ - 50, AZ + 50), (-34, 30), 1.6, 0))
