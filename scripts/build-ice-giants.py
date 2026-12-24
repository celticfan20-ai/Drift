"""Neptune and Uranus for the skies of Triton and Miranda. Both are nearly featureless in true colour: pale greenish blue, Neptune a little bluer (Irwin and others, MNRAS 2024).
Bands follow Voyager 2; the few clouds are imagined."""
import os, sys, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) + '/pano')
from PIL import Image
def noise(u, v, seed): # smooth, wraps round
    r = np.random.default_rng(seed); o = 0
    for k in range(1, 7): o = o + sum(np.sin(u * m * k + v * r.uniform(-9, 9) * k + r.uniform(0, 7)) * r.normal() for m in (1, 2, 3)) / k
    return o / 4
H, W = 1024, 2048; v = np.linspace(np.pi / 2, -np.pi / 2, H)[:, None]; u = np.linspace(-np.pi, np.pi, W, endpoint=False)[None]; lat = np.degrees(v); R = f'{os.path.dirname(os.path.abspath(__file__))}/../public/watch/places'
def save(c, p): os.makedirs(f'{R}/{p.split("/")[0]}', exist_ok=True); Image.fromarray((np.clip(c, 0, 1) ** (1 / 2.2) * 255 + np.random.default_rng(1).random((H, W, 1))).astype(np.uint8)).save(f'{R}/{p}.webp', quality=92, method=6)
band = .5 + .5 * np.sin(np.radians(lat * 5.2 + 40)) * np.exp(-(lat / 75) ** 2) + .10 * noise(u, v * 6, 3) * np.exp(-(lat / 60) ** 2); c = np.array([.36, .56, .68]) * (.90 + .14 * band)[..., None]
spot = np.exp(-(((u - .35) / .20) ** 2 + ((lat + 21) / 6.5) ** 2) ** 2); c = c * (1 - .16 * spot)[..., None]
cl = np.zeros((H, W)); import cv2
for la, lo, L, th in ((-31, .33, .24, .9), (-33.5, .52, .15, .7), (-42, -.9, .30, .8), (-70, .1, .3, 1.), (27, -.3, .40, .8), (30, .9, .26, .9), (-28.5, -.45, .16, .6), (24, .35, .18, .7)): # thin methane-ice streaks, drawn out along the wind
    q = lat - la - 1.1 * (u - lo) * np.sign(la); cl += np.exp(-(q / th) ** 2 - ((u - lo) / L) ** 2 * 1.6) * np.clip(.55 + .55 * noise(u * 3 + la, v * 0, int(abs(la))) + .35 * noise(u * 2, v * 60, int(abs(la)) + 5), 0, 1)
cl = cv2.GaussianBlur(cl, (0, 0), sigmaX=6, sigmaY=1.6)
c = c + np.clip(cl, 0, 1)[..., None] * np.array([.34, .30, .26]) * .75; save(c, 'triton/neptune')
hood = 1 / (1 + np.exp(-(-lat - 45) / 7)); band = np.sin(np.radians(lat * 7)); c = np.array([.50, .70, .74]) * (.96 + .012 * band + .015 * noise(u * 0, v * 9, 5))[..., None]; c = c * (1 - hood)[..., None] + np.array([.62, .77, .78]) * hood[..., None]; save(c, 'miranda/uranus')
