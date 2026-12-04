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
    0: dict(name='high', cam_z=26.0, deck_z=-46.0, tower_height=24.0),    # above the towers
    1: dict(name='ammonia', cam_z=4.0, deck_z=-42.0),                      # the hero
    2: dict(name='between', cam_z=-13.0, deck_z=-32.0),                    # under the ammonia ceiling
    3: dict(name='water', cam_z=-18.0, deck_z=-26.0, cloud_sigma=9.0),     # dark, deep
}
# time of day -> sun / sky / light overrides
TOD = {
    'day':    dict(sun_el=52.0, sun_strength=14.0, sun_color=(1.0, 0.93, 0.80), ambient_strength=2.0,
                   zenith=(0.01, 0.04, 0.28), mid=(0.10, 0.18, 0.46), horizon=(0.90, 0.72, 0.52),
                   ambient_up=(0.38, 0.45, 0.70)),
    'golden': dict(),  # hero_params.HERO as is
    'sunset': dict(sun_el=0.8, sun_strength=26.0, sun_color=(1.0, 0.42, 0.18), ambient_strength=1.0,
                   zenith=(0.01, 0.01, 0.09), mid=(0.22, 0.10, 0.24), horizon=(1.0, 0.38, 0.16),
                   ambient_up=(0.30, 0.18, 0.40), haze_color=(1.0, 0.38, 0.18)),
    'night':  dict(sun_el=-14.0, sun_strength=0.0, ambient_strength=0.10, zenith=(0.0, 0.0, 0.012),
                   mid=(0.012, 0.012, 0.04), horizon=(0.06, 0.04, 0.07), ambient_up=(0.15, 0.15, 0.4),
                   haze_color=(0.2, 0.15, 0.3), deck_glow=0.04),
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
           '--device', device, '--out', raw, '--set', 'near_half=90.0', '--set', 'vox_near=0.25', '--set', 'vox_far=1.2', '--set', 'step_rate=1.0']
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
    im.save(os.path.join(PUB, f'{tag}-4096.webp'), quality=80, method=6)
    im.resize((2048, 1024), Image.LANCZOS).save(os.path.join(PUB, f'{tag}-2048.webp'), quality=82, method=6)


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
