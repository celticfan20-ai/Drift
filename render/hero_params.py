# Hero panorama (station 1, golden hour), PHYSICALLY BASED lighting: Rayleigh sky + sun disc
# (Blender's multiple-scattering sky, no ozone), sunlight x 1/27 compensated by +4.76 EV then about -1.8 EV auto-exposure (an adapted
# eye), Rayleigh haze volume, no artificial ambient / bounce / glow. See render/README.md.
HERO = dict(
    physical=True, sun_el=6.0, sun_az=18.0, exposure=3.0,
    cloud_sigma=6.0, cover=0.30, tower_cover=0.58, tower_height=24.0, cam_z=4.0,
    top_var=9.0, billow=1.35, low_base=-11.0, zmin=-14.0, deck_glow=0.0,
    wisp_amount=0.5, step_rate=1.5, bounces=6,
)
