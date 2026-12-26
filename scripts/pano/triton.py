"""Triton, near the Mahilani plume (50 S, 2 E): the bright, pinkish southern cap that Voyager 2 saw in 1989. Relief is low there; the drifts, hollows and knobs of ice underfoot are imagined, after its rounded "cantaloupe" basins and wind streaks."""
from core import *
RAD = 1353400.; AZ = 352.; FRONT, BACK, SAMPLES = (5632, 2403), (6144, 1864), 26
def build(S, quick):
    a = np.radians(AZ); U, V = (lambda x, y: x * np.sin(a) + y * np.cos(a)), (lambda x, y: x * np.cos(a) - y * np.sin(a))
    w0 = np.radians(62); W = lambda x, y: (x * np.sin(w0) + y * np.cos(w0), x * np.cos(w0) - y * np.sin(w0)) # along and across the wind
    def drift(x, y, px): # nitrogen frost carved by the wind: long low drifts with a sharp lee edge, never two alike
        p, q = W(x, y); w = 1.6 * fbm(p / 14, q / 9, 4, 31, px=px / 9); k1 = p / 9.5 + 2.6 * fbm(p / 26, q / 11, 4, 32, px=px / 11) + w; f1 = k1 - np.floor(k1); lee = np.where(f1 < .80, f1 / .80, (1 - f1) / .20); lee = lee * lee * (3 - 2 * lee); amp = np.clip(2.6 * fbm(p / 21, q / 13, 3, 33) - .85, 0, 1)
        k2 = p / 1.5 + 2.2 * fbm(p / 3.4, q / 1.5, 4, 34, px=px / 1.5); f2 = k2 - np.floor(k2); l2 = np.where(f2 < .76, f2 / .76, (1 - f2) / .24); a2 = np.clip(3.2 * fbm(p / 5 + 7, q / 2.6, 3, 35) - 1.35, 0, 1) * np.clip(1.4 - px / .20, 0, 1); return .24 * lee * amp + .10 * l2 ** 1.3 * a2 + .05 * (1 - np.abs(2 * fbm(p / 2.4, q / .7, 4, 36, px=px / .7) - 1)) ** 2 * np.clip(1.4 - px / .15, 0, 1)
    def hollow(x, y, px): # rounded basins where the ice has turned to gas, as on Triton's "cantaloupe" ground: every size, soft floors, raised edges
        z = 0.; e = 0.
        for i, (size, n_, dep) in enumerate(((190., 2, .10), (64., 2, .10), (23., 2, .085), (8.5, 2, .07))):
            k = np.clip(1.6 - px / (size * .05), 0, 1); wx, wy = .16 * size * (fbm(x / size * 2, y / size * 2, 3, 40 + i) - .5) * 2, .16 * size * (fbm(x / size * 2 + 9, y / size * 2, 3, 44 + i) - .5) * 2; c = craters(x + wx + 31 * i, y + wy, n_, size, 50 + i, dep * 2, dep * .55) * k * (np.clip((np.hypot(x, y) - size * .4) / (size * .4), 0, 1)); z = z + c; e = e + np.clip(-c / (size * .03), 0, 1)
        return z, np.clip(e, 0, 1)
    def height(x, y, px):
        R = np.hypot(x, y); near = np.clip(1.3 - R / 700, 0, 1); hz, _ = hollow(x, y, px); z = 14 * (fbm(x / 300, y / 300, 4, 1, .45, px=px / 300) - .5) * np.clip(R / 100, .1, 1) + 1.5 * (fbm(x / 38, y / 38, 4, 2, .45, px=px / 38) - .5) * np.clip(R / 14, .25, 1) + hz + drift(x, y, px) * near + .012 * (fbm(x / .16, y / .16, 5, 9, .64, px=px / .16) - .5)
        out = np.clip(5 * fbm(x / 33 + 26.0, y / 33, 5, 70, .5, px=px / 33) - 2.55, 0, 1); z = z + out * (1.15 * (fbm(x / 5.5, y / 5.5, 6, 71, .56, px=px / 5.5) - .35) + .10 * (facets(x, y, .9, 72) - .5) * np.clip(1.5 - px / .2, 0, 1)) # knobs of hard water ice standing out of the frost
        n = fbm(x / 5200, y / 5200, 9, 21, .55, px=px / 5200); rid = 1 - np.abs(2 * fbm(x / 7000 + 4, y / 7000, 10, 22, .56, px=px / 7000) - 1); return z + np.clip((R - 900) / 5000, 0, 1) * (420 * np.clip(n - .42, 0, 1) + 620 * np.clip(rid - .80, 0, 1) * 2 + 260 * np.clip((R - 9000) / 20000, 0, 1) * n)
    def colour(x, y, z, px, slope):
        C = lambda *c: np.array(c)[:, None, None]; mix = lambda p, q, k: p * (1 - k) + q * k; R = np.hypot(x, y); p, q = W(x, y); n = fbm(x / 240, y / 240, 6, 61, px=px / 240); n2 = fbm(x / 2, y / 2, 5, 62, px=px / 2); _, e = hollow(x, y, px); out = np.clip(5 * fbm(x / 33 + 26.0, y / 33, 5, 70, .5, px=px / 33) - 2.55, 0, 1)
        c = mix(C(.86, .66, .59), C(.95, .87, .83), np.clip((n - .4) * 4, 0, 1)) * (.93 + .14 * n2); c = mix(c, C(.66, .47, .41), np.clip(e * 1.2, 0, 1) * .55); c = mix(c, C(.52, .42, .38) * (.8 + .4 * n2), np.clip(out * 1.5, 0, 1) * .8) # pinker in the hollows, gray-brown on bare ice
        st = np.clip((fbm(p / 5200 + 2, q / 520, 6, 63, .55, px=px / 520) - .53) * 7, 0, 1) * np.clip(R / 60, .25, 1); s2 = np.clip((fbm(p / 60 + 5, q / 5.5, 5, 64, .55, px=px / 5.5) - .54) * 6, 0, 1); c = mix(c, C(.30, .235, .215), np.clip(st * .66 + s2 * .34, 0, .75)) # dark dust that old plumes have dropped downwind
        return mix(c, C(.62, .47, .40), np.clip((slope - .3) / .3, 0, 1) * np.clip(R / 800, 0, 1) * .6)
    frost_ = material('frost', oren=.35, grain=(13., .0060, .07)); o, z0 = ground(height, colour, frost_, eye=1.65, naz=2400 if quick else 6000, near=1.25, far=2100, radius=RAD, rings=np.r_[np.geomspace(1.25, 50, 1250, endpoint=False), np.geomspace(50, 2100, 620)])
    range_(height, colour, material('far', oren=.4, grain=(.05, 2., .10)), 2050, 45000, radius=RAD, rows=700 if quick else 1500)
    rng = np.random.default_rng(8); prot = [rock(150 + i, material(f'b{i}', ((.62, .52, .46), (.55, .44, .39), (.64, .54, .49))[i % 3], attr=False, oren=.4, grain=(7., .02, .08)), detail=4 if quick else 5, flat=.62, rough=.2, facets=10) for i in range(6)]
    x, y, s = stones(rng, 5000 if quick else 22000, 1.5, 900, .014, 2.2, .60, lambda x, y: (fbm(x / 33 + 26.0, y / 33, 5, 70, .5) + .16 * rng.random(len(x))) > .565); h = height(x[None], y[None], np.full((1, len(x)), .05))[0] - z0 - 1.65; scatter(prot, np.c_[x, y, h], s, rng, sink=.18)
    sun(255, 25, 3.1, angle=.10); world((.048, .050, .058)); return dict(front=((AZ - 75, AZ + 75), (-34, 30), 1.65, 0))
