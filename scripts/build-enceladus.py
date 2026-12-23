"""The south of Enceladus, seen from below its pole, from Cassini's global colour map (PIA18435, NASA/JPL/Space Science Institute/LPI).
Usage: python3 -I scripts/build-enceladus.py <PIA18435.jpg> public/watch/enceladus [preview.png]
Stereographic, pole in the middle, edge of the picture at 66 degrees from the pole. x to longitude 0 (Saturn side), y to 90 E. south.webp 4096 gray, tint.webp 1024 colour."""
import sys, os, cv2, numpy as np
src, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
m = cv2.imread(src); H, W = m.shape[:2]; m = m[H // 2:]; N = 4096; E = np.tan(np.radians(33))
v, u = np.mgrid[0:N, 0:N].astype(np.float32); x = (u + .5) / N * 2 - 1; y = (v + .5) / N * 2 - 1
co = 2 * np.degrees(np.arctan(np.hypot(x, y) * E)); lon = np.degrees(np.arctan2(y, x))         # colatitude from the south pole, east longitude
# the map's left edge is longitude 0 and it runs east (checked: Labtayt Sulci at 285 W, Aladdin crater at 27 W)
m = np.concatenate([m[:, -8:], m, m[:, :8]], 1); px = ((lon % 360) / 360 * W - .5 + 8).astype(np.float32); py = ((180 - co) / 180 * H - .5 - H // 2).astype(np.float32)
p = cv2.remap(m, px, py, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
g = p.astype(np.float32).mean(2); g = 128 + (g - cv2.GaussianBlur(g, (0, 0), 120)) * 1.0
cv2.imwrite(f'{out}/south.webp', np.clip(g, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 84])
t = cv2.resize(p, (1024, 1024), interpolation=cv2.INTER_AREA); cv2.imwrite(f'{out}/tint.webp', t, [cv2.IMWRITE_WEBP_QUALITY, 85])
if len(sys.argv) > 3:
    z = cv2.resize(p[1024:3072, 1024:3072], (1200, 1200), interpolation=cv2.INTER_AREA)
    for k in range(-5, 6): cv2.line(z, (600 + k * 100, 0), (600 + k * 100, 1199), (80, 80, 80), 1); cv2.line(z, (0, 600 + k * 100), (1199, 600 + k * 100), (80, 80, 80), 1)
    cv2.imwrite(sys.argv[3], z)
