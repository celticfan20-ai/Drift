"""Titan: the ragged south coast of Ligeia Mare, a sea of methane (about 77 N, 111 E). The headlands and islands beyond half a mile have their real outlines, from Cassini's radar map, 351 m a pixel (fetch-usgs.py titan); how high they stand is imagined.
Pebbles and sand after the ground Huygens photographed in 2005 (PIA07232)."""
from core import *
RAD = 2574700.; FRONT, BACK, SAMPLES = (5632, 2403), (6144, 1864), 26; AZ = 20.; SEE = (-34, 24); LAKE = -1.95; LAT, LON = 77.5, 112.
def coast(S): # signed distance to the shore on a grid 200 m apart, 130 km each way from LAT, LON: above 0 on land
    from scipy.ndimage import gaussian_filter, map_coordinates, distance_transform_edt as edt, label
    A = np.load(f'{S}/dl/titansar.npy').astype(np.float32); W = A.shape[1]; ppd = W / 360; g = np.linspace(-130000, 130000, 1300); X, Y = np.meshgrid(g, -g); c, l0 = np.radians(90 - LAT), np.radians(LON); e = np.array([-np.sin(l0), np.cos(l0), 0]); u = np.array([np.sin(c) * np.cos(l0), np.sin(c) * np.sin(l0), np.cos(c)]); n = np.cross(u, e); d = np.hypot(X, Y) + 1e-6
    P = u[:, None, None] * np.cos(d / RAD) + (e[:, None, None] * X / d + n[:, None, None] * Y / d) * np.sin(d / RAD); M = map_coordinates(A, [(90 - np.degrees(np.arcsin(P[2]))) * ppd, (np.degrees(np.arctan2(P[1], P[0])) + 360) % 360 * ppd % W], order=1, mode='nearest'); sea = gaussian_filter(M, 1.6) < 62
    for q, flip in ((sea, False), (~sea, True)): lab, k = label(q); size = np.bincount(lab.ravel()); sea = np.where((size[lab] < 40) & (lab > 0), flip, sea).astype(bool) # specks of noise are not islands
    return gaussian_filter((edt(~sea) - edt(sea)) * 200., 1.), gaussian_filter(M, 1.2) / 160
def build(S, quick):
    a = np.radians(AZ); U, V = (lambda x, y: x * np.sin(a) + y * np.cos(a)), (lambda x, y: x * np.cos(a) - y * np.sin(a)); rg = lambda f: 1 - np.abs(2 * f - 1)
    sd_, br_ = coast(S); at = ((577 / 1299 * 2 - 1) * 130000, (1 - 921 / 1299 * 2) * 130000); SD, BR = Dem(sd_, 130000, at), Dem(br_, 130000, at)
    shore = lambda u, v: 12.0 + 5.0 * (fbm(v / 13 + 2, v * 0 + 1, 4, 11) - .5) * 2 + .9 * (fbm(v / 2.2, v * 0, 3, 12) - .5) * 2 + 9 * np.exp(-((v + 9.5) / 4.2) ** 2) - .0055 * v * np.abs(v) / (1 + np.abs(v) / 90) # the water's edge, ahead of you: a small spit on the left, a bay on the right
    def parts(x, y, px):
        R = np.hypot(x, y); u, v = U(x, y), V(x, y); d = shore(u, v) - u; k = np.clip((R - 500) / 500, 0, 1); s = SD(x, y) + 520 * (fbm(x / 1500, y / 1500, 7, 31, .56, px=px / 1500) - .5) * np.clip(R / 2000, 0, 1) if (R > 480).any() else 0 * x; return R, u, v, d, k, s
    def height(x, y, px):
        R, u, v, d, k, s = parts(x, y, px); beach = np.clip(np.where(d > 0, .155 * d, .13 * d), -7, 14); beach = beach + .10 * np.clip((d - 1.6) / .9, 0, 1) - .06 * np.clip((d - 3.2) / 2.5, 0, 1) + LAKE # a low step where the highest waves reached
        side = np.clip((np.abs(v) - 60 - .55 * np.maximum(u, 0) + 80 * (fbm(x / 85, y / 85, 6, 25, .55, px=px / 85) - .5)) / 420, 0, 1); hills = 80 * side ** 1.4 * (.35 + 1.3 * fbm(x / 700, y / 700, 7, 21, .52, px=px / 700)) + 60 * np.clip((-u - 30) / 500, 0, 1) * fbm(x / 420 + 7, y / 420, 7, 22, .5, px=px / 420) + side ** .7 * 13 * (rg(fbm(x / 130, y / 130, 7, 23, .52, px=px / 130)) - .58)
        calm = np.clip(np.abs(d) / 2.2, .06, 1); near = np.clip(1.3 - R / 300, 0, 1) * calm; soil = .26 * (fbm(x / 5.5, y / 5.5, 4, 52, px=px / 5.5) - .5) + .05 * (fbm(x / .8, y / .8, 4, 54, px=px / .8) - .5) + .016 * (fbm(x / .13, y / .13, 4, 53, .6, px=px / .13) - .5)
        land = 430 * (1 - np.exp(-np.maximum(s, 0) / 1300)) * (.30 + 1.5 * fbm(x / 2600 + 4, y / 2600, 7, 32, .52, px=px / 2600)) * np.clip(.45 + .8 * (BR(x, y) if (R > 480).any() else 0), .4, 1.5) - 120 * (1 - rg(fbm(x / 900, y / 900, 7, 33, .55, px=px / 900))) * np.clip(s / 700, 0, 1); real = np.where(s > 0, np.maximum(land, 1.) + 2, np.maximum(s * .05, -30)) + LAKE
        return (beach + hills * (d > 0) + soil * near) * (1 - k) + real * k
    def colour(x, y, z, px, slope):
        C = lambda *c: np.array(c)[:, None, None]; mix = lambda p, q, k: p * (1 - k) + q * k; R, u, v, d, k, s = parts(x, y, px); n = fbm(x / 2.4, y / 2.4, 5, 61, px=px / 2.4); n2 = fbm(x / .3, y / .3, 4, 62, px=px / .3); n3 = fbm(x / 160, y / 160, 6, 63, px=px / 160)
        c = mix(C(.120, .064, .028), C(.200, .115, .054), np.clip((n - .5) * 3 + .5, 0, 1)) * (.78 + .44 * n2); c = mix(c, C(.25, .160, .082), np.clip((n3 - .45) * 4, 0, 1) * np.clip((R - 40) / 200, 0, .8)); c = mix(c, C(.085, .046, .022), np.clip((slope - .30) / .4, 0, 1) * .7)
        wet = np.clip(1 - (d - 1.0 - .7 * (n - .5)) / .55, 0, 1) * (1 - k); return c * (1 - .62 * wet)
    m = material('sand', rough=.55, spec=.14, oren=.5, grain=(42., .0036, .20)); o, h0 = ground(height, colour, m, eye=1.65, naz=2400 if quick else 6000, near=1.3, radius=RAD, rings=np.r_[np.geomspace(1.3, 60, 500 if quick else 1000, endpoint=False), 60 + 1240 * np.linspace(0, 1, 250 if quick else 800, endpoint=False) ** 1.35, np.geomspace(1300, 60000, 400 if quick else 1300)])
    lev = LAKE - h0 - 1.65; rr = np.r_[np.geomspace(3, 60000, 240)]; aa = np.linspace(0, 2 * np.pi, 361); RR, AA = np.meshgrid(rr, aa, indexing='ij'); q = np.arange(RR.size).reshape(RR.shape); mesh('sea', np.stack([RR * np.sin(AA), RR * np.cos(AA), lev - RR ** 2 / (2 * RAD)], -1).reshape(-1, 3), quads=np.stack([q[:-1, :-1], q[:-1, 1:], q[1:, 1:], q[1:, :-1]], -1).reshape(-1, 4), mat=cutout('sea'))
    print('LEVEL', lev)
    rng = np.random.default_rng(9); cols = [(.40, .275, .160), (.46, .325, .195), (.33, .220, .125), (.50, .365, .230), (.28, .180, .100), (.43, .30, .18)]
    prot = [rock(60 + i, material(f'p{i}', cols[i % 6], rough=.42, spec=.35, attr=False, grain=(20., .004, .10)), detail=4 if quick else 5, flat=(.52, .64, .74)[i % 3], rough=(.05, .08, .11)[i % 3], facets=-5, cut=(1.03, 1.3)) for i in range(12)] # flattened, rounded, paler than the ground, as in the picture from Huygens
    x, y, s = stones(rng, 30000 if quick else 150000, 1.15, 420, .022, .34, .50, lambda x, y: (fbm(x / 2.8, y / 2.0, 4, 77) + .14 * rng.random(len(x)) > .555) | (rng.random(len(x)) < .10)); big = np.argsort(-s)[:6000]; ok = np.ones(len(x), bool) # no two large stones may lie inside each other
    for i, a_ in enumerate(big): d_ = np.hypot(x[big[:i]] - x[a_], y[big[:i]] - y[a_]); ok[a_] = not (ok[big[:i]] & (d_ < .74 * (s[big[:i]] + s[a_]) + .01)).any()
    x, y, s = x[ok], y[ok], s[ok]; h = height(x[None], y[None], np.full((1, len(x)), .02))[0] - h0 - 1.65; k = (h > lev + .02) | ((h > lev - .16) & (s > .16)); scatter(prot, np.c_[x, y, h][k], s[k], rng, tilt=.12, sink=.16)
    # an orange sky with no Sun in it, a little brighter on one side
    H, W = 128, 256; el = np.radians(90 - (np.arange(H) + .5) / H * 180)[:, None]; az = np.radians((np.arange(W) + .5) / W * 360 - 180)[None]; g = np.exp(-((az - np.radians(-20)) ** 2) / 1.1); k = np.clip(np.sin(el), 0, 1); b = (.50 + .32 * g * (1 - .5 * k) + .10 * k) * (el > -.05); world(np.stack([b * 1.0, b * .60, b * .255], -1)); sun(-48, 30, .95, angle=24, colour=(1, .62, .28))
    return dict(front=((AZ - 75, AZ + 75), (-34, 30), 1.65, 0))
