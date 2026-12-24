"""Airless, dusty ground: rolling, dotted with bowl craters of every size, strewn with stones."""
from core import *
def dust(x, y, px, seed=0, roll=1., big=True):
    R = np.hypot(x, y); z = roll * (22 * (fbm(x / 420, y / 420, 4, seed + 1, .45, px=px / 420) - .5) * np.clip(R / 120, .1, 1) + 1.1 * (fbm(x / 28, y / 28, 4, seed + 2, .45, px=px / 28) - .5))
    for i, (size, n, dep) in enumerate(((900., 3, .20), (240., 3, .19), (62., 3, .17), (17., 3, .15), (5.2, 3, .13), (1.7, 3, .12), (.55, 3, .11))):
        k = np.clip(1.6 - px / (size * .035), 0, 1); clear = np.clip((R - size * .30) / (size * .5), 0, 1) if size > 20 else 1
        if (k > 0).any() and (big or size < 300): z = z + craters(x + 3 * seed + i * 11, y - i * 7, n, size, seed + i, dep, dep * .22) * k * clear
    return z + .035 * (fbm(x / .5, y / .5, 5, seed + 8, .55, px=px / .5) - .5) + .008 * (fbm(x / .06, y / .06, 4, seed + 9, .6, px=px / .06) - .5)
def massif(u, v, cu, cv, w, d, hgt, seed, rough=.42):
    """A mountain worn smooth: height hgt, about w across and d deep."""
    p, q = (u - cu) / d, (v - cv) / w; n = fbm(u / (.55 * w) + seed, v / (.55 * w), 6, seed, .42); r = np.sqrt(p * p + q * q) * (1 + rough * (fbm(u / w + seed, v / w, 3, seed + 4) - .5) * 2); s = np.clip(1 - r, 0, 1); s = s * s * (3 - 2 * s); return hgt * s * (.72 + .56 * n)
