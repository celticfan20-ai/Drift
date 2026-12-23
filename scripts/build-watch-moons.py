"""Maps of Jupiter's moons for the eclipse view, longitude 0 (the side that faces Jupiter) in the middle, from the USGS/Galileo/Voyager mosaics on NASA Trek.
Usage: python3 -I scripts/build-watch-moons.py public/watch/jupiter   (Io and Europa already ship as public/globe/*-color-2k.webp)"""
import sys, io, urllib.request, cv2, numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
SRC = {'ganymede': ('Ganymede/EQ/Ganymede_Voyager_GalileoSSI_Global_ClrMosaic_1435m', 'png'), 'callisto': ('Callisto/EQ/Callisto_Voyager_GalileoSSI_global_mosaic_1km', 'jpg')}
Z = 3
for name, (path, ext) in SRC.items():
    def get(rc):
        for e in (ext, ext, ext, 'jpg', 'png'):
            try: return rc, Image.open(io.BytesIO(urllib.request.urlopen(f'https://trek.nasa.gov/tiles/{path}/1.0.0/default/default028mm/{Z}/{rc[0]}/{rc[1]}.{e}', timeout=20).read())).convert('RGB')
            except Exception as x: err = x
        print(name, rc, err); return rc, None
    with ThreadPoolExecutor(8) as p: got = list(p.map(get, [(r, c) for r in range(2 ** Z) for c in range(2 ** (Z + 1))]))
    im = Image.new('RGB', (4096, 2048))
    for (r, c), t in got:
        if t: im.paste(t, (c * 256, r * 256))
    im = im.resize((2048, 1024), Image.LANCZOS); a = np.array(im); print(name, 'black', (a.sum(2) < 12).mean())
    gap = cv2.dilate((a.sum(2) < 24).astype(np.uint8), np.ones((5, 5), np.uint8)); half = cv2.inpaint(cv2.resize(a, (1024, 512), interpolation=cv2.INTER_AREA), cv2.resize(gap, (1024, 512), interpolation=cv2.INTER_NEAREST), 8, cv2.INPAINT_TELEA)
    a = np.where(gap[..., None] > 0, cv2.resize(half, (2048, 1024)), a).astype(np.float32); g = a.mean(2, keepdims=True)  # never photographed: filled from the edges
    a = (g + (a - g) * .35) * np.array([1.03, 1., .95]) * (105 / g.mean()); im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    im.save(f'{sys.argv[1]}/moon-{name}.webp', quality=86)
