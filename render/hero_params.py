# Hero panorama (station 1, golden hour), PHYSICALLY BASED lighting: Rayleigh sky + sun disc
# (Blender's multiple-scattering sky, no ozone), sunlight x 1/27 compensated by +4.76 EV then about -1.8 EV auto-exposure (an adapted
# eye), Rayleigh haze volume, no artificial ambient / bounce / glow. See render/README.md.
HERO = dict(
    physical=True, sun_el=9.0, sun_az=18.0, exposure=3.6, seed=2.0,
    cloud_sigma=6.0, cover=0.45, tower_cover=0.58, tower_height=11.0, cam_z=4.0,
    top_var=9.0, billow=1.35, low_base=-8.0, deck_z=-13.0, km_per_deg=2.5, deck_albedo=0.5, zmin=-12.0, deck_glow=0.2,
    wisp_amount=0.5, step_rate=2.5, bounces=5, clamp=3.0, adaptive=0.04,
)
