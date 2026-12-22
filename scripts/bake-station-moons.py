#!/usr/bin/env python3
"""Small moon textures for the Station (equirectangular, -180..180 E, north up).
Sources (NASA/JPL/USGS global mosaics, served by NASA Trek): the Globe's Io and Europa base maps in public/globe, and
the Ganymede Voyager/Galileo colour mosaic fetched here. Each is scaled so its mean linear brightness equals the
moon's geometric albedo (Io 0.63, Europa 0.67, Ganymede 0.43), so their relative brightness is right.
run: python3 scripts/bake-station-moons.py"""
import io, urllib.request
import numpy as np
from PIL import Image

URL = 'https://trek.nasa.gov/tiles/Ganymede/EQ/Ganymede_Voyager_GalileoSSI_Global_ClrMosaic_1435m/1.0.0/default/default028mm/{z}/{y}/{x}.png'
def ganymede():
    out = Image.new('RGB', (1024, 512))
    for y in range(2):
        for x in range(4):
            out.paste(Image.open(io.BytesIO(urllib.request.urlopen(URL.format(z=1, y=y, x=x), timeout=30).read())).convert('RGB'), (x * 256, y * 256))
    return out

#            albedo  colour kept  tint (linear)
MOONS = {'io': (0.63, 0.55, (1.00, 0.94, 0.72)), 'europa': (0.67, 0.0, (1.00, 0.97, 0.91)), 'ganymede': (0.43, 0.15, (1.0, 0.99, 0.97))}
for name, (albedo, keep, tint) in MOONS.items():
    im = ganymede() if name == 'ganymede' else Image.open(f'public/globe/{name}-color-2k.webp').convert('RGB')
    a = (np.asarray(im.resize((256, 128), Image.LANCZOS), dtype=np.float32) / 255) ** 2.2
    lum = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    lum = np.where(lum < 0.01, np.median(lum), lum)  # no-data gaps
    colour = a / np.maximum(a @ np.array([0.2126, 0.7152, 0.0722], np.float32), 0.01)[..., None]
    colour = 1 + (colour - 1) * keep
    out = np.clip(colour * np.array(tint, np.float32) * (lum / lum.mean() * albedo)[..., None], 0, 1)
    Image.fromarray((out ** (1 / 2.2) * 255).astype(np.uint8)).save(f'public/station/moon-{name}.webp', quality=88, method=6)
    print(name, out.mean((0, 1)).round(3))
