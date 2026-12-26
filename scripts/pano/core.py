"""Bakes the ground of a place as pictures wrapped round you: real terrain and rock, lit once, offline (Blender Cycles as a Python module: pip install bpy).
Units are metres, x east, y north, z up, and you stand at the origin with your eyes `eye` metres above the ground."""
import os, time, numpy as np, bpy
from mathutils import Vector

def value_noise(x, y, seed=0):
    xi, yi = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64); fx, fy = x - xi, y - yi; fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10); fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
    def h(i, j):
        n = (i * 374761393 + j * 668265263 + seed * 1274126177) & 0xFFFFFFFF; n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF; return ((n ^ (n >> 16)) & 0xFFFFFF).astype(np.float32) / 0xFFFFFF
    return (h(xi, yi) * (1 - fx) + h(xi + 1, yi) * fx) * (1 - fy) + (h(xi, yi + 1) * (1 - fx) + h(xi + 1, yi + 1) * fx) * fy
def fbm(x, y, octaves=5, seed=0, gain=.5, px=None):
    """0..1. px: how many metres one picture point covers there; finer waves than that are left out, so distance stays calm."""
    s, w, t = 0, 1., 0.; f = 1.
    for i in range(octaves):
        k = w if px is None else w * np.clip(1.6 - 3.2 * px * f, 0, 1); a, b = .8 * x - .6 * y, .6 * x + .8 * y; s = s + (k * (value_noise(x * f, y * f, seed + i * 17) - .5) if px is None or np.any(k) else np.zeros(np.shape(x), np.float32)); t += w; w *= gain; f *= 2.03; x, y = a + 13.7, b - 5.1
    return s / t + .5
def craters(x, y, per_cell, size, seed=0, depth=.2, rim=.04):
    """Bowl craters scattered on a grid of `size` metres. Returns heights."""
    out = np.zeros_like(x); rng = np.random.default_rng(seed); gx, gy = np.floor(x / size).astype(int), np.floor(y / size).astype(int)
    def r(i, j, k):
        n = (i * 73856093 ^ j * 19349663 ^ (k + seed * 31) * 83492791) & 0xFFFFFFFF; n = ((n ^ (n >> 15)) * 2246822519) & 0xFFFFFFFF; return ((n ^ (n >> 13)) & 0xFFFFFF) / 0xFFFFFF
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            i, j = gx + dx, gy + dy
            for k in range(per_cell):
                q = size * .5 * (.08 + .92 * r(i, j, 7 * k + 3) ** 4); cx, cy = (i + r(i, j, 7 * k + 1)) * size, (j + r(i, j, 7 * k + 2)) * size; d = np.hypot(x - cx, y - cy) / np.maximum(q, 1e-3); old = .35 + .65 * r(i, j, 7 * k + 4)
                out += q * old * np.where(d < 1, depth * (d * d - 1) + rim * d ** 4, rim * np.exp(-(d - 1) * 3.4) * (d < 2.6))
    return out

def cells(x, y, seed=0, jitter=.9):
    """Broken plates. Returns: distance to the nearest crack (0 at the crack), a number 0..1 of its own for each plate, and where on its plate a point lies (dx, dy)."""
    i, j = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64); f1 = np.full(x.shape, 9., np.float32); f2 = f1.copy(); ident = np.zeros(x.shape, np.float32); ox = ident.copy(); oy = ident.copy()
    def h(a, b, k): n = (a * 374761393 + b * 668265263 + (seed + k) * 1274126177) & 0xFFFFFFFF; n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF; return (((n ^ (n >> 16)) & 0xFFFFFF) / 0xFFFFFF).astype(np.float32)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            ci, cj = i + a, j + b; dx = (x - ci - .5 - jitter * (h(ci, cj, 1) - .5)).astype(np.float32); dy = (y - cj - .5 - jitter * (h(ci, cj, 2) - .5)).astype(np.float32); d = np.hypot(dx, dy); m = d < f1; f2 = np.where(m, f1, np.minimum(f2, d)); f1 = np.where(m, d, f1); ident = np.where(m, h(ci, cj, 3), ident); ox = np.where(m, dx, ox); oy = np.where(m, dy, oy)
    return f2 - f1, ident, ox, oy
def crust(x, y, size, px, seed=0, tip=.10, gap=.10, rise=.12, rough=0, chips=1.):
    """A cracked, slightly tipped crust with plates about `size` metres across. Heights in metres, and how deep in a crack a point is (0..1)."""
    q = .30 * (fbm(x / size * 1.7, y / size * 1.7, 4, seed + 60, .42) - .5); r = .30 * (fbm(x / size * 1.7 + 40, y / size * 1.7, 4, seed + 61, .42) - .5); chip = np.clip(1.4 - 30 * px / size, 0, 1) * .055 * chips; e, n, dx, dy = cells(x / size + q + chip * (fbm(x / size * 9, y / size * 9, 5, seed + 63, .58) - .5), y / size + r + chip * (fbm(x / size * 9 + 30, y / size * 9, 5, seed + 64, .58) - .5), seed); # broken, chipped edges
    g = np.maximum(gap * (.45 + 1.1 * fbm(x / size / 2.4, y / size / 2.4, 3, seed + 62)), 9 * px / size)
    near = np.clip(2 - 5 * px / size, 0, 1); k = np.clip(e / g, 0, 1); k = k * k * (3 - 2 * k); k = np.clip(k + rough * 4 * k * (1 - k) * (fbm(x / .13, y / .13, 5, seed + 66, .6, px=px / .13) - .5) * np.clip(1.5 - px / .04, 0, 1), 0, 1) if rough else k; round_ = 1 - .35 * np.exp(-(e / (g * 2.2)) ** 2) # worn shoulders; the plates only ever meet at the bottom of a crack
    return size * near * ((tip * ((n * 7 % 1 - .5) * dx + (n * 13 % 1 - .5) * dy) * 2 + rise * n) * k * round_ - .5 * gap * (1 - k)), (1 - k) * near
def buried(crust_, level, soft):
    """Drifted frost or dust over a surface: fills it up to `level`, with soft edges. Returns heights and how covered a point is."""
    d = np.clip((level - crust_) / soft, -20, 20); return crust_ + soft * np.log1p(np.exp(d)), 1 / (1 + np.exp(-d))
def stones(rng, n, near, far, small, big, slope=.75, clump=None, az=(-180, 180)):
    """Where stones lie and how wide they are: many small ones close by, few large, so near and far look equally strewn."""
    r = near * (far / near) ** rng.random(n); t = np.radians(rng.uniform(*az, n)); x, y = r * np.sin(t), r * np.cos(t); lo = np.maximum(small, r * .0018); s = np.minimum(lo * np.maximum(rng.random(n), 1e-5) ** -slope, big)
    if clump is not None: k = clump(x, y); x, y, s = x[k], y[k], s[k]
    k = s < np.hypot(x, y) * .32; return x[k], y[k], s[k]

class Dem:
    """A square of real heights on a local grid. half: half its width in metres. at: which point of it (east, north, metres from its middle) you stand on."""
    def __init__(self, h, half, at=(0, 0), wrap=False): self.h, self.half, self.at, self.wrap = h.astype(np.float32), half, at, wrap
    def __call__(self, x, y):
        from scipy.ndimage import map_coordinates
        n, m = self.h.shape; u = (x + self.at[0] + self.half) / (2 * self.half) * (m - 1); v = (self.half - y - self.at[1]) / (2 * self.half) * (n - 1)
        return map_coordinates(self.h, [v.ravel(), u.ravel()], order=3 if u.size < 9e6 else 1, mode='nearest', prefilter=False).reshape(u.shape)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 4; c.diffuse_bounces = 3; c.glossy_bounces = 2; c.transmission_bounces = 2; c.transparent_max_bounces = 8
    c.use_adaptive_sampling = True; c.adaptive_threshold = .02; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Raw'; sc.view_settings.look = 'None'; sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ.get('PANO_THREADS', 4)); return sc
def mesh(name, co, quads=None, tris=None, colour=None, smooth=True, mat=None, rough=None):
    me = bpy.data.meshes.new(name); f = quads if quads is not None else tris; k = f.shape[1]; me.vertices.add(len(co)); me.vertices.foreach_set('co', co.astype(np.float32).ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, k, dtype=np.int32))
    try: me.polygons.foreach_set('loop_total', np.full(len(f), k, np.int32))
    except Exception: pass
    me.polygons.foreach_set('use_smooth', np.full(len(f), smooth)); me.update(calc_edges=True)
    if colour is not None: a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[colour, np.ones(len(colour)) if rough is None else rough].astype(np.float32).ravel())
    if mat: me.materials.append(mat)
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o
def material(name, colour=None, rough=.95, spec=.0, attr=True, oren=.5, emit=None, grain=None, glow=None):
    """Plain matt ground. With attr the colour comes from the points of the mesh.
    grain: (waves per metre, height in metres, how much the colour varies): roughness finer than the mesh, worked out for every pixel."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); out = nt.nodes.new('ShaderNodeOutputMaterial'); d = nt.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs['Roughness'].default_value = oren; sh = d.outputs[0]
    if attr: a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; nt.links.new(a.outputs['Color'], d.inputs['Color'])
    else: d.inputs['Color'].default_value = (*colour, 1)
    if grain:
        f, hgt, vary = grain; co = nt.nodes.new('ShaderNodeTexCoord'); N = []
        for k, (mul, det) in enumerate(((1, 9), (5.3, 6))):
            t = nt.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = f * mul; t.inputs['Detail'].default_value = det; t.inputs['Roughness'].default_value = .62; nt.links.new(co.outputs['Object'], t.inputs['Vector']); N.append(t)
        b = nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = 1; b.inputs['Distance'].default_value = hgt * 2; nt.links.new(N[0].outputs[0], b.inputs['Height']); b2 = nt.nodes.new('ShaderNodeBump'); b2.inputs['Strength'].default_value = 1; b2.inputs['Distance'].default_value = hgt * .5; nt.links.new(N[1].outputs[0], b2.inputs['Height']); nt.links.new(b.outputs[0], b2.inputs['Normal']); nt.links.new(b2.outputs[0], d.inputs['Normal'])
        if vary:
            mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = .3; mr.inputs['From Max'].default_value = .7; mr.inputs['To Min'].default_value = 1 - vary; mr.inputs['To Max'].default_value = 1 + vary; nt.links.new(N[1].outputs[0], mr.inputs['Value']); vm = nt.nodes.new('ShaderNodeVectorMath'); vm.operation = 'SCALE'; nt.links.new(mr.outputs[0], vm.inputs['Scale']); 
            if attr: nt.links.new(a.outputs['Color'], vm.inputs[0])
            else: vm.inputs[0].default_value = colour
            nt.links.new(vm.outputs[0], d.inputs['Color'])
    if spec:
        g = nt.nodes.new('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value = rough; g.inputs['Color'].default_value = (1, 1, 1, 1); x = nt.nodes.new('ShaderNodeMixShader'); fr = nt.nodes.new('ShaderNodeFresnel'); fr.inputs['IOR'].default_value = 1.31; mu = nt.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = spec
        nt.links.new(fr.outputs[0], mu.inputs[0]); nt.links.new(mu.outputs[0], x.inputs[0]); nt.links.new(sh, x.inputs[1]); nt.links.new(g.outputs[0], x.inputs[2]); sh = x.outputs[0]
    if emit is not None:
        e = nt.nodes.new('ShaderNodeEmission'); e.inputs['Color'].default_value = (*emit, 1); nt.links.new(e.outputs[0], out.inputs[0]); return m
    if glow is not None: # light given off where the fourth row of colour() says so
        e = nt.nodes.new('ShaderNodeEmission'); e.inputs['Color'].default_value = (*glow, 1); nt.links.new(a.outputs['Alpha'], e.inputs['Strength']); ad = nt.nodes.new('ShaderNodeAddShader'); nt.links.new(sh, ad.inputs[0]); nt.links.new(e.outputs[0], ad.inputs[1]); sh = ad.outputs[0]; m.cycles.emission_sampling = 'NONE' # it is seen glowing, but its millions of faces are not each a lamp: that filled the memory
    nt.links.new(sh, out.inputs['Surface']); return m
SECTOR = None
FULL = False # a crop at the final sharpness
def spread(f, *arrays, rows=60):
    """f(*arrays) worked out a strip of rows at a time on every core. Pictures come back as they would from one call."""
    from concurrent.futures import ThreadPoolExecutor
    n = arrays[0].shape[0]
    if n <= rows: return f(*arrays)
    with ThreadPoolExecutor(os.cpu_count()) as ex: out = list(ex.map(lambda i: np.asarray(f(*(a[i:i + rows] for a in arrays))), range(0, n, rows)))
    return np.concatenate(out, 1 if out[0].ndim == 3 else 0)
def ground(height, colour, mat, eye=1.65, az=(-180, 180), naz=4096, near=1.2, far=40000, nr=900, radius=None, name='ground', keep=None, rings=None):
    """The land as rings round you, finer near your feet: height(x, y, px) and colour(x, y, z, px, slope) are asked for every point. radius: the world's, so the land falls away below its horizon. rings: your own distances, when far things need more."""
    if SECTOR and az == (-180, 180): # a preview: full detail only where it looks
        m, h = SECTOR; k = dict(eye=eye, near=near, far=far, radius=radius, keep=keep); few = rings if FULL or rings is None else rings[::2]; ground(height, colour, mat, az=(m + h, m + 360 - h), naz=700, nr=300, name=name + '-rest', **k); return ground(height, colour, mat, az=(m - h - .3, m + h + .3), naz=int(naz * h / 180), nr=nr if FULL else int(nr * .8), name=name, rings=few, **k)
    if rings is None and nr >= 1200: rings = np.r_[np.geomspace(near, near * 40, 1250, endpoint=False), np.geomspace(near * 40, far, 650)] # a step an inch high needs rings finer than that, or its edge turns into teeth
    r = near * (far / near) ** (np.linspace(0, 1, nr) ** .9) if rings is None else rings; nr = len(r); a = np.radians(np.linspace(*az, naz)); R, A = np.meshgrid(r, a, indexing='ij'); x, y = R * np.sin(A), R * np.cos(A); px = np.maximum(R * np.radians((az[1] - az[0]) / naz), np.gradient(r)[:, None] * .5)
    z = spread(height, x, y, px).astype(np.float64); z0 = float(height(np.zeros((1, 1)), np.zeros((1, 1)), np.full((1, 1), .05))[0, 0]) if not isinstance(eye, tuple) else 0; zz = z - z0 - (eye if not isinstance(eye, tuple) else eye[0])
    gr = np.gradient(z, axis=0) / np.gradient(r)[:, None]; ga = np.gradient(z, axis=1) / (R * np.gradient(a)[None]); slope = np.hypot(gr, ga); col = spread(colour, x, y, z, px, slope)
    if radius: zz = zz - R * R / (2 * radius)
    i = np.arange(nr * naz).reshape(nr, naz); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    if keep is not None: k = keep(x, y).reshape(-1); q = q[k[q].any(1)]
    col = np.asarray(col); c4 = col.ndim == 3 and col.shape[0] == 4; o = mesh(name, np.stack([x, y, zz], -1).reshape(-1, 3), quads=q, colour=np.moveaxis(col[:3], 0, -1).reshape(-1, 3) if col.ndim == 3 and col.shape[0] in (3, 4) else col.reshape(-1, 3), rough=col[3].ravel() if c4 else None, mat=mat); return o, z0
def steep_rings(height, r0, r1, n, az, share=.7):
    """n distances from r0 to r1, packed close where cliffs stand (between the two directions az), so their faces are not one long smear."""
    r = np.geomspace(r0, r1, 3000); a = np.radians(np.linspace(*az, 700)); R, A = np.meshgrid(r, a, indexing='ij'); z = height(R * np.sin(A), R * np.cos(A), np.full(R.shape, 4.))
    w = np.sqrt(np.mean(np.gradient(z, axis=0) ** 2, axis=1)) / r; w = np.convolve(w, np.ones(9) / 9, 'same'); w = share * w / w.sum() + (1 - share) / len(r); c = np.cumsum(w); return np.interp(np.linspace(c[0], c[-1], n, endpoint=False), c, r)
def range_(height, colour, mat, r0, r1, rows=1300, naz=4000, eye=1.65, radius=None):
    """Mountains between r0 and r1 metres away, with rows spaced evenly up their slopes: the rings of ground() are far too few out there and leave long smears."""
    t = np.linspace(0, 1, rows); rings = r0 + (r1 - r0) * (.45 * t + .55 * t * t); return ground(height, colour, mat, eye=eye, naz=naz, radius=radius, name='range', rings=rings)
def wall(place, relief, colour, mat, v, s, shape, name='wall', drop=None):
    """A cliff with a fine, even grid of its own (rings round you would stretch into a curtain on it). v: along it, s: up it, both (from, to) in metres; place(v, s) gives x, y, z and the way out (nx, ny); relief(v, s): how far each point stands out, then anything of its own that colour() should be given."""
    nv, ns = shape; V, Q = np.meshgrid(np.linspace(*v, nv) if isinstance(v, tuple) else v(nv), np.linspace(*s, ns)); x, y, z, nx, ny = place(V, Q); ex = spread(relief, V, Q); d = ex[0]; x, y = x + nx * d, y + ny * d; gv, gs = np.gradient(d, V[0], axis=1), np.gradient(d, Q[:, 0], axis=0); c = np.concatenate([spread(lambda *a: np.moveaxis(colour(*a), -1, 0), V[i:i + 600], Q[i:i + 600], d[i:i + 600], gv[i:i + 600], gs[i:i + 600], *ex[1:, i:i + 600]).reshape(3, -1).T for i in range(0, ns, 600)])
    i = np.arange(nv * ns).reshape(ns, nv); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); z = z - (drop(x, y) if drop else 0); return mesh(name, np.stack([x, y, z], -1).reshape(-1, 3), quads=q, colour=c.reshape(-1, 3), mat=mat)
def blocks(x, y, size, px, seed=0, tip=.5, rise=.35, tall=1.6):
    """Jointed rock: blocks about `size` across, each standing out by its own amount and tilted its own way, with thin dark joints. Metres."""
    w = .55 * (fbm(x / size / 2, y / size / 2, 4, seed + 70, .5) - .5); w2 = .55 * (fbm(x / size / 2 + 50, y / size / 2, 4, seed + 71, .5) - .5); e, n, dx, dy = cells(x / size + w, y / size / tall + w2, seed, .95); k = np.clip(e / max(.035, 3 * px / size), 0, 1); k = k * k * (3 - 2 * k)
    return size * ((((n * 7 % 1 - .5) * dx + (n * 13 % 1 - .5) * dy) * 2 * tip + rise * n) * k + (.4 * rise - .10) * (1 - k)), n, 1 - k # neighbours meet at the bottom of the joint, so no edge can tear into teeth
def slabs(x, y, size, seed=0, tall=1.8, steep=1.5, tip=.30, rise=.8, warp=.16):
    """Broken ice or rock as the outer edge of many overlapping slabs: flat faces, straight sharp edges at a few shared angles, never a pit. In units of `size`, about 0..1."""
    w = warp * 2; p, q = x / size + w * (fbm(x / size * .9, y / size * .9 / tall, 4, seed + 80, .5) - .5), y / size / tall + w * (fbm(x / size * .9 + 30, y / size * .9 / tall, 4, seed + 81, .5) - .5); i, j = np.floor(p).astype(np.int64), np.floor(q).astype(np.int64); out = np.full(x.shape, -9., np.float32)
    def h(a, b, k): n = (a * 374761393 + b * 668265263 + (seed * 17 + k) * 1274126177) & 0xFFFFFFFF; n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF; return (((n ^ (n >> 16)) & 0xFFFFFF) / 0xFFFFFF).astype(np.float32)
    for a in (-2, -1, 0, 1, 2):
        for b in (-2, -1, 0, 1, 2):
            ci, cj = i + a, j + b; dx = (p - ci - h(ci, cj, 1)).astype(np.float32); dy = ((q - cj - h(ci, cj, 2)) * tall).astype(np.float32); t = np.where(h(ci, cj, 3) < .6, .16, -.42) + .24 * (h(ci, cj, 4) - .5); c, s = np.cos(t), np.sin(t); u, v = c * dx - s * dy, s * dx + c * dy
            side = np.maximum(np.abs(u) / (.42 + .5 * h(ci, cj, 5)), np.abs(v) / ((.42 + .5 * h(ci, cj, 6)) * tall)) - 1; out = np.maximum(out, rise * h(ci, cj, 7) + tip * ((h(ci, cj, 8) - .5) * u + (h(ci, cj, 9) - .5) * v) * 2 - steep * np.maximum(side, 0))
    return out
def facets(x, y, size, seed=0, warp=.7):
    """Broken rock: flat faces about `size` across, tilted every way and meeting at sharp edges, with no joints between them. 0..1."""
    a = seed * 2.399; c, s = np.cos(a), np.sin(a); p, q = (c * x - s * y) / size, (s * x + c * y) / size; w = warp * 2; p, q = p + w * (fbm(p * .6, q * .6, 4, seed + 80, .5) - .5), q + w * (fbm(p * .6 + 30, q * .6, 4, seed + 81, .5) - .5)
    q = q * 1.1547; p = p - q * .5; i, j = np.floor(p).astype(np.int64), np.floor(q).astype(np.int64); u, v = p - i, q - j
    def h(a, b): n = (a * 374761393 + b * 668265263 + seed * 1274126177) & 0xFFFFFFFF; n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF; return ((n ^ (n >> 16)) & 0xFFFFFF) / 0xFFFFFF
    up = u + v < 1; lo = h(i, j) * (1 - u - v) + h(i + 1, j) * u + h(i, j + 1) * v; hi = h(i + 1, j + 1) * (u + v - 1) + h(i, j + 1) * (1 - u) + h(i + 1, j) * (1 - v); return np.where(up, lo, hi)
def lobes(x, y, size, seed=0, along=2.2, soft=.16, keep=.75):
    """Rounded tongues of lava or drifts lying over each other, longer along y. Heights in units of `size`, about 0..0.5, and where on its own tongue a point lies (along, across)."""
    p, q = x / size, y / size / along; w = .22; p, q = p + w * (fbm(p * 1.3, q * 1.3, 3, seed + 90, .5) - .5) * 2, q + w * (fbm(p * 1.3 + 30, q * 1.3, 3, seed + 91, .5) - .5) * 2; i, j = np.floor(p).astype(np.int64), np.floor(q).astype(np.int64); top = np.full(x.shape, -1., np.float32); A = np.zeros(x.shape, np.float32); B = A.copy(); second = top.copy()
    def h(a, b, k): n = (a * 374761393 + b * 668265263 + (seed * 23 + k) * 1274126177) & 0xFFFFFFFF; n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF; return (((n ^ (n >> 16)) & 0xFFFFFF) / 0xFFFFFF).astype(np.float32)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for k in (0, 1):
                ci, cj = i + a, j + b; dx = (p - ci - h(ci, cj, 1 + 9 * k)).astype(np.float32); dy = (q - cj - h(ci, cj, 2 + 9 * k)).astype(np.float32); t = 1.1 * (h(ci, cj, 3 + 9 * k) - .5); c, s = np.cos(t), np.sin(t); u, v = c * dx - s * dy, s * dx + c * dy; ru, rv = .30 + .42 * h(ci, cj, 4 + 9 * k), .42 + .5 * h(ci, cj, 5 + 9 * k); d = (u / ru) ** 2 + (v / rv) ** 2
                e = np.where(h(ci, cj, 6 + 9 * k) < keep, np.sqrt(np.maximum(1 - d, 0)) * ru * .55 + .30 * h(ci, cj, 7 + 9 * k) * np.clip((1 - d) * 3.5, 0, 1) - (d >= 1), -1.); m = e > top; second = np.where(m, top, np.maximum(second, e)); A = np.where(m, v / rv, A); B = np.where(m, u / ru, B); top = np.where(m, e, top)
    top, second = np.maximum(top, 0), np.maximum(second, 0); return top, A, B, top - second
def rock(seed, mat=None, detail=5, flat=.7, rough=.22, facets=9, cut=(.55, .95), fine=0):
    """One boulder about 1 m across: a ball cut by planes and worn down."""
    import bmesh
    rng = np.random.default_rng(seed); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1); v = np.array([p.co[:] for p in bm.verts]); f = np.array([[p.index for p in g.verts] for g in bm.faces]); bm.free()
    d = np.full(len(v), 9.); n = rng.normal(size=(facets + 6, 3)); n /= np.linalg.norm(n, axis=1)[:, None]; dist = rng.uniform(*cut, len(n)); q = dist / np.maximum(v @ n.T, 1e-3); k = 18.; d = -np.log(np.exp(-k * np.minimum(q, 3)).sum(1)) / k; p = v * d[:, None]
    nn = lambda s, sd: (fbm(p[:, 0] * s + 9 + sd, p[:, 1] * s + p[:, 2] * s * .7, 5, sd) + fbm(p[:, 2] * s - 5, p[:, 0] * s * .6 + p[:, 1] * s + sd, 5, sd + 3)) - 1
    p = p * (1 + rough * nn(1.6, seed % 97) + rough * .35 * nn(6., seed % 89 + 5) + fine * (.05 * nn(17., seed % 83 + 7) + .028 * nn(41., seed % 79 + 9)))[:, None]; p[:, 2] *= flat; p /= np.abs(p[:, :2]).max(); me = mesh(f'rock{seed}', p * .5, tris=f, mat=mat); return me
def scatter(protos, xyz, size, rng, tilt=.25, sink=.25):
    """Copies of the rocks. xyz: where, size: width in metres."""
    for o in protos: o.hide_render = True; o.location = (0, 0, -1e6)
    col = bpy.context.collection
    for p, s in zip(xyz, size):
        o = bpy.data.objects.new('r', protos[rng.integers(len(protos))].data); o.location = (p[0], p[1], p[2] + s * (.32 - sink)); o.scale = (s, s * rng.uniform(.75, 1.2), s * rng.uniform(.7, 1.15)); o.rotation_euler = (rng.normal() * tilt, rng.normal() * tilt, rng.uniform(0, 6.283)); col.objects.link(o)
def cutout(name):
    """A surface that leaves a clean hole in the picture, for water or anything else drawn live."""
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; n.clear(); m.node_tree.links.new(n.new('ShaderNodeHoldout').outputs[0], n.new('ShaderNodeOutputMaterial').inputs[0]); return m
def sun(az, el, strength=3., angle=.53, colour=(1, 1, 1)):
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = strength; l.angle = np.radians(angle); l.color = colour; o = bpy.data.objects.new('sun', l); a, e = np.radians(az), np.radians(el); o.rotation_euler = Vector((np.sin(a) * np.cos(e), np.cos(a) * np.cos(e), np.sin(e))).to_track_quat('Z', 'Y').to_euler(); bpy.context.collection.objects.link(o); return o
def world(rows=None, strength=1.):
    """The light of the sky. rows: (height, width, 3) picture, whole sphere, north in the middle; or one colour."""
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[1].default_value = strength
    if rows is None: bg.inputs[0].default_value = (0, 0, 0, 1); return
    rows = np.asarray(rows, np.float32)
    if rows.ndim == 1: bg.inputs[0].default_value = (*rows, 1); return
    h, wd = rows.shape[:2]; im = bpy.data.images.new('sky', wd, h, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.dstack([rows[::-1], np.ones((h, wd), np.float32)]).ravel()); t = w.node_tree.nodes.new('ShaderNodeTexEnvironment'); t.image = im; co = w.node_tree.nodes.new('ShaderNodeTexCoord'); mp = w.node_tree.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, 0, np.radians(90)); w.node_tree.links.new(co.outputs['Generated'], mp.inputs[0]); w.node_tree.links.new(mp.outputs[0], t.inputs[0]); w.node_tree.links.new(t.outputs[0], bg.inputs[0])
def shoot(path, az, el, size, samples=64):
    """az, el: (from, to) in degrees. Saves float32 [h, w, rgba + depth in metres] as .npy"""
    sc = bpy.context.scene; cam = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(o); sc.camera = o; cam.type = 'PANO'; cam.panorama_type = 'EQUIRECTANGULAR'; cam.clip_start = .05; cam.clip_end = 1e7
    mid = (az[0] + az[1]) / 2; o.rotation_euler = (np.pi / 2, 0, -np.radians(mid)); h = np.radians(az[1] - az[0]) / 2; cam.longitude_min, cam.longitude_max = -h, h; cam.latitude_min, cam.latitude_max = np.radians(el[0]), np.radians(el[1])
    sc.render.resolution_x, sc.render.resolution_y = size; sc.render.resolution_percentage = 100; sc.cycles.samples = samples; vl = bpy.context.view_layer; vl.use_pass_z = True; sc.render.image_settings.media_type = 'MULTI_LAYER_IMAGE'; sc.render.image_settings.file_format = 'OPEN_EXR_MULTILAYER'; sc.render.image_settings.color_depth = '32'; sc.render.filepath = path + '.exr'; t = time.time(); bpy.ops.render.render(write_still=True); print('render', os.path.basename(path), size, round(time.time() - t), 's', flush=True)
    import OpenEXR
    ch = {}
    for part in OpenEXR.File(path + '.exr').parts:
        for n, c in part.channels.items(): ch[n] = np.asarray(c.pixels, np.float32)
    def g(e):
        for n, a in ch.items():
            if n.endswith(e): return a
            if a.ndim == 3 and n.endswith(e.rsplit('.', 1)[0]) and e[-1] in 'RGBA': return a[..., 'RGBA'.index(e[-1])] # joined colour channels
        raise KeyError(f'{e} not in {list(ch)}')
    out = np.dstack([g('Combined.R'), g('Combined.G'), g('Combined.B'), g('Combined.A'), np.minimum(next(a for n, a in ch.items() if 'Depth' in n), 1e7)]).astype(np.float32); np.save(path + '.npy', out); os.remove(path + '.exr'); bpy.data.objects.remove(o); return out
