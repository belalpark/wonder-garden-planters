# Stepped cutaway of one planter wall for the page's layer section, rendered in Cycles.
# From the front: the drain pipe on the asphalt (the sheet is cut back to show it), the PE sheet lining the bottom
# and the inner wall face up under the cap, 70 cm of gravel, then 40 cm of soil with planting. Dimensions follow
# js/const.js (site engineer's figures). Writes a picture and an ID picture in flat colours, one per layer, that the
# page reads to know which layer was clicked.
# usage: python layers_render.py <out_dir> <width> <height> <samples> [id]
import bpy, bmesh, sys, math, random, time
from mathutils import Vector

out, RW, RH, SAMPLES = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
ID_PASS = len(sys.argv) > 5 and sys.argv[5] == 'id'
t0 = time.time()
rnd = random.Random(11)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

L, T, W, YO = 2.4, 0.38, 1.9, -0.6          # sample length, wall thickness, inner edge, outer strip
COURSE, COURSES, CAP, JOINT, BLOCK_L = 0.20, 5, 0.10, 0.008, 0.40
GRAVEL_TOP, SOIL_TOP, SHEET = 0.70, 1.085, 0.004
X_SHEET, X_GRAVEL, X_SOIL = 0.27, 0.66, 1.06  # where each layer is cut back to
PIPE_X, PIPE_R, PIPE_END = 0.24, 0.08, 1.30

# ---------- materials ----------
def principled(name, color, rough=0.8, **kw):
    m = bpy.data.materials.new(name)
    try: m.use_nodes = True
    except Exception: pass
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*color, 1); p.inputs['Roughness'].default_value = rough
    for k, v in kw.items(): p.inputs[k].default_value = v
    return m, p, m.node_tree

def noise_mix(nt, p, c1, c2, scale, detail=6, bump=0.0, bump_dist=0.01, vor=None):
    N, Lk = nt.nodes, nt.links
    tc = N.new('ShaderNodeTexCoord'); nz = N.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = scale; nz.inputs['Detail'].default_value = detail; nz.inputs['Roughness'].default_value = 0.6
    Lk.new(tc.outputs['Object'], nz.inputs['Vector'])
    ramp = N.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].color = (*c1, 1); ramp.color_ramp.elements[1].color = (*c2, 1)
    ramp.color_ramp.elements[0].position = 0.35; ramp.color_ramp.elements[1].position = 0.68
    Lk.new(nz.outputs['Fac'], ramp.inputs['Fac']); Lk.new(ramp.outputs['Color'], p.inputs['Base Color'])
    if bump:
        b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = bump; b.inputs['Distance'].default_value = bump_dist
        src = nz.outputs['Fac']
        if vor:
            v = N.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = vor; Lk.new(tc.outputs['Object'], v.inputs['Vector'])
            mx = N.new('ShaderNodeMath'); mx.operation = 'MULTIPLY_ADD'; mx.inputs[1].default_value = 0.6
            Lk.new(v.outputs['Distance'], mx.inputs[0]); Lk.new(nz.outputs['Fac'], mx.inputs[2]); src = mx.outputs[0]
        Lk.new(src, b.inputs['Height']); Lk.new(b.outputs['Normal'], p.inputs['Normal'])
    return nz

def random_tint(nt, p, colors):
    N, Lk = nt.nodes, nt.links
    oi = N.new('ShaderNodeObjectInfo'); ramp = N.new('ShaderNodeValToRGB'); cr = ramp.color_ramp
    cr.interpolation = 'CONSTANT'
    while len(cr.elements) < len(colors): cr.elements.new(0.5)
    for i, c in enumerate(colors): cr.elements[i].position = i / len(colors); cr.elements[i].color = (*c, 1)
    Lk.new(oi.outputs['Random'], ramp.inputs['Fac']); Lk.new(ramp.outputs['Color'], p.inputs['Base Color'])

# colours taken from the site photos (linear)
M = {}
M['asphalt'], p, nt = principled('asphalt', (0.03, 0.03, 0.032), 0.9); noise_mix(nt, p, (0.022, 0.022, 0.024), (0.06, 0.058, 0.056), 160, bump=0.35, bump_dist=0.004, vor=420)
M['base'], p, nt = principled('base course', (0.2, 0.17, 0.13), 0.95); noise_mix(nt, p, (0.16, 0.13, 0.1), (0.27, 0.23, 0.18), 60, bump=0.4, bump_dist=0.006, vor=140)
M['block'], p, nt = principled('block', (0.5, 0.43, 0.33), 0.92); noise_mix(nt, p, (0.42, 0.36, 0.27), (0.58, 0.5, 0.39), 9, detail=8, bump=0.55, bump_dist=0.012, vor=26)
M['cap'], p, nt = principled('cap', (0.56, 0.49, 0.38), 0.85); noise_mix(nt, p, (0.5, 0.43, 0.33), (0.62, 0.55, 0.43), 14, detail=6, bump=0.18, bump_dist=0.004)
M['mortar'], p, nt = principled('mortar', (0.3, 0.28, 0.24), 0.95); noise_mix(nt, p, (0.25, 0.23, 0.2), (0.36, 0.33, 0.28), 90, bump=0.3, bump_dist=0.003)
M['sheet'], p, nt = principled('sheet', (0.8, 0.81, 0.8), 0.42, **{'Subsurface Weight': 0.15, 'Sheen Weight': 0.25}); noise_mix(nt, p, (0.74, 0.75, 0.74), (0.84, 0.85, 0.84), 7, bump=0.08, bump_dist=0.003)
M['gravel_body'], p, nt = principled('gravel bed', (0.2, 0.18, 0.15), 0.9); noise_mix(nt, p, (0.07, 0.06, 0.05), (0.36, 0.32, 0.27), 70, bump=0.8, bump_dist=0.01, vor=55)
M['chip'], p, nt = principled('gravel chip', (0.55, 0.5, 0.44), 0.7); random_tint(nt, p, [(0.56, 0.46, 0.38), (0.46, 0.38, 0.3), (0.62, 0.55, 0.48), (0.52, 0.4, 0.33), (0.4, 0.36, 0.31), (0.6, 0.5, 0.41)])
M['soil'], p, nt = principled('red sand', (0.5, 0.15, 0.06), 0.96); noise_mix(nt, p, (0.4, 0.11, 0.045), (0.58, 0.19, 0.075), 40, detail=8, bump=0.6, bump_dist=0.006, vor=240)
M['crumb'], p, nt = principled('sand crumb', (0.46, 0.14, 0.055), 0.97); random_tint(nt, p, [(0.5, 0.16, 0.06), (0.42, 0.12, 0.05), (0.56, 0.2, 0.08)])
M['pipe'], p, nt = principled('pvc pipe', (0.04, 0.05, 0.07), 0.38)
M['leaf'], p, nt = principled('leaf', (0.05, 0.16, 0.03), 0.55, **{'Subsurface Weight': 0.2}); random_tint(nt, p, [(0.04, 0.14, 0.025), (0.07, 0.2, 0.035), (0.05, 0.12, 0.03), (0.09, 0.22, 0.05), (0.035, 0.1, 0.02)])
M['flower'], p, nt = principled('flower', (0.6, 0.05, 0.3), 0.5, **{'Subsurface Weight': 0.3}); random_tint(nt, p, [(0.62, 0.03, 0.28), (0.3, 0.06, 0.45), (0.85, 0.82, 0.8), (0.75, 0.2, 0.42), (0.5, 0.02, 0.15), (0.2, 0.05, 0.35)])
M['catcher'], p, nt = principled('catcher', (0.8, 0.8, 0.8), 1.0)

LAYER_OF = {'asphalt': 'asphalt', 'base': 'asphalt', 'block': 'wall', 'cap': 'wall', 'mortar': 'wall', 'sheet': 'liner',
            'gravel_body': 'gravel', 'chip': 'gravel', 'soil': 'soil', 'crumb': 'soil', 'pipe': 'pipe', 'leaf': 'soil', 'flower': 'soil'}
ID_COLOR = {'soil': (1, 0, 0), 'gravel': (0, 1, 0), 'liner': (0, 0, 1), 'wall': (1, 1, 0), 'pipe': (1, 0, 1), 'asphalt': (0, 1, 1)}

# ---------- geometry helpers ----------
def obj_from(name, verts, faces, mat, link=True):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update(); me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    if link: sc.collection.objects.link(ob)
    return ob

def box(name, x0, x1, y0, y1, z0, z1, mat, bevel=0.0):
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    ob = obj_from(name, v, f, mat)
    if bevel:
        b = ob.modifiers.new('bevel', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'NONE'
    return ob

def grid(name, nu, nv, fn, mat, link=True, solid=0.0):
    verts = [fn(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
    faces = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu)]
    ob = obj_from(name, verts, faces, mat, link)
    for poly in ob.data.polygons: poly.use_smooth = True
    if solid:
        s = ob.modifiers.new('solid', 'SOLIDIFY'); s.thickness = solid; s.offset = 0
    return ob

def waves(seed, n=7):
    r = random.Random(seed)
    return [(r.uniform(6, 30), r.uniform(1, 9), r.uniform(0, 6.3), r.uniform(0.3, 1.0)) for _ in range(n)]
WR = waves(3)
def wrinkle(a, b, amp):
    s = sum(w * math.sin(fa * a + fb * b + ph) for fa, fb, ph, w in WR)
    return amp * s / len(WR)

def pipe_top(x, y):           # height of the sheet draped over the pipe
    if y > PIPE_END + 0.06: return 0.0
    dx = abs(x - PIPE_X)
    if dx < PIPE_R: h = 2 * PIPE_R * 0.5 + math.sqrt(PIPE_R ** 2 - dx ** 2)
    elif dx < PIPE_R + 0.07: h = (2 * PIPE_R) * (1 - (dx - PIPE_R) / 0.07) ** 2 * 0.95
    else: h = 0.0
    if y > PIPE_END: h *= 1 - (y - PIPE_END) / 0.06
    return h

# ---------- ground ----------
box('asphalt', 0, L, YO, W, -0.07, 0.0, M['asphalt'])
box('base', 0, L, YO, W, -0.3, -0.07, M['base'])

# ---------- wall ----------
WALL_TOP = COURSE * COURSES
box('mortar', 0.006, L, 0.015, T - 0.015, 0.0, WALL_TOP, M['mortar'])
for c in range(COURSES):
    z0 = c * COURSE; z1 = z0 + COURSE - JOINT
    start = 0.0 if c % 2 == 0 else -BLOCK_L / 2
    i = 0
    while start + i * BLOCK_L < L:
        xa = max(0.0, start + i * BLOCK_L + JOINT / 2); xb = min(L, start + (i + 1) * BLOCK_L - JOINT / 2); i += 1
        if xb - xa < 0.03: continue
        inset = rnd.uniform(-0.004, 0.006)
        box(f'block_{c}_{i}', xa, xb, inset, T - 0.002, z0 + JOINT / 2, z1 + JOINT / 2, M['block'], bevel=0.007)
i = 0
while i * BLOCK_L < L:
    xa = max(0.0, i * BLOCK_L + 0.003); xb = min(L, (i + 1) * BLOCK_L - 0.003); i += 1
    box(f'cap_{i}', xa, xb, -0.025, T + 0.01, WALL_TOP + SHEET + 0.002, COURSE * COURSES + CAP, M['cap'], bevel=0.012)

# ---------- PE sheet: bottom, up the inner wall face, over the wall top under the cap ----------
def bottom(u, v):
    x = X_SHEET + u * (L - X_SHEET); y = T + v * (W - T)
    return (x, y, 0.002 + pipe_top(x, y) + wrinkle(x * 3, y * 3, 0.002))
grid('sheet_bottom', 160, 90, bottom, M['sheet'], solid=SHEET)
def wallface(u, v):
    x = X_SHEET + u * (L - X_SHEET); zb = 0.002 + pipe_top(x, T); z = zb + v * (WALL_TOP + 0.002 - zb)
    fold = wrinkle(x * 2.0, z * 0.6, 0.009) * (0.35 + 0.65 * math.sin(math.pi * min(1, v * 1.3)))
    return (x, T + 0.004 + abs(fold), z)
grid('sheet_wall', 200, 70, wallface, M['sheet'], solid=SHEET)
def walltop(u, v):
    x = X_SHEET + u * (L - X_SHEET); y = T + 0.004 - v * (T - 0.12)
    return (x, y, WALL_TOP + 0.002)
grid('sheet_top', 100, 6, walltop, M['sheet'], solid=SHEET * 0.6)

# ---------- pipe: 6 inch, on the asphalt, through the first course, under the sheet's edge ----------
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=False, segments=40, radius1=PIPE_R, radius2=PIPE_R, depth=PIPE_END + 0.07)
me = bpy.data.meshes.new('pipe'); bm.to_mesh(me); bm.free(); me.materials.append(M['pipe'])
for poly in me.polygons: poly.use_smooth = True
pipe = bpy.data.objects.new('pipe', me); sc.collection.objects.link(pipe)
pipe.rotation_euler = (math.pi / 2, 0, 0); pipe.location = (PIPE_X, (PIPE_END - 0.07) / 2, PIPE_R + 0.001)
s = pipe.modifiers.new('solid', 'SOLIDIFY'); s.thickness = 0.0075; s.offset = -1

# ---------- gravel and soil bodies ----------
box('gravel_body', X_GRAVEL, L, T + SHEET + 0.004, W, SHEET + 0.002, GRAVEL_TOP, M['gravel_body'])
box('soil', X_SOIL, L, T + SHEET + 0.004, W, GRAVEL_TOP, SOIL_TOP, M['soil'])

# ---------- instances: gravel chips, sand crumbs, leaves, flowers ----------
def library(name, makers):
    coll = bpy.data.collections.new(name)
    for k, mk in enumerate(makers):
        ob = mk(f'{name}_{k}'); coll.objects.link(ob)
    return coll

def rock(name, size, mat, sharp):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=size)
    r = random.Random(hash(name) & 0xffff); sx, sy, sz = r.uniform(0.8, 1.25), r.uniform(0.6, 1.0), r.uniform(0.45, 0.8)
    cuts = [Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1))).normalized() for _ in range(sharp)]
    for v in bm.verts:
        p = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz))
        for n in cuts:                       # flat fracture faces, like crushed stone
            d = p.dot(n) - size * 0.55
            if d > 0: p -= n * d
        v.co = p * r.uniform(0.95, 1.05)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(mat)
    for poly in me.polygons: poly.use_smooth = False
    return bpy.data.objects.new(name, me)

def leaf(name):
    r = random.Random(hash(name) & 0xffff); ln = r.uniform(0.045, 0.07); wd = ln * r.uniform(0.32, 0.45)
    verts, faces = [(0, 0, 0)], []
    n = 6
    for i in range(1, n + 1):
        t = i / n; w = wd * math.sin(math.pi * min(1, t * 1.05)) * 0.5; y = ln * t; z = 0.18 * ln * math.sin(math.pi * t) + 0.25 * ln * t * t
        verts += [(-w, y, z - 0.004), (w, y, z - 0.004), (0, y, z)]
    for i in range(n - 1):
        a = 1 + i * 3; b = a + 3
        faces += [(a, b, b + 2, a + 2), (a + 2, b + 2, b + 1, a + 1)]
    faces += [(0, 1, 3), (0, 3, 2)]
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update(); me.materials.append(M['leaf'])
    for poly in me.polygons: poly.use_smooth = True
    ob = bpy.data.objects.new(name, me); ob.rotation_euler = (math.radians(r.uniform(-55, -20)), 0, 0)
    return ob

def flower(name):
    r = random.Random(hash(name) & 0xffff); rad = r.uniform(0.018, 0.03); h = r.uniform(0.05, 0.11)
    verts, faces = [(0, 0, h + 0.004)], []
    k = 5; seg = 4
    for p_ in range(k):
        a0 = 2 * math.pi * p_ / k
        ring = []
        for s_ in range(seg + 1):
            a = a0 + (s_ / seg - 0.5) * (2 * math.pi / k) * 0.95
            rr = rad * (0.75 + 0.25 * math.cos((s_ / seg - 0.5) * math.pi))
            verts.append((rr * math.cos(a), rr * math.sin(a), h + 0.012 * (rr / rad))); ring.append(len(verts) - 1)
        for s_ in range(seg): faces.append((0, ring[s_], ring[s_ + 1]))
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update(); me.materials.append(M['flower'])
    for poly in me.polygons: poly.use_smooth = True
    return bpy.data.objects.new(name, me)

CHIPS = library('chips', [lambda n, i=i: rock(n, random.Random(i).uniform(0.009, 0.019), M['chip'], 4) for i in range(8)])
CRUMBS = library('crumbs', [lambda n, i=i: rock(n, random.Random(50 + i).uniform(0.004, 0.009), M['crumb'], 2) for i in range(5)])
LEAVES = library('leaves', [leaf for _ in range(6)])
FLOWERS = library('flowers', [flower for _ in range(5)])

def sockets(coll, name):
    return [s for s in coll if s.name == name and getattr(s, 'enabled', True) and not getattr(s, 'is_unavailable', False)]

def scatter(surface, inst, density, seed, smin, smax, rot_max=(6.283, 6.283, 6.283), rot_min=(0, 0, 0)):
    ng = bpy.data.node_groups.new('scatter ' + surface.name, 'GeometryNodeTree')
    ng.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    ng.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    N, Lk = ng.nodes, ng.links
    gi, go = N.new('NodeGroupInput'), N.new('NodeGroupOutput')
    dist = N.new('GeometryNodeDistributePointsOnFaces'); dist.distribute_method = 'RANDOM'
    dist.inputs['Density'].default_value = density; dist.inputs['Seed'].default_value = seed
    ci = N.new('GeometryNodeCollectionInfo'); ci.inputs['Collection'].default_value = inst
    ci.inputs['Separate Children'].default_value = True; ci.inputs['Reset Children'].default_value = True
    iop = N.new('GeometryNodeInstanceOnPoints'); iop.inputs['Pick Instance'].default_value = True
    rv = N.new('FunctionNodeRandomValue'); rv.data_type = 'FLOAT_VECTOR'
    sockets(rv.inputs, 'Min')[0].default_value = rot_min; sockets(rv.inputs, 'Max')[0].default_value = rot_max
    sockets(rv.inputs, 'Seed')[0].default_value = seed + 1
    rs = N.new('FunctionNodeRandomValue'); rs.data_type = 'FLOAT'
    sockets(rs.inputs, 'Min')[0].default_value = smin; sockets(rs.inputs, 'Max')[0].default_value = smax
    sockets(rs.inputs, 'Seed')[0].default_value = seed + 2
    ri = N.new('FunctionNodeRandomValue'); ri.data_type = 'INT'
    sockets(ri.inputs, 'Min')[0].default_value = 0; sockets(ri.inputs, 'Max')[0].default_value = 99
    sockets(ri.inputs, 'Seed')[0].default_value = seed + 3
    Lk.new(gi.outputs[0], dist.inputs['Mesh']); Lk.new(dist.outputs['Points'], iop.inputs['Points'])
    Lk.new(ci.outputs[0], iop.inputs['Instance'])
    Lk.new(sockets(rv.outputs, 'Value')[0], iop.inputs['Rotation']); Lk.new(sockets(rs.outputs, 'Value')[0], iop.inputs['Scale'])
    Lk.new(sockets(ri.outputs, 'Value')[0], iop.inputs['Instance Index'])
    Lk.new(iop.outputs['Instances'], go.inputs[0])
    mod = surface.modifiers.new('scatter', 'NODES'); mod.node_group = ng
    return surface

def surf(name, verts):
    return obj_from(name, verts, [(0, 1, 2, 3)], M['gravel_body'])

e = 0.004
scatter(surf('chips_cut', [(X_GRAVEL - e, T + 0.01, 0.01), (X_GRAVEL - e, W, 0.01), (X_GRAVEL - e, W, GRAVEL_TOP), (X_GRAVEL - e, T + 0.01, GRAVEL_TOP)]), CHIPS, 5200, 1, 0.8, 1.2)
scatter(surf('chips_top', [(X_GRAVEL, T + 0.01, GRAVEL_TOP + e), (X_SOIL, T + 0.01, GRAVEL_TOP + e), (X_SOIL, W, GRAVEL_TOP + e), (X_GRAVEL, W, GRAVEL_TOP + e)]), CHIPS, 5600, 2, 0.8, 1.2)
scatter(surf('chips_side', [(X_GRAVEL, W + e, 0.01), (L, W + e, 0.01), (L, W + e, GRAVEL_TOP), (X_GRAVEL, W + e, GRAVEL_TOP)]), CHIPS, 5200, 3, 0.8, 1.2)
scatter(surf('crumbs_cut', [(X_SOIL - e, T + 0.01, GRAVEL_TOP), (X_SOIL - e, W, GRAVEL_TOP), (X_SOIL - e, W, SOIL_TOP), (X_SOIL - e, T + 0.01, SOIL_TOP)]), CRUMBS, 2600, 4, 0.7, 1.3)
scatter(surf('crumbs_side', [(X_SOIL, W + e, GRAVEL_TOP), (L, W + e, GRAVEL_TOP), (L, W + e, SOIL_TOP), (X_SOIL, W + e, SOIL_TOP)]), CRUMBS, 2600, 5, 0.7, 1.3)
top = [(X_SOIL + 0.04, T + 0.05, SOIL_TOP), (L, T + 0.05, SOIL_TOP), (L, W - 0.03, SOIL_TOP), (X_SOIL + 0.04, W - 0.03, SOIL_TOP)]
scatter(surf('leaves', top), LEAVES, 2400, 6, 0.8, 1.35, rot_max=(0.25, 0.25, 6.283), rot_min=(-0.25, -0.25, 0))
scatter(surf('flowers', top), FLOWERS, 240, 7, 0.9, 1.4, rot_max=(0.3, 0.3, 6.283), rot_min=(-0.3, -0.3, 0))

# ---------- shadow catcher, light, camera ----------
cat = box('catcher', -5, 7, -6, 7, -0.302, -0.3, M['catcher']); cat.is_shadow_catcher = True
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 4.2; sun.angle = math.radians(1.2)
sob = bpy.data.objects.new('sun', sun); sc.collection.objects.link(sob)
d = Vector((-0.62, 0.42, 0.66)).normalized()
sob.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
w = bpy.data.worlds.new('sky'); sc.world = w
try: w.use_nodes = True
except Exception: pass
bg = w.node_tree.nodes.get('Background'); bg.inputs[0].default_value = (0.55, 0.64, 0.8, 1); bg.inputs[1].default_value = 0.85

cam = bpy.data.cameras.new('cam'); cam.lens = 36; cam.sensor_width = 36
cob = bpy.data.objects.new('cam', cam); sc.collection.objects.link(cob); sc.camera = cob
look = Vector((1.15, 0.62, 0.33)); eye = look + Vector((-2.57, 2.93, 2.07)).normalized() * 5.15
cob.location = eye; cob.rotation_euler = (look - eye).to_track_quat('-Z', 'Y').to_euler()
cam.shift_x = 0.0; cam.shift_y = -0.035

# ---------- render ----------
sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = RW, RH, 100
sc.render.film_transparent = True
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '8'
if ID_PASS:
    for ob in sc.objects:
        if ob.type == 'MESH' and ob.name != 'catcher':
            pass
    for key, m in M.items():
        if key == 'catcher': continue
        nt = m.node_tree; nt.nodes.clear(); o = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission')
        em.inputs['Color'].default_value = (*ID_COLOR[LAYER_OF[key]], 1); em.inputs['Strength'].default_value = 1.0
        nt.links.new(em.outputs[0], o.inputs['Surface'])
    cat.hide_render = True; sob.hide_render = True; bg.inputs[1].default_value = 0.0
    cy.samples = 1; cy.use_denoising = False; cy.use_adaptive_sampling = False
    cy.pixel_filter_type = 'BOX'; cy.filter_width = 0.01; cy.max_bounces = 0
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; sc.view_settings.exposure = 0
    sc.render.filepath = out + '/layers_id.png'
else:
    cy.samples = SAMPLES; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.015
    cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'
    cy.max_bounces = 6; cy.diffuse_bounces = 3; cy.glossy_bounces = 2; cy.transmission_bounces = 2; cy.caustics_reflective = False; cy.caustics_refractive = False
    cy.sample_clamp_indirect = 4
    sc.view_settings.view_transform = 'AgX'
    for look in ('AgX - Medium High Contrast', 'Medium High Contrast'):
        try: sc.view_settings.look = look; break
        except Exception: pass
    sc.view_settings.exposure = 0.0
    sc.render.filepath = out + f'/layers_{RW}.png'
print('setup', round(time.time() - t0, 1), 's; look', sc.view_settings.look, '; rendering', RW, 'x', RH, flush=True)
bpy.ops.render.render(write_still=True)
print('done in', round(time.time() - t0, 1), 's ->', sc.render.filepath, flush=True)
