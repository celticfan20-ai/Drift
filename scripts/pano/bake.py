"""python3 scripts/pano/bake.py <work folder> <place> [quick | phone] : renders a place (<place>+back or <place>+front does one half only) and leaves <place>-front.npy and -back.npy in <work folder>/pano. scripts/pano/finish.py makes the pictures from them."""
import sys, os, importlib; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from core import *
S, (name, _, only), mode = sys.argv[1], sys.argv[2].partition('+'), sys.argv[3] if len(sys.argv) > 3 else ''; quick = mode == 'quick'; os.makedirs(f'{S}/pano', exist_ok=True); sc = reset(); M = importlib.import_module(name)
if mode == 'phone': import core; core.SECTOR = (getattr(M, 'AZ', 0) + float(sys.argv[4] if len(sys.argv) > 4 else 0), 21)
if mode == 'crop': import core; c = [float(v) for v in sys.argv[4].split(',')]; core.SECTOR, core.FULL = ((c[0] + c[1]) / 2, (c[1] - c[0]) / 2 + 1), True # a piece at the final sharpness: az0,az1,el0,el1
i = M.build(S, quick); (a0, a1), el = i['front'][:2]
if mode == 'phone': # what an upright phone sees first; the fourth argument moves the middle, in degrees
    m = core.SECTOR[0]; e = getattr(M, 'SEE', (-30, 32)); shoot(f'{S}/pano/{name}-phone', (m - 19, m + 19), e, (760, int(20 * (e[1] - e[0]))), 20)
elif mode == 'crop': shoot(f'{S}/pano/{name}-crop', c[:2], c[2:], (int(37.5 * (c[1] - c[0])), int(37.5 * (c[3] - c[2]))), M.SAMPLES)
elif quick:
    shoot(f'{S}/pano/{name}-quick', (a0, a1), el, (1500, int(1500 * (el[1] - el[0]) / (a1 - a0))), 24)
else:
    if only != 'front': shoot(f'{S}/pano/{name}-back', (a1 - .5, a0 + 360.5), el, M.BACK, getattr(M, 'SAMPLES', 64))
    if only != 'back': shoot(f'{S}/pano/{name}-front', (a0, a1), el, M.FRONT, getattr(M, 'SAMPLES', 64))
