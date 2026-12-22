# Reads the crater-rim skyline out of NASA's Jezero panorama (PIA24264) so the 3D hills have the real shape.
# The strip is 360 degrees wide (2576 px), so 7.156 px per degree both ways; the level horizon sits near row 57.
# run: python3 scripts/extract-jezero-skyline.py   ->  src/modes/view/mars/jezeroSkyline.js
import json
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d, median_filter
im = np.asarray(Image.open('public/panoramas/jezero.jpg').convert('RGB')).astype(float)
L = im @ [.3, .59, .11]
W = L.shape[1]
K, H0 = W / 360, 57.0
rows = np.zeros(W)
for x in range(W):
    cols = [(x + d) % W for d in (-1, 0, 1)]
    c = gaussian_filter1d(L[:, cols].mean(1), 0.8)
    g = np.diff(c)[14:72]
    k = int(np.argmax(g < g.min() * 0.45))
    rows[x] = 14 + k
rows = gaussian_filter1d(median_filter(rows, 11, mode='wrap'), 1.2, mode='wrap')
el = (H0 - rows) / K
N = 1440
xs = (np.arange(N) + 0.5) / N * W - 0.5
out = np.interp(xs, np.arange(W), el, period=W)
open('src/modes/view/mars/jezeroSkyline.js', 'w').write(
    '// Made by scripts/extract-jezero-skyline.py from NASA PIA24264 (NASA/JPL-Caltech/MSSS/ASU).\n'
    '// Elevation of the skyline in hundredths of a degree, 1440 samples from the left edge of the photo to the right.\n'
    'export const JEZERO_SKYLINE = ' + json.dumps([int(round(v * 100)) for v in out], separators=(',', ':')) + '\n')
print('range', out.min(), out.max())
