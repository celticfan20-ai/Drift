# Art-directed parameters for the hero panorama (station 1, golden hour). Used by render.py --preset hero.
HERO = dict(
    sun_strength=32.0, sun_color=(1.0, 0.64, 0.34), sun_el=6.0,
    ambient_strength=1.6, ambient_up=(0.38, 0.28, 0.52), bounce=(1.0, 0.55, 0.28),
    cloud_sigma=6.0, cover=0.30, tower_cover=0.58, tower_height=24.0, cam_z=4.0,
    top_var=9.0, billow=1.35, low_base=-11.0, zmin=-14.0,
    haze_density=0.0009, haze_color=(1.0, 0.62, 0.36), deck_glow=0.3,
    wisp_amount=0.5, step_rate=1.5, bounces=6,
)
