"""Io, 150 miles southwest of the Masubi volcano (47.5 S, 65.3 W). Colours from the USGS global mosaic; the shapes of the ground are imagined, after close Galileo pictures of frosty plains, lava lobes and slumped mountain blocks."""
from core import *
RAD = 1821600.; FRONT, BACK, SAMPLES = (5632, 2553), (4608, 1485), 40; AZ = 71.
def build(S, quick):
    a = np.radians(AZ); U, V = (lambda x, y: x * np.sin(a) + y * np.cos(a)), (lambda x, y: x * np.cos(a) - y * np.sin(a)) # ahead, to the right
    def lobe(x, y, px): # where young dark lava has run over the frost, 0..1
        u, v = U(x, y), V(x, y); n = fbm(x / 210 + 4, y / 210, 6, 71, .55, px=px / 210); e = (n - .5) * 2.4 + 1.05 - np.abs((v + 30 + .10 * u) / (26 + .20 * np.maximum(u, 0))) - np.clip((62 - u) / 40, 0, 3); return np.clip(e / .10, 0, 1), e
    def top(x, y, px): # a cracked crust with frost drifted over it
        K, k = crust(x, y, 3.4, px, 3, .05, .07, .06); K2, k2 = crust(x + 5, y, .85, px, 4, .04, .08, .03); c = K + .8 * K2 * np.clip((fbm(x / 6, y / 6, 3, 91) - .42) * 6, 0, 1); lv = -.03 + 1.15 * (fbm(x / 13 + 3, y / 13, 4, 92, .5, px=px / 13) - .46) + .10 * (fbm(x / 1.9, y / 1.9, 4, 93, px=px / 1.9) - .5)
        h, cov = buried(c, lv, .035); return h + .022 * (fbm(x / .22, y / .22, 4, 94, .6, px=px / .22) - .5) * (1 - .6 * cov), cov, np.maximum(k, k2 * .8)
    def height(x, y, px):
        R = np.hypot(x, y); u, v = U(x, y), V(x, y); f = fbm(x / 95, y / 95, 5, 5, px=px / 95) - .5; hum = np.abs(fbm(x / 17 + 3, y / 17, 5, 6, px=px / 17) - .5); z = 11 * np.exp(-(R / 130) ** 2) + 9 * f * np.clip(R / 60, .15, 1) + 1.5 * (.16 - hum) * np.clip(R / 8, .2, 1) + .10 * (fbm(x / .7, y / .7, 6, 9, .62, px=px / .7) - .5) + 26 * (fbm(x / 900, y / 900, 4, 15, px=px / 900) - .5) * np.clip(R / 700, 0, 1)
        # layered plains: low cliffs where the ground has slumped back
        t = fbm(x / 9000 + 1.7, y / 9000, 7, 33, .52, px=px / 9000); z = z + (70 * np.clip((t - .50) / .012, 0, 1) + 90 * np.clip((t - .575) / .014, 0, 1)) * np.clip((R - 2600) / 1500, 0, 1); near = np.clip(1.2 - R / 260, 0, 1); z = z + top(x, y, px)[0] * near
        L, e = lobe(x, y, px); rope = np.sin(3.1 * (V(x, y) + 5 * fbm(x / 9, y / 9, 3, 23)) + 9 * fbm(x / 14, y / 14, 3, 25)) * np.clip(1 - px / .5, 0, 1); z = z + L * (3.6 + 2.4 * np.clip(e, 0, 1.2) + 1.8 * (fbm(x / 12, y / 12, 5, 24, px=px / 12) - .5) + .10 * rope)
        def block(cu, cv, w, d, hgt, sd, tilt): # a mountain: a slab of crust, tipped up, with a steep broken front
            p, q = (u - cu) / d, (v - cv) / w; r = np.sqrt(p * p + q * q) + .55 * (fbm(u / 9000 + sd, v / 9000, 6, sd, .5, px=px / 9000) - .5); s = np.clip(1.15 - r, 0, 1); rid = 1 - np.abs(2 * fbm(u / 6000 + sd, v / 6000, 7, sd + 3, .52, px=px / 6000) - 1); return hgt * np.clip(s * (1 + tilt * q), 0, 2) ** .8 * (.55 + .6 * rid)
        return z + block(88000, -52000, 24000, 15000, 8200, 3, .5) + block(125000, 60000, 34000, 16000, 9500, 8, -.45) + block(60000, 58000, 9000, 8000, 2300, 13, .3)
    def colour(x, y, z, px, slope):
        C = lambda *c: np.array(c)[:, None, None]; mix = lambda a_, b_, k: a_ * (1 - k) + b_ * k; R = np.hypot(x, y); n1 = fbm(x / 380, y / 380, 5, 41, px=px / 380); n2 = fbm(x / 28 + 7, y / 28, 6, 42, .6, px=px / 28); n3 = fbm(x / 2.1, y / 2.1, 4, 43, .6, px=px / 2.1)
        k = np.clip((n1 - .5) * 3.2 + (n2 - .5) * 1.6 + .5, 0, 1); c = mix(C(.60, .43, .13), C(.76, .67, .40), k); c = mix(c, C(.78, .76, .72), np.clip((n2 - .55) * 7 + (n1 - .55) * 4, 0, 1) * .85); c = mix(c, C(.55, .24, .075), np.clip((.45 - n1) * 6 + (n3 - .5), 0, .85)); c = c * (.80 + .40 * n3); _, cov, kk = top(x, y, px); nr_ = np.clip(1.2 - R / 260, 0, 1); c = mix(c, mix(C(.74, .70, .58), C(.84, .83, .80), np.clip((n1 - .42) * 5, 0, 1)) * (.9 + .2 * n3), cov * nr_ * .8); c = c * (1 - .5 * kk * (1 - cov) * nr_)
        c = mix(c, C(.30, .23, .13), np.clip((slope - .55) / .5, 0, 1) * .75); L, e = lobe(x, y, px); dark = C(.060, .054, .044) * (.7 + .7 * n3); dark = mix(dark, C(.55, .47, .26), np.clip((n2 - .60) * 7, 0, .8) * np.clip(1.3 - slope * 2, 0, 1)); c = mix(c, C(.46, .40, .20), np.clip(1 - np.abs(e) / .22, 0, 1) * .5); c = mix(c, dark, L)
        far = np.clip((R - 20000) / 30000, 0, 1); return mix(c, C(.46, .37, .23) * (.75 + .5 * n1), far * .7)
    m = material('land', oren=.6, grain=(6., .010, .10)); o, z0 = ground(height, colour, m, eye=1.65, naz=2400 if quick else 6400, nr=700 if quick else 1500, near=1.3, far=170000, radius=RAD)
    rng = np.random.default_rng(5); prot = [rock(30 + i, material(f'r{i}', (.36 + .05 * i, .29 + .04 * i, .17 + .035 * i), attr=False, grain=(5., .05, .15)), detail=4 if quick else 5) for i in range(5)]; x, y, s = stones(rng, 7000 if quick else 16000, 1.6, 700, .012, 2.2, .60, lambda x, y: (fbm(x / 30, y / 30, 4, 77) + .25 * lobe(x, y, .3)[0] + .12 * rng.random(len(x))) > .5); h = height(x[None], y[None], np.full((1, len(x)), .05))[0] - z0 - 1.65; scatter(prot, np.c_[x, y, h], s, rng)
    sun(294, 21, 3.4, angle=.11, colour=(1, .985, .95)); world((.030, .027, .022)); return dict(front=((AZ - 75, AZ + 75), (-34, 34), 1.65, 0))
