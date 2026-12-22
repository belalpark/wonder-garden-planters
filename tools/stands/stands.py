"""Basket stands of the as-built drawing: blocks Steel01 to Steel8 under STEEL COLUMNS, 324 stands in all.

Where each shape comes from:
- Plan (which way the arms point, how far they reach): the stand blocks of WG-ASBUILT-00.dwg.
- Side view: the site photos of 20 Dec 2026. The curved post (Steel01, kind arch1, 72 stands) is seen whole in
  one photo (07:53, a worker beside it); its centre line below was traced from that photo and scaled so that the
  post stands 2.7 m above the soil, the scale taken from the worker. Its two bowls (grey above, terracotta below)
  are threaded on one hanging rod. The straight posts with shepherd hooks (Steel02 and the others) are seen in
  two photos, never whole and never square on, so their heights are estimates.
- Every size here is an ESTIMATE (about +-20 %) until a stand is measured on site.

Local frame of a stand: x, y as in the drawing's block before the stand's own rotation, z up from the soil top,
metres. The block's insertion point is the origin.

usage: python -I stands.py --web OUT.js                       data for the page (site/data/stands.js)
       python -I stands.py --blend OUT.blend --renders DIR    the stands in Blender, with comparison renders
"""
import argparse, json, math

# ---------------------------------------------------------------- the curved post (Steel01, arch1) ----
# Centre line traced from the photo, in photo pixels (x right, y down). The post's foot is at (940, 1270);
# the end that carries the baskets is at (727, 222). K pixels per metre puts the top 2.7 m above the soil.
# Refined against the photo's dark pixels (tools/stands/refine.py: mean change 8 px, about 2 cm).
TRACE = [(940.0, 1270.0), (940.8, 1258.3), (944.1, 1219.3), (987.6, 1096.8), (1012.0, 1043.1), (1030.6, 1009.6),
         (1054.9, 979.5), (1078.1, 949.6), (1098.3, 917.3), (1116.3, 883.5), (1134.6, 849.6), (1146.3, 812.7),
         (1155.2, 775.8), (1160.0, 738.8), (1161.1, 702.5), (1161.3, 667.5), (1158.5, 631.3), (1148.2, 594.2),
         (1139.5, 556.0), (1128.0, 520.2), (1113.7, 486.3), (1096.0, 452.9), (1077.2, 419.6), (1051.0, 386.0),
         (1024.4, 357.4), (996.3, 330.6), (964.6, 305.3), (930.5, 283.2), (895.2, 264.2), (855.7, 247.2),
         (817.3, 234.6), (779.7, 226.8), (742.5, 222.2), (727.0, 222.0)]
LEG = [(1013, 1072), (1016, 1140), (1024, 1200), (1040, 1262)]   # the second, thinner foot (dark runs row by row)
FOOT_PX = 940.0                              # photo x of the post's foot
RING_X = 745                                 # the hanging rod (photo x)
K = (1270 - 220) / 2.70                      # 388.9 px per metre
FOOT = 0.2                                   # the post's foot in the block: 0.2 m along +x from the insertion point
TUBE_R, LEG_R, ROD_R = 0.032, 0.018, 0.009   # 64 mm tube, 36 mm leg, 18 mm rod (photo widths / K, less blur)


def _uz(px, py):
    """Photo pixel to (u, z): u = metres from the foot toward the end that carries the baskets."""
    return (FOOT_PX - px) / K, (1270 - py) / K


def _x_of_u(u):
    # In the drawing the carrying end points along -x from the foot (the block's end cap is at x = -0.335), and on
    # all 72 stands that end then lies about 0.45 m inside the planter's wall: the bowls hang over the soil.
    return FOOT - u


def catmull(pts, step):
    """Uniform Catmull-Rom through pts (tuples), resampled about every `step` metres."""
    P = [pts[0]] + list(pts) + [pts[-1]]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        n = max(1, int(math.ceil(math.dist(p1, p2) / step)))
        for k in range(n):
            t = k / n
            t2, t3 = t * t, t * t * t
            out.append(tuple(0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2
                                    + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3) for j in range(len(p1))))
    out.append(tuple(pts[-1]))
    return out


def crook():
    line = [(_x_of_u(u), 0.0, z) for u, z in (_uz(*p) for p in TRACE)]
    line = [(line[0][0], 0.0, -0.08)] + line                        # into the soil
    main = catmull(line, 0.05)
    end_u, end_z = _uz(*TRACE[-1])
    main.append((_x_of_u(end_u + 0.02), 0.0, end_z - 0.012))       # the end turns down a little
    leg = [(_x_of_u(u), 0.0, z) for u, z in (_uz(*p) for p in LEG)]
    leg.append((leg[-1][0], 0.0, -0.08))
    rx = _x_of_u((FOOT_PX - RING_X) / K)
    top_rim, top_h = (1270 - 465) / K, 0.25                          # grey bowl: rim 2.07 m, 0.25 m deep + tray
    low_rim, low_h = (1270 - 808) / K, 0.25                          # terracotta bowl: rim 1.19 m
    ring_z = end_z - TUBE_R - 0.035
    under_top = top_rim - top_h - 0.05
    return {
        'tubes': [{'r': TUBE_R, 'pts': main, 'cap': 'end'}, {'r': LEG_R, 'pts': leg}],
        'rods': [{'r': ROD_R * 1.2, 'pts': [(rx, 0.0, ring_z - 0.03), (rx, 0.0, under_top)]},
                 {'r': ROD_R, 'pts': [(rx, 0.0, under_top - 0.04), (rx, 0.0, low_rim - 0.04)]}],
        'rings': [{'c': (rx, 0.0, ring_z), 'r': 0.02, 'w': 0.005}, {'c': (rx, 0.0, under_top - 0.02), 'r': 0.02, 'w': 0.005}],
        'bowls': [
            {'c': (rx, 0.0, top_rim), 'd': 0.61, 'h': top_h, 'col': 'grey', 'plant': 'magenta', 'tray': True, 'hang': None},
            {'c': (rx, 0.0, low_rim), 'd': 0.62, 'h': low_h, 'col': 'terra', 'plant': 'purple', 'tray': False, 'hang': None},
        ],
        'collars': [],
        'caps': [],
    }


# ------------------------------------------------- straight posts with hooks (Steel02, 03, 004, 04, 05, 8) ----
# Arm directions and reach (post centre to the basket's centre) from the blocks, degrees from the block's +x.
ARMS = {
    'straight2': dict(block='Steel02', angles=[90, 270], reach=0.56),
    'three': dict(block='Steel03', angles=[90, 180, 270], reach=0.56),
    'four': dict(block='Steel04', angles=[0, 90, 180, 270], reach=0.56),
    'small4': dict(block='Steel004', angles=[52, 142, 232, 322], reach=0.43),
    'five': dict(block='Steel05', angles=[90, 162, 234, 306, 18], reach=0.56),   # nested block not read: five assumed
    'arch8': dict(block='Steel8', angles=[0, 45, 90, 135, 180, 225, 270, 315], reach=0.56),
}
POST_R, POST_TOP = 0.05, 2.30       # a 100 mm post; its top just under where the hooks bend (photos)
HOOK_R = 0.014                       # hooks of 28 mm bar
ARC_TOP = 2.60                       # top of a hook's bend above the soil
STEM_LEN = 0.55                      # the straight stem clamped along the post below the bend
DROP = 0.10                          # the hook's end comes down this far after the bend (photo of 08:20)
S_HOOK = 0.14                        # S-hook and chain from the hook's end to where the three wires meet
WIRES = 0.24                         # the three wires down to the rim


def hook(angle_deg, reach, dz=0.0, k=1.0):
    a = math.radians(angle_deg)
    ca, sa = math.cos(a), math.sin(a)
    s0 = POST_R * k + HOOK_R + 0.004
    D = reach - s0                                   # diameter of the bend: the end lands over the basket's centre
    R = D / 2
    z_arc = (ARC_TOP + dz) * k - R
    pts = [(s0, z_arc - STEM_LEN * k), (s0, z_arc - 0.02)]
    for i in range(1, 17):
        t = math.pi * (1 - i / 16)
        pts.append((s0 + R + R * math.cos(t), z_arc + R * math.sin(t)))
    pts.append((reach, z_arc - DROP * k))
    P = [(s * ca, s * sa, z) for s, z in pts]
    end = (reach * ca, reach * sa, z_arc - DROP * k)
    hang = (end[0], end[1], end[2] - S_HOOK * k)
    rim = (end[0], end[1], hang[2] - WIRES * k)
    collars = [z_arc - STEM_LEN * k + 0.06, z_arc - 0.10]
    return P, end, hang, rim, collars


def hook_stand(kind):
    spec = ARMS[kind]
    k = 0.85 if kind == 'small4' else 1.0
    tubes = [{'r': POST_R * k, 'pts': [(0.0, 0.0, -0.08), (0.0, 0.0, POST_TOP * k)]}]
    bowls, rods, rings, collars = [], [], [], set()
    n = len(spec['angles'])
    for i, ang in enumerate(spec['angles']):
        dz = -0.40 if (n > 5 and i % 2) else 0.0          # eight arms: every other one lower, or the baskets touch
        P, end, hang, rim, cz = hook(ang, spec['reach'], dz, k)
        tubes.append({'r': HOOK_R, 'pts': P})
        rods.append({'r': 0.004, 'pts': [end, hang], 'chain': True})
        rings.append({'c': (end[0], end[1], end[2] - 0.015), 'r': 0.016, 'w': 0.004})
        d = 0.46 if kind == 'small4' else 0.55
        bowls.append({'c': rim, 'd': d, 'h': 0.22 * (d / 0.55), 'col': 'mix', 'plant': 'mix', 'tray': False, 'hang': hang})
        collars.update(round(z, 3) for z in cz)
    caps = [{'c': (0.0, 0.0, POST_TOP * k), 'r': POST_R * k + 0.006, 'h': 0.035}]
    return {'tubes': tubes, 'rods': rods, 'rings': rings, 'bowls': bowls, 'caps': caps,
            'collars': [{'z': z, 'r': POST_R * k + 0.012, 'h': 0.05} for z in sorted(collars)]}


KINDS = ['arch1', 'straight2', 'three', 'four', 'small4', 'five', 'arch8']
COUNTS = {'arch1': 72, 'straight2': 146, 'three': 25, 'four': 67, 'small4': 5, 'five': 2, 'arch8': 7}


def build(kind):
    return crook() if kind == 'arch1' else hook_stand(kind)


def rounded(o):
    if isinstance(o, float):
        return round(o, 4)
    if isinstance(o, (list, tuple)):
        return [rounded(v) for v in o]
    if isinstance(o, dict):
        return {k: rounded(v) for k, v in o.items()}
    return o


def write_web(path):
    data = {k: rounded(build(k)) for k in KINDS}
    lines = [
        '// Basket stands of the as-built drawing (blocks Steel01-Steel8), written by tools/stands/stands.py --web.',
        '// Plan from the drawing\'s blocks; side views from the site photos (the curved post traced from a photo);',
        '// sizes are estimates until measured. Local frame: x, y as in the block, z up from the soil top, metres.',
        '// tubes: bent bars (r, centre line); rods: straight rods and chains; rings: S-hooks and eyes (centre c,',
        '// radius r, bar w); bowls: rim centre c, diameter d, depth h, colour (grey, terra or mix), planting,',
        '// hang = where the three wires meet (null: threaded on the rod); collars: clamps on the post; caps: post tops.',
        'export default {',
    ]
    for i, k in enumerate(KINDS):
        lines.append(json.dumps(k) + ': ' + json.dumps(data[k], separators=(',', ':')) + (',' if i < len(KINDS) - 1 else ''))
    lines += ['};', '']
    open(path, 'w').write('\n'.join(lines))
    print('wrote', path, sum(len(l) + 1 for l in lines), 'bytes')


# ------------------------------------------------------------------------------------------- Blender ----
def build_blend(out_blend, renders, samples, only):
    import bpy  # must come before bmesh / mathutils
    import bmesh
    from mathutils import Vector, Matrix
    import random, os

    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.03
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 6
    sc.cycles.diffuse_bounces = 3
    sc.cycles.glossy_bounces = 2
    sc.cycles.transmission_bounces = 2
    sc.cycles.sample_clamp_indirect = 4
    sc.cycles.caustics_reflective = sc.cycles.caustics_refractive = False
    sc.view_settings.view_transform = 'Standard'      # keeps saturated petals saturated, as a phone photo does
    sc.view_settings.exposure = -1.6        # the phones exposed for the white walls: bowls about 2 stops darker than in full light

    def lin(h):
        h = h.lstrip('#')
        c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        return [((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c] + [1.0]

    def mat(name, col, rough=0.5, spec=0.5, trans=0.0):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = lin(col)
        b.inputs['Roughness'].default_value = rough
        if 'Specular IOR Level' in b.inputs:
            b.inputs['Specular IOR Level'].default_value = spec
        if trans and 'Subsurface Weight' in b.inputs:       # thin leaves and petals: a little light through
            b.inputs['Subsurface Weight'].default_value = trans
            b.inputs['Subsurface Radius'].default_value = (0.02, 0.02, 0.01)
        return m

    PAL = {
        'steel': ('#1c1a18', 0.55, 0.35), 'grey': ('#62666a', 0.5, 0.45), 'terra': ('#9a4a30', 0.62, 0.4),
        'white': ('#dddcd6', 0.45, 0.45), 'soil': ('#2b1f18', 0.95, 0.2), 'leaf': ('#3f6f2c', 0.55, 0.4),
        'lime': ('#9fb83a', 0.5, 0.35), 'lime2': ('#7f9a2e', 0.5, 0.35), 'plum': ('#3b2440', 0.5, 0.4), 'plum2': ('#2c1a31', 0.5, 0.4),
        'magenta': ('#c0157a', 0.6, 0.35), 'magenta2': ('#d42c8c', 0.6, 0.35), 'magentaT': ('#5e0937', 0.7, 0.3),
        'purple': ('#55238f', 0.6, 0.35), 'purple2': ('#6a33a8', 0.6, 0.35), 'purpleT': ('#240b40', 0.7, 0.3),
        'pink': ('#e06aa4', 0.6, 0.35), 'pink2': ('#eb88b9', 0.6, 0.35), 'pinkT': ('#9b2f63', 0.7, 0.3),
        'whitef': ('#efede6', 0.6, 0.35), 'whitef2': ('#f6f4ee', 0.6, 0.35), 'whitefT': ('#cfc66a', 0.7, 0.3),
        'stem': ('#4a5a2a', 0.6, 0.3),
    }
    MAT_ORDER = list(PAL)
    MI = {n: i for i, n in enumerate(MAT_ORDER)}
    THIN = ('leaf', 'lime', 'lime2', 'plum', 'plum2')
    M = {n: mat(n, c, r, s, trans=(0.1 if n in THIN else 0.0))
         for n, (c, r, s) in PAL.items()}
    for n, c in (('ground', '#8d8a83'), ('grass', '#4f7f33'), ('block', '#b3a88f'), ('cap', '#d8d0bd'), ('asphalt', '#2f3134'), ('person', '#8f9aa6')):
        M[n] = mat(n, c, 0.9, 0.3)

    def link(obj):
        sc.collection.objects.link(obj)
        return obj

    def mesh_obj(name, bm, material_names, smooth=True):
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        for n in material_names:
            me.materials.append(M[n])
        for p in me.polygons:
            p.use_smooth = smooth
        return link(bpy.data.objects.new(name, me))

    def tube(bm, pts, r, sides=12, mi=0, caps=True):
        """A round bar along pts (Vectors or tuples), with parallel-transport frames."""
        pts = [Vector(p) for p in pts]
        if len(pts) < 2:
            return
        rings = []
        n_prev = (pts[1] - pts[0]).normalized().orthogonal().normalized()
        for i, p in enumerate(pts):
            if i == 0:
                t = (pts[1] - pts[0]).normalized()
            elif i == len(pts) - 1:
                t = (pts[-1] - pts[-2]).normalized()
            else:
                t = ((pts[i + 1] - pts[i]).normalized() + (pts[i] - pts[i - 1]).normalized()).normalized()
            n = n_prev - t * n_prev.dot(t)
            n = n.normalized() if n.length > 1e-6 else t.orthogonal().normalized()
            b = t.cross(n)
            rings.append([bm.verts.new(p + (n * math.cos(2 * math.pi * k / sides) + b * math.sin(2 * math.pi * k / sides)) * r)
                          for k in range(sides)])
            n_prev = n
        for a, b2 in zip(rings, rings[1:]):
            for k in range(sides):
                bm.faces.new((a[k], a[(k + 1) % sides], b2[(k + 1) % sides], b2[k])).material_index = mi
        if caps:
            bm.faces.new(list(reversed(rings[0]))).material_index = mi
            bm.faces.new(rings[-1]).material_index = mi

    def lathe(bm, prof, c, segs=48, mi=0):
        """Profile [(radius, dz)] turned about the vertical through c."""
        rings = []
        for r, dz in prof:
            if r < 1e-4:
                rings.append([bm.verts.new((c[0], c[1], c[2] + dz))])
            else:
                rings.append([bm.verts.new((c[0] + r * math.cos(2 * math.pi * k / segs), c[1] + r * math.sin(2 * math.pi * k / segs), c[2] + dz))
                              for k in range(segs)])
        for a, b2 in zip(rings, rings[1:]):
            if len(a) == 1 or len(b2) == 1:
                apex, ring, flip = (a[0], b2, False) if len(a) == 1 else (b2[0], a, True)
                for k in range(segs):
                    tri = (apex, ring[k], ring[(k + 1) % segs])
                    bm.faces.new(tri if not flip else tuple(reversed(tri))).material_index = mi
                continue
            for k in range(segs):
                bm.faces.new((a[k], a[(k + 1) % segs], b2[(k + 1) % segs], b2[k])).material_index = mi

    def bowl_profile(d, h):
        """A hanging basin as in the photos: rolled rim, a gently rounded side tapering to a ringed base."""
        R = d / 2
        return [(0.0, -h + 0.02), (R * 0.60, -h + 0.02), (R * 0.64, -h), (R * 0.72, -h + 0.006), (R * 0.79, -h * 0.80),
                (R * 0.86, -h * 0.55), (R * 0.92, -h * 0.30), (R * 0.965, -h * 0.10), (R * 0.985, -0.03), (R * 1.03, -0.026),
                (R * 1.04, -0.008), (R * 1.02, 0.004), (R * 0.985, 0.004), (R * 0.965, -0.012), (R * 0.95, -0.035)]

    def petunia(bm, p, nrm, size, mi_petal, mi_throat, rng, sides=15):
        n = Vector(nrm).normalized()
        u = n.orthogonal().normalized()
        v = n.cross(u)
        rot = rng.random() * 6.283
        P = Vector(p)

        def ring(rad, depth, ruffle=0.0, lobe=False):
            out = []
            for k in range(sides):
                a = rot + 2 * math.pi * k / sides
                f = (0.80 + 0.20 * math.cos(5 * (a - rot))) if lobe else 1.0
                dz = depth + ruffle * math.sin(10 * a + rot)
                out.append(bm.verts.new(P + (u * math.cos(a) + v * math.sin(a)) * rad * f + n * dz))
            return out
        c0 = bm.verts.new(P - n * size * 0.30)
        r1 = ring(size * 0.07, -size * 0.24)
        r2 = ring(size * 0.20, -size * 0.10)
        r3 = ring(size * 0.36, -size * 0.025, lobe=True)
        r4 = ring(size * 0.50, size * 0.01, ruffle=size * 0.025, lobe=True)
        for k in range(sides):
            k2 = (k + 1) % sides
            bm.faces.new((c0, r1[k], r1[k2])).material_index = mi_throat
            bm.faces.new((r1[k], r2[k], r2[k2], r1[k2])).material_index = mi_throat
            bm.faces.new((r2[k], r3[k], r3[k2], r2[k2])).material_index = mi_petal
            bm.faces.new((r3[k], r4[k], r4[k2], r3[k2])).material_index = mi_petal

    def leaf(bm, base, direction, nrm_hint, L, W, mi, heart=False, curl=0.18, fold=0.22):
        """A leaf blade along `direction`, folded along its midrib and curled down toward the tip."""
        d = Vector(direction).normalized()
        side = d.cross(Vector(nrm_hint))
        if side.length < 1e-6:
            side = d.orthogonal()
        side = side.normalized()
        up = side.cross(d).normalized()
        if up.dot(Vector(nrm_hint)) < 0:
            up = -up
        B = Vector(base)
        ts = [0.0, 0.12, 0.35, 0.6, 0.82, 1.0]
        mids, lefts, rights = [], [], []
        for t in ts:
            w = (0.62 * math.sin(math.pi * min(1.0, t * 1.1 + 0.18)) if heart else math.sin(math.pi * t ** 0.85)) * W / 2
            if t == 1.0:
                w = 0.0
            m = B + d * L * t - up * curl * L * t * t
            mids.append(bm.verts.new(m))
            lefts.append(bm.verts.new(m + side * w + up * fold * w))
            rights.append(bm.verts.new(m - side * w + up * fold * w))
        for i in range(len(ts) - 1):
            bm.faces.new((mids[i], mids[i + 1], lefts[i + 1], lefts[i])).material_index = mi
            bm.faces.new((mids[i], rights[i], rights[i + 1], mids[i + 1])).material_index = mi

    FLOWER = {'magenta': ('magenta', 'magenta2', 'magentaT'), 'purple': ('purple', 'purple2', 'purpleT'),
              'pink': ('pink', 'pink2', 'pinkT'), 'white': ('whitef', 'whitef2', 'whitefT')}

    def planting(bm, c, d, plant, rng):
        R = d / 2 * 0.95
        C = Vector(c)
        up = Vector((0, 0, 1))
        if plant in ('lime', 'plum'):
            m1, m2 = (MI['lime'], MI['lime2']) if plant == 'lime' else (MI['plum'], MI['plum2'])
            # sweet potato vine: a loose mound of large leaves, and strands hanging well below the bowl
            for i in range(40):
                a, r = rng.random() * 6.283, R * math.sqrt(rng.random())
                out = Vector((math.cos(a), math.sin(a), 0.0))
                p = C + out * r + up * (0.01 + 0.2 * (1 - (r / R) ** 2) + rng.random() * 0.06)
                dirv = (out * (0.35 + 0.65 * r / R) + up * (1.0 - 0.6 * r / R)).normalized()
                leaf(bm, p, dirv, up, 0.14 + rng.random() * 0.05, 0.14 + rng.random() * 0.04, m1 if rng.random() < 0.6 else m2, heart=True, curl=0.22)
            for s in range(5 + int(rng.random() * 3)):
                a = rng.random() * 6.283
                out = Vector((math.cos(a), math.sin(a), 0.0))
                side = out.cross(up)
                L = 0.30 + rng.random() * 0.55
                q = C + out * R * 0.9 + up * 0.04
                pts = [q.copy()]
                z = 0.0
                sway = rng.uniform(-0.4, 0.4)
                while z < L:
                    z += 0.05
                    q = q + out * 0.05 * max(0.0, 0.8 - z * 2.5) + side * sway * 0.01 - up * 0.05 * min(1.0, 0.35 + z * 3)
                    pts.append(q.copy())
                tube(bm, pts, 0.0025, 4, MI['stem'], caps=False)
                for j, pp in enumerate(pts[2::3]):
                    sgn = 1 if j % 2 else -1
                    dirv = (out * 0.8 + side * 0.5 * sgn + up * 0.15).normalized()
                    leaf(bm, pp, dirv, out, 0.11 + rng.random() * 0.04, 0.11 + rng.random() * 0.035, m1 if rng.random() < 0.6 else m2, heart=True, curl=0.3)
        else:
            mp, mp2, mt = (MI[x] for x in FLOWER[plant])
            # petunias: leaves under a dense dome of flowers, a few spilling over the rim
            for i in range(70):
                a, r = rng.random() * 6.283, R * math.sqrt(rng.random())
                out = Vector((math.cos(a), math.sin(a), 0.0))
                p = C + out * r + up * (0.02 + 0.10 * (1 - (r / R) ** 2))
                leaf(bm, p, (out + up * 0.35).normalized(), up, 0.06 + rng.random() * 0.02, 0.035, MI['leaf'], curl=0.1)
            ph1, ph2 = rng.random() * 6.283, rng.random() * 6.283
            for i in range(150):
                a = rng.random() * 6.283
                rr = math.sqrt(rng.random()) * 1.12
                out = Vector((math.cos(a), math.sin(a), 0.0))
                lump = 0.035 * math.sin(3 * a + ph1) + 0.02 * math.sin(5 * a + ph2)      # an uneven mound, as in the photos
                hgt = 0.04 + 0.12 * (1 - min(1.0, rr) ** 2) + lump * min(1.0, 1.2 - rr * 0.5) + rng.uniform(-0.025, 0.03)
                if rr > 1.0:
                    hgt = rng.uniform(-0.05, 0.02)                                      # spilling over the rim
                p = C + out * rr * R + up * hgt
                nrm = (out * min(1.1, rr) * 0.9 + up * (1.0 if rr <= 1.0 else 0.5)).normalized()
                petunia(bm, p, nrm, 0.07 + rng.random() * 0.022, mp if rng.random() < 0.55 else mp2, mt, rng)

    def stand_object(kind, at, rot_deg, seed, plants=None):
        g = build(kind)
        bm = bmesh.new()
        T = Matrix.Translation(Vector(at)) @ Matrix.Rotation(math.radians(rot_deg), 4, 'Z')
        tr = lambda p: (T @ Vector(p)).to_tuple()
        for t in g['tubes']:
            pts = [tr(p) for p in t['pts']]
            tube(bm, pts, t['r'], 20 if t['r'] > 0.02 else 12, MI['steel'])
            if t.get('cap') == 'end':
                e = Vector(pts[-1])
                res = bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=8, radius=t['r'] * 1.02)
                for v in res['verts']:
                    v.co += e
                for f in {f for v in res['verts'] for f in v.link_faces}:
                    f.material_index = MI['steel']
        for t in g['rods']:
            pts = [Vector(tr(p)) for p in t['pts']]
            if t.get('chain'):                                   # links of a short chain
                a, b = pts
                L = (b - a).length
                n = max(2, int(L / 0.022))
                dvec = (b - a).normalized()
                ax = dvec.orthogonal().normalized()
                for j in range(n):
                    cc = a + dvec * (L * (j + 0.5) / n)
                    rr = L / n * 0.62
                    ax2 = ax if j % 2 == 0 else dvec.cross(ax)
                    loop = [cc + dvec * rr * math.cos(2 * math.pi * q / 10) + ax2 * rr * 0.55 * math.sin(2 * math.pi * q / 10) for q in range(11)]
                    tube(bm, loop, 0.0028, 5, MI['steel'], caps=False)
            else:
                tube(bm, pts, t['r'], 10, MI['steel'])
        for c in g['caps']:
            lathe(bm, [(0.0, 0.0), (c['r'], 0.0), (c['r'], c['h'] * 0.7), (c['r'] * 0.75, c['h']), (0.0, c['h'] * 1.12)], tr(c['c']), 24, MI['steel'])
        for c in g['collars']:
            lathe(bm, [(c['r'] * 0.9, -c['h'] / 2), (c['r'], -c['h'] / 2 + 0.004), (c['r'], c['h'] / 2 - 0.004), (c['r'] * 0.9, c['h'] / 2)], tr((0, 0, c['z'])), 24, MI['steel'])
        for rg in g['rings']:
            cc = Vector(tr(rg['c']))
            ax = (T.to_3x3() @ Vector((1, 0, 0))).normalized()
            pts = [cc + (ax * math.cos(2 * math.pi * q / 18) + Vector((0, 0, 1)) * math.sin(2 * math.pi * q / 18)) * rg['r'] for q in range(19)]
            tube(bm, pts, rg['w'], 6, MI['steel'], caps=False)
        lr = random.Random(seed)
        for bi, b in enumerate(g['bowls']):
            c = tr(b['c'])
            col = b['col'] if b['col'] != 'mix' else lr.choice(['grey', 'grey', 'grey', 'grey', 'terra', 'terra', 'white'])
            plant = b['plant']
            if plants:
                col, plant = plants[bi % len(plants)]
            elif plant == 'mix':
                plant = lr.choice(['lime', 'lime', 'lime', 'lime', 'plum', 'magenta', 'purple', 'pink', 'white'])
            lathe(bm, bowl_profile(b['d'], b['h']), c, 48, MI[col])
            lathe(bm, [(0.0, -0.035), (b['d'] / 2 * 0.95, -0.035)], c, 48, MI['soil'])
            if b.get('tray'):
                h = b['h']
                lathe(bm, [(0.0, -h - 0.03), (b['d'] * 0.36, -h - 0.03), (b['d'] * 0.375, -h - 0.012), (b['d'] * 0.37, -h + 0.004), (b['d'] * 0.30, -h + 0.004)], c, 48, MI[col])
            if b.get('hang'):
                hang = Vector(tr(b['hang']))
                for q in range(3):
                    a = 2 * math.pi * q / 3 + 0.3
                    rimp = Vector(c) + Vector((math.cos(a), math.sin(a), 0.0)) * b['d'] / 2 * 0.99
                    tube(bm, [rimp.to_tuple(), hang.to_tuple()], 0.0022, 5, MI['steel'])
            planting(bm, c, b['d'], plant, lr)
        return mesh_obj(kind, bm, MAT_ORDER)

    def box(name, x0, x1, y0, y1, z0, z1, m):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        for v in bm.verts:
            v.co = Vector(((x0 + x1) / 2 + v.co.x * (x1 - x0), (y0 + y1) / 2 + v.co.y * (y1 - y0), (z0 + z1) / 2 + v.co.z * (z1 - z0)))
        return mesh_obj(name, bm, [m], smooth=False)

    # sky and sun: a clear morning, as in the photos (taken at 07:53 to 08:20)
    world = bpy.data.worlds.new('sky')
    sc.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes['Background']
    sky = nt.nodes.new('ShaderNodeTexSky')
    try:
        sky.sky_type = 'NISHITA'
        sky.sun_disc = False
    except Exception:
        pass
    sky.sun_elevation = math.radians(24)
    sky.sun_rotation = math.radians(200)
    nt.links.new(sky.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 0.2
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy = 2.6
    sun.angle = math.radians(1.0)
    sun.color = (1.0, 0.9, 0.8)
    so = link(bpy.data.objects.new('sun', sun))

    def aim_sun(az_deg, el_deg):
        so.rotation_euler = (math.radians(90 - el_deg), 0, math.radians(az_deg + 90))

    def camera(name, loc, look, lens, w, h, shift=(0.0, 0.0), rot=None):
        cd = bpy.data.cameras.new(name)
        cd.lens = lens
        cd.sensor_fit = 'AUTO'
        cd.shift_x, cd.shift_y = shift
        cd.clip_start = 0.05
        co = link(bpy.data.objects.new(name, cd))
        co.location = loc
        if rot is not None:
            co.rotation_euler = rot
        else:
            co.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        return co, (w, h)

    def render(co, wh, path, transparent):
        sc.camera = co
        sc.render.resolution_x, sc.render.resolution_y = wh
        sc.render.resolution_percentage = 100
        sc.render.film_transparent = transparent
        sc.render.image_settings.file_format = 'PNG'
        sc.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        print('RENDER', path, flush=True)

    if renders:
        os.makedirs(renders, exist_ok=True)
    if only in ('all', 'photo'):
        # The curved post on its own over a shadow catcher, seen by a camera set like the phone's: level (the
        # lamp pole behind is upright in the photo), 1155 px focal length, 2.97 m away so that 1 m = 388.9 px.
        st = stand_object('arch1', (0.0, 0.0, 0.0), 0.0, 1)
        gnd = box('shadow catcher', -6, 6, -6, 6, -0.02, 0.0, 'ground')
        gnd.is_shadow_catcher = True
        aim_sun(150, 30)
        lens = 1155 / 1600 * 36
        xc = _x_of_u((FOOT_PX - 600) / K)                  # the image's centre column
        zc = (1270 - 800) / K                          # and its centre row, on the post's plane
        co, wh = camera('crook_photo', (xc, -1155 / K, zc), None, lens, 1200, 1600, rot=(math.radians(90), 0, 0))
        if renders:
            render(co, wh, os.path.join(renders, 'crook_photo.png'), True)
            co2, wh2 = camera('crook_q34', (2.4, -2.6, 1.5), (-0.1, 0.0, 1.35), 35, 1200, 1500)
            render(co2, wh2, os.path.join(renders, 'crook_q34.png'), True)
        if out_blend and only == 'photo':
            pass
        else:
            for o in (st, gnd):
                bpy.data.objects.remove(o, do_unlink=True)
    if only in ('all', 'hook'):
        # One post with two hooks, seen from low down as in the photo of 20 Dec 08:20 (looking up past a basket)
        st = stand_object('straight2', (0.0, 0.0, 0.0), 0.0, 3, plants=[('grey', 'lime'), ('grey', 'lime')])
        gnd = box('shadow catcher', -6, 6, -6, 6, -0.02, 0.0, 'ground')
        gnd.is_shadow_catcher = True
        aim_sun(210, 28)
        co, wh = camera('hook_low', (-1.25, -1.55, 1.05), (0.0, 0.0, 2.05), 22, 1200, 1200)
        if renders:
            render(co, wh, os.path.join(renders, 'hook_low.png'), True)
        for o in (st, gnd):
            bpy.data.objects.remove(o, do_unlink=True)
    if only in ('all', 'lineup'):
        # All seven kinds in a row in one planter: soil level with the cap of a 1.1 m wall, a 1.75 m figure on the path
        WALL = 1.1
        box('path', -150, 150, -150, 150, -WALL - 0.2, -WALL, 'asphalt')
        box('soil', -10.5, 10.5, -0.6, 4.0, -WALL, -0.012, 'grass')
        box('wall', -10.5, 10.5, -1.0, -0.62, -WALL, -0.06, 'block')
        box('cap', -10.6, 10.6, -1.02, -0.58, -0.06, 0.0, 'cap')
        PL = {'straight2': [('grey', 'lime'), ('terra', 'magenta')], 'three': [('grey', 'lime'), ('white', 'lime'), ('terra', 'purple')],
              'four': [('grey', 'lime'), ('terra', 'lime'), ('white', 'pink'), ('grey', 'plum')],
              'small4': [('grey', 'magenta'), ('terra', 'lime'), ('grey', 'lime'), ('white', 'purple')],
              'five': [('grey', 'lime'), ('terra', 'magenta'), ('grey', 'lime'), ('white', 'lime'), ('grey', 'purple')],
              'arch8': [('grey', 'lime'), ('terra', 'lime'), ('grey', 'magenta'), ('white', 'lime'), ('grey', 'lime'), ('terra', 'purple'), ('grey', 'lime'), ('white', 'pink')]}
        xs = [-6.4, -3.8, -1.3, 1.2, 3.6, 6.0, 8.7]
        for i, k in enumerate(KINDS):
            stand_object(k, (xs[i], 1.3, 0.0), 0.0, 10 + i, plants=PL.get(k))
        bm = bmesh.new()
        lathe(bm, [(0.0, 0.0), (0.13, 0.0), (0.15, 0.85), (0.2, 1.35), (0.19, 1.45), (0.07, 1.5), (0.1, 1.58), (0.1, 1.68), (0.06, 1.75), (0.0, 1.75)], (-7.9, -1.7, -WALL), 24, 0)
        mesh_obj('person 1.75 m', bm, ['person'])
        aim_sun(205, 32)
        cams = {'lineup_front': camera('lineup_front', (0.0, -12.0, 1.7), (0.0, 1.3, 0.9), 22, 2400, 1200),
                'lineup_q34': camera('lineup_q34', (7.8, -7.6, 2.9), (-0.6, 1.3, 0.9), 26, 2400, 1300)}
        if renders:
            for name, (co, wh) in cams.items():
                render(co, wh, os.path.join(renders, name + '.png'), False)
    if out_blend:
        bpy.ops.wm.save_as_mainfile(filepath=out_blend, compress=True)
        print('SAVED', out_blend)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--web', default='')
    ap.add_argument('--blend', default='')
    ap.add_argument('--renders', default='')
    ap.add_argument('--samples', type=int, default=32)
    ap.add_argument('--only', default='all')          # all, photo, hook, lineup
    a = ap.parse_args()
    if a.web:
        write_web(a.web)
    if a.blend or a.renders:
        build_blend(a.blend, a.renders, a.samples, a.only)
