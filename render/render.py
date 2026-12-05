#!/usr/bin/env python3
"""Render one Jupiter panorama.  Example:
    python render/render.py --res 1024x512 --samples 24 --out render/out/preview.png
Any config key can be overridden:  --set sun_el=9 --set cover=0.6
"""
import argparse, os, sys, time, ast
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import jupiter_scene as js

ap = argparse.ArgumentParser()
ap.add_argument('--res', default='1024x512')
ap.add_argument('--samples', type=int, default=None)
ap.add_argument('--out', default='render/out/preview.png')
ap.add_argument('--device', default='CPU')
ap.add_argument('--border', default=None, help='x0,y0,x1,y1 as image fractions (y from top): render only that region at full scale')
ap.add_argument('--preset', default=None)
ap.add_argument('--set', action='append', default=[])
a = ap.parse_args()
cfg = js.defaults()
w, h = (int(x) for x in a.res.split('x'))
cfg['res'] = (w, h)
if a.preset == 'hero':
    import hero_params
    cfg.update(hero_params.HERO)
if a.samples: cfg['samples'] = a.samples
cfg['out'] = os.path.abspath(a.out)
for kv in a.set:
    k, v = kv.split('=', 1)
    cfg[k] = ast.literal_eval(v)
cfg['device'] = a.device
if a.border: cfg['border'] = tuple(float(x) for x in a.border.split(','))
os.makedirs(os.path.dirname(cfg['out']), exist_ok=True)
t0 = time.time()
js.build(cfg)
t1 = time.time()
js.render_still()
print(f"BUILD {t1-t0:.1f}s  RENDER {time.time()-t1:.1f}s  -> {cfg['out']}")
