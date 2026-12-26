"""python3 scripts/pano/finish.py <work folder> <place> [quick] : turns the renders into public/watch/places/<place>/{front,back,depth}.webp
front, back: colour + where the ground is. depth.webp wraps the whole way round: r = how far (log), g = the place's own mask (a lake, for instance)."""
import sys, os, importlib.util, numpy as np, cv2
from PIL import Image
S, name, quick = sys.argv[1], sys.argv[2], len(sys.argv) > 3
OUT = f'{os.path.dirname(os.path.abspath(__file__))}/../../public/watch/places/{name}'; os.makedirs(OUT, exist_ok=True)
OPT = {'lapland': dict(gain=1.15, a0=-75, a1=75, el=(-34, 30), lake=True, even=.35, relief=.75), 'io-plume': dict(gain=.74, even=.6, relief=.4, sun=294, a0=-4, a1=146, el=(-34, 34)), 'titan-shore': dict(gain=1.5, q=90, a0=-55, a1=95, el=(-34, 30)),
       'moon-eclipse': dict(gain=3.7, a0=189, a1=339, el=(-34, 30), soft=True, even=.8, relief=.45, sun=264), 'pluto': dict(sun=330, gain=.70, even=.6, relief=.35, a0=18, a1=168, el=(-34, 30)), 'triton': dict(sun=255, gain=.74, even=.85, relief=.5, a0=277, a1=427, el=(-34, 30)), 'miranda': dict(sun=169, gain=.95, even=.45, relief=.5, a0=-39, a1=111, el=(-34, 48)),
       'desert': dict(gain=1.2, even=.45, relief=.3, a0=53, a1=203, el=(-34, 30)), 'apollo': dict(gain=1.2, a0=275, a1=375, el=(-34, 30), q=90, even=.85, relief=.35), 'comet': dict(gain=1.35, even=.8, relief=.3, sun=322, a0=-45, a1=105, el=(-34, 48)), 'mars-rim': dict(gain=1.75, even=.6, relief=.35, sun=258, a0=-70, a1=80, el=(-42, 18))}[name]
def enc(c): c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
def load(k): return np.load(f'{S}/pano/{name}-{k}.npy')
def picture(a, out, q):
    al = np.clip(a[..., 3:4], 0, 1); c = a[..., :3] / np.maximum(al, 1e-3) * OPT['gain']; solid = al[..., 0] > .5
    # carry the edge colour a little way out under the sky, so no dark or bright line shows
    w = cv2.GaussianBlur(al, (0, 0), 3)[..., None]; b = cv2.GaussianBlur(c * al, (0, 0), 3) / np.maximum(w, 1e-4); c = np.where(al > .04, c, b)
    c = 1 - np.exp(-c * 1.35) if OPT.get('soft') else c; im = (np.dstack([enc(c), al]) * 255 + .5 + (np.random.default_rng(1).random(c.shape[:2])[..., None] - .5) * .9).clip(0, 255).astype(np.uint8); im[..., 3] = (al[..., 0] * 255 + .5).astype(np.uint8)
    Image.fromarray(im, 'RGBA').save(f'{OUT}/{out}.webp', quality=q, method=5, alpha_quality=80, exact=True); print(out, im.shape, os.path.getsize(f'{OUT}/{out}.webp') // 1024, 'kB', 'brightest', np.percentile(c[solid], [50, 99, 99.9]).round(3)); return c
if quick and name == 'apollo': f = load('quick'); b = f.copy()
elif quick: # only for trying out the sky: the phone-shaped preview, in its place
    top = {'miranda': 48, 'comet': 44, 'mars-rim': 22}.get(name, 32); a = load('phone')[max(0, int((top - OPT['el'][1]) * 20)):]; W_, H_ = 1500, int(10 * (OPT['el'][1] - OPT['el'][0])); f = np.zeros((H_, W_, 5), np.float32); f[..., 4] = 1e7; f[H_ // 2 + 40:, :, :4] = [.2, .2, .2, 1]; f[H_ // 2 + 40:, :, 4] = 50
    a = cv2.resize(a, (380, a.shape[0] // 2), interpolation=cv2.INTER_AREA); y0 = max(0, int((OPT['el'][1] - top) * 10)); f[y0:y0 + len(a), 560:940] = a[:H_ - y0]; b = f
else: f, b = load('front'), load('back')
if name == 'apollo': # the real photograph goes in front, and its light is carried round behind
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from apollo_photo import paste; f, ratio = paste(f, S, (OPT['a0'], OPT['a1'], *OPT['el']), OPT['gain']); n_ = b.shape[1]; t = np.linspace(0, 1, n_)[None, :, None]; ends = [cv2.resize(ratio[:, [i]].astype(np.float32), (1, b.shape[0])).reshape(-1, 1, 3) for i in (-1, 0)]; b = b.copy(); b[..., :3] *= ends[0] * (1 - t) + ends[1] * t
if OPT.get('even') and not quick: # as the eye adapts when you turn: the darker directions are lifted, evenly all the way round. relief: slopes stand out a little more
    a0, a1 = OPT['a0'], OPT['a1']; lumi = lambda a: a[..., :3].mean(-1); ga = np.arange(360); acc, cnt = np.zeros(360), np.zeros(360)
    where = [(f, a0 + (np.arange(f.shape[1]) + .5) / f.shape[1] * (a1 - a0)), (b, a1 - .5 + (np.arange(b.shape[1]) + .5) / b.shape[1] * (360 - (a1 - a0) + 1))]
    for a, z in where: h_ = a.shape[0]; m_ = np.median(lumi(a)[int(h_ * .62):int(h_ * .95)], 0); np.add.at(acc, np.floor(z).astype(int) % 360, m_); np.add.at(cnt, np.floor(z).astype(int) % 360, 1)
    c_ = np.fft.ifft(np.fft.fft(acc / cnt) * np.exp(-.5 * (np.fft.fftfreq(360, 1 / 360) * np.radians(14)) ** 2)).real; k_ = ((np.median(c_) if name != 'apollo' else (c_[279] + c_[11]) / 2) / c_) ** OPT['even']
    q_ = np.ones(360)
    if name == 'apollo': u_ = (ga - 353) % 360; q_ = np.clip(np.minimum(u_, 304 - u_) / 30, 0, 1); q_ = q_ * q_ * (3 - 2 * q_); k_ = np.exp(np.log(np.clip(k_, .4, 2.6)) * q_) # Armstrong's photograph is left as it is, and the change comes in slowly beside it
    print('lifted', k_.min().round(2), k_.max().round(2))
    for a, z in where:
        a[..., :3] *= np.interp(z % 360, np.r_[ga + .5, 360.5], np.r_[k_, k_[0]])[None, :, None].astype(np.float32); al_ = np.clip(a[..., 3], 0, 1); s_ = a.shape[0] / 60
        l_ = lumi(a); lo = cv2.GaussianBlur(l_ * al_, (0, 0), s_) / np.maximum(cv2.GaussianBlur(al_, (0, 0), s_), 1e-3); a[..., :3] *= (np.clip(l_ / np.maximum(lo * al_, 1e-5), .4, 2.2) ** (OPT.get('relief', 0) * np.interp(z % 360, np.r_[ga + .5, 360.5], np.r_[q_, q_[0]]) * (1 + 2 * (np.clip(-np.cos(np.radians(z - OPT.get('sun', z + 90))), 0, 1) ** 2 if 'sun' in OPT else 0 * z))[None]))[..., None]
if name == 'apollo' and not quick: # any last difference in brightness where the two pictures meet is taken up slowly by the back
    hb, wb = b.shape[:2]; pf, pb = f.shape[1] / (OPT['a1'] - OPT['a0']), wb / (361 - (OPT['a1'] - OPT['a0'])); deg = (np.arange(wb) + .5) / pb
    def rows_(a, cols): v = a[:, cols, :3].mean((1, 2)); w = np.clip(a[:, cols, 3], 0, 1).mean(1); v, w = [cv2.resize(q.astype(np.float32)[:, None], (1, hb), interpolation=cv2.INTER_AREA) for q in (v, w)]; g = lambda q: cv2.GaussianBlur(q, (1, 0), 0) if 0 else cv2.GaussianBlur(q, (0, 0), hb / 64); return g(v) / np.maximum(g(w), 1e-3), w
    for fc_, bc_, d_ in ((slice(-int(2.5 * pf), None), slice(int(.5 * pb), int(3 * pb)), deg), (slice(0, int(2.5 * pf)), slice(-int(3 * pb), -int(.5 * pb)), deg[::-1])):
        A_, w_ = rows_(f, fc_); B_, _ = rows_(b, bc_); q = np.where(w_ > .5, np.clip(A_ / np.maximum(B_, 1e-5), .6, 1.6), 1); print('joined', q[w_ > .5].min().round(2), q[w_ > .5].max().round(2)); t_ = np.clip(1 - d_ / 25, 0, 1); t_ = t_ * t_ * (3 - 2 * t_); b[..., :3] *= np.exp(np.log(q) * t_[None])[..., None].astype(np.float32)
if name == 'mars-rim' and not quick: # the dusty air between you and the far wall, at full sharpness (the same sky as in marsRim.js, 3 degrees up)
    SUN = np.array([-.9354, -.1988, .2924]); s_ = .05 / np.hypot(1, .05)
    for a, (z0_, z1_) in ((f, (OPT['a0'], OPT['a1'])), (b, (OPT['a1'] - .5, OPT['a0'] + 360.5))):
        z = np.radians(z0_ + (np.arange(a.shape[1]) + .5) / a.shape[1] * (z1_ - z0_)); m_ = (np.sin(z) * SUN[0] + np.cos(z) * SUN[1]) * np.sqrt(1 - s_ * s_) + s_ * SUN[2]; d_ = np.arccos(np.clip(m_, -1, 1)); lo, hi = np.array([.74, .535, .345]), np.array([.36, .232, .137]); air = (lo + (hi - lo) * (1 - np.exp(-s_ * 2.3))) * (1 + .22 * m_[:, None]) + np.array([.30, .30, .31]) * np.exp(-d_ / .16)[:, None] + np.array([.13, .115, .10]) * np.exp(-d_ / .55)[:, None]
        al_ = np.clip(a[..., 3:4], 0, 1); t = 1 - np.exp(-np.maximum(np.where(a[..., 3] > .02, a[..., 4], 0) - 200, 0) / 78000.)[..., None]; a[..., :3] = a[..., :3] * np.array([1.05, .99, .94]) * (1 - t) + al_ * t * air[None] * np.array([.80, .84, .95]) / OPT['gain']
if not quick: # the front softens over its last 15 degrees to the sharpness of the back, so the change is never a line in the ground
    n_ = f.shape[1]; sg_ = max(1.2, .8 * n_ / (OPT['a1'] - OPT['a0']) / (b.shape[1] / (361 - (OPT['a1'] - OPT['a0'])))); e_ = np.clip(1 - np.minimum(np.arange(n_), n_ - 1 - np.arange(n_)) / (15 * n_ / (OPT['a1'] - OPT['a0'])), 0, 1).astype(np.float32); e_ = (e_ * e_ * (3 - 2 * e_))[None, :, None]; al_ = np.clip(f[..., 3:4], 0, 1)
    g_ = cv2.GaussianBlur(f[..., :3] * 1., (0, 0), sg_) / np.maximum(cv2.GaussianBlur(al_, (0, 0), sg_)[..., None], 1e-3) * al_ # only fine grain is softened: the edges of trees and stones stay sharp
    d_ = np.abs(g_ - f[..., :3]).mean(-1) / np.maximum(g_.mean(-1), 1e-4); d_ = cv2.GaussianBlur(cv2.dilate(d_, np.ones((5, 5))), (0, 0), 2)[..., None]; f[..., :3] += e_ * np.exp(-(d_ / .22) ** 4) * (al_ > .99) * (g_ - f[..., :3])
if name == 'apollo' and not quick: # the Moon's shadows are not quite black: ground lights them
    for a in (f, b): l_ = a[..., :3].mean(-1, keepdims=True); up_ = (np.arange(a.shape[0]) / a.shape[0] > .62)[:, None, None]; a[..., :3] *= np.where(up_, (l_ + .012) / (l_ + .0035), 1).astype(np.float32)
fc = picture(f, 'front', OPT.get('q', 82)); picture(b, 'back', 84)
W, H = 2048, 512; el = OPT['el']; half = (OPT['a1'] - OPT['a0']) / 2; mid = (OPT['a0'] + OPT['a1']) / 2; az = (np.arange(W) + .5) / W * 360 - 180
def rows(a): # to the size of the depth picture, near things winning
    d = np.where(a[..., 3] > .4, a[..., 4], 1e7); k = max(1, a.shape[0] // H); d = cv2.erode(d.astype(np.float32), np.ones((k, k))); return d
def pick(im, u, inter): return cv2.remap(im.astype(np.float32), np.repeat((u * im.shape[1] - .5)[None].astype(np.float32), H, 0), np.repeat(((np.arange(H) + .5) / H * im.shape[0] - .5)[:, None].astype(np.float32), W, 1), inter, borderMode=cv2.BORDER_REPLICATE)
rel = (az - mid + 180) % 360 - 180; uf = (rel + half) / (2 * half); infront = (uf >= 0) & (uf <= 1); ub = ((az - (OPT['a1'] - .5)) % 360) / (360 - 2 * half + 1)
lum = lambda a: np.where(a[..., 3] > .5, a[..., :3].max(-1), 9)
D = np.where(infront[None], pick(rows(f), uf, cv2.INTER_NEAREST), pick(rows(b), ub, cv2.INTER_NEAREST) ); r = np.clip(np.log(np.maximum(D, 1)) / 11, 0, 1)
r = cv2.GaussianBlur(cv2.erode(r.astype(np.float32), np.ones((3, 3))), (0, 0), 1.2); m = np.zeros((H, W), np.float32)
if OPT.get('lake'): # dark ice: dark, and exactly where a level surface at the lake's height would be
    down = np.sin(np.radians(el[1] - (np.arange(H) + .5) / H * (el[1] - el[0])))[:, None]; hgt = lambda D: D * down; thr = .16 if OPT['lake'] is True else OPT['lake']; dk = lambda a: (lum(a) < thr).astype(np.float32); K = np.where(infront[None], pick(dk(f), uf, cv2.INTER_LINEAR), pick(dk(b), ub, cv2.INTER_LINEAR) )
    lev = np.median(hgt(D)[(K > .9) & (down < -.004) & (D > 60) & (D < 3000)]); print('lake surface', lev); flat = (abs(hgt(D) - lev) < np.maximum(.10, D * .003)) & (down < 0); m = cv2.GaussianBlur(cv2.dilate(flat.astype(np.float32), np.ones((3, 3))), (0, 0), .8)
Image.fromarray((np.dstack([r, m, m * 0]) * 255).round().astype(np.uint8)).save(f'{OUT}/depth.webp', lossless=True); print('depth', os.path.getsize(f'{OUT}/depth.webp') // 1024, 'kB')
