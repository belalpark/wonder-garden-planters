# Planter wall (dry-laid split-face concrete blocks + cap slabs) modelled in Blender from belal's
# reference images, site photos and the as-built section A-A.
#   python build_wall.py --out DIR [--views side,near,...] [--samples 64] [--scale 1.0] [--save FILE.blend]
# Lengths in metres. Every size is a constant below, so a tape measurement changes one number.
import argparse, math, os
import bpy, numpy as np
from mathutils import Matrix, Vector

# The wall is 110 cm (site engineer; chosen by AITCO for the whole page). Photos show 4 courses and a cap about as high
# as a course, blocks twice as wide as high: those proportions are scaled to 110 cm. Scaled to people and to the 6 inch
# drain, the same photos give a lower wall, about 75 cm with 30 x 15 cm blocks; a tape measurement would settle it.
W, H, D = 0.44, 0.22, 0.38      # block pitch, course height, wall depth (D: as-built plan)
WB = 0.384                      # block width at the back
COURSES = 4
CAP_H, CAP_OUT = 0.22, 0.035   # cap slab height and projection (reference image 1)
CHAMF_X, CHAMF_Y = 0.028, 0.028 # smooth flat bevel on the vertical front edges (reference image 9)
GROOVES = ((0.045, 0.053, 0.088, 0.096), (0.269, 0.277, 0.312, 0.320))   # from the front face, reference image 1
G_DEPTH = 0.024
GAP = 0.0028                    # dry bed joint
TOP = COURSES * H + CAP_H

rng = np.random.default_rng(7)


# ---------- noise ----------
def vnoise(x, y, seed):
    """Smooth value noise on arrays, about -1..1."""
    r = np.random.default_rng(seed).random((64, 64)) * 2 - 1
    xi, yi = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - xi, y - yi
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    g = lambda a, b: r[(a % 64), (b % 64)]
    return (g(xi, yi) * (1 - fx) + g(xi + 1, yi) * fx) * (1 - fy) + (g(xi, yi + 1) * (1 - fx) + g(xi + 1, yi + 1) * fx) * fy


def split_relief(x, z, w, h, seed):
    """How far the split face stands out of the plane, metres: a pillow broken into small ledges."""
    def fbm(sx, sz, octaves, gain, sd):
        a, t, o = 1.0, 0.0, 0.0
        for i in range(octaves):
            c, q = math.cos(1.1 * i), math.sin(1.1 * i); X, Z = x * sx * 2.1 ** i, z * sz * 2.1 ** i
            o = o + a * vnoise(X * c - Z * q + 11.3 * i, X * q + Z * c + 5.7 * i, sd + i); t += a; a *= gain
        return o / t
    big = fbm(11, 17, 3, 0.55, seed)
    mid = fbm(30, 46, 5, 0.62, seed + 10)
    t = (mid + 0.35 * big) * 5.0; f = t - np.floor(t); ledge = (np.floor(t) + f ** 3) / 5.0      # slow rise, short drop: broken stone
    grit = fbm(210, 230, 3, 0.8, seed + 20)
    rim = np.minimum(np.minimum(x + w / 2, w / 2 - x), np.minimum(z, h - z))
    edge = rim + 0.0030 * vnoise(x * 70, z * 70, seed + 31)
    k = np.clip(edge / 0.009, 0, 1); k = np.sqrt(1 - (1 - k) ** 2) * np.clip(rim / 0.002, 0, 1)
    return k * (0.0100 + 0.0065 * big + 0.0075 * ledge + 0.0024 * grit) - (1 - k) * 0.003      # border tucked into the smooth body


# ---------- meshes ----------
def mesh_from(name, verts, faces, n_body=None, smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    if n_body is not None:
        if smooth:
            a = np.zeros(len(me.polygons), bool); a[n_body:] = True; me.polygons.foreach_set('use_smooth', a)
        # only the cast body gets worn edges; the split face keeps its own relief
        nb = max(max(f) for f in faces[:n_body]) + 1; at = me.attributes.new('bevel_weight_edge', 'FLOAT', 'EDGE'); seen = {}
        for p in me.polygons[:n_body]:
            for k in p.edge_keys: seen.setdefault(k, []).append(p.normal.copy())
        for i, e in enumerate(me.edges):
            q = seen.get(tuple(sorted(e.vertices)))
            if q and max(e.vertices) < nb and len(q) == 2 and q[0].dot(q[1]) < 0.7: at.data[i].value = 1.0
    return me


def rough_grid(p00, p10, h, seed, step):
    """Split face between two bottom corners p00 -> p10 (x, y), h high; relief along the outward normal."""
    p00, p10 = np.array(p00), np.array(p10)
    t = p10 - p00; w = np.linalg.norm(t); t = t / w; n = np.array([t[1], -t[0]])
    nx, nz = max(4, int(w / step)), max(4, int(h / step))
    X, Z = np.meshgrid(np.linspace(-w / 2, w / 2, nx + 1), np.linspace(0, h, nz + 1), indexing='ij')
    r = split_relief(X, Z, w, h, seed)
    c = (p00 + p10) / 2
    V = np.stack([c[0] + t[0] * X + n[0] * r, c[1] + t[1] * X + n[1] * r, Z], -1).reshape(-1, 3)
    i = np.arange(nx)[:, None] * (nz + 1) + np.arange(nz)[None]
    F = np.stack([i, i + nz + 1, i + nz + 2, i + 1], -1).reshape(-1, 4)
    return V, F


def block_mesh(name, seed, w=W, grooves_top=True, tongues=True, step=0.0022):
    """Block, front at y=0 facing -y, centred in x, bottom at z=0."""
    k = (w - 0.004) / 2; kb = k - (W - WB) / 2
    ys = sorted({0.0, CHAMF_Y, D, *[v for g in GROOVES for v in g]})
    hw = lambda y: (k - CHAMF_X) + CHAMF_X * y / CHAMF_Y if y < CHAMF_Y else k + (kb - k) * (y - CHAMF_Y) / (D - CHAMF_Y)
    ing = lambda y, m: any(g[1] - m <= y <= g[2] + m for g in GROOVES)
    h = H - GAP
    vs, fs = [], []
    for y in ys:
        zt = h - (G_DEPTH if grooves_top and ing(y, 1e-6) else 0)
        zb = -(G_DEPTH - 0.002 if tongues and ing(y, 1e-6) else 0)
        x = hw(y); vs += [(-x, y, zb), (x, y, zb), (x, y, zt), (-x, y, zt)]
    for i in range(len(ys) - 1):
        a, b = 4 * i, 4 * i + 4
        fs += [(a, b, b + 1, a + 1), (a + 1, b + 1, b + 2, a + 2), (a + 2, b + 2, b + 3, a + 3), (a + 3, b + 3, b, a)]
    n = 4 * (len(ys) - 1); fs += [(0, 1, 2, 3), (n + 1, n, n + 3, n + 2)]
    V, F = rough_grid((-(k - CHAMF_X), 0), (k - CHAMF_X, 0), h, seed, step)
    o = len(vs)
    return mesh_from(name, vs + V.tolist(), fs + (F + o).tolist(), len(fs), step < 0.0015)


def cap_mesh(name, seed, f0, f1, b1, b0, step=0.0022, tongues=True):
    """Cap slab from its four plan corners: front f0->f1, back b0->b1. World x, y; bottom at z=0."""
    f0, f1, b0, b1 = (np.array(v, float) for v in (f0, f1, b0, b1))
    e = 0.004 * (f1 - f0) / np.linalg.norm(f1 - f0) / 2 * 1.0       # half of the dry joint
    f0, b0, f1, b1 = f0 + e, b0 + e, f1 - e, b1 - e
    vs = [(*p, z) for z in (0, CAP_H) for p in (f0, f1, b1, b0)]
    fs = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    if tongues:
        L = D + CAP_OUT
        for g in GROOVES:
            q = [((CAP_OUT + y) / L) for y in g]; o = len(vs)
            for t, z in ((q[0], 0.0), (q[1], -G_DEPTH + 0.002), (q[2], -G_DEPTH + 0.002), (q[3], 0.0)):
                for s0, s1 in ((f0, b0), (f1, b1)): vs.append((*(s0 + (s1 - s0) * t), z))
            fs += [(o, o + 1, o + 3, o + 2), (o + 2, o + 3, o + 5, o + 4), (o + 4, o + 5, o + 7, o + 6), (o, o + 2, o + 4, o + 6), (o + 7, o + 5, o + 3, o + 1)]
    V, F = rough_grid(f0, f1, CAP_H, seed, step)
    o = len(vs)
    return mesh_from(name, vs + V.tolist(), fs + (F + o).tolist(), len(fs), step < 0.0015)


# ---------- materials ----------
class Nodes:
    def __init__(s, name):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree
        s.b = next(n for n in s.t.nodes if n.type == 'BSDF_PRINCIPLED')
    def add(s, kind, **kw):
        n = s.t.nodes.new(kind)
        for k, v in kw.items():
            if k in n.inputs: n.inputs[k].default_value = v
            else: setattr(n, k, v)
        return n
    def link(s, a, b): s.t.links.new(a, b)
    def ramp(s, fac, stops):
        r = s.add('ShaderNodeValToRGB'); e = r.color_ramp.elements
        while len(e) < len(stops): e.new(0.5)
        for el, (p, c) in zip(e, stops): el.position = p; el.color = (*c, 1) if len(c) == 3 else c
        s.link(fac, r.inputs[0]); return r.outputs[0]
    def mix(s, fac, a, b, mode='MIX'):
        n = s.add('ShaderNodeMix', data_type='RGBA', blend_type=mode)
        for v, i in ((fac, 0), (a, 6), (b, 7)):
            if isinstance(v, bpy.types.NodeSocket): s.link(v, n.inputs[i])
            else: n.inputs[i].default_value = (*v, 1) if isinstance(v, tuple) else v
        return n.outputs[2]
    def noise_col(s, vec, scale):
        n = s.add('ShaderNodeTexNoise', Scale=scale); s.link(vec, n.inputs['Vector']); return n.outputs['Color']
    def noise(s, vec, scale, detail=4.0, rough=0.6):
        n = s.add('ShaderNodeTexNoise', Scale=scale, Detail=detail, Roughness=rough); s.link(vec, n.inputs['Vector']); return n.outputs[0]


def lin(r, g, b): return tuple(((c / 255 + 0.055) / 1.055) ** 2.4 if c > 10 else c / 255 / 12.92 for c in (r, g, b))


def grains(N, vec, scale, share, size):
    """Mask of small stones: a voronoi cell shows a stone when its random value is under `share`."""
    v = N.add('ShaderNodeTexVoronoi', Scale=scale); N.link(vec, v.inputs['Vector'])
    sep = N.add('ShaderNodeSeparateColor'); N.link(v.outputs['Color'], sep.inputs[0])
    a = N.add('ShaderNodeMath', operation='LESS_THAN'); N.link(sep.outputs[0], a.inputs[0]); a.inputs[1].default_value = share
    b = N.add('ShaderNodeMath', operation='LESS_THAN'); N.link(v.outputs['Distance'], b.inputs[0]); b.inputs[1].default_value = size
    c = N.add('ShaderNodeMath', operation='MULTIPLY'); N.link(a.outputs[0], c.inputs[0]); N.link(b.outputs[0], c.inputs[1])
    return c.outputs[0], sep.outputs[1]


def concrete():
    N = Nodes('concrete'); co = N.add('ShaderNodeTexCoord'); oi = N.add('ShaderNodeObjectInfo')
    sc = N.add('ShaderNodeVectorMath', operation='SCALE'); sc.inputs[0].default_value = (37, 53, 71); N.link(oi.outputs['Random'], sc.inputs['Scale'])
    ad = N.add('ShaderNodeVectorMath', operation='ADD'); N.link(co.outputs['Object'], ad.inputs[0]); N.link(sc.outputs[0], ad.inputs[1]); v = ad.outputs[0]
    base = N.ramp(N.noise(v, 9, 6), [(0.30, lin(178, 163, 141)), (0.70, lin(200, 186, 165))])
    fine = N.ramp(N.noise(v, 420, 3, 0.7), [(0.30, (0.70, 0.69, 0.67)), (0.62, (1.12, 1.12, 1.12))])
    col = N.mix(1.0, base, fine, 'MULTIPLY')
    st = N.ramp(N.noise(v, 5.5, 2), [(0.62, (0, 0, 0)), (0.80, (0.42, 0.42, 0.42))]); col = N.mix(st, col, lin(190, 158, 108))
    vd = N.mix(0.0016, v, N.noise_col(v, 260), 'LINEAR_LIGHT')
    for scale, share, size, amt in ((520, 0.34, 0.36, 0.55), (270, 0.17, 0.34, 0.70), (120, 0.05, 0.30, 0.75)):
        m, r = grains(N, vd, scale, share, size); f = N.add('ShaderNodeMath', operation='MULTIPLY'); N.link(m, f.inputs[0]); f.inputs[1].default_value = amt
        col = N.mix(f.outputs[0], col, N.ramp(r, [(0.0, lin(96, 90, 82)), (0.36, lin(122, 114, 102)), (0.40, lin(204, 164, 104)), (0.58, lin(198, 160, 110)), (0.63, lin(222, 214, 198)), (1.0, lin(232, 226, 214))]))
    tint = N.ramp(oi.outputs['Random'], [(0.0, (0.91, 0.90, 0.89)), (1.0, (1.05, 1.05, 1.05))]); col = N.mix(1.0, col, tint, 'MULTIPLY')
    N.link(col, N.b.inputs['Base Color']); N.b.inputs['Roughness'].default_value = 0.93; N.b.inputs['Specular IOR Level'].default_value = 0.2
    bu = N.add('ShaderNodeBump', Strength=0.7, Distance=0.0016); N.link(N.noise(v, 330, 5, 0.7), bu.inputs['Height']); N.link(bu.outputs[0], N.b.inputs['Normal'])
    return N.m


def asphalt():
    N = Nodes('asphalt'); v = N.add('ShaderNodeTexCoord').outputs['Object']
    col = N.ramp(N.noise(v, 300, 4, 0.75), [(0.34, lin(24, 24, 26)), (0.66, lin(88, 87, 88))])
    col = N.mix(1.0, col, N.ramp(N.noise(v, 1.3, 4), [(0.3, (0.86, 0.86, 0.86)), (0.7, (1.10, 1.09, 1.08))]), 'MULTIPLY')
    vd = N.mix(0.006, v, N.noise_col(v, 160), 'LINEAR_LIGHT')
    for scale, share, size, amt in ((330, 0.34, 0.42, 0.7), (150, 0.12, 0.34, 0.9)):
        m, r = grains(N, vd, scale, share, size); f = N.add('ShaderNodeMath', operation='MULTIPLY'); N.link(m, f.inputs[0]); f.inputs[1].default_value = amt
        col = N.mix(f.outputs[0], col, N.ramp(r, [(0.0, lin(58, 57, 58)), (0.45, lin(138, 135, 132)), (0.75, lin(178, 160, 138)), (1.0, lin(200, 192, 180))]))
    N.link(col, N.b.inputs['Base Color']); N.b.inputs['Roughness'].default_value = 0.9; N.b.inputs['Specular IOR Level'].default_value = 0.25
    bu = N.add('ShaderNodeBump', Strength=0.9, Distance=0.003); N.link(N.noise(v, 210, 4, 0.65), bu.inputs['Height']); N.link(bu.outputs[0], N.b.inputs['Normal'])
    return N.m


def plain(name, c, c2=None, rough=0.7):
    N = Nodes(name); N.b.inputs['Roughness'].default_value = rough
    if c2:
        oi = N.add('ShaderNodeObjectInfo'); N.link(N.ramp(oi.outputs['Random'], [(0, lin(*c)), (1, lin(*c2))]), N.b.inputs['Base Color'])
    else: N.b.inputs['Base Color'].default_value = (*lin(*c), 1)
    return N.m


# ---------- scene ----------
def put(me, loc, rz=0.0, mat=None, coll=None, bevel=0.0):
    ob = bpy.data.objects.new(me.name, me); (coll or bpy.context.scene.collection).objects.link(ob)
    ob.matrix_world = Matrix.Translation(loc) @ Matrix.Rotation(rz, 4, 'Z')
    if mat and not me.materials: me.materials.append(mat)
    if bevel:
        b = ob.modifiers.new('edge', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'WEIGHT'
    return ob


def new_coll(name):
    c = bpy.data.collections.new(name); bpy.context.scene.collection.children.link(c); return c


def closed_curve(ctrl, n=4000):
    """Closed Catmull-Rom through ctrl, resampled evenly. Returns points, tangents, curvature, spacing (CCW)."""
    P = np.array(ctrl, float); m = len(P); out = []
    for i in range(m):
        p0, p1, p2, p3 = P[i - 1], P[i], P[(i + 1) % m], P[(i + 2) % m]; t = np.linspace(0, 1, 200, endpoint=False)[:, None]
        out.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    Q = np.concatenate(out); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.vstack([Q, Q[:1]]), axis=0), axis=1))])
    s = np.linspace(0, L[-1], n, endpoint=False); Qc = np.vstack([Q, Q[:1]])
    p = np.stack([np.interp(s, L, Qc[:, k]) for k in (0, 1)], 1); ds = L[-1] / n
    k = np.exp(-0.5 * (np.arange(-300, 301) / 105) ** 2); k /= k.sum()                      # soften spline curvature jumps
    p = np.stack([np.convolve(np.r_[p[-300:, j], p[:, j], p[:300, j]], k, 'valid') for j in (0, 1)], 1)
    T = np.roll(p, -1, 0) - np.roll(p, 1, 0); T /= np.linalg.norm(T, axis=1)[:, None]
    a = np.unwrap(np.arctan2(T[:, 1], T[:, 0])); kap = (np.roll(a, -1) - np.roll(a, 1)); kap[0] += 2 * math.pi; kap[-1] += 2 * math.pi
    return p, T, kap / (2 * ds), ds


def planter(ctrl, coll, M, variants):
    """Closed curved wall whose outer face follows the curve."""
    p, T, kap, ds = closed_curve(ctrl); N_ = len(p); nrm = np.stack([T[:, 1], -T[:, 0]], 1)
    pitch = np.where(kap > 0, np.maximum(W, WB / np.maximum(0.3, 1 - kap * D)), W)       # backs touch on convex, fronts on concave
    u = np.concatenate([[0], np.cumsum(ds / pitch)]); n = round(u[-1]); u *= n / u[-1]
    at = lambda q: np.interp(q % n, u, np.arange(N_ + 1))
    def frame(q):
        i = at(q); a, b, f = int(i) % N_, (int(i) + 1) % N_, i % 1
        return p[a] * (1 - f) + p[b] * f, T[a] * (1 - f) + T[b] * f, nrm[a] * (1 - f) + nrm[b] * f
    for c in range(COURSES):
        for i in range(n):
            q, t, m = frame(i + 0.5 * (c % 2)); j = rng.normal(0, 1, 3)
            fam = variants['base'] if c == 0 else variants['mid']
            put(fam[rng.integers(len(fam))], (q[0] - m[0] * j[0] * 0.0012, q[1] - m[1] * j[0] * 0.0012, c * H), math.atan2(t[1], t[0]) + j[1] * 0.004, M['concrete'], coll, 0.0016)
    for i in range(n):
        (a, _, na), (b, _, nb) = frame(i + 0.25), frame(i + 1.25)
        c = np.array([*(a + b) / 2, 0]); f = lambda q, m, d: q + m * d - c[:2]
        me = cap_mesh(f'cap{i:03d}', 900 + i, f(a, na, CAP_OUT), f(b, nb, CAP_OUT), f(b, nb, -D), f(a, na, -D))
        put(me, (c[0], c[1], COURSES * H + rng.normal(0, 0.0006)), 0, M['concrete'], coll, 0.0022)
    return p - nrm * (D - 0.01), n


def straight(x0, y0, nb, coll, M, variants):
    """Straight wall with flush ends (half blocks close the alternate courses)."""
    for c in range(COURSES):
        fam = variants['base'] if c == 0 else variants['mid']; half = variants['half0'] if c == 0 else variants['half']
        items = [(i + 0.5, fam) for i in range(nb)] if c % 2 == 0 else [(0.25, half)] + [(i + 1, fam) for i in range(nb - 1)] + [(nb - 0.25, half)]
        for q, f in items: put(f[rng.integers(len(f))], (x0 + q * W, y0, c * H), 0, M['concrete'], coll, 0.0016)
    for i in range(-1, nb):
        a, b = x0 + max(0, (i + 0.75)) * W, x0 + min(nb, i + 1.75) * W; c = (a + b) / 2
        if b - a < 0.05: continue
        me = cap_mesh(f'scap{x0:.0f}_{i}', 300 + i, (a - c, -CAP_OUT), (b - c, -CAP_OUT), (b - c, D), (a - c, D), step=0.0013)
        put(me, (c, y0, COURSES * H), 0, M['concrete'], coll, 0.0022)


def inside(pt, poly):
    x, y = pt[:, 0:1], pt[:, 1:2]; a, b = poly, np.roll(poly, -1, 0)
    c = ((a[:, 1] > y) != (b[:, 1] > y)) & (x < (b[:, 0] - a[:, 0]) * (y - a[:, 1]) / (b[:, 1] - a[:, 1] + 1e-12) + a[:, 0])
    return c.sum(1) % 2 == 1


def curtain(pts, coll, M, closed=True):
    # dark fill behind the wall, so open joints read dark as they do against the soil
    n = len(pts); m = n if closed else n - 1; z1 = TOP - 0.03
    put(mesh_from('fill', [(*q, z) for z in (0, z1) for q in pts], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(m)]), (0, 0, 0), 0, M['dark'], coll)


def lawn(ring, coll, M):
    ring = ring[::12]; z = TOP - 0.028
    put(mesh_from('soil', [(*q, z) for q in ring], [tuple(range(len(ring)))]), (0, 0, 0), 0, M['soil'], coll)
    tufts = []
    for k in range(6):
        r = np.random.default_rng(50 + k); vs, fs = [], []
        for _ in range(190):
            x, y = r.uniform(-0.05, 0.05, 2); a = r.uniform(0, 6.28); h = r.uniform(0.022, 0.046); le = r.uniform(0.004, 0.022); w = r.uniform(0.0010, 0.0019)
            dx, dy, wx, wy = math.cos(a) * le, math.sin(a) * le, -math.sin(a) * w, math.cos(a) * w; o = len(vs)
            vs += [(x - wx, y - wy, 0), (x + wx, y + wy, 0), (x + dx * .4 + wx * .8, y + dy * .4 + wy * .8, h * .6), (x + dx * .4 - wx * .8, y + dy * .4 - wy * .8, h * .6), (x + dx, y + dy, h)]
            fs += [(o, o + 1, o + 2, o + 3), (o + 3, o + 2, o + 4)]
        tufts.append(mesh_from(f'tuft{k}', vs, fs))
    lo, hi = ring.min(0), ring.max(0); r = np.random.default_rng(3); g = 0.056
    X, Y = np.meshgrid(np.arange(lo[0], hi[0], g), np.arange(lo[1], hi[1], g)); pt = np.stack([X.ravel(), Y.ravel()], 1); pt += r.uniform(-.025, .025, pt.shape); pt = pt[inside(pt, ring)]
    for q in pt: put(tufts[r.integers(6)], (*q, z), r.uniform(0, 6.28), M['grass'], coll)
    # a loose band of small flowers along the far side
    heads = []
    for k, m in enumerate(('white', 'yellow', 'pink')):
        vs, fs, mi = [(0, 0, 0.004)], [], []
        for j in range(11):
            a = j / 11 * 6.283; o = len(vs)
            for da, rr, zz in ((-.20, .008, .003), (-.24, .020, .006), (0, .026, .003), (.24, .020, .006), (.20, .008, .003)): vs.append((math.cos(a + da) * rr, math.sin(a + da) * rr, zz))
            fs.append(tuple(range(o, o + 5))); mi.append(0)
        o = len(vs); vs += [(math.cos(j / 10 * 6.283) * .008, math.sin(j / 10 * 6.283) * .008, .0055) for j in range(10)] + [(0, 0, .0095)]
        fs += [(o + j, o + (j + 1) % 10, o + 10) for j in range(10)]; mi += [1] * 10
        me = mesh_from(f'flower_{m}', vs, fs); me.materials.append(M[m]); me.materials.append(M['yolk']); me.polygons.foreach_set('material_index', mi); heads.append(me)
    y1 = np.array([ring[np.abs(ring[:, 0] - x) < 0.12][:, 1].max() if (np.abs(ring[:, 0] - x) < 0.12).any() else np.nan for x in pt[:, 0]])
    band = pt[(y1 - pt[:, 1] < 0.55) & (y1 - pt[:, 1] > 0.08)]
    for q in np.repeat(band, 3, 0):
        q = q + r.uniform(-.04, .04, 2); k = int((vnoise(q[:1] * 1.7, q[1:] * 1.7, 11)[0] + 1) * 1.6 + r.uniform(-.5, .5)) % 3
        ob = put(heads[k], (*q, z + r.uniform(.05, .11)), r.uniform(0, 6.28), None, coll); s = r.uniform(.8, 1.3)
        ob.matrix_world = ob.matrix_world @ Matrix.Rotation(r.uniform(-.7, .1), 4, 'X') @ Matrix.Scale(s, 4)
        put(tufts[r.integers(6)], (*q, z), r.uniform(0, 6.28), None, coll).scale = (.8, .8, 1.9)


PLANTER = [(-5.0, 0.1), (-4.35, -1.35), (-2.75, -1.85), (-1.1, -1.15), (0.6, -0.35), (2.3, -0.45), (3.9, -0.85), (4.95, 0.25), (4.1, 1.45), (2.2, 1.75), (0, 1.75), (-2.3, 1.85), (-4.2, 1.5)]
SX, SY = -1.5, -40.0     # straight test wall
BX, BY = 0.0, -60.0      # single block


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    M = dict(dark=plain('dark', (30, 27, 24), rough=1), back=plain('back', (226, 227, 229), rough=1), concrete=concrete(), asphalt=asphalt(), soil=plain('soil', (84, 116, 34)), grass=plain('grass', (92, 138, 34), (142, 178, 62), .55),
             white=plain('white', (238, 236, 228)), yellow=plain('yellow', (240, 200, 40)), pink=plain('pink', (226, 164, 186)), yolk=plain('yolk', (232, 176, 30)))
    v = dict(mid=[block_mesh(f'block_{i}', 10 * i + 1) for i in range(10)], base=[block_mesh(f'block0_{i}', 10 * i + 401, tongues=False) for i in range(8)],
             half=[block_mesh(f'half_{i}', 10 * i + 201, W / 2) for i in range(2)], half0=[block_mesh('half0', 251, W / 2, tongues=False)])
    f = 0.0011; fine = dict(v, mid=[block_mesh(f'fine_{i}', 10 * i + 601, step=f) for i in range(5)], base=[block_mesh(f'fine0_{i}', 10 * i + 701, tongues=False, step=f) for i in range(4)])
    c1, c2, c3 = new_coll('planter'), new_coll('straight'), new_coll('block')
    ring, n = planter(PLANTER, c1, M, v); lawn(ring, c1, M); curtain(ring[::20], c1, M)
    straight(SX, SY, 10, c2, M, fine)
    curtain([(SX + .06, SY + D - .03), (SX + 10 * W - .06, SY + D - .03)], c2, M, False); curtain([(SX + 10 * W - .8, SY + .01), (SX + 10 * W - .8, SY + D - .005)], c2, M, False)
    for c, a, b in ((c2, (-30, SY + 1.2), (30, SY + 1.2)), (new_coll('endwall'), (SX - 2, SY - 8), (SX - 2, SY + 8)), (new_coll('farwall'), (-40, 6), (40, 6))):
        put(mesh_from('backdrop', [(*a, 0), (*b, 0), (*b, 14), (*a, 14)], [(0, 1, 2, 3)]), (0, 0, 0), 0, M['back'], c)
    put(block_mesh('hero_block', 77, tongues=False, step=0.0011), (BX, BY, 0), 0, M['concrete'], c3, 0.0016)
    put(mesh_from('ground', [(-60, -90, 0), (60, -90, 0), (60, 60, 0), (-60, 60, 0)], [(0, 1, 2, 3)]), (0, 0, 0), 0, M['asphalt'])
    print('blocks around the planter per course:', n)


def light():
    sc = bpy.context.scene; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
    out = next((n for n in w.node_tree.nodes if n.type == 'OUTPUT_WORLD'), None) or w.node_tree.nodes.new('ShaderNodeOutputWorld')
    w.node_tree.links.new(bg.outputs[0], out.inputs[0]); bg.inputs[0].default_value = (0.80, 0.82, 0.85, 1); bg.inputs[1].default_value = 0.98
    s = bpy.data.lights.new('sun', 'SUN'); s.energy = 2.5; s.angle = math.radians(7); s.color = (1, .97, .92)
    o = bpy.data.objects.new('sun', s); sc.collection.objects.link(o); return o


def look(loc, at): return (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()


XR = SX + 10 * W
# name: (location, target, 'O' ortho width | 'P' focal mm, value, px w, px h, sun direction towards the scene)
VIEWS = {
    'front': ((SX + 1.5, SY - 8, 0.62), (SX + 1.5, SY, 0.36), 'P', 160, 1536, 1024, (-.40, .85, -.55)),
    'side':  ((XR + 4, SY + 0.179, 0.05), (XR, SY + 0.179, 0.05), 'P', 161, 1024, 1536, (-.80, .30, -.42)),
    'top':   ((-3.2, -1.55, 8), (-3.2, -1.55, 0), 'O', 2.25, 1536, 1024, (-.3, .35, -1)),
    'face':  ((SX + 1.41, SY - 0.42, 0.40), (SX + 1.425, SY, 0.375), 'P', 74, 1536, 1024, (-.62, .62, -.62)),
    'cap':   ((SX + 1.28, SY - 0.75, 0.93), (SX + 1.425, SY, 0.655), 'P', 62, 1536, 1024, (-.5, .75, -.62)),
    'foot':  ((SX + 1.66, SY - 0.80, 0.155), (SX + 1.65, SY, 0.066), 'P', 79, 1536, 1024, (-.5, .75, -.55)),
    'block': ((BX + 0.82, BY - 1.02, 1.10), (BX + 0.0, BY + 0.185, 0.045), 'O', 0.52, 1254, 1254, (-.2, .75, -.9)),
    'far':   ((-0.4, -11.5, 1.75), (0.05, 0, 0.55), 'P', 40, 1856, 848, (-.45, .75, -.62)),
    'near':  ((-3.02, -3.42, 1.40), (-2.52, -1.70, 0.49), 'P', 34, 1536, 1024, (-.72, .50, -.70)),
}


def render(names, out, samples, scale):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles
    cy.device = 'CPU'; cy.samples = samples; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.03; cy.use_denoising = True
    cy.max_bounces = 5; cy.diffuse_bounces = 3; sc.render.use_persistent_data = False
    sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'PNG'
    sun = light(); cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.clip_start = 0.01
    for nm in names:
        loc, at, kind, val, w, h, sd = VIEWS[nm]
        cam.data.shift_y = 0.352 if nm == 'side' else 0
        for c, on in (('endwall', nm == 'side'), ('farwall', nm == 'far')): bpy.data.collections[c].hide_render = not on
        cam.location = loc; cam.rotation_euler = (0, 0, 0) if nm == 'top' else look(loc, at); sun.rotation_euler = Vector(sd).to_track_quat('-Z', 'Y').to_euler()
        cam.data.type = 'ORTHO' if kind == 'O' else 'PERSP'
        if kind == 'O': cam.data.ortho_scale = val * (h / w if h > w else 1)
        else: cam.data.lens = val
        for c, on in (('planter', nm in ('top', 'far', 'near')), ('straight', nm in ('front', 'side', 'face', 'cap', 'foot')), ('block', nm == 'block')): bpy.data.collections[c].hide_render = not on
        sc.render.resolution_x, sc.render.resolution_y = int(w * scale), int(h * scale)
        sc.render.filepath = os.path.join(out, nm + '.png'); bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--out', default='.'); ap.add_argument('--views', default=','.join(VIEWS)); ap.add_argument('--samples', type=int, default=64)
    ap.add_argument('--scale', type=float, default=1.0); ap.add_argument('--save'); a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True); build()
    if a.views: render([v for v in a.views.split(',') if v], os.path.abspath(a.out), a.samples, a.scale)
    if a.save: bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(a.save), compress=True)
