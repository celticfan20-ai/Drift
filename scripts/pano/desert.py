"""Monument Valley (36.9975 N, 110.1105 W) on a moonless night, looking southeast at West Mitten Butte and Merrick Butte. The land is real: USGS 3DEP heights, 10 m apart, from fetch-monument.py.
Sand, stones, shrubs and the grooves in the cliffs are imagined. Lit by the sky alone."""
from core import *
RAD = 6371000.; AZ = 128.; SEE = (-30, 32); FRONT, BACK, SAMPLES = (5632, 2403), (4608, 1398), 30; LAT, LON = 36.9975, -110.1105
def shrub(seed, mat, quick):
    rng = np.random.default_rng(seed); n = 260 if quick else 620; a, t = rng.uniform(0, 6.283, n), np.arccos(rng.uniform(.12, 1, n)); d = np.stack([np.sin(t) * np.cos(a), np.sin(t) * np.sin(a), np.cos(t)], -1); L = .5 * rng.uniform(.55, 1.05, n)[:, None]; V, F = [], []
    for i in range(n): # a twig, and a few narrow leaves along it
        side = np.cross(d[i], rng.normal(size=3)); side /= np.linalg.norm(side); p0, p1 = d[i] * .04, d[i] * L[i] + rng.normal(size=3) * .05 + [0, 0, .03]; k = len(V); V += [p0 - side * .004, p0 + side * .004, p1]; F.append((k, k + 1, k + 2))
        for j in range(9):
            q = p0 + (p1 - p0) * rng.uniform(.35, 1.); u = d[i] * .6 + rng.normal(size=3) * .6; u /= np.linalg.norm(u); w = np.cross(u, rng.normal(size=3)); w /= np.linalg.norm(w); l = rng.uniform(.03, .065); k = len(V); V += [q - w * .007, q + w * .007, q + u * l]; F.append((k, k + 1, k + 2))
    return mesh(f'shrub{seed}', np.array(V) - [0, 0, .32], tris=np.array(F), mat=mat, smooth=False)
def build(S, quick):
    from scipy.ndimage import map_coordinates, gaussian_filter
    N, G = np.load(f'{S}/dl/monument/near.npz'), np.load(f'{S}/dl/monument/far.npz'); hn, hf = gaussian_filter(N['h'], .9), gaussian_filter(G['h'], .6); E_, N_ = (LON + 110.1118) * 111320 * np.cos(np.radians(LAT)), (LAT - 36.9823) * 111320 # from the middle of the pictures to where you stand
    def pick(h, p, x, y): return map_coordinates(h, [(p[1] - (y + N_) / p[2]).ravel(), (p[0] + (x + E_) / p[2]).ravel()], order=1, mode='nearest').reshape(x.shape)
    def land(x, y): k = np.clip((6200 - np.maximum(np.abs(x), np.abs(y))) / 900, 0, 1); return pick(hn, N['p'], x, y) * k + pick(hf, G['p'], x, y) * (1 - k)
    base = float(land(np.zeros((1, 1)), np.zeros((1, 1)))[0, 0]); rg = lambda f: 1 - np.abs(2 * f - 1)
    def height(x, y, px):
        R = np.hypot(x, y); far = np.clip((R - 500) / 400, 0, 1); w = 11 * far; X = x + w * (rg(fbm(x / 34, y / 34, 4, 11, .55, px=px / 34)) - .7) * 1.6; Y = y + w * (rg(fbm(x / 31 + 7, y / 31, 4, 12, .55, px=px / 31)) - .7) * 1.6; z = land(X, Y) - base # grooves in the cliffs
        q = np.clip(R / 60, 0, 1); near = float(1) * z * q + 0 * z; d = (x * .5 + y * .86) / 3.1 + 1.1 * fbm(x / 11, y / 11, 4, 31); rip = .055 * (1 - np.abs(((d * 6 % 1) ** .8) * 2 - 1)) ** 1.3 * np.clip(3 * fbm(x / 13 + 4, y / 13, 3, 32) - .8, 0, 1) * np.clip(1.3 - px / .15, 0, 1)
        return near + 1.5 * (fbm(x / 34, y / 34, 5, 5, .5, px=px / 34) - .5) + .10 * (fbm(x / 1.6, y / 1.6, 5, 6, .5, px=px / 1.6) - .5) + rip + 5 * far * (fbm(x / 90, y / 90, 6, 8, .55, px=px / 90) - .5)
    def colour(x, y, z, px, slope):
        C = lambda *c: np.array(c)[:, None, None]; mix = lambda p, q, k: p * (1 - k) + q * k; n = fbm(x / 7, y / 7, 5, 41, px=px / 7); n2 = fbm(x / .4, y / .4, 4, 42, px=px / .4); band = fbm(x / 3000, z / 16, 5, 43, px=px / 60); sand = mix(C(.46, .215, .105), C(.56, .30, .165), np.clip(n * 1.6 - .3, 0, 1)) * (.86 + .28 * n2); rock_ = mix(C(.30, .115, .055), C(.50, .235, .125), np.clip((band - .38) * 3.6, 0, 1)); return mix(sand, rock_, np.clip((slope - .22) / .25, 0, 1))
    rings = np.r_[np.geomspace(1.25, 50, 900, endpoint=False), np.geomspace(50, 600, 300, endpoint=False), steep_rings(height, 600, 5200, 1900, (AZ - 40, AZ + 40)), np.geomspace(5200, 90000, 250)]; o, z0 = ground(height, colour, material('land', oren=.7, grain=(20., .004, .12)), eye=1.65, naz=2400 if quick else 5000, nr=900, near=1.25, far=90000, radius=RAD * 7 / 6, rings=rings)
    rng = np.random.default_rng(23); lvl = lambda x, y: height(x[None], y[None], np.full((1, len(x)), .05))[0] - z0 - 1.65
    prot = [rock(60 + i, material(f'm{i}', ((.42, .19, .10), (.50, .26, .15), (.34, .15, .085), (.46, .28, .19))[i % 4], attr=False, oren=.6, grain=(9., .02, .12)), detail=4 if quick else 5, flat=.55, rough=.16, facets=9) for i in range(7)]
    x, y, s = stones(rng, 9000 if quick else 34000, 1.5, 300, .010, 1.4, .60, lambda x, y: (fbm(x / 15, y / 15, 4, 77) + .36 * rng.random(len(x))) > .60); scatter(prot, np.c_[x, y, lvl(x, y)], s, rng, sink=.14)
    bush = [shrub(500 + i, material(f'b{i}', ((.17, .19, .115), (.22, .22, .13), (.14, .15, .10), (.25, .21, .12))[i % 4], attr=False, oren=.5), quick) for i in range(6)]; m = 5000 if quick else 12000; r = 3.2 * (420 / 3.2) ** (rng.random(m) ** .62); a = rng.uniform(0, 6.283, m); x, y = r * np.sin(a), r * np.cos(a); k = (fbm(x / 26, y / 26, 4, 88) + .25 * rng.random(m)) > .57; x, y = x[k], y[k]; s = np.clip(rng.lognormal(-.35, .38, len(x)), .28, 1.5); R_ = np.hypot(x, y); s = np.minimum(s, .35 + R_ / 14); keep = []
    for i in np.argsort(R_): # room between them, as each bush drinks the water round it
        if R_[i] > 90 or not keep or (np.hypot(x[keep] - x[i], y[keep] - y[i]) > .95 * (s[keep] + s[i]) + .5).all(): keep.append(i)
    x, y, s = x[keep], y[keep], s[keep]; scatter(bush, np.c_[x, y, lvl(x, y)], s, rng, tilt=.08, sink=.10)
    # the light of a moonless night: a dim, even glow all over, and most of it from the Milky Way standing in the south-east. So the sides turned from it, and the ground under the bushes, go dark
    H_, W_ = 128, 256; el = np.radians(90 - (np.arange(H_) + .5) / H_ * 180)[:, None]; az = np.radians((np.arange(W_) + .5) / W_ * 360)[None]; up = (el > -.02); b = up * (.20 + .16 * np.exp(-np.abs(el) * 6)); world(np.stack([b * .84, b * .98, b * 1.20], -1)); sun(150, 26, 2.1, angle=30, colour=(1, .92, .80)); return dict(front=((AZ - 75, AZ + 75), (-34, 30), 1.65, 0))
