#!/usr/bin/env python3
"""Render every Jupiter panorama: 4 stations x 4 times of day (+ night lightning passes).

    python render/batch.py                      # everything, 4096x2048, skips finished files
    python render/batch.py --only 1:golden      # one image (station:tod)
    python render/batch.py --res 2048x1024 --samples 16     # quick pass
    python render/batch.py --device OPTIX       # GPU (CUDA | OPTIX | HIP | METAL | ONEAPI)

Output: render/out/<station>_<tod>.png (raw) -> graded + WebP into public/places/jupiter/.
See render/README.md.
"""
import argparse, itertools, os, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')
PUB = os.path.join(HERE, '..', 'public', 'places', 'jupiter')

# station id -> scene overrides (camera height in the cloud frame, deck depth)
STATIONS = {
    # The cloud field is the same for every station (one shared bake in render/cache/); only the camera moves.
    0: dict(name='high', cam_z=26.0, deck_z=-13.0, bar_alt=29.0),    # above the towers
    1: dict(name='ammonia', cam_z=4.0, deck_z=-13.0),                 # the hero
    2: dict(name='between', cam_z=-11.0, deck_z=-24.0, bar_alt=-4.0), # under the cloud base, deck below  (first guess)
    3: dict(name='water', cam_z=-18.0, deck_z=-30.0, bar_alt=-11.0, cloud_sigma=9.0),   # dark, deep (first guess)
}
# time of day -> sun / sky / light overrides
# Physically based lighting (Rayleigh sky + sun disc + Rayleigh haze): a time of day is just the sun's
# elevation; the exposure stands in for the eye adapting. Exposure values are first guesses: check each
# at 1024x512 before the long run.
TOD = {
    'day':    dict(sun_el=55.0, exposure=1.6),
    'golden': dict(sun_el=6.0),            # hero_params.HERO (exposure 3.6, sun 9 deg)
    'sunset': dict(sun_el=0.8, exposure=5.5),
    'night':  dict(sun_el=-14.0, exposure=9.0, deck_glow=0.02),   # twilight-dark; flashes are added from the passes below
}
FLASH_SPOTS = [dict(az=-70, el=-12, dist=260), dict(az=-20, el=-18, dist=180), dict(az=35, el=-14, dist=300),
               dict(az=95, el=-16, dist=220), dict(az=150, el=-10, dist=340)]


def run(station, tod, res, samples, device, flash=None, extra=()):
    tag = f'{station}_{tod}' + (f'_flash{flash}' if flash is not None else '')
    raw = os.path.join(OUT, tag + '.png')
    if os.path.exists(raw):
        print('skip', tag)
        return raw
    sets = {**STATIONS[station], **TOD[tod]}
    sets.pop('name', None)
    cmd = [sys.executable, os.path.join(HERE, 'render.py'), '--preset', 'hero', '--res', res, '--samples', str(samples),
           '--device', device, '--out', raw, '--set', 'step_rate=1.0']
    for k, v in sets.items():
        cmd += ['--set', f'{k}={v!r}']
    if flash is not None:
        cmd += ['--set', f'lightning={[FLASH_SPOTS[flash]]!r}']
    t0 = time.time()
    subprocess.run(cmd, check=True)
    print(f'{tag}: {time.time() - t0:.0f} s')
    return raw


def finish(raw, tag):
    from PIL import Image
    graded = raw.replace('.png', '_graded.png')
    subprocess.run([sys.executable, os.path.join(HERE, 'grade.py'), raw, graded], check=True)
    os.makedirs(PUB, exist_ok=True)
    im = Image.open(graded)
    im.save(os.path.join(PUB, f'{tag}-4096.webp'), quality=100, method=6)
    im.resize((2048, 1024), Image.LANCZOS).save(os.path.join(PUB, f'{tag}-2048.webp'), lossless=True, method=4)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--res', default='4096x2048')
    ap.add_argument('--samples', type=int, default=20)
    ap.add_argument('--device', default='CPU')
    ap.add_argument('--only', default=None, help='station:tod, e.g. 1:golden')
    ap.add_argument('--no-flash', action='store_true', help='skip the night lightning passes')
    a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    jobs = [(s, t) for s in STATIONS for t in TOD]
    if a.only:
        s, t = a.only.split(':')
        jobs = [(int(s), t)]
    for s, t in jobs:
        raw = run(s, t, a.res, a.samples, a.device)
        finish(raw, f'st{s}-{t}')
        if t == 'night' and not a.no_flash:
            for f in range(len(FLASH_SPOTS)):
                run(s, t, a.res, max(8, a.samples // 2), a.device, flash=f)   # each flash alone; the app adds it live
