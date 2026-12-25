"""Titan: a drowned coast on the north sea Ligeia Mare (about 78 N). Pebbles and sand after the ground Huygens photographed in 2005; hills and bays imagined after radar maps of the coast by Cassini."""
from core import *
RAD = 2574700.; FRONT, BACK, SAMPLES = (5632, 2403), (6144, 1864), 26; AZ = 20.; LAKE = -.62
def build(S, quick):
    a = np.radians(AZ); U, V = (lambda x, y: x * np.sin(a) + y * np.cos(a)), (lambda x, y: x * np.cos(a) - y * np.sin(a))
    def height(x, y, px):
        R = np.hypot(x, y); u, v = U(x, y), V(x, y); far = np.clip((R - 60) / 500, 0, 1); shore = 8.0 + 9.5 * (fbm(v / 9 + 2, u / 30 + 1, 5, 11) - .5) + 7 * np.exp(-((v + 7) / 3.6) ** 2) + .012 * v * np.abs(v) / (1 + np.abs(v) / 60) # the water's edge, ahead of you
        d = shore - u; beach = np.where(d > 0, .075 * d, .10 * d); beach = np.clip(beach, -6, 12) - .64 + .0 * far
        # land rising behind and to the sides, and long low headlands across the water
        side = np.clip((np.abs(v) - 70 - .55 * np.maximum(u, 0) + 80 * (fbm(x / 85, y / 85, 6, 25, .55, px=px / 85) - .5)) / 420, 0, 1); hills = 95 * side ** 1.4 * (.35 + 1.3 * fbm(x / 700, y / 700, 7, 21, .52, px=px / 700)) + 60 * np.clip((-u - 30) / 500, 0, 1) * fbm(x / 420 + 7, y / 420, 7, 22, .5, px=px / 420)
        hills = hills + side ** .7 * (13 * (.42 - np.abs(2 * fbm(x / 130, y / 130, 7, 23, .52, px=px / 130) - 1)) + 1.6 * (fbm(x / 11, y / 11, 6, 24, .58, px=px / 11) - .5)) # gullies cut by rain, and broken ground between them
        n = fbm(u / 5200 + 3.4, v / 7000 + 1.1, 7, 31, .55, px=px / 5200); head = 1100 * np.clip(n - .50 + .16 * np.clip((R - 3500) / 14000, 0, 1), 0, 1) * np.clip((R - 1500) / 2500, 0, 1)
        gul = np.abs(fbm(x / 900, y / 900, 6, 41, .55, px=px / 900) - .5); head = head * (.55 + 1.6 * gul)
        near = np.clip(1.3 - R / 300, 0, 1); rip = .014 * (1 - np.abs(2 * fbm((x * .8 + y * .6) / .62, (y * .8 - x * .6) / .17, 3, 55, px=px / .17) - 1)) ** 1.5 + .008 * (fbm(x / .035, y / .035, 3, 56, .6, px=px / .035) - .5) + .03 * (fbm(x / 1.1, y / .55, 4, 51, px=px) - .5) + .16 * (fbm(x / 4.2, y / 4.2, 4, 52, px=px / 4.2) - .5) + .035 * (fbm(x / .45, y / .45, 4, 54, px=px / .45) - .5) + .010 * (fbm(x / .12, y / .12, 4, 53, px=px / .12) - .5)
        pool = np.clip((fbm(v / 3.4 + 4, u / 1.9, 4, 71) - .53) * 7, 0, 1); beach = beach - .46 * pool * pool * (3 - 2 * pool) * np.exp(-(np.clip(d, 0, None) / 5.5) ** 2) * np.clip((d + 3) / 1.5, 0, 1) # small pools where the lake reaches into the hollows
        z = beach + hills + head + rip * near; return np.where(R > 1400, np.maximum(z, -40), z) - np.where((side <= 0) & (head <= 0) & (u > shore), 1.2 * np.clip((u - shore) / 30, 0, 1), 0)
    def colour(x, y, z, px, slope):
        C = lambda *c: np.array(c)[:, None, None]; mix = lambda p, q, k: p * (1 - k) + q * k; n = fbm(x / 2.4, y / 2.4, 5, 61, px=px / 2.4); n2 = fbm(x / .3, y / .3, 4, 62, px=px / .3); n3 = fbm(x / 160, y / 160, 6, 63, px=px / 160)
        c = mix(C(.125, .066, .028), C(.215, .125, .058), np.clip((n - .5) * 3 + .5, 0, 1)) * (.74 + .52 * n2); wet = np.clip(1 - (z - z0[0] - 1.65 - LAKE + 0) / .16, 0, 1) if z0 else 0
        c = mix(c, C(.27, .175, .090), np.clip((n3 - .5) * 4, 0, 1) * np.clip((np.hypot(x, y) - 80) / 400, 0, .7)); c = mix(c, C(.10, .058, .029), np.clip((slope - .35) / .4, 0, 1) * .6); return c * (1 - .45 * np.clip(1 - (z + .64 - .02) / .14, 0, 1))
    z0 = []; m = material('sand', rough=.34, spec=.42, oren=.5, grain=(42., .0050, .26)); o, h0 = ground(height, colour, m, eye=1.65, naz=2400 if quick else 6000, near=1.3, radius=RAD, rings=np.r_[np.geomspace(1.3, 60, 300 if quick else 900, endpoint=False), 60 + 1240 * np.linspace(0, 1, 250 if quick else 1000, endpoint=False) ** 1.35, np.geomspace(1300, 60000, 150 if quick else 400)])
    lev = -.66 - h0 - 1.65; rr = np.r_[np.geomspace(3, 60000, 240)]; aa = np.linspace(0, 2 * np.pi, 361); RR, AA = np.meshgrid(rr, aa, indexing='ij'); q = np.arange(RR.size).reshape(RR.shape); sea = mesh('sea', np.stack([RR * np.sin(AA), RR * np.cos(AA), lev - RR ** 2 / (2 * RAD)], -1).reshape(-1, 3), quads=np.stack([q[:-1, :-1], q[:-1, 1:], q[1:, 1:], q[1:, :-1]], -1).reshape(-1, 4), mat=cutout('sea'))
    print('LEVEL', lev)
    rng = np.random.default_rng(9); cols = [(.20, .130, .070), (.27, .185, .105), (.16, .100, .054), (.33, .235, .145), (.13, .078, .042), (.23, .150, .083)]
    prot = [rock(60 + i, material(f'p{i}', cols[i % 6], rough=.24, spec=.75, attr=False, grain=(16., .006, .16)), detail=4 if quick else 5, flat=.68, rough=.15, facets=-4, cut=(.90, 1.15)) for i in range(9)]
    x, y, s = stones(rng, 26000 if quick else 130000, 1.15, 420, .018, .46, .44, lambda x, y: (fbm(x / 2.6, y / 1.9, 4, 77) + .10 * rng.random(len(x)) > .52) | (rng.random(len(x)) < .16)); big = np.argsort(-s)[:1500]; ok = np.ones(len(x), bool) # no two large stones may lie inside each other
    for i, a_ in enumerate(big): d_ = np.hypot(x[big[:i]] - x[a_], y[big[:i]] - y[a_]); ok[a_] = not (ok[big[:i]] & (d_ < .62 * (s[big[:i]] + s[a_]))).any()
    x, y, s = x[ok], y[ok], s[ok]; h = height(x[None], y[None], np.full((1, len(x)), .02))[0] - h0 - 1.65; k = h > lev + .05; scatter(prot, np.c_[x, y, h][k], s[k], rng, tilt=.2, sink=.15)
    # an orange sky with no Sun in it, a little brighter on one side
    H, W = 128, 256; el = np.radians(90 - (np.arange(H) + .5) / H * 180)[:, None]; az = np.radians((np.arange(W) + .5) / W * 360 - 180)[None]; g = np.exp(-((az - np.radians(-20)) ** 2) / 1.1); k = np.clip(np.sin(el), 0, 1); b = (.50 + .32 * g * (1 - .5 * k) + .10 * k) * (el > -.05); world(np.stack([b * 1.0, b * .60, b * .255], -1)); sun(-22, 24, .42, angle=34, colour=(1, .62, .28))
    return dict(front=((AZ - 75, AZ + 75), (-34, 30), 1.65, 0))
