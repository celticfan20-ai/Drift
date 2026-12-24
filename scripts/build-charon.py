"""python3 -I scripts/build-charon.py <charonmap.tif> : Charon for Pluto's sky. USGS mosaic of New Horizons pictures, longitude 0 in the middle.
The far south was in winter darkness and has never been seen: it is filled with plain grey (the app says so). Colour: neutral grey ice with the rusty north, after the Ralph/MVIC colour pictures."""
import sys, os, numpy as np, cv2
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
a = np.asarray(Image.open(sys.argv[1]).resize((2048, 1024), Image.LANCZOS), np.float32) / 255; ok = (a > .02) | (np.arange(1024)[:, None] < 300); n, lab = cv2.connectedComponents((~ok).astype(np.uint8)); ok = lab != lab[1000, 1000]; ok = cv2.erode(ok.astype(np.uint8), np.ones((9, 9))).astype(np.float32)
m = float(a[ok > 0].mean()); w = cv2.GaussianBlur(ok, (0, 0), 6) * ok; fl = np.where(ok > 0, a, m); a = fl * w + m * (1 - w)
lat = 90 - (np.arange(1024)[:, None] + .5) / 1024 * 180; red = np.clip((lat - 58) / 18, 0, 1) * np.clip((.62 - cv2.GaussianBlur(a, (0, 0), 4)) * 4, 0, 1); lin = (.08 + .92 * a) ** 2.0 * .95
c = lin[..., None] * (np.array([1., .965, .92]) * (1 - red[..., None]) + np.array([1.25, .80, .56]) * red[..., None]); out = f'{os.path.dirname(os.path.abspath(__file__))}/../public/watch/places/pluto'; os.makedirs(out, exist_ok=True)
Image.fromarray((np.clip(c, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8)).save(out + '/charon.webp', quality=86, method=6); print(os.path.getsize(out + '/charon.webp') // 1024, 'kB')
