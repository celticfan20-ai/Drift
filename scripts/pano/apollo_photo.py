"""Joins the real photograph AS11-40-5927 (Neil Armstrong, NASA) to the baked ground round it. The camera's cross marks are taken out of the photo, a purple cast along its lower edge is evened out, and it is levelled; past its edges the ground takes on its brightness and colour."""
import numpy as np, cv2
FOV, AZ = 47.6, 325. # the 60 mm lens on 53 mm film
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def clean(a):
    """The cross marks of the camera's glass plate, filled from what is beside them."""
    k = a.shape[1] / 1500; g = a.min(2); out = np.zeros(g.shape, np.uint8); bh = cv2.morphologyEx(g, cv2.MORPH_BLACKHAT, cv2.getStructuringElement(cv2.MORPH_RECT, (17, 17)))
    for gx in (162, 458, 754, 1049, 1343):
        for gy in (200, 497, 792, 1088, 1385):
            X, Y = int(gx * k), int(gy * k); r = int((60 if (gx, gy) == (754, 792) else 36) * k); y0, x0 = max(Y - r, 0), max(X - r, 0); w = bh[y0:Y + r, x0:X + r]; best = None
            for vert in (0, 1): # the darkest thin line of each direction near where one is due
                p = np.percentile(w, 60, axis=1 - vert); m = np.arange(len(p)); p = p * (abs(m - r) < 14 * k); j = int(p.argmax())
                if p[j] > 7: sl = (slice(max(j - 4, 0), j + 5), slice(None)) if not vert else (slice(None), slice(max(j - 4, 0), j + 5)); out[y0:Y + r, x0:X + r][sl] = np.maximum(out[y0:Y + r, x0:X + r][sl], 255)
    return cv2.inpaint(a, out, 5, cv2.INPAINT_TELEA), int((out > 0).sum())
def paste(f, S, box, gain):
    """f: the baked front (height, width, rgb + alpha + distance)."""
    # the scan is purple along its lower edge (q_): the soil there gets the colour of the soil above
    a = cv2.imread(f'{S}/dl/apollo5927/as11-40-5927.jpg'); a, n = clean(a); print('cross-mark pixels filled', n); P = np.clip(lin(a[..., ::-1].astype(np.float32) / 255) - .0016, 0, None); N = a.shape[0]; q_ = np.clip((np.arange(N) / N - .715) / .07, 0, 1)[:, None, None].astype(np.float32); P = P * (1 - q_ * .85) + (P @ np.array([.30, .52, .18], np.float32))[..., None] * np.array([1.05, 1, .95], np.float32) * q_ * .85; H, W = f.shape[:2]; a0, a1, e0, e1 = box; fl = N / 2 / np.tan(np.radians(FOV / 2))
    az = np.radians(a0 + (np.arange(W) + .5) / W * (a1 - a0) - AZ)[None]; el = np.radians(e1 - (np.arange(H) + .5) / H * (e1 - e0))[:, None]; hor = lambda deg: float(e1 - np.argmax(f[:, int((deg + AZ - a0) / (a1 - a0) * W), 3] > .5) / H * (e1 - e0)); L, R = hor(-23.2), hor(23.2)
    # where the photo's own horizon is, left and right, in its own degrees; the photo is turned a little and slid to meet the baked one
    yl, yr = 893 / 1500 * N, 833 / 1500 * N; roll = np.radians(-1.3); sl = lambda x, y: (x - N / 2, y - N / 2); up = 3.35
    def cam(z, e): # direction to photo pixel
        X, Y, Z = np.sin(z) * np.cos(e), np.sin(e) * np.ones_like(z), np.cos(z) * np.cos(e); t = np.radians(up); Y, Z = Y * np.cos(t) - Z * np.sin(t), Y * np.sin(t) + Z * np.cos(t); x, y = X / Z * fl, -Y / Z * fl; return x * np.cos(roll) - y * np.sin(roll) + N / 2, x * np.sin(roll) + y * np.cos(roll) + N / 2
    def miss(d, y): # how far off, in degrees, the photo's horizon sits at one side
        q = np.radians(np.linspace(-4, 4, 1601)); px, py = cam(np.full_like(q, np.radians(d)), q); return np.degrees(q[np.argmin(abs(py - y))])
    dl, dr = miss(-23.2, yl) - L, miss(23.2, yr) - R; print('horizon moved by', round(dl, 2), round(dr, 2), 'degrees'); s = np.clip((np.degrees(az) + 23.2) / 46.4, -.2, 1.2); px, py = cam(az, el + np.radians(dl + (dr - dl) * s) * np.exp(-np.maximum(el, 0) * 5))
    px, py = px.astype(np.float32), py.astype(np.float32); scale = np.degrees(1 / fl) and (fl * np.radians((a1 - a0) / W)); src = cv2.GaussianBlur(P, (0, 0), max(.3, scale / 2.6)) if scale > 1.05 else P; im = cv2.remap(src, px, py, cv2.INTER_CUBIC if scale < 1.3 else cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE).clip(0); im *= np.clip(py / (.012 * N) - .3, 0, 1)[..., None] # above the photo there is only black sky
    edge = np.minimum(np.minimum(px, N - 1 - px), N - 1 - py) / N; rng = np.random.default_rng(3); wob = cv2.resize(rng.normal(size=(max(4, H // 60), max(4, W // 60))).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC); wob += .7 * cv2.resize(rng.normal(size=(max(4, H // 16), max(4, W // 16))).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC)
    m = np.clip((edge - .050 - .016 * wob) / .042, 0, 1); m = m * m * (3 - 2 * m); land = f[..., 3] > .5; c = f[..., :3] / np.maximum(f[..., 3:4], 1e-3) * gain
    # the baked ground takes the photo's light: compared in broad strokes in a band just inside its edge, and carried outward
    band = ((edge > .012) & (edge < .16) & land & (el < np.radians(-1.2))).astype(np.float32); k = 8; sm = lambda q: cv2.resize(q, (W // k, H // k), interpolation=cv2.INTER_AREA); b = sm(band); ratio = np.ones((H // k, W // k, 3), np.float32); big = W / k / 100 # one degree, small pixels
    def spread(q, w): # nearest known values, softened, reaching everywhere
        num, den = 0, 1e-9
        for sg, wt in ((1.2, 1.), (3, .06), (8, .004), (22, .0003)): num = num + wt * cv2.GaussianBlur(q * w, (0, 0), sg * big); den = den + wt * cv2.GaussianBlur(w, (0, 0), sg * big)
        return num / den
    for i in range(3): A, B = spread(sm(im[..., i]), b), spread(sm(c[..., i].astype(np.float32)), b); ratio[..., i] = np.clip(A / np.maximum(B, 1e-4), .25, 4)
    l = ratio.mean(2, keepdims=True); tint = np.median((ratio / l).reshape(-1, 3), 0); print('tint', tint.round(3)); ratio = l * (tint * .75 + .25 * tint.mean()) # brightness follows the photo, the colour is one for all the ground
    c = c * cv2.resize(ratio, (W, H), interpolation=cv2.INTER_LINEAR); out = c * (f[..., 3:4] > .02) * f[..., 3:4] * (1 - m[..., None]) + im * m[..., None]; al = np.maximum(f[..., 3], m); g = f.copy(); g[..., :3] = out / gain; g[..., 3] = al # colours are kept already multiplied by coverage
    d = f[..., 4].copy(); u, v = px / N * 1500, py / N * 1500; lander = (u > 120) & (u < 1370) & (v > 0) & (v < 1070) & (abs(u - 745) < 250 + (v - 0) * .36) & (m > .5); d[lander & (d > 11)] = 11; g[..., 4] = np.where((m > .5) & (f[..., 3] < .5) & ~lander, 400, d); side = np.median(ratio.reshape(-1, 3), 0); return g, ratio
