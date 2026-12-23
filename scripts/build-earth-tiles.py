"""Cuts NASA's Blue Marble (monthly, with topography) and Black Marble 2016 maps into the tiles the ISS scene streams.
Usage: python3 -I scripts/build-earth-tiles.py <dir with dec.jpg jul.jpg night.jpg clouds.jpg> public/watch/earth
Sources (public domain, NASA Earth Observatory): world.topo.2004{12,07}.3x21600x10800.jpg, BlackMarble_2016_3km_gray.jpg, bm/BlackMarble_2016_{A..D}{1,2}_gray.jpg (500 m),
Blue Marble cloud composite 4096x2048."""
import sys, os, cv2, numpy as np
from concurrent.futures import ThreadPoolExecutor
cv2.setNumThreads(2)
src, out = sys.argv[1], sys.argv[2]
W, H, T = 16384, 8192, 512
def one(name):
    a = cv2.imread(f'{src}/{name}.jpg', cv2.IMREAD_GRAYSCALE if name == 'night' else cv2.IMREAD_COLOR)
    cv2.imwrite(f'{out}/{name}-base.webp', cv2.resize(a, (2048, 1024), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 82])
    if name == 'night':
        a = cv2.resize(a, (W, H), interpolation=cv2.INTER_CUBIC)
    else:
        a = cv2.resize(a, (W, H), interpolation=cv2.INTER_AREA)
        a = np.clip(cv2.addWeighted(a, 1.35, cv2.GaussianBlur(a, (0, 0), 1.2), -0.35, 0), 0, 255).astype(np.uint8)
    os.makedirs(f'{out}/{name}', exist_ok=True); n = 0
    for r in range(1, 15):           # rows 0 and 15 are poleward of 78.75 deg: never in view from a 51.6 deg orbit
        for c in range(32):
            t = a[r*T:(r+1)*T, c*T:(c+1)*T]
            cv2.imwrite(f'{out}/{name}/{c}-{r}.webp', t, [cv2.IMWRITE_WEBP_QUALITY, 76 if name != 'night' else 70])
            n += os.path.getsize(f'{out}/{name}/{c}-{r}.webp')
    return name, n // 1000
with ThreadPoolExecutor(3) as ex: print(list(ex.map(one, [n for n in ('dec', 'jul', 'night') if os.path.exists(f'{src}/{n}.jpg')])))
# city lights again, from the 500 m version: each tile 768 px, averaged as light (not as grey), so small towns stay small
def lights(k):
    c0, r0 = 'ABCD'.index(k[0]), int(k[1]) - 1; n = 0; P = 768
    a = cv2.imread(f'{src}/bm/BlackMarble_2016_{k}_gray.jpg', cv2.IMREAD_GRAYSCALE).astype(np.float32) / 255
    a = cv2.resize(a * a, (8 * P, 8 * P), interpolation=cv2.INTER_AREA) ** .5
    a = np.clip(a + (a - cv2.GaussianBlur(a, (0, 0), 1.6)) * .9, 0, 1)
    for r in range(8):
        for c in range(8):
            C, R = c0 * 8 + c, r0 * 8 + r
            if 1 <= R <= 14:
                cv2.imwrite(f'{out}/night/{C}-{R}.webp', (a[r*P:(r+1)*P, c*P:(c+1)*P] * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 66]); n += os.path.getsize(f'{out}/night/{C}-{R}.webp')
    return k, n // 1000
if os.path.isdir(f'{src}/bm'):
    with ThreadPoolExecutor(3) as ex: print(list(ex.map(lights, [a + b for a in 'ABCD' for b in '12'])))
c = cv2.imread(f'{src}/clouds.jpg', cv2.IMREAD_GRAYSCALE)
cv2.imwrite(f'{out}/clouds.webp', c, [cv2.IMWRITE_WEBP_QUALITY, 82]); print(os.path.getsize(f'{out}/clouds.webp'))
