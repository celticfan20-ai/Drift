"""Pluto, 10 N 288 E: nitrogen ice and mountains of water ice. New Horizons saw this side only from far away, so the shapes come from its close pictures of Sputnik Planitia and the al-Idrisi mountains."""
from core import *
RAD = 1188300.; AZ = 93.; FRONT, BACK, SAMPLES = (5632, 2403), (6144, 1864), 26
def build(S, quick):
    a = np.radians(AZ); U, V = (lambda x, y: x * np.sin(a) + y * np.cos(a)), (lambda x, y: x * np.cos(a) - y * np.sin(a))
    def scoop(x, y, size, seed, px): # hollows left where the ice has gone straight into the air: round-bottomed, with sharp ridges between
        q = 1.1 * (fbm(x / size * .9, y / size * .9, 5, seed + 5, px=px / size) - .5); q2 = 1.1 * (fbm(x / size * .9 + 40, y / size * .9, 5, seed + 6, px=px / size) - .5); e, n, dx, dy = cells(x / size + q, y / size + q2, seed); r2 = (dx * dx + dy * dy) * (1 - .40 * np.exp(-(e / .13) ** 2)) * (.45 + 1.1 * fbm(x / size / 3, y / size / 3, 3, seed + 8)); return size * r2 * np.clip(1.5 - px / size * 6, 0, 1), e
    def pits(x, y, px): # closed, steep-sided holes where nitrogen ice has turned straight to gas, in swarms: depth in metres, and how far inside one a point is (0..1)
        out = np.zeros(x.shape); inside = np.zeros(x.shape); near = np.clip(1.4 - np.hypot(x, y) / 900, 0, 1)
        for size, dep, sd, lim in ((6.5, .80, 71, .42), (2.6, .36, 72, .40), (1.05, .13, 73, .47)):
            k = near * np.clip(1.6 - 20 * px / size, 0, 1)
            if not (k > 0).any(): continue
            wx, wy = (.34 * (fbm((x + .5 * y) / size * 1.5 + o, (y - .5 * x) / size * 1.5, 4, sd + 9, .47, px=px / size) - .5) for o in (0, 40)); e, n, dx, dy = cells(x / size + wx, y / size * .8 + wy, sd); cx, cy = x + (wx - dx) * size, y + (wy - dy) * size / .8; cr, ca = np.hypot(cx, cy), np.degrees(np.arctan2(cx, cy)) % 360; grp = fbm(cx / size / 3.2 + sd, cy / size / 3.2, 3, sd + 5) # taken at the middle of the pit, so one pit has one size and a clean rim
            rad = (.24 + .24 * (n * 7 % 1)) * np.clip((grp - lim + .075 * np.clip(1.6 - cr / 24, 0, 1)) * 9, 0, 1) * np.clip((cr - .55 * size - 3.4) / 1.2, 0, 1); rad = np.where(rad > .19, rad, 0) * np.clip((rad - .19) / .05, 0, 1) * np.where((cr < 13) & (abs(ca - 160) < 32), 0, 1); d = np.hypot(dx, dy) + .10 * (fbm((x + .6 * y) / size * 1.9, (y - .6 * x) / size * 1.9, 2, sd + 21, .40, px=5 * px / size) - .5) * np.clip(1.4 - 130 * px / size, 0, 1); edge = np.clip(e / .20, 0, 1); t = np.clip((rad - d) / .21, 0, 1); t = t * t * (3 - 2 * t) * edge * edge * (3 - 2 * edge); lip = np.exp(-((d - rad) / .07) ** 2) * np.clip(rad / .12 - 1, 0, 1) * edge # nothing may jump where two cells meet
            out += k * dep * (-(.75 + .5 * n) * t + .13 * lip); inside = np.maximum(inside, k * t)
        return out, inside
    def berg(u, v, px, cu, cv, w, d, hgt, seed): # a block of water ice, broken and tilted
        p, q = (u - cu) / d, (v - cv) / w; m = np.maximum(np.abs(p + .25 * q), np.abs(q - .2 * p)) < 1.36
        if not m.all(): out = np.zeros(u.shape); out[m] = berg(u[m], v[m], px[m], cu, cv, w, d, hgt, seed) if m.any() else 0; return out
        n = fbm(u / (.7 * w) + seed, v / (.7 * w), 9, seed, .55, px=px / (.7 * w)); rid = 1 - np.abs(2 * fbm(u / (.42 * w) + seed, v / (.42 * w), 9, seed + 2, .55, px=px / (.42 * w)) - 1); r = np.maximum(np.abs(p + .25 * q), np.abs(q - .2 * p)) + .7 * (n - .5); s = np.clip((1 - r) * 1.5, 0, 1); crag = sum(a * (facets(u, v, f * w, seed % 9 + 3 * i) - .5) for i, (f, a) in enumerate(((.42, .75), (.17, .36), (.07, .16), (.028, .07))) if f * w > 1.5 * px.min()); return hgt * s ** 1.05 * np.maximum(.55 + .30 * rid + crag, .05)
    M = [(9000, -5200, 3000, 2400, 1500, 3), (14500, -9500, 4200, 3000, 2500, 5), (12500, 5600, 3300, 2600, 1900, 7), (21000, 1800, 6500, 4200, 1700, 9), (6800, 7600, 2400, 1900, 1300, 11), (23000, -5000, 7000, 5000, 3000, 13), (24000, 14000, 8000, 5000, 3300, 15), (5200, -6900, 1300, 1000, 620, 17), (-9000, 5000, 5000, 4000, 2100, 21), (-12000, -7000, 6000, 5000, 2600, 23), (1000, 14000, 5000, 5000, 2300, 25), (0, -13000, 4500, 5000, 2000, 27)]
    g_ = np.random.default_rng(31); n_ = 0
    while n_ < 170: # broken blocks and low hills round the feet of the mountains, reaching out into the ice
        c = M[g_.integers(12)]; t = g_.uniform(0, 6.283); f = g_.uniform(.7, 1.3); cu, cv = c[0] + f * c[3] * np.cos(t), c[1] + f * c[2] * np.sin(t); w = float(np.clip(g_.lognormal(5.75, .55), 130, 1100))
        if np.hypot(cu, cv) > 1300: M.append((cu, cv, w, w * g_.uniform(.7, 1.3), w * g_.uniform(.26, .60), 40 + n_)); n_ += 1
    for n_ in range(120): # and loose blocks of water ice, carried by the glacier just beyond the horizon, in groups
        q = g_.integers(15); t = np.radians(q * 24 + 9 * g_.normal()); r = 2050 + 700 * (q * 7 % 5) + 420 * abs(g_.normal()); w = float(np.clip(g_.lognormal(5.0, .5), 70, 480)); M.append((r * np.cos(t), r * np.sin(t), w, w * g_.uniform(.6, 1.2), w * g_.uniform(.30, .62), 300 + n_))
    def height(x, y, px):
        R = np.hypot(x, y); u, v = U(x, y), V(x, y); z = (16 * (fbm(x / 900, y / 900, 4, 1, .45, px=px / 900) - .5) + 20 * (fbm(x / 520 + 7, y / 520, 5, 3, .5, px=px / 520) - .5) * np.clip(R / 900 - .5, 0, 1)) * np.clip(R / 200, .1, 1) * np.clip((1850 - R) / 350, 0, 1) + 1.6 * (fbm(x / 45, y / 45, 4, 2, .45, px=px / 45) - .5)
        cl = np.clip((fbm(x / 60 + 3, y / 60, 4, 31, px=px / 60) - .43) * 5, 0, 1); s1, e1 = scoop(x, y, 7.5, 41, px); s2, e2 = scoop(x + 9, y, 1.9, 43, px); near = np.clip(1.4 - R / 900, 0, 1); z = z + near * (.12 * s1 * (.45 + .55 * cl) + .07 * s2 * (1 - .4 * cl) + .05 * scoop(x + 3, y + 5, .55, 47, px)[0])
        z = z + pits(x, y, px)[0]
        z = z + .012 * (fbm(x / .07, y / .07, 4, 13, .6, px=px / .07) - .5) * np.clip(1.5 - px / .02, 0, 1) + .040 * np.clip((fbm(x / 1.9, y / 1.9, 3, 12) - .36) * 3, 0, 1) * (fbm(x / .3, y / .3, 5, 9, .58, px=px / .3) - .5); e, n, _, _ = cells(x / 5200 + .3 * (fbm(x / 4000, y / 4000, 4, 51) - .5) + .37, y / 5200 + .3 * (fbm(x / 4000 + 9, y / 4000, 4, 52) - .5) + .21, 7); z = z - 55 * np.exp(-(e / .035) ** 2) * np.clip(R / 900 - .3, 0, 1) # troughs between slowly turning cells of ice
        for m in M: z = z + berg(u, v, px, *m)
        return z
    def colour(x, y, z, px, slope):
        C = lambda *c: np.array(c)[:, None, None]; mix = lambda p, q, k: p * (1 - k) + q * k; R = np.hypot(x, y); u, v = U(x, y), V(x, y); n1 = fbm(x / 700, y / 700, 6, 61, px=px / 700); n2 = fbm(x / 9, y / 9, 5, 62, px=px / 9)
        c = mix(C(.84, .77, .67), C(.93, .89, .81), np.clip((n1 - .5) * 3 + .5, 0, 1)) * (.93 + .14 * n2); c = mix(c, C(.62, .45, .32), np.clip((fbm(x / 2600, y / 2600, 6, 63, px=px / 2600) - .57) * 5, 0, .5))
        h_ = pits(x, y, px)[1]; c = mix(c, C(.95, .92, .86), np.clip(h_ * 14, 0, 1) * np.clip(1.6 - h_ * 7, 0, 1) * .7); c = mix(c, C(.47, .335, .245), .90 * h_ ** 1.2 * (.75 + .5 * n2)) # darker, redder dust gathers on the floors
        B = sum(berg(u, v, px, *m) for m in M); k = np.clip(B / 60, 0, 1); ice = mix(C(.62, .55, .47), C(.40, .235, .145), np.clip((fbm(x / 1500, y / 1500, 6, 64, px=px / 1500) - .42) * 4, 0, 1)); snow = np.clip((.62 - slope) / .25, 0, 1); ice = mix(ice, C(.84, .78, .68), snow * .75); return mix(c, ice, k)
    ice_ = material('ice', oren=.35, grain=(22., .0026, .07)); o, z0 = ground(height, colour, ice_, eye=1.65, naz=2400 if quick else 6000, near=1.25, far=1900, radius=RAD, rings=np.r_[np.geomspace(1.25, 50, 1250, endpoint=False), np.geomspace(50, 1900, 300)])
    range_(height, colour, material('berg', oren=.4, grain=(.06, 2.2, .10)), 1880, 34000, radius=RAD, rows=2200, naz=6000)
    rng = np.random.default_rng(6); prot = [rock(120 + i, material(f'b{i}', ((.74, .67, .57), (.62, .50, .38), (.70, .63, .54))[i % 3], attr=False, oren=.4, grain=(6., .02, .07)), detail=4 if quick else 5, flat=.62, rough=.2, facets=9) for i in range(6)]
    x, y, s = stones(rng, 4000 if quick else 16000, 1.6, 1500, .014, 4., .62, lambda x, y: (fbm(x / 50, y / 50, 3, 77) + .3 * rng.random(len(x))) > np.where(np.hypot(x, y) < 45, .53, .68)); h = height(x[None], y[None], np.full((1, len(x)), .05))[0] - z0 - 1.65; scatter(prot, np.c_[x, y, h - .06 * s * (s > .25)], s, rng, sink=.15, tilt=.14)
    sun(330, 15.6, 3.2, angle=.10); world((.034, .037, .048)); return dict(front=((AZ - 75, AZ + 75), (-34, 30), 1.65, 0))
