"""Saltoluokta, on the south shore of Lake Langas in Swedish Lapland (67.39 N, 18.52 E): real hills and lake (Terrain Tiles on AWS), invented snowdrifts and trees."""
from core import *
from trees import pine, far_tree
def build(S, quick):
    H = np.load(f'{S}/dl/salto.npy'); n = H.shape[0]; half = 24000.; g = lambda x, y: (int((half - y) / (2 * half) * (n - 1)), int((x + half) / (2 * half) * (n - 1)))
    from scipy.ndimage import gaussian_filter, label
    gy, gx = np.gradient(H); flat = np.hypot(gx, gy) < .02; lab, _ = label(flat); r, c = g(-300, 700); L = float(np.median(H[r-25:r+25, c-60:c+60][flat[r-25:r+25, c-60:c+60]])); water = flat & (abs(H - L) < 2.5)
    col = c; row = r
    while water[row, col]: row += 1 # south to the shore
    at = ((col / (n - 1) * 2 - 1) * half, (1 - row / (n - 1) * 2) * half - 22); print('lake level', L, 'standing at', at, flush=True); wf = gaussian_filter(water.astype(np.float32), 1.2)
    hs = gaussian_filter(H, 1.); dem, wet = Dem(hs, half, at), Dem(wf, half, at)
    shore = lambda x: 15 + 24 * np.clip((np.abs(x - .5) - 3.2) / 6, 0, 1) ** 1.5 * np.exp(-np.clip(np.abs(x) - 16, 0, None) / 30) + 5 * np.sin(x / 23 + .6) + 2.2 * np.sin(x / 7.3) + np.minimum((x / 38) ** 2 * 6, 130) - 9 * np.exp(-((x - 6) / 14) ** 2)
    from scipy.spatial import cKDTree
    q_ = np.arange(54); a_ = np.radians(-150 + 2.9 * q_ + .5 * np.sin(q_ * 2.3)); r_ = 3.4 + 2.6 * np.sin(q_ / 12.2) ** 2 + .097 * q_ + .09 * (q_ % 2); paws = cKDTree(np.c_[r_ * np.sin(a_), r_ * np.cos(a_)]) # a fox has crossed the slope on your left
    young = [(r * np.sin(np.radians(a)), r * np.cos(np.radians(a)), k) for a, r, k in ((-56, 14.5, .95), (-60, 17.5, .6), (-78, 11., .55), (-82, 13.5, 1.05), (-99, 12.5, .8), (-122, 14., 1.), (-127, 12., .5), (-150, 11.5, .7))]
    def height(x, y, px):
        R = np.hypot(x, y); d = y - shore(x); near = .13 * np.clip(-d, 0, 60) ** .92 + .75 * np.clip(-d / 14, 0, 1) * (fbm(x / 11, y / 11, 4, 3, px=px / 11) - .35) + (.26 * np.abs(fbm(x / 3.1 + 5, y / 7.5, 4, 8, px=px / 3) - .5) + .03 * (fbm(x / .35, y / .8, 3, 31, px=px / .35) - .5)) * np.clip(-d / 5, 0, 1); near = np.where(d < 0, near, 0)
        rib = 1 - np.sqrt((2 * fbm(x / 6.5 + .8 * fbm(x / 5, y / 5, 2, 13) + 9, y / 2.6, 3, 17, px=px / 2.6) - 1) ** 2 + .004); near = near + np.where(d < 0, .17 * rib ** 3 * np.clip(-d / 7, 0, 1) * np.clip((R - 1.5) / 4, 0, 1), 0) # wind ridges
        w = x * .50 + y * .87; u = x * .87 - y * .50; q = w / .30 + 5.5 * fbm(u / 1.5, w / 1.1, 4, 61); saw = q - np.floor(q); lip = np.where(saw < .72, saw / .72, (1 - saw) / .28); patch = np.clip(fbm(u / 2.6, w / 1.9, 4, 62) * 3.0 - 1.45 + .45 * np.clip((-x - .2 * R) / 4, 0, 1), 0, 1); near = near + np.where(d < 0, ((.015 + .030 * np.clip((-x - .2 * R) / 4, 0, 1)) * lip ** 1.5 * patch * np.clip(1.4 - px / .06, 0, 1) + .017 * (fbm(u / .16, w / .07, 3, 63, px=px / .07) - .5)) * np.clip(-d / 1.5, 0, 1), 0) # the crust the wind has carved
        tx = 1.5 + 1.3 * np.sin(y / 9.) - y * .05; e = np.abs(x - tx); near = near - np.where(y > 1, np.clip(-d / 2.5, 0, 1) * (.075 * np.exp(-((e - .13) / .05) ** 4) + .02 * np.exp(-(e / .3) ** 2)), 0) # somebody has skied down to the lake
        if (R < 12).any(): m_ = R < 12; e_ = paws.query(np.c_[x[m_], y[m_]], distance_upper_bound=.5)[0]; e_ = np.where(np.isfinite(e_), e_, 9.); near = np.array(near); near[m_] = near[m_] - .085 * np.exp(-(e_ / .055) ** 4) + .012 * np.exp(-((e_ - .085) / .03) ** 2)
        side = np.clip((-x - .2 * R) / 4, 0, 1); near = near + np.where(d < 0, side * .16 * (1 - np.abs(2 * fbm(x / 4.2 + 3, y / 1.7, 4, 71, px=px / 1.7) - 1)) ** 4 * np.clip((R - 2) / 4, 0, 1), 0) # sharper drifts on the west side
        for a, b, k in young: e_ = np.hypot(x - a, y - b) / k; near = near + .20 * k * np.exp(-(e_ / 1.0) ** 2) - .10 * k * np.exp(-((e_ - .62) / .22) ** 2) # the snow has drifted up round the young trees
        far = np.maximum(dem(x, y) - L, 0); far = np.where(wet(x, y) > .5, 0, far + 14 * (fbm(x / 420, y / 420, 7, 4, px=px / 420) - .5) * np.clip(far / 30, 0, 1)); k = np.clip((R - 350) / 900, 0, 1); k = k * k * (3 - 2 * k); h = near * (1 - k) + far * k
        ice = np.clip(1 - h / .16, 0, 1); e = np.maximum((fbm(x / 34 + 2, y / 60, 6, 21, px=px / 34) - .600) * 7, .75 - np.clip(d, 0, 99) / 5 + (fbm(x / 6, y / 6, 4, 5, .42, px=px / 6) - .5) * 2.6); e = e + 1.1 * (fbm(x / 2.6, y / 1.3, 5, 22, .58, px=px / 1.3) - .5) * np.clip(1.3 - R / 260, .15, 1); k2 = np.clip((e + .25) / np.maximum(1.25, px / 2), 0, 1); k2 = k2 * k2 * (3 - 2 * k2) # snow lying on the ice, with a clean edge
        return h + (.075 * k2 + .10 * np.clip(e, 0, 1)) * (R < 1500) * ice * ice
    def colour(x, y, z, px, slope):
        R = np.hypot(x, y); snow = np.array([.86, .88, .92])[:, None, None]; rockc = np.array([.075, .075, .082])[:, None, None]; wet_ = np.clip((.105 - z) / .10, 0, 1); wet_ = wet_ * wet_ * (3 - 2 * wet_); bare = np.clip((slope - .85 + .5 * (fbm(x / 160, y / 160, 5, 6, px=px / 160) - .5)) / .35, 0, 1) * (R > 500); c = snow * (1 - bare) + rockc * bare; return c + (np.array([.012, .014, .018])[:, None, None] - c) * wet_
    m = material('land', oren=.35, grain=(13., .011, .07)); o, z0 = ground(height, colour, m, eye=1.65, naz=2048 if quick else 6000, near=1.3, far=23500, rings=np.r_[np.geomspace(1.3, 70, 1350, endpoint=False), np.geomspace(70, 23500, 640)])
    rng = np.random.default_rng(12); leaf = material('leaf', oren=.2); P = [pine(f'p{i}', 40 + i, hh, leaf, needles=30 if quick else 60, tufts=10 if quick else 13) for i, hh in enumerate((12.5, 9.5, 15., 6.5))]; T = [far_tree(f't{i}', i, leaf) for i in range(6)]
    def top(x, y): return height(np.asarray(x, float)[None], np.asarray(y, float)[None], np.full((1, len(x)), .3))[0] - z0 - 1.65
    spots = [(-5.0, 14.2, 0), (-8.2, 21., 2), (-6.9, 30., 1), (8.6, 19.5, 2), (9.4, 15., 3), (13.5, 29., 0), (-13.5, 33., 0), (17., 40., 1), (-9.5, 11., 0), (-15., 15.5, 2), (-21., 19., 1), (-13., 6., 3), (13.5, 13.5, 1), (19., 15., 2), (26., 20., 0), (17., 8., 3), (-30., 26., 2), (36., 27., 2), (-24, 9, 0), (30, 11, 1)]
    for i in range(170): a, r = rng.uniform(75, 285) if i < 90 else rng.choice([-1, 1]) * rng.uniform(52, 90), rng.uniform(11, 95); spots.append((r * np.sin(np.radians(a)), r * np.cos(np.radians(a)), rng.integers(4)))
    for i in range(900): a, r = rng.uniform(66, 294), rng.uniform(48, 230); spots.append((r * np.sin(np.radians(a)), r * np.cos(np.radians(a)), rng.integers(4))) # the forest goes on behind you
    Y = [pine(f'y{i}', 70 + i, 2.3, leaf, needles=40, tufts=16, snow=1.3, young=True) for i in range(3)]
    X = np.array([(p[0], p[1]) for p in spots]); ok = (X[:, 1] < shore(X[:, 0]) - 2) | (np.arange(len(X)) < 8); Z = top(X[:, 0], X[:, 1])
    for q in P + T + Y: q.hide_render = True; q.location = (0, 0, -1e6)
    def put(q, x, y, z, s, tilt=.03): o = bpy.data.objects.new('t', q.data); o.location = (x, y, z); o.scale = (s, s, s * rng.uniform(.9, 1.12)); o.rotation_euler = (rng.normal() * tilt, rng.normal() * tilt, rng.uniform(0, 6.283)); bpy.context.collection.objects.link(o)
    for i_, ((x, y, k), z, good) in enumerate(zip(spots, Z, ok)):
        if not good: continue
        s_ = min(rng.uniform(.8, 1.15), (np.hypot(x, y) * np.tan(np.radians(28.3)) - z) / ((12.5, 9.5, 15., 6.5)[k] * 1.14)) # nobody's top is cut off by the edge of the picture
        if s_ > .42: put(P[k], x, y, z - .15, s_)
    for i, (x, y, k) in enumerate(young): put(Y[i % 3], x, y, top([x], [y])[0] - .16 * k, k, .05)
    N = 26000 if quick else 170000; a = rng.uniform(-np.pi, np.pi, N); r = 90 * (7500 / 90) ** (rng.random(N) ** .5); x, y = r * np.sin(a), r * np.cos(a); h = top(x, y) + z0 + 1.65; dens = .5 + 1.25 * (.6 * fbm(x / 420, y / 420, 5, 9) + .4 * fbm(x / 70, y / 70, 3, 10) - .5); keep = (h > 1.2) & (h < 300 + 160 * (dens - .5)) & (dens > .455 + np.clip((h - 120) / 700, 0, .3)) & (y < np.where(np.hypot(x, y) < 700, shore(x) - 4, 1e9))
    for x, y, h in zip(x[keep], y[keep], h[keep]): put(T[rng.integers(6)], x, y, h - z0 - 1.65 - .2, np.clip(rng.lognormal(1.98, .42), 2.2, 16) * (1 - h / 700), .02)
    # light: a dim night all round and a band of aurora in the north
    print('far trees', keep.sum(), flush=True); yy = np.linspace(1, 0, 64)[:, None]; xx = np.linspace(-np.pi, np.pi, 128, endpoint=False)[None]; el = (yy - .5) * np.pi; sky = (.07 + 7.5 * np.exp(-((el - .30) / .13) ** 2) * np.exp(-((xx - .55) / .7) ** 2) + 4.2 * np.exp(-((el - .60) / .11) ** 2) * np.exp(-((xx + 1.75) / .5) ** 2)) * (el > -.05); world(np.repeat(sky[..., None], 3, 2), 1.); return dict(front=((-75, 75), (-34, 30), 1.65 + z0, L))
FRONT, BACK, SAMPLES, AZ = (5632, 2400), (6144, 1864), 26, 0
