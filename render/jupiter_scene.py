"""Jupiter cloudscape, built procedurally in Blender (Cycles) from Python.

Units: 1 Blender unit = 1 km.  +Z up, camera at the origin (z = cfg.cam_z),
image centre faces +Y, the right edge of the picture is +X (clockwise from above),
which is what src/modes/view/PanoramaViewer.js expects with u0 = 0.5.

Everything is driven by a config dict so the same scene makes every station / time of day
(see render.py and batch.py).  No external assets: noise is world-space procedural noise
(Geometry > Position), NOT object coordinates (those smear when the box is scaled).
"""
import hashlib
import json
import math
import os
import time
import bpy
from mathutils import Vector

R_JUPITER = 71492.0  # km (equatorial); the deck is a real-radius curved surface


# ---------------------------------------------------------------- node helpers
class N:
    """Tiny node-graph builder: every method returns an output socket."""

    def __init__(self, tree):
        self.t = tree
        self._y = 0

    def node(self, kind, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        n.location = (len(self.t.nodes) * 40 % 2000, -(len(self.t.nodes) * 55 % 1200))
        return n

    def link(self, out, inp):
        self.t.links.new(out, inp)

    def val(self, x):
        n = self.node('ShaderNodeValue')
        n.outputs[0].default_value = x
        return n.outputs[0]

    def _set(self, sock, v):
        if v is None:
            return
        if hasattr(v, 'node'):
            self.link(v, sock)
        else:
            sock.default_value = v

    def math(self, op, a, b=None, c=None, clamp=False):
        n = self.node('ShaderNodeMath', operation=op, use_clamp=clamp)
        self._set(n.inputs[0], a)
        if b is not None:
            self._set(n.inputs[1], b)
        if c is not None:
            self._set(n.inputs[2], c)
        return n.outputs[0]

    def add(self, a, b): return self.math('ADD', a, b)
    def sub(self, a, b): return self.math('SUBTRACT', a, b)
    def mul(self, a, b): return self.math('MULTIPLY', a, b)
    def div(self, a, b): return self.math('DIVIDE', a, b)
    def mn(self, a, b): return self.math('MINIMUM', a, b)
    def mx(self, a, b): return self.math('MAXIMUM', a, b)
    def pw(self, a, b): return self.math('POWER', a, b)
    def sat(self, a): return self.math('ADD', a, 0.0, clamp=True)

    def vmath(self, op, a, b=None):
        n = self.node('ShaderNodeVectorMath', operation=op)
        self._set(n.inputs[0], a)
        if b is not None:
            self._set(n.inputs[1], b)
        return n

    def smooth(self, x, lo, hi):
        """smoothstep(lo, hi, x) with float or socket edges (hi may be < lo)."""
        t = self.sat(self.div(self.sub(x, lo), self.sub(hi, lo) if hasattr(lo, 'node') or hasattr(hi, 'node') else (hi - lo)))
        return self.mul(self.mul(t, t), self.sub(3.0, self.mul(2.0, t)))

    def remap(self, x, a0, a1, b0=0.0, b1=1.0, clamp=True):
        n = self.node('ShaderNodeMapRange', clamp=clamp)
        for i, v in enumerate((x, a0, a1, b0, b1)):
            self._set(n.inputs[i], v)
        return n.outputs[0]

    def combine(self, x, y, z):
        n = self.node('ShaderNodeCombineXYZ')
        for i, v in enumerate((x, y, z)):
            self._set(n.inputs[i], v)
        return n.outputs[0]

    def separate(self, v):
        n = self.node('ShaderNodeSeparateXYZ')
        self.link(v, n.inputs[0])
        return n.outputs[0], n.outputs[1], n.outputs[2]

    def noise(self, vec, scale=1.0, detail=2.0, rough=0.5, lac=2.0, dist=0.0):
        n = self.node('ShaderNodeTexNoise', noise_dimensions='3D', normalize=True)
        self.link(vec, n.inputs['Vector'])
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = rough
        n.inputs['Lacunarity'].default_value = lac
        n.inputs['Distortion'].default_value = dist
        return n.outputs['Fac']

    def mapped(self, pos, sx, sy, sz, ox=0.0, oy=0.0, oz=0.0):
        """pos * (1/sx, 1/sy, 1/sz) + offset: noise-space coordinates from km features."""
        m = self.vmath('MULTIPLY', pos, (1.0 / sx, 1.0 / sy, 1.0 / sz))
        a = self.vmath('ADD', m.outputs[0], (ox, oy, oz))
        return a.outputs[0]


def fac_rgb(g, stops):
    """Colour ramp from a list of (pos, (r, g, b)) -> colour socket."""
    n = g.node('ShaderNodeValToRGB')
    el = n.color_ramp.elements
    while len(el) < len(stops):
        el.new(0.5)
    for e, (p, c) in zip(el, stops):
        e.position = p
        e.color = (*c, 1.0)
    return n


# ---------------------------------------------------------------- config
def defaults():
    return dict(
        name='hero',
        physical=True,        # physically based lighting (Rayleigh sky + sun disc + Rayleigh haze); False = the old art-directed rig
        bar_alt=7.0,          # km the camera sits above the 1-bar level (pressure/scale height)
        sun_dim=1.0 / 27.04,  # sunlight at 5.2 AU relative to Earth (inverse square)
        air_density=1.0, aerosol=0.15, altitude_m=2000.0, ground_albedo=0.5,
        seed=3.0,
        cam_z=1.5,            # camera altitude in the cloud frame (km)
        deck_z=-42.0,         # banded deck below the camera
        sun_az=18.0,          # degrees from the image centre, clockwise
        sun_el=7.0,           # degrees above horizon
        sun_color=(1.0, 0.70, 0.42),
        sun_strength=7.0,
        # sky (as seen by the camera) and ambient light colours
        zenith=(0.012, 0.02, 0.16),
        mid=(0.13, 0.12, 0.30),
        horizon=(0.95, 0.60, 0.34),
        ambient_up=(0.30, 0.26, 0.60),
        ambient_strength=0.9,
        bounce=(1.0, 0.55, 0.30),
        haze_density=0.0040,
        haze_color=(0.95, 0.62, 0.38),
        cloud_sigma=2.0,
        cloud_g=0.75,         # ice-crystal / droplet forward scattering
        low_top=-0.4,
        low_base=-7.0,
        tower_top=-4.0,
        tower_height=19.0,
        km_per_deg=45.0, deck_albedo=0.35, tower_scale=55.0, tower_taper=0.7, deck_glow=1.4,
        top_var=5.0, billow=0.85,
        cover=0.50,           # fraction of area with low cumulus (higher = more cover)
        tower_cover=0.66,
        wisp_z=14.5,
        wisp_amount=1.0,
        lightning=[],         # list of dict(az, el, dist_km, power)
        stars=0.0,
        # render
        grids=[(16.0, 0.08), (50.0, 0.2), (140.0, 0.5), (450.0, 1.6)], vox_scale=1.0, zmin=-12.0, zmax=24.0,
        edge_lo=0.10, edge_hi=0.22, erode=0.42,
        res=(1024, 512),
        samples=32,
        step_rate=1.0, adaptive=0.02, clamp=20.0, guiding=True,
        max_steps=1024,
        bounces=5,
        denoise=True,
        view='AgX',
        look='None',
        exposure=0.0,
        gamma=1.0,
        out='/tmp/out.png',
    )


# ---------------------------------------------------------------- scene
def sun_vec(az, el):
    a, e = math.radians(az), math.radians(el)
    return Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)))


def build(cfg):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.unit_settings.system = 'NONE'

    # --- camera: full-sphere equirectangular, looking +Y
    cam_d = bpy.data.cameras.new('cam')
    cam_d.type = 'PANO'
    cam_d.panorama_type = 'EQUIRECTANGULAR'
    cam_d.latitude_min = -math.pi / 2
    cam_d.latitude_max = math.pi / 2
    cam_d.longitude_min = -math.pi
    cam_d.longitude_max = math.pi
    cam_d.clip_start = 0.001
    cam_d.clip_end = 1e6
    cam = bpy.data.objects.new('cam', cam_d)
    sc.collection.objects.link(cam)
    cam.location = (0, 0, cfg['cam_z'])
    cam.rotation_euler = (math.radians(90), 0, 0)
    sc.camera = cam

    # --- sun
    sd = sun_vec(cfg['sun_az'], cfg['sun_el'])
    if not cfg['physical']:
        add_sun_lamp(cfg, sd)
    if cfg['physical']:
        build_world_physical(cfg)
    else:
        build_world(cfg, sd)
    if cfg.get('haze', True): build_haze(cfg)
    if cfg.get('deck', True): build_deck(cfg)
    if cfg.get('clouds', True): build_clouds(cfg)
    for i, l in enumerate(cfg['lightning']):
        add_lightning(cfg, i, l)
    configure_render(cfg)


def add_sun_lamp(cfg, sd):
    sc = bpy.context.scene
    sun_d = bpy.data.lights.new('sun', 'SUN')
    sun_d.angle = math.radians(0.1)   # Jupiter's Sun is ~0.1 deg across
    sun_d.color = cfg['sun_color']
    sun_d.energy = cfg['sun_strength']
    sun = bpy.data.objects.new('sun', sun_d)
    sc.collection.objects.link(sun)
    sun.rotation_euler = sd.to_track_quat('Z', 'Y').to_euler()


def build_world_physical(cfg):
    """Rayleigh sky + sun disc from Blender's physical sky model (multiple scattering).
    Earth-like air column scaled to the pressure at the camera; no ozone (Jupiter has none);
    sunlight is 1/27 of Earth's (exposure compensates, like an adapted eye)."""
    w = bpy.data.worlds.new('w')
    bpy.context.scene.world = w
    w.use_nodes = True
    t = w.node_tree
    t.nodes.clear()
    sky = t.nodes.new('ShaderNodeTexSky')
    sky.sky_type = 'MULTIPLE_SCATTERING'
    sky.sun_disc = True
    sky.sun_size = math.radians(0.1)
    sky.sun_intensity = 1.0   # note: this only scales the disc, so the 1/27 dimming goes on the Background strength
    sky.sun_elevation = math.radians(cfg['sun_el'])
    sky.sun_rotation = math.radians(cfg['sun_az'])
    sky.altitude = cfg['altitude_m']
    sky.air_density = cfg['air_density']
    sky.aerosol_density = cfg['aerosol']
    sky.ozone_density = 0.0
    sky.ground_albedo = cfg['ground_albedo']
    bg = t.nodes.new('ShaderNodeBackground')
    bg.inputs['Strength'].default_value = cfg['sun_dim']
    out = t.nodes.new('ShaderNodeOutputWorld')
    t.links.new(sky.outputs[0], bg.inputs['Color'])
    t.links.new(bg.outputs[0], out.inputs['Surface'])


def build_world(cfg, sd):
    w = bpy.data.worlds.new('w')
    bpy.context.scene.world = w
    w.use_nodes = True
    t = w.node_tree
    t.nodes.clear()
    g = N(t)
    out = t.nodes.new('ShaderNodeOutputWorld')

    # view direction (world background gets the ray direction as Generated/Object)
    tc = g.node('ShaderNodeTexCoord')
    # In the world, 'Generated' is the (unnormalised) ray direction mapped 0..1; remap to -1..1
    v = g.vmath('NORMALIZE', tc.outputs['Object'])
    vx, vy, vz = g.separate(v.outputs[0])

    # camera-visible sky -------------------------------------------------------
    h = g.sat(vz)                                    # elevation sine above the horizon
    ramp = fac_rgb(g, [
        (0.0, cfg['horizon']),
        (0.10, tuple(c * 0.5 + h2 * 0.5 for c, h2 in zip(cfg['horizon'], cfg['mid']))),
        (0.30, cfg['mid']),
        (0.75, cfg['zenith']),
        (1.0, cfg['zenith']),
    ])
    g.link(g.pw(h, 0.7), ramp.inputs[0])
    sky = ramp.outputs[0]
    # sun glow: wide warm halo + tight core + disc
    sdv = tuple(sd)
    cosang = g.vmath('DOT_PRODUCT', v.outputs[0], sdv).outputs['Value']
    ang = g.math('ARCCOSINE', g.math('MINIMUM', cosang, 1.0))
    halo = g.add(g.mul(g.math('EXPONENT', g.mul(ang, -9.0)), 0.55), g.mul(g.math('EXPONENT', g.mul(ang, -38.0)), 2.6))
    halo = g.add(halo, g.mul(g.math('EXPONENT', g.mul(ang, -160.0)), 14.0))
    disc = g.smooth(ang, math.radians(0.07), math.radians(0.04))
    glow_col = g.node('ShaderNodeRGB')
    glow_col.outputs[0].default_value = (*cfg['sun_color'], 1)
    sun_vis = g.node('ShaderNodeMix', data_type='RGBA', blend_type='MIX')
    sun_vis.inputs[0].default_value = 0.35
    g.link(glow_col.outputs[0], sun_vis.inputs[6])
    sun_vis.inputs[7].default_value = (1, 0.96, 0.9, 1)
    emit_sun = g.vmath('SCALE', sun_vis.outputs[2])
    g.link(g.add(g.mul(halo, 0.9), g.mul(disc, 900.0)), emit_sun.inputs['Scale'])
    sky_vis = g.vmath('ADD', sky, emit_sun.outputs[0])
    # below the horizon (only seen through gaps in haze): fade to horizon tint
    below = g.smooth(vz, 0.0, -0.05)
    haze_c = g.node('ShaderNodeRGB')
    haze_c.outputs[0].default_value = (*cfg['horizon'], 1)
    sky_vis = g.node('ShaderNodeMix', data_type='RGBA')
    sky_vis_in = g.vmath('ADD', sky, emit_sun.outputs[0])
    g.link(below, sky_vis.inputs[0])
    g.link(sky_vis_in.outputs[0], sky_vis.inputs[6])
    g.link(haze_c.outputs[0], sky_vis.inputs[7])

    # lighting-only environment ----------------------------------------------
    amb = g.node('ShaderNodeValToRGB')
    el = amb.color_ramp.elements
    el[0].position = 0.0
    el[0].color = (*cfg['bounce'], 1)
    el[1].position = 1.0
    el[1].color = (*cfg['ambient_up'], 1)
    mid = el.new(0.5)
    mid.color = tuple([c * 0.5 + b * 0.5 for c, b in zip(cfg['ambient_up'], cfg['bounce'])] + [1])
    g.link(g.remap(vz, -0.6, 0.8, 0.0, 1.0), amb.inputs[0])

    lp = g.node('ShaderNodeLightPath')
    is_cam = lp.outputs['Is Camera Ray']
    mix = g.node('ShaderNodeMix', data_type='RGBA')
    g.link(is_cam, mix.inputs[0])
    g.link(amb.outputs[0], mix.inputs[6])
    g.link(sky_vis.outputs[2], mix.inputs[7])
    bg = g.node('ShaderNodeBackground')
    g.link(mix.outputs[2], bg.inputs['Color'])
    # strength: ambient strength for light rays, 1 for camera rays
    st = g.add(g.mul(g.sub(1.0, is_cam), cfg['ambient_strength']), is_cam)
    g.link(st, bg.inputs['Strength'])

    g.link(bg.outputs[0], out.inputs['Surface'])


def build_haze(cfg):
    """Aerial perspective as a HOMOGENEOUS slab of Rayleigh haze from below the deck up to the camera's
    level (homogeneous volumes are analytic = fast; the sky node already holds the air above the camera).
    Density = the mean of the real exp(-z/H) profile over the slab."""
    deck_z, cz = cfg['deck_z'], cfg['cam_z']
    z0, z1 = deck_z - 3.0, cz + 0.5
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    ob = bpy.context.active_object
    ob.name = 'haze'
    ob.scale = (3000.0, 3000.0, z1 - z0)
    ob.location = (0, 0, (z0 + z1) / 2)
    bpy.ops.object.transform_apply(location=True, scale=True)
    m = bpy.data.materials.new('haze')
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    g = N(t)
    out = t.nodes.new('ShaderNodeOutputMaterial')
    if cfg['physical']:
        # Rayleigh scattering by the H2/He air: tau(550nm) = 0.12 per bar looking straight down (same order as
        # Earth's 0.10), scale height 27 km, lambda^-4 colours (R,G,B) = (0.51, 1, 2.2) x the 550 nm value.
        H = 27.0
        zbar = cz - cfg['bar_alt']
        mean = (math.exp(-(z1 - zbar) / H) - math.exp(-(z0 - zbar) / H)) / (-(z1 - z0) / H)
        sigma550 = 0.12 / H * mean
        sc = g.node('ShaderNodeVolumeScatter', phase='RAYLEIGH')
        sc.inputs['Color'].default_value = (0.51 / 2.2, 1.0 / 2.2, 1.0, 1)
        sc.inputs['Density'].default_value = sigma550 * 2.2
        g.link(sc.outputs[0], out.inputs['Volume'])
    else:
        pv = g.node('ShaderNodeVolumePrincipled')
        pv.inputs['Color'].default_value = (*cfg['haze_color'], 1)
        pv.inputs['Anisotropy'].default_value = 0.5
        pv.inputs['Density'].default_value = cfg['haze_density']
        g.link(pv.outputs[0], out.inputs['Volume'])
    ob.data.materials.append(m)


def polar_grid(name, rmax, z0, nr=220, ns=240, rmin=0.2, curvature=True):
    """A polar-grid mesh under the camera, dropped by r^2/2R so the deck follows a real
    Jupiter-radius sphere (a UV sphere that big is far too coarse)."""
    import bmesh
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    for i in range(nr + 1):
        f = i / nr
        r = rmin * (rmax / rmin) ** f if i else 0.0
        rings.append(r)
    verts = []
    for ri, r in enumerate(rings):
        if ri == 0:
            verts.append([bm.verts.new((0, 0, z0))])
            continue
        row = []
        zr = z0 - (r * r / (2 * R_JUPITER) if curvature else 0.0)
        for s in range(ns):
            a = 2 * math.pi * s / ns
            row.append(bm.verts.new((r * math.cos(a), r * math.sin(a), zr)))
        verts.append(row)
    for ri in range(1, nr + 1):
        for s in range(ns):
            s2 = (s + 1) % ns
            if ri == 1:
                bm.faces.new((verts[0][0], verts[1][s], verts[1][s2]))
            else:
                bm.faces.new((verts[ri - 1][s], verts[ri][s], verts[ri][s2], verts[ri - 1][s2]))
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def build_deck(cfg):
    ob = polar_grid('deck', 2700.0, cfg['deck_z'])
    m = bpy.data.materials.new('deck')
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    g = N(t)
    out = t.nodes.new('ShaderNodeOutputMaterial')
    pos = g.node('ShaderNodeNewGeometry').outputs['Position']
    # artistic latitude scale: 1 deg of belt/zone structure per KM_PER_DEG km, so the
    # bands are resolved within the ~2,400 km the camera can see (real: 1,248 km/deg)
    KM_PER_DEG = cfg['km_per_deg']
    px, py, pz = g.separate(pos)
    # domain-warp the latitude with noise: ragged, jet-driven belt edges
    warp = g.noise(g.mapped(pos, 260.0, 260.0, 1e5, 3.1, 7.7, 0), 1.0, 5, 0.55)
    warp2 = g.noise(g.mapped(pos, 900.0, 90.0, 1e5, 9.0, 1.0, 0), 1.0, 4, 0.55)
    lat0 = -23.5
    lat = g.add(lat0, g.div(py, KM_PER_DEG))
    lat = g.add(lat, g.mul(g.sub(warp, 0.5), 3.2))
    lat = g.add(lat, g.mul(g.sub(warp2, 0.5), 1.4))
    lat = g.math('WRAP', lat, -38.0, -7.0)   # tile the belt/zone sequence so stripes appear wherever you look
    # belts/zones: real edges (deg), s -> n: STB | STrZ | STB| ...  1 = zone (bright) 0 = belt
    edges = [-38.0, -33.0, -28.0, -20.0, -7.0]
    zone = g.val(0.0)
    sign = 1.0
    zv = -1.0
    acc = g.val(-1.0)
    sg = 2.0
    for e in edges:
        acc = g.add(acc, g.mul(g.smooth(lat, e - 0.7, e + 0.7), sg))
        sg = -sg
    zone = g.sat(g.add(g.mul(acc, 0.5), 0.5))
    streak = g.noise(g.mapped(pos, 700.0, 28.0, 1e5, 1.0, 2.0, 0), 1.0, 5, 0.6, dist=0.2)
    puff = g.noise(g.mapped(pos, 90.0, 90.0, 1e5, 4.0, 0.0, 0), 1.0, 4, 0.55)
    belt = fac_rgb(g, [(0.0, (0.05, 0.022, 0.012)), (0.5, (0.14, 0.06, 0.03)), (1.0, (0.30, 0.15, 0.07))])   # the deeper NH4SH layer seen through gaps: dark rust
    g.link(streak, belt.inputs[0])
    zonec = fac_rgb(g, [(0.0, (0.45, 0.29, 0.15)), (0.6, (0.66, 0.47, 0.27)), (1.0, (0.85, 0.68, 0.45))])
    g.link(g.add(g.mul(streak, 0.6), g.mul(puff, 0.4)), zonec.inputs[0])
    albedo = g.node('ShaderNodeMix', data_type='RGBA')
    g.link(zone, albedo.inputs[0])
    g.link(belt.outputs[0], albedo.inputs[6])
    g.link(zonec.outputs[0], albedo.inputs[7])
    dark = g.vmath('SCALE', albedo.outputs[2])           # the deeper layer sits under the haze and the cloud field: darker
    dark.inputs['Scale'].default_value = cfg['deck_albedo']
    albedo = dark
    diff = g.node('ShaderNodeBsdfDiffuse')
    g.link(albedo.outputs[0], diff.inputs['Color'])
    # the deck is also lit from within the haze layer above it: a warm self-glow keeps
    # it from going black under cloud shadow (this is the "bounce" for the clouds above)
    em = g.node('ShaderNodeEmission')
    g.link(albedo.outputs[0], em.inputs['Color'])
    em.inputs['Strength'].default_value = cfg['deck_glow']
    add = g.node('ShaderNodeAddShader')
    g.link(diff.outputs[0], add.inputs[0])
    g.link(em.outputs[0], add.inputs[1])
    g.link(add.outputs[0], out.inputs['Surface'])
    ob.data.materials.append(m)


def cloud_density(g, pos, cfg, zone, vox):
    """Cloud density field (0..1) at world position `pos`, for a grid of voxel size `vox`.
    zone = (in0, in1, out0, out1): horizontal-distance fade band(s) so nested grids blend
    (they sum to the same field): in* fade IN (coarser grid, outside the finer one), out* fade OUT.
    Detail finer than ~3 voxels is left out of a grid (it would only alias)."""
    px, py, pz = g.separate(pos)
    s = cfg['seed']
    hv = g.combine(px, py, 0.0)
    r = g.vmath('LENGTH', hv).outputs['Value']
    fade = g.val(1.0)
    if zone[0] is not None:
        fade = g.mul(fade, g.smooth(r, zone[0], zone[1]))
    if zone[2] is not None:
        fade = g.mul(fade, g.sub(1.0, g.smooth(r, zone[2], zone[3])))

    # ----- coverage: clusters and REAL clear gaps (threshold near the median of the noise)
    covn = g.noise(g.mapped(pos, 48.0, 48.0, 1e5, s, s * 2.1, 0), 1.0, 4, 0.5)
    covmid = g.noise(g.mapped(pos, 17.0, 17.0, 1e5, s * 3.3, 5.0, 0), 1.0, 3, 0.5)
    c = cfg['cover']                      # 0..1: higher = more of the sky-view covered
    lo = 0.62 - c * 0.30
    A = g.smooth(g.add(covn, g.mul(g.sub(covmid, 0.5), 0.22)), lo, lo + 0.10)
    topn = g.noise(g.mapped(pos, 16.0, 16.0, 1e5, 11.0 + s, 3.0, 0), 1.0, 3, 0.5)
    ztop = g.add(cfg['low_top'], g.mul(g.sub(topn, 0.5), cfg['top_var']))
    zb = cfg['low_base']
    f = g.div(g.sub(pz, zb), g.mx(g.sub(ztop, zb), 2.0))      # 0 at the base, 1 at the top

    # ----- shared fine erosion (rims only matter: it is added to the shape field, so it only
    # shows where the field crosses the density threshold)
    fine = g.noise(g.mapped(pos, 0.9, 0.9, 0.9, 2.0, 2.0, s), 1.0, 3, 0.55)
    er = g.mul(g.sub(fine, 0.5), 0.34)
    if vox <= 0.26:
        e1 = g.noise(g.mapped(pos, 0.42, 0.42, 0.42, 7.0, 1.0, s), 1.0, 4, 0.6)
        er = g.add(er, g.mul(g.sub(e1, 0.5), cfg['erode']))
    if vox <= 0.11:
        e2 = g.noise(g.mapped(pos, 0.16, 0.16, 0.16, 3.0, 9.0, s), 1.0, 3, 0.6)
        er = g.add(er, g.mul(g.sub(e2, 0.5), cfg['erode'] * 0.7))

    # ----- low cumulus: big smooth billows + mid billows + erosion
    b_big = g.noise(g.mapped(pos, 9.0, 9.0, 6.0, s, 0, 0), 1.0, 2, 0.5)
    b_mid = g.noise(g.mapped(pos, 2.8, 2.8, 2.4, 5.0, s, 0), 1.0, 2, 0.5)
    s1 = g.add(g.mul(A, 1.15), g.mul(g.sub(b_big, 0.5), cfg['billow']))
    s1 = g.add(s1, g.mul(g.sub(b_mid, 0.5), 0.40))
    s1 = g.sub(s1, g.mul(g.pw(g.sat(f), 1.6), 1.1))
    s1 = g.add(s1, er)
    d1 = g.smooth(s1, cfg['edge_lo'], cfg['edge_hi'])           # steep: empty -> dense quickly
    d1 = g.mul(d1, g.smooth(pz, zb - 0.8, zb + 1.8))

    # ----- convective towers: round, billowing, tapering unevenly; a few spread into anvils.
    # The height term is NOT clamped (a clamped one made columns run on to the grid top = flat stumps).
    tn = g.noise(g.mapped(pos, cfg['tower_scale'], cfg['tower_scale'], 1e5, s * 1.7, s * 0.4, 0), 1.0, 3, 0.5)
    tn2 = g.noise(g.mapped(pos, 11.0, 11.0, 1e5, 4.4, s, 0), 1.0, 2, 0.5)
    T = g.smooth(g.add(tn, g.mul(g.sub(tn2, 0.5), 0.20)), cfg['tower_cover'] - 0.06, cfg['tower_cover'] + 0.16)
    zt0 = cfg['tower_top']
    ft = g.div(g.sub(pz, zt0), cfg['tower_height'])
    tb_big = g.noise(g.mapped(pos, 10.0, 10.0, 7.0, 8.0, s, 0), 1.0, 3, 0.55)
    tb_mid = g.noise(g.mapped(pos, 3.4, 3.4, 2.8, s, 3.0, 1.0), 1.0, 3, 0.55)
    tb_lump = g.noise(g.mapped(pos, 1.5, 1.5, 1.3, 2.2, s, 5.0), 1.0, 3, 0.55)   # cauliflower lumps on the crown
    # uneven taper: the taper rate varies sideways, so the crowns lean and bulge
    tap = g.add(cfg['tower_taper'], g.mul(g.sub(tb_big, 0.5), 0.5))
    s2 = g.mul(T, 1.25)
    s2 = g.sub(s2, g.mul(g.mx(ft, 0.0), tap))
    s2 = g.add(s2, g.mul(g.sub(tb_big, 0.5), 0.55))
    s2 = g.add(s2, g.mul(g.sub(tb_mid, 0.5), 0.38))
    s2 = g.add(s2, g.mul(g.sub(tb_lump, 0.5), 0.30))
    # anvil: where a second sparse noise is high, a horizontal sheet spreads at the tower's crown height
    an = g.smooth(g.noise(g.mapped(pos, 60.0, 60.0, 1e5, 9.0, s, 0), 1.0, 2, 0.5), 0.58, 0.70)
    zan = g.add(cfg['tower_top'] + cfg['tower_height'] * 1.05, g.mul(g.sub(tb_big, 0.5), 3.0))
    anv = g.math('EXPONENT', g.mul(g.pw(g.div(g.sub(pz, zan), 1.4), 2.0), -1.0))
    s2 = g.add(s2, g.mul(g.mul(an, anv), g.mul(g.add(T, 0.35), 0.85)))
    s2 = g.add(s2, er)
    d2 = g.smooth(s2, cfg['edge_lo'], cfg['edge_hi'])
    d2 = g.mul(d2, g.smooth(pz, zt0 - 3.0, zt0 + 1.0))

    # ----- thin high wisps overhead: isotropic (stretched noise made radial fans), fading with distance
    wz = cfg['wisp_z']
    wn = g.noise(g.mapped(pos, 24.0, 24.0, 1.4, 1.0, 9.0, s), 1.0, 4, 0.55, dist=0.9)
    wmask = g.noise(g.mapped(pos, 60.0, 60.0, 1e5, 6.0, 1.0, 0), 1.0, 2, 0.5)
    wprof = g.math('EXPONENT', g.mul(g.pw(g.div(g.sub(pz, wz), 1.7), 2.0), -1.0))
    d3 = g.mul(g.mul(g.smooth(wn, 0.50, 0.76), g.smooth(wmask, 0.40, 0.58)), wprof)
    d3 = g.mul(d3, g.mul(0.30 * cfg['wisp_amount'], g.sub(1.0, g.smooth(r, 25.0, 70.0))))

    dens = g.add(g.add(d1, d2), d3)
    return g.mul(dens, fade)


def baked_grid(name, cfg, half, z0, z1, vox, zone):
    """A Volume object whose density grid is baked by a Geometry Nodes 'Volume Cube', so
    Cycles does cheap grid lookups instead of ~25 noise evaluations per step."""
    tree = bpy.data.node_groups.new(name, 'GeometryNodeTree')
    tree.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    g = N(tree)
    out = tree.nodes.new('NodeGroupOutput')
    pos = g.node('GeometryNodeInputPosition').outputs['Position']
    dens = cloud_density(g, pos, cfg, zone, vox)
    vc = g.node('GeometryNodeVolumeCube')
    g.link(dens, vc.inputs['Density'])
    vc.inputs['Min'].default_value = (-half, -half, z0)
    vc.inputs['Max'].default_value = (half, half, z1)
    vc.inputs['Resolution X'].default_value = int(2 * half / vox)
    vc.inputs['Resolution Y'].default_value = int(2 * half / vox)
    vc.inputs['Resolution Z'].default_value = int((z1 - z0) / vox)
    g.link(vc.outputs['Volume'], out.inputs[0])
    vol = bpy.data.volumes.new(name)
    ob = bpy.data.objects.new(name, vol)
    bpy.context.scene.collection.objects.link(ob)
    md = ob.modifiers.new('gn', 'NODES')
    md.node_group = tree
    return ob


CLOUD_KEYS = ('seed', 'cover', 'low_top', 'low_base', 'top_var', 'billow', 'tower_top', 'tower_height', 'tower_cover',
              'tower_scale', 'tower_taper', 'wisp_z', 'wisp_amount', 'edge_lo', 'edge_hi', 'erode', 'grids', 'vox_scale',
              'zmin', 'zmax')
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cache')


def cloud_cache_dir(cfg):
    """The baked density only depends on these keys (NOT camera, sun or time of day), so every station /
    time-of-day image of the same cloud field shares one bake."""
    key = hashlib.sha1(json.dumps({k: cfg[k] for k in CLOUD_KEYS}, sort_keys=True).encode()).hexdigest()[:12]
    return os.path.join(CACHE, key)


def build_clouds(cfg):
    m = bpy.data.materials.new('cloud')
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    g = N(t)
    out = t.nodes.new('ShaderNodeOutputMaterial')
    at = g.node('ShaderNodeAttribute', attribute_name='density')
    sc = g.node('ShaderNodeVolumeScatter')
    # white, forward-scattering ice: no absorption, so the shading comes from the sun,
    # the sky and the deck bounce
    sc.inputs['Color'].default_value = (1.0, 0.985, 0.96, 1)
    sc.inputs['Anisotropy'].default_value = cfg['cloud_g']
    pos = g.node('ShaderNodeNewGeometry').outputs['Position']
    dc = g.vmath('LENGTH', g.vmath('SUBTRACT', pos, (0, 0, cfg['cam_z'])).outputs[0]).outputs['Value']
    dens = g.mul(g.mul(at.outputs['Fac'], cfg['cloud_sigma']), g.smooth(dc, 1.0, 2.6))   # clear bubble around the camera
    g.link(dens, sc.inputs['Density'])
    g.link(sc.outputs[0], out.inputs['Volume'])
    m.cycles.volume_step_rate = cfg['step_rate']
    m.cycles.volume_interpolation = 'LINEAR'
    # nested grids: (half-width km, voxel km). Each fades out at its edge while the next coarser one fades in.
    k = cfg['vox_scale']
    grids = [(h, v * k) for h, v in cfg['grids']]
    z0, z1 = cfg['zmin'], cfg['zmax']
    cdir = cloud_cache_dir(cfg)
    os.makedirs(cdir, exist_ok=True)
    for i, (half, vox) in enumerate(grids):
        path = os.path.join(cdir, f'g{i}.vdb')
        if not os.path.exists(path):
            fin = (grids[i - 1][0] * 0.72, grids[i - 1][0] * 0.96) if i > 0 else (None, None)
            fout = (half * 0.72, half * 0.96) if i < len(grids) - 1 else (None, None)
            t0 = time.time()
            ob = baked_grid(f'bake_{i}', cfg, half, z0, z1, vox, (*fin, *fout))
            ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
            ev.data.grids.save(path + '.tmp')
            os.replace(path + '.tmp', path)
            print(f'baked grid {i}: half {half} km, voxel {vox} km, {time.time() - t0:.0f} s', flush=True)
            bpy.data.objects.remove(ob)
        vol = bpy.data.volumes.new(f'cloud_{i}')
        vol.filepath = path
        vol.grids.load()
        ob = bpy.data.objects.new(f'cloud_{i}', vol)
        bpy.context.scene.collection.objects.link(ob)
        ob.data.materials.append(m)


def add_lightning(cfg, i, l):
    """A lightning flash far below: a bright point light inside the deck haze, at azimuth
    l['az'] (deg from image centre), l['el'] (negative = below horizon), l['dist'] km.
    Used for the night 'emission passes' (render each flash alone, add it live in the app)."""
    d = sun_vec(l['az'], l['el']) * l['dist']
    ld = bpy.data.lights.new(f'flash{i}', 'POINT')
    ld.energy = l.get('power', 4e9)
    ld.color = l.get('color', (0.8, 0.75, 1.0))
    ld.shadow_soft_size = 3.0
    ob = bpy.data.objects.new(f'flash{i}', ld)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = (d.x, d.y, d.z + cfg['cam_z'])


def configure_render(cfg):
    sc = bpy.context.scene
    r = sc.render
    r.resolution_x, r.resolution_y = cfg['res']
    r.resolution_percentage = 100
    r.image_settings.file_format = 'PNG'
    r.image_settings.color_depth = '8'
    c = sc.cycles
    dev = cfg.get('device', 'CPU')
    if dev != 'CPU':
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = dev
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        c.device = 'GPU'
        c.denoising_use_gpu = True
    else:
        c.device = 'CPU'
    c.samples = cfg['samples']
    c.use_adaptive_sampling = True
    c.adaptive_threshold = cfg['adaptive']
    c.adaptive_min_samples = 8
    c.use_denoising = cfg['denoise']
    c.denoiser = 'OPENIMAGEDENOISE'
    c.denoising_quality = 'HIGH'
    c.denoising_prefilter = 'ACCURATE'
    c.volume_step_rate = cfg['step_rate']
    c.volume_preview_step_rate = cfg['step_rate']
    c.volume_max_steps = cfg['max_steps']
    c.volume_bounces = cfg['bounces']
    c.max_bounces = 6
    c.diffuse_bounces = 2
    c.glossy_bounces = 0
    c.transmission_bounces = 0
    c.transparent_max_bounces = 8
    c.sample_clamp_indirect = cfg['clamp']
    c.use_volume_guiding = cfg['guiding']
    c.filter_width = 1.2
    sc.view_settings.view_transform = cfg['view']
    try:
        sc.view_settings.look = cfg['look']
    except Exception:
        pass
    sc.view_settings.exposure = cfg['exposure']
    sc.view_settings.gamma = cfg['gamma']
    if cfg.get('border'):
        x0, y0, x1, y1 = cfg['border']          # fractions of the image, y from the TOP
        r.use_border = True
        r.use_crop_to_border = True
        r.border_min_x, r.border_max_x = x0, x1
        r.border_min_y, r.border_max_y = 1 - y1, 1 - y0
    if cfg.get('film_transparent'):
        r.film_transparent = True        # alpha = cloud + haze opacity; used to cut the sky out for grading (render/grade.py --mask)
        r.image_settings.color_mode = 'RGBA'
    sc.render.filepath = cfg['out']


def render_still():
    bpy.ops.render.render(write_still=True)
