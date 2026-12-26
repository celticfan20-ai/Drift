"""Scots pines: a crooked trunk, a crown that starts high, tufts of needles at the twig ends, and snow lying on top."""
import numpy as np
from core import mesh
def _tube(P, r, sides=7):
    P = np.asarray(P); n = len(P); t = np.gradient(P, axis=0); t /= np.linalg.norm(t, axis=1)[:, None] + 1e-9; u = np.cross(t, [.3, .1, 1.]); u /= np.linalg.norm(u, axis=1)[:, None] + 1e-9; w = np.cross(t, u); a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    v = P[:, None] + np.asarray(r)[:, None, None] * (np.cos(a)[None, :, None] * u[:, None] + np.sin(a)[None, :, None] * w[:, None]); i = np.arange(n * sides).reshape(n, sides); j = np.roll(i, -1, 1); f = np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4); return v.reshape(-1, 3), np.r_[f[:, :3], f[:, [0, 2, 3]]]
def pine(name, seed, h, mats, needles=46, tufts=9, snow=1., young=False): # young: a small spruce, pointed, with branches down to the snow
    rng = np.random.default_rng(seed); V, F, C, n = [], [], [], 0; W = dict(bark=(.10, .065, .045), needle=(.018, .034, .018), snow=(.86, .88, .92))
    def add(v, f, c):
        nonlocal n
        V.append(v); F.append(f + n); C.append(np.tile(c, (len(v), 1))); n += len(v)
    k = 26; s = np.linspace(0, 1, k); bend = np.cumsum(rng.normal(size=(k, 2)) * .035, 0) * h / 10 * s[:, None]; T = np.c_[bend, s * h]; add(*_tube(T, h * .0165 * (1 - s) ** .75 + .018), W['bark']); tips = []
    base = .05 if young else rng.uniform(.12, .24); nb = 95 if young else int(64 + h * 5.2)
    for b in range(nb):
        q = base + (1 - base) * (b + rng.random()) / nb; p0 = np.array([np.interp(q, s, T[:, i]) for i in range(3)]); up = (q - base) / (1 - base); L = h * (.205 * (1 - up) ** .72 * min(1, .55 + up * 2.2) + .012) * rng.uniform(.55, 1.2); a = b * 2.399 + rng.normal() * .4; L = h * (.28 * (1 - up) ** 1.15 + .008) * rng.uniform(.8, 1.12) if young else L; d = np.array([np.cos(a), np.sin(a), 0.]); m = 9; t = np.linspace(0, 1, m); lift = -.42 + .75 * up if young else -.38 + .75 * up
        B = p0 + np.outer(t * L, d) + np.c_[np.cumsum(rng.normal(size=(m, 2)) * L * .022, 0), L * (lift * t + .28 * t ** 2.4)]; add(*_tube(B, (.012 + .010 * L) * (1 - t * .8), 5), W['bark'])
        load = np.clip(rng.lognormal(-.15, .7), .15, 2.2) # some branches carry much snow, some have dropped it
        for j in range(int(4 + L * (14 if young else 9))):
            tt = rng.uniform(.25, 1.) ** .7; c = np.array([np.interp(tt, t, B[:, i]) for i in range(3)]); a2 = a + rng.choice([-1, 1]) * rng.uniform(.35, 1.15); l2 = L * rng.uniform(.12, .36) * (1.25 - tt * .6) + .12; e = np.array([np.cos(a2), np.sin(a2), rng.uniform(.05, .7)]); tw = c + np.outer(np.linspace(0, 1, 4) * l2, e); add(*_tube(tw, np.linspace(.008, .004, 4), 3), W['bark'])
            for g in np.linspace(.25, 1, max(2, int(l2 * tufts))): tips.append(np.r_[c + e * l2 * g, e, load])
    tips = np.array(tips); m = len(tips) * needles; c = np.repeat(tips[:, :3], needles, 0); ax = np.repeat(tips[:, 3:6], needles, 0); d = rng.normal(size=(m, 3)); d /= np.linalg.norm(d, axis=1)[:, None]; d = d + ax / np.linalg.norm(ax, axis=1)[:, None] * .75; d /= np.linalg.norm(d, axis=1)[:, None]; l = rng.uniform(.065, .125, m)[:, None] * (1.3 if needles < 30 else 1); w = np.cross(d, rng.normal(size=(m, 3))); w /= np.linalg.norm(w, axis=1)[:, None]; w *= .0030 * (46 / needles) ** 1.2
    v = np.stack([c - w, c + w, c + d * l], 1).reshape(-1, 3); add(v, np.arange(3 * m).reshape(-1, 3), W['needle'])
    if snow: # clumps lying on the tufts
        pick = tips[rng.random(len(tips)) < .33 * snow * tips[:, 6]]; q = np.array([[np.cos(a) * np.cos(b), np.sin(a) * np.cos(b), np.sin(b)] for b in np.linspace(-.6, 1.5, 5) for a in np.linspace(0, 2 * np.pi, 8, endpoint=False)]); i = np.arange(40).reshape(5, 8); j = np.roll(i, -1, 1); f = np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4); f = np.r_[f[:, :3], f[:, [0, 2, 3]]]; r = np.clip(rng.lognormal(-2.65, .55, (len(pick), 1, 1)), .025, .17) * (np.clip(1.15 - .85 * pick[:, 2] / h, .3, 1) if young else np.ones(len(pick)))[:, None, None]; st = np.array([1.25, 1.25, .55])
        v = pick[:, None, :3] + np.array([0, 0, .025]) + q[None] * r * st * (1 + .13 * rng.normal(size=(len(pick), 40, 1))); add(v.reshape(-1, 3), (f[None] + np.arange(len(pick))[:, None, None] * 40).reshape(-1, 3), W['snow'])
    return mesh(name, np.concatenate(V), tris=np.concatenate(F), colour=np.concatenate(C), smooth=True, mat=mats)
def far_tree(name, seed, mats):
    """A tree a mile off: 1 m tall, scaled when placed."""
    rng = np.random.default_rng(seed); V, F, C, n = [], [], [], 0; v, f = _tube(np.c_[np.zeros((2, 2)), [0, .95]], [.012, .003], 4); V.append(v); F.append(f); C.append(np.tile((.08, .06, .05), (len(v), 1))); n = len(v)
    for z in np.linspace(.22, .97, 46):
        a = rng.uniform(0, 6.283); L = .19 * (1.02 - z) ** .6 * rng.uniform(.5, 1.2); d = np.array([np.cos(a), np.sin(a), -.1]); s = np.array([-d[1], d[0], 0]) * L * .4; p = np.array([0, 0, z]); v = np.array([p, p + d * L * .6 + s, p + d * L + [0, 0, .03], p + d * L * .6 - s, p + [0, 0, .045]]); f = np.array([[0, 1, 2], [0, 2, 3], [4, 1, 2], [4, 2, 3]]) + n; V.append(v); F.append(f); C.append(np.tile((.03, .045, .03) if rng.random() < .6 else (.55, .58, .62), (5, 1))); n += 5
    return mesh(name, np.concatenate(V), tris=np.concatenate(F), colour=np.concatenate(C), smooth=False, mat=mats)
