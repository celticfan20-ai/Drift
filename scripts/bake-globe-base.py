#!/usr/bin/env python3
"""Stitch the coarse global base textures for the Globe (shipped so something shows instantly).
Source: NASA Trek WMTS (public domain). Tiles: 256 px, level z = 2^(z+1) x 2^z tiles, row 0 at the top.
Usage: python3 scripts/bake-globe-base.py   (writes public/globe/<world>-color.webp / <world>-dem.webp)"""
import io, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

T = 'https://trek.nasa.gov/tiles/{path}/1.0.0/default/default028mm/{z}/{y}/{x}.{ext}'
JOBS = [  # (name, trek path, ext, level, mode)
  ('mars-color', 'Mars/EQ/Mars_Viking_MDIM21_ClrMosaic_global_232m', 'jpg', 3, 'RGB'),
  ('mars-dem', 'Mars/EQ/Mars_MGS_MOLA_DEM_mosaic_global_463m_8', 'png', 3, 'L'),
  ('moon-color', 'Moon/EQ/LRO_WAC_Mosaic_Global_303ppd_v02', 'jpg', 3, 'L'),
  ('moon-dem', 'Moon/EQ/LRO_LOLA_DEM_Global_128ppd_v04', 'png', 3, 'L'),
  ('mercury-color', 'Mercury/EQ/Mercury_MESSENGER_MDIS_Basemap_EnhancedColor_Mosaic_Global_665m', 'jpg', 3, 'RGB'),
  ('mercury-dem', 'Mercury/EQ/Mercury_Messenger_USGS_DEM_Global_665m_v2', 'png', 3, 'L'),
  ('io-color', 'Io/EQ/Io_GalileoSSI_Voyager_Global_Mosaic_ClrMerge_1km', 'png', 3, 'RGB'),
  ('europa-color', 'Europa/EQ/Europa_Voyager_GalileoSSI_global_mosaic_500m', 'png', 3, 'RGB'),
  ('titan-color', 'Titan/EQ/Titan_ISS_P19658_Mosaic_Global_4km', 'png', 3, 'L'),
  ('venus-color', 'Venus/EQ/Venus_Magellan_C3-MDIR_Global_Mosaic_2025m', 'png', 3, 'L'),
]
only = sys.argv[1:]
def get(u):
    for _ in range(4):
        try: return urllib.request.urlopen(u, timeout=30).read()
        except Exception as e: err = e
    raise err
for name, path, ext, z, mode in JOBS:
    if only and name not in only: continue
    nx, ny = 2 ** (z + 1), 2 ** z
    out = Image.new('L' if mode == 'L' else 'RGB', (nx * 256, ny * 256))
    def one(xy):
        x, y = xy
        im = Image.open(io.BytesIO(get(T.format(path=path, z=z, y=y, x=x, ext=ext))))
        if mode == 'L': im = im.convert('LA').split()[0]
        else: im = im.convert('RGB')
        return x, y, im
    with ThreadPoolExecutor(8) as ex:
        for x, y, im in ex.map(one, [(x, y) for x in range(nx) for y in range(ny)]):
            out.paste(im, (x * 256, y * 256))
    q = 82 if mode == 'RGB' else 86
    out.save(f'public/globe/{name}.webp', quality=q, method=6)
    print(name, out.size)

# Venus (and Europa's south edge): the source left black "no data" gaps (poles, orbit-track slivers) with a bright fringe. Fill them from their
# surroundings (normalised, coarse-to-fine blur) so they do not show as scars; the image is radar and false colour anyway.
def fill_gaps(name):
    import numpy as np
    from PIL import ImageFilter
    from scipy.ndimage import gaussian_filter
    a = np.asarray(Image.open('public/globe/' + name + '.webp').convert('L'), dtype=np.float32)
    dark = 45 if name == 'venus-color' else 6  # Venus's slivers are dark grey, not pure black, and nothing real there is this dark
    valid = np.asarray(Image.fromarray(((a > dark) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(9)), dtype=np.float32) > 0
    m = valid.astype(np.float32)
    out = a.copy()
    todo = ~valid
    for r in (3, 8, 24, 80, 250):
        num, den = gaussian_filter(a * m, r), gaussian_filter(m, r)
        ok = todo & (den > 0.15)
        out[ok] = num[ok] / den[ok]
        m = np.where(ok, 1.0, m).astype(np.float32); a = np.where(ok, out, a); todo = todo & ~ok
    out[todo] = out[valid].mean()
    Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save('public/globe/' + name + '.webp', quality=86, method=6)
    print(name, 'gaps filled')

for n in ('venus-color', 'europa-color'):
    if not only or n in only: fill_gaps(n)

# Three maps have thin upright strips with no data: Titan's last 20 columns (its mosaic stops short of 180 deg), Mercury's
# last column and two seams in Venus. Draw each from the good columns on both sides, wrapping around 180 deg.
def fill_strip(name, x0, x1):
    import numpy as np
    im = Image.open(f'public/globe/{name}.webp'); a = np.asarray(im, dtype=np.float32).copy()
    W, n = a.shape[1], x1 - x0
    for i in range(n):
        k = (i + 1) / (n + 1)
        # mirror the ground on each side into the strip and cross-fade, so it keeps its detail
        a[:, (x0 + i) % W] = a[:, (x0 - 1 - i) % W] * (1 - k) + a[:, (x1 + n - 1 - i) % W] * k
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(f'public/globe/{name}.webp', quality=86, method=6)
    print(name, 'strip filled')

for n, x0, x1 in (('titan-color', 4074, 4096), ('mercury-color', 4094, 4096), ('venus-color', 1363, 1368), ('venus-color', 2728, 2733)):
    if not only or n in only: fill_strip(n, x0, x1)

# Titan's tiles start at 0 deg, every other world's at 180: turn it half way round (Menrva then sits at 87 W, Huygens at 168 E)
if not only or 'titan-color' in only:
    import numpy as np
    a = np.asarray(Image.open('public/globe/titan-color.webp').convert('L'))
    Image.fromarray(np.roll(a, a.shape[1] // 2, 1)).save('public/globe/titan-color.webp', quality=86, method=6)

# the half-size twins, for a world seen from far away and the small maps
for n in ('mars-color', 'moon-color', 'mercury-color', 'io-color', 'europa-color', 'titan-color', 'venus-color'):
    if not only or n in only:
        Image.open(f'public/globe/{n}.webp').resize((2048, 1024), Image.LANCZOS).save(f'public/globe/{n}-2k.webp', quality=86, method=6)
