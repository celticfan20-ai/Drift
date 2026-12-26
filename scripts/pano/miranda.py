"""Miranda, at the foot of Verona Rupes (18 S, 348 E). Voyager 2 saw the cliff only at about 300 yards a pixel; its height here, about 6 miles above you, is inside the published range. It runs past you on the left to the horizon, in long straight faces scored from top to bottom, as in PIA00044. Everything smaller is imagined."""
from regolith import *
import core
RAD = 235800.; SEE = (-22, 48); AZ = 36.; WALL = -28.; FRONT, BACK, SAMPLES = (4608, 2519), (6144, 2388), 26
def build(S, quick):
    a = np.radians(WALL); U, V = (lambda x, y: x * np.sin(a) + y * np.cos(a)), (lambda x, y: x * np.cos(a) - y * np.sin(a))
    rg = lambda a_, b_, o, sd: 1 - np.abs(2 * fbm(a_, b_, o, sd, .5) - 1)
    def foot(v): # where the wall meets the ground: straight faces a few miles long, each set back a little from the last; on your left the wall bends round and goes on behind you
        q = v / 8600 + .38 + .55 * (fbm(v / 21000 + 3, v * 0 + 2, 2, 11) - .5); f = q - np.floor(q); k = np.clip(f / .13, 0, 1); k = k * k * (3 - 2 * k); w = np.maximum(-v - 3500, 0); return 6700 - 1.75 * w * w / (w + 5000) + 600 * (k - f) + 420 * (fbm(v / 5200, v * 0 + 7, 4, 12, .5) - .5)
    tallness = lambda v: 10300 * (.95 + .13 * (fbm(v / 11000 + 5, v * 0, 7, 18, .56) - .5) * 2)
    def cliff(x, y, px): # the slope of broken ice at the foot of the wall: cones below the chutes
        u, v = U(x, y), V(x, y); t = np.clip((u - foot(v) + 2500) / 3300, 0, 1); return 1250 * t ** 1.9 * (.45 + 1.7 * np.clip(rg(v / 2300, v * 0 + 4, 4, 19) - .45, 0, .6)), np.clip(t * .2, 0, 1), t * 0 + .6
    def height(x, y, px):
        u, v = U(x, y), V(x, y); R = np.hypot(x, y); c, k, _ = cliff(x, y, px); z = dust(x, y, px, 5, 1.6) * (1 - np.clip(k * 3, 0, .8)) + c; z = z + (.016 * (fbm(x / .22, y / .22, 5, 91, .6, px=px / .22) - .5) + .10 * (fbm(x / 2.6, y / 2.6, 5, 92, .55, px=px / 2.6) - .5)) * np.clip(1.5 - R / 400, 0, 1); n = fbm(x / 7000 + 7, y / 7000, 6, 21, .5, px=px / 7000)
        return z + 900 * np.clip(n - .5, 0, 1) * np.clip((R - 2500) / 6000, 0, 1) * (k <= .02) + 45 * (np.abs(np.sin((x * .8 - y * .6) / 520 + 3 * fbm(x / 6000, y / 6000, 3, 23)))) * np.clip((R - 700) / 2000, 0, 1) * (k < .05)
    def colour(x, y, z, px, slope):
        c, k, ch = cliff(x, y, px); u, v = U(x, y), V(x, y); n = fbm(x / 90, y / 90, 6, 41, px=px / 90); n2 = fbm(x / .5, y / .5, 4, 42, px=px / .5); g = .42 + .16 * (n - .5) + .12 * (n2 - .5); face = np.clip((k - .16) * 9, 0, 1); streak = fbm(v / 420 + 1.4 * fbm(u / 2500, v / 2500, 3, 43), c / 6500, 6, 44, .55, px=px / 420)
        g = g * (1 - face) + face * (.30 + .20 * np.clip((streak - .42) * 3.2, 0, 1) + .10 * (ch - .6) + .10 * (n - .5)); g = np.clip(g, .12, .62); return np.stack([g * 1.0, g * .99, g * .975], -1).reshape(-1, 3)
    o, z0 = ground(height, colour, material('ice', oren=.7, grain=(16., .009, .13)), eye=1.65, naz=2400 if quick else 6000, nr=900 if quick else 1600, near=1.25, far=42000, radius=RAD)
    rng = np.random.default_rng(14); prot = [rock(170 + i, material(f'm{i}', (.40 + .035 * (i % 4), .397 + .035 * (i % 4), .39 + .034 * (i % 4)), attr=False, oren=.6, grain=(8., .02, .10)), detail=4 if quick else 5, flat=.78, rough=.2, facets=10) for i in range(8)]
    x, y, s = stones(rng, 8000 if quick else 24000, 1.6, 2600, .015, 4.2, .62, lambda x, y: (fbm(x / 40, y / 40, 4, 77) + .32 * rng.random(len(x))) > .60); h = height(x[None], y[None], np.full((1, len(x)), .04))[0] - z0 - 1.65 - (x * x + y * y) / (2 * RAD); scatter(prot, np.c_[x, y, h], s, rng, sink=.14)
    # the face: a wall of ice cut by joints, with long chutes down it (the streaks Voyager saw) and blocks of every size
    sink_ = lambda x, y: (x * x + y * y) / (2 * RAD)
    def place(v, s): H = tallness(v); q = s / H; over = np.clip(q - 1, 0, 9); u = foot(v) + .42 * np.minimum(s, H) + H * 2.2 * over; return u * np.sin(a) + v * np.cos(a), u * np.cos(a) - v * np.sin(a), np.minimum(s, H + .05 * H * over) - z0 - 1.65, -np.sin(a), -np.cos(a)
    def relief(v, s):
        w = 260 * (fbm(v / 2600, s / 7000, 3, 24) - .5); lean = v + .05 * s + w; gr = lambda width, sd, k=26.: rg(lean / width, s / (width * k), 4, sd) # grooves that run nearly straight down, as if the two sides had scraped past each other
        G1, G2, G3, G4 = gr(2100, 25, 14.), gr(640, 26), gr(190, 27), gr(64, 28, 18.); step = lambda h_, d_: 1.9 * d_ * np.clip((s + 700 * (fbm(v / 900, v * 0 + d_, 5, 36) - .5) * 2 + .03 * v - h_) / 60, -1, 1) # ledges running along it
        broken = np.clip(4.2 * fbm(v / 3300 + 4, s / 2600, 6, 33) - 1.65, 0, 1); top = np.clip((s - 7600) / 2600, 0, 1); C, D, E = slabs(v, s, 420, 7, 1.7, 1.4), slabs(v, s, 140, 9, 1.5, 1.4), slabs(v, s, 50, 11, 1.3, 1.4)
        chute = np.clip((.66 - G2) * 3.2, 0, 1); d = -520 + 620 * G1 + 300 * G2 + (60 * G3 + 16 * G4) * (1 - .8 * broken) - step(6900, 60) - step(4100, 45) - step(8800, 38) - step(2300, 40) + (.22 + .78 * broken) * (300 * slabs(v, s, 1150, 5, 1.9, 1.4) + 210 * C + 85 * D + 32 * E) + 30 * top * (D + .5 * E)
        return np.stack([d, chute * .6, broken, np.clip(C, 0, 1), G3])
    def tint(v, s, d, gv, gs, c, br, n2, ch):
        streak = fbm((v + .05 * s) / 330, s / 15000, 6, 44, .6); g = .40 + .26 * np.clip((streak - .44) * 3.0, 0, 1) * .5 - .12 * br + .08 * (ch - .6) + .05 * (n2 - .5) + .08 * (fbm(v / 90 + .37, s / 90 + 5.43, 6, 41) - .5) - .10 * np.clip(1 - s / 2600, 0, 1); g = np.clip(g * (1 - .30 * c), .1, .72); return np.stack([g, g * .99, g * .975], -1)
    wall(place, relief, tint, material('cliff', oren=.7, grain=(.05, 3., .16)), lambda n: 6500 * np.tan(np.radians(np.linspace(-81, 84.5, n))), (-700, 12800), (2400, 1000) if quick or (core.SECTOR and not core.FULL) else (6200, 1900), drop=sink_)
    m = 90000; big = [rock(340 + i, material(f'b{i}', (.37 + .05 * (i % 4), .367 + .05 * (i % 4), .36 + .049 * (i % 4)), attr=False, oren=.7, grain=(.05, 1.2, .16)), detail=5 if quick else 6, flat=.8, rough=.10, facets=9, fine=.25) for i in range(9)]
    v = np.r_[rng.uniform(-26000, 16000, 58000), rng.uniform(12000, 42000, 32000)]; u = foot(v) - 2300 + 2900 * rng.random(m) ** .7; xb, yb = u * np.sin(a) + v * np.cos(a), u * np.cos(a) - v * np.sin(a); size = np.clip(12 * rng.pareto(1.5, m) + 7, 7, 130); ok = rng.random(m) < .8; xb, yb, size = xb[ok], yb[ok], size[ok]
    h = height(xb[None], yb[None], np.full((1, len(xb)), 20.))[0] - z0 - 1.65 - sink_(xb, yb); scatter(big, np.c_[xb, yb, h], size, rng, tilt=.6, sink=.2)
    sun(169, 13.3, 3.0, angle=.06); world((.026, .029, .031)); return dict(front=((AZ - 75, AZ + 75), (-34, 48), 1.65, 0))
