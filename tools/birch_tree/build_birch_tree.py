"""The white birch of Wonder Garden 2026 (as-built legend "White Birch Tree (S)", Betula pendula, 18 trees), built in
Blender.

Sources and what each gives (seen = in a photo, drawn = in a drawing, estimated = worked out, assumed = not known):
  legend photo 3 of WG-ASBUILT-00.pdf page 1 (installation, night, coloured floodlights; reference only, never shown
    on the page): one straight single trunk with a slight flare at the soil, pale highlights on the side that faces the
    light (white bark or a plastic tie), the first branches at about two thirds of the height the photo shows, long thin
    branches rising at about 15-45 degrees in loose layers, an open crown of small leaves in clusters (seen); the top
    of the crown is out of the frame;
  the as-built DWG: height class "H=4~6m" and a crown symbol of radius 1.13 m (drawn);
  the softscape table (ATICO-RY63-BDTS-AB-AR-26-001-REV-01.pdf p. 5): "Small, 2.0-2.5 m, caliper 5-6 cm" (drawn, but
    it disagrees with the DWG; photos of the other "S" tree, the red maple, show it far taller than 2.5 m).
Sizes, each one named constant (one tape measurement updates the model):
  --H 5.0        top of the crown above the planter soil: the DWG's 4-6 m (drawn; the table says 2.0-2.5 m)
  --clear 1.45   clear trunk below the first branches: the photo's trunk is 12-14 times as long as it is wide, and the
                 crown's width there is the DWG's 2.26 m (estimated, about +-25 %)
  --trunk-d 0.11 trunk diameter above the flare, from the same ratio (estimated, about +-30 %; the table says 5-6 cm)
  --crown-w 2.26 crown width (drawn: the DWG symbol)
Assumed (the photo is a night photo and shows only the lower crown): daylight colours of a young Betula pendula (white
bark with dark horizontal lenticels, a little darker at the foot; dark red-brown twigs; light fresh green deltoid
leaves, 4-7 cm, toothed), a narrow oval crown, twigs hanging a little at their ends.

usage (Blender as a Python module, bpy 5.0):
  python -I build_birch_tree.py --out DIR [--variant 0] [--preview | --final] [--shots a,b] [--web FILE]
                                [--blend FILE] [--json FILE]
"""
import bpy  # must come before bmesh / mathutils
import argparse, json, math, os, sys, time
import numpy as np
from scipy.spatial import cKDTree

ap = argparse.ArgumentParser()
ap.add_argument('--out', required=True)
ap.add_argument('--variant', type=int, default=0)
ap.add_argument('--H', type=float, default=5.0)
ap.add_argument('--clear', type=float, default=1.45)
ap.add_argument('--trunk-d', type=float, default=0.11)
ap.add_argument('--crown-w', type=float, default=2.26)
ap.add_argument('--preview', action='store_true')
ap.add_argument('--final', action='store_true')
ap.add_argument('--shots', default='')
ap.add_argument('--samples', type=int, default=48)
ap.add_argument('--scale', type=float, default=1.0)
ap.add_argument('--exposure', type=float, default=0.1)
ap.add_argument('--sun', type=float, default=6.0)
ap.add_argument('--sky', type=float, default=0.04)
ap.add_argument('--sun-color', default='1,0.95,0.88')
ap.add_argument('--blend', default='')
ap.add_argument('--json', default='')
ap.add_argument('--web', default='')
args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])

rng = np.random.default_rng(7100 + args.variant)
U = lambda a, b: float(rng.uniform(a, b))
V3 = lambda x, y, z: np.array([x, y, z], float)

def unit(v):
    n = np.linalg.norm(v)
    return v / n if n > 1e-12 else v

def arclen(pts):
    return np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]

def at(pts, s_of, t):
    """Point and tangent at fraction t of the length."""
    L = s_of[-1] * t
    i = int(np.clip(np.searchsorted(s_of, L) - 1, 0, len(pts) - 2))
    f = (L - s_of[i]) / max(1e-9, s_of[i + 1] - s_of[i])
    return pts[i] * (1 - f) + pts[i + 1] * f, unit(pts[i + 1] - pts[i])

def perp(d):
    """Any unit vector at right angles to d."""
    a = V3(0, 0, 1) if abs(d[2]) < 0.9 else V3(1, 0, 0)
    return unit(np.cross(d, a))

def rot(v, axis, ang):
    """Rodrigues: v turned by ang about the unit axis."""
    c, s = math.cos(ang), math.sin(ang)
    return v * c + np.cross(axis, v) * s + axis * np.dot(axis, v) * (1 - c)

# siblings (variant > 0): a little taller or shorter, other branch places; turned about the trunk on the page anyway
sib = args.variant > 0
hk = U(0.93, 1.06) if sib else 1.0
H = args.H * hk                         # top of the crown above the soil
CLEAR = args.clear + (U(-0.1, 0.1) if sib else 0.0)
R0 = args.trunk_d / 2                   # trunk radius above the flare
CR = args.crown_w / 2                   # crown radius (the DWG symbol)

def crown_r(z):
    """The crown's outline: a narrow oval, widest a little below its middle, closing on the leader at the top."""
    t = (z - CLEAR) / max(0.1, H - CLEAR)
    if t <= 0 or t >= 1:
        return 0.0
    return CR * math.sin(math.pi * t ** 0.55) ** 0.6          # widest in the lower third: the photo's long low branches

def leader_r(z):
    r = R0 * max(0.0, 1 - z / H) ** 0.72 + 0.003
    if z < 0.16:
        r *= 1 + 0.38 * (1 - z / 0.16) ** 2       # the flare where the trunk meets the soil (seen)
    return r

branches = []
def add_branch(pts, radii, level, segs, name=''):
    pts = np.asarray(pts, float)
    branches.append(dict(pts=pts, radii=np.asarray(radii, float), level=level, segs=segs, name=name, s=arclen(pts), bare=1.0))
    return branches[-1]

# ---------------------------------------------------------------- the trunk and leader: straight, a little sinuous on top
zs = np.arange(0.0, H - 0.04, 0.05)
ph1, ph2 = U(0, 6.28), U(0, 6.28)
wob = lambda z: 0.012 * (z / H) ** 1.6 * H
lead = np.array([[wob(z) * math.sin(2.1 * z + ph1) + (0.01 * math.sin(0.9 * z + ph2) if sib else 0.0),
                  wob(z) * math.cos(1.7 * z + ph2), z] for z in zs])
trunk = add_branch(lead, [leader_r(z) for z in zs], 0, 12, 'trunk')

def lead_at(z):
    i = int(np.clip(z / 0.05, 0, len(lead) - 1))
    return lead[i]

# ---------------------------------------------------------------- main branches: a spiral, in loose layers
GOLD = math.radians(137.5)
n_main = int(rng.integers(26, 32))
z_top = H - 0.5
mains = []
phi = U(0, 6.28)
zl = []
for i in range(n_main):
    f = i / (n_main - 1)
    z = CLEAR + (z_top - CLEAR) * f ** 1.15 + U(-0.05, 0.05) * (i > 0)
    zl.append(z)
zl[0] = CLEAR
for i, z0 in enumerate(sorted(zl)):
    t = min(1.0, max(0.0, (z0 - CLEAR) / (z_top - CLEAR)))
    phi += GOLD + math.radians(U(-18, 18))
    out = V3(math.cos(phi), math.sin(phi), 0)
    elev0 = math.radians(20 + 38 * t ** 0.9 + U(-10, 10))     # leaving the trunk: 15-45 deg low (seen), steeper higher
    if i == 0:
        elev0 = math.radians(16)                                # the long low branch of the photo
    elev1 = elev0 - math.radians(U(8, 16)) * (1 - 0.5 * t)       # flatter toward its end
    # length: until the tip reaches the crown's outline
    p0 = lead_at(z0).copy(); p0[2] = z0
    L = 0.3
    for _ in range(60):
        e_mid = 0.5 * (elev0 + elev1)
        tip = p0 + out * L * math.cos(e_mid) + V3(0, 0, L * math.sin(e_mid))
        if math.hypot(tip[0], tip[1]) >= crown_r(tip[2]) * U(0.86, 1.0) or tip[2] > H - 0.1:
            break
        L += 0.04
    L = max(0.25, L)
    n = max(4, int(L / 0.05))
    pts, d = [p0], None
    side_wave = U(-0.35, 0.35); kink_f = U(0.35, 0.65); kink_a = math.radians(U(-14, 14)); kink_e = math.radians(U(-9, 6))
    for k in range(1, n + 1):
        f = k / n
        e = elev0 + (elev1 - elev0) * f
        droop = math.radians(22) * max(0.0, f - 0.7) / 0.3 * (1 - t)     # the outer ends hang a little (pendula)
        h_ang = side_wave * math.sin(math.pi * f) + (kink_a if f > kink_f else 0.0)
        e += kink_e if f > kink_f else 0.0
        o = V3(math.cos(phi + h_ang), math.sin(phi + h_ang), 0)
        d = unit(o * math.cos(e - droop) + V3(0, 0, math.sin(e - droop)))
        pts.append(pts[-1] + d * (L / n))
    rb = min(0.62 * leader_r(z0), 0.006 + 0.016 * (1 - t) ** 0.8 + 0.004 * (L > 0.9))
    radii = [max(0.0016, rb * (1 - 0.85 * (k / n) ** 0.9)) for k in range(n + 1)]
    b = add_branch(pts, radii, 1, 8, f'main{i}')
    b['t'] = t
    mains.append(b)

# ---------------------------------------------------------------- side shoots, then twigs that hang a little
def shoot(parent, f0, f1, step, length_of, level, ang=(35, 55), hang=0.35, r_of=None, max_n=40):
    """Shoots along parent between fractions f0 and f1, alternate sides, each `length_of(f)` long, leaving at `ang`
    degrees, bending down by `hang` toward their tips."""
    out = []
    s = parent['s']; L = s[-1]
    x = f0 * L + U(0, step); sgn = 1 if rng.uniform() < 0.5 else -1
    while x < f1 * L and len(out) < max_n:
        f = x / L
        p, tan = at(parent['pts'], s, f)
        up = V3(0, 0, 1)
        lat = unit(np.cross(tan, up)) if abs(tan[2]) < 0.97 else perp(tan)
        sgn = -sgn
        a = math.radians(U(*ang))
        # mostly to the sides, some up, few down
        roll = U(-0.5, 0.9)
        side = unit(lat * sgn * math.cos(roll * 0.8) + up * math.sin(roll * 0.8))
        d0 = unit(tan * math.cos(a) + side * math.sin(a))
        Ls = length_of(f)
        n = max(3, int(Ls / 0.03))
        pts = [p]; d = d0
        for k in range(1, n + 1):
            g = k / n
            d = unit(d0 + V3(0, 0, -hang * g ** 1.5) + rng.standard_normal(3) * 0.03)
            pts.append(pts[-1] + d * (Ls / n))
        r0 = r_of(f) if r_of else 0.002
        radii = [max(0.0008, r0 * (1 - 0.7 * k / n)) for k in range(n + 1)]
        out.append(add_branch(pts, radii, level, 5 if level == 2 else 3))
        x += step * U(0.7, 1.3)
    return out

secs, twigs = [], []
for b in mains:
    Lm = b['s'][-1]; t = b['t']
    rb = b['radii'][0]
    secs += shoot(b, 0.15, 0.97, U(0.07, 0.1),
                  lambda f, Lm=Lm, t=t: max(0.1, min(0.7, (1 - f) * Lm * 0.7 + 0.12)) * U(0.8, 1.15) * (1 - 0.3 * t),
                  2, ang=(32, 55), hang=0.45, r_of=lambda f, rb=rb: max(0.0016, rb * 0.42 * (1 - 0.6 * f)))
# leafy short shoots straight off the leader in the crown, as young birches have
lead_b = dict(pts=lead[lead[:, 2] > CLEAR + 0.05], level=0)
lead_b['s'] = arclen(lead_b['pts'])
secs += shoot(lead_b, 0.0, 0.99, 0.1, lambda f: U(0.12, 0.32), 2, ang=(35, 60), hang=0.3,
              r_of=lambda f: 0.0025, max_n=45)
for b in secs:
    Lb = b['s'][-1]
    if Lb < 0.16:
        continue
    twigs += shoot(b, 0.15, 0.97, U(0.045, 0.065), lambda f, Lb=Lb: U(0.1, 0.24) * (1.1 - 0.5 * f), 3, ang=(30, 60), hang=0.8,
                   r_of=lambda f: 0.0011)

# ---------------------------------------------------------------- leaves: deltoid, toothed, 3.5-6 cm, alternate
# Colours (assumed, daylight): light fresh green on top, paler below; the photo's floodlights show only lime-green.
LEAF_HEX = ('#6d9a3e', '#77a345', '#628f37', '#83ad52', '#5c8634', '#8db55c', '#6a9440', '#7ea84b')
def _lin(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
LEAF_LIN = [_lin(h) for h in LEAF_HEX]

leaves = []   # (stalk point, blade direction, blade normal, length, colour)
def leaves_along(b, f0, f1, step, pair=0.35):
    s = b['s']; L = s[-1]
    x = f0 * L + U(0, step); sgn = 1
    while x < f1 * L:
        p, tan = at(b['pts'], s, x / L)
        sgn = -sgn
        for k in range(int(rng.choice([1, 2, 3], p=[1 - pair, pair * 0.7, pair * 0.3]))):   # short shoots carry two or three leaves
            side = unit(np.cross(tan, V3(0, 0, 1)) * sgn + rng.standard_normal(3) * 0.35)
            d = unit(side * 0.75 + tan * 0.45 + V3(0, 0, U(-0.55, 0.15)))     # held out and a little down
            n = unit(V3(0, 0, 1) + rng.standard_normal(3) * 0.45 + side * 0.2)
            n = unit(n - d * np.dot(n, d))
            ll = U(0.04, 0.068)                                # 4-7 cm, Betula pendula
            col = LEAF_LIN[int(rng.integers(len(LEAF_LIN)))] * U(0.88, 1.1)
            leaves.append((p + d * 0.012, d, n, ll, col))
            sgn = -sgn
        x += step * U(0.7, 1.3)

for b in twigs:
    leaves_along(b, 0.05, 1.0, 0.02, pair=0.6)
for b in secs:
    leaves_along(b, 0.15, 1.0, 0.03, pair=0.6)
for b in mains:
    leaves_along(b, 0.35, 1.0, 0.045, pair=0.5)

# ---------------------------------------------------------------- meshes
def tube_mesh(name):
    """Every branch as a tube; material 0 the white trunk, 1 the main branches, 2 the side shoots and twigs."""
    verts, faces, uvs, mats = [], [], [], []
    for b in branches:
        m_ = min(2, b['level'])
        P, R, segs = b['pts'], b['radii'], b['segs']
        T = np.array([unit(P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]) for i in range(len(P))])
        Nn = unit(np.cross(T[0], V3(0.3, 0.7, 0.2)))
        base = len(verts)
        for i in range(len(P)):
            if i > 0:
                ax = np.cross(T[i - 1], T[i]); s_ = np.linalg.norm(ax)
                if s_ > 1e-8:
                    ax /= s_; ang = math.atan2(s_, np.dot(T[i - 1], T[i]))
                    Nn = Nn * math.cos(ang) + np.cross(ax, Nn) * math.sin(ang) + ax * np.dot(ax, Nn) * (1 - math.cos(ang))
                Nn = unit(Nn - T[i] * np.dot(Nn, T[i]))
            Bn = np.cross(T[i], Nn)
            for j in range(segs + 1):
                a = 2 * math.pi * j / segs
                verts.append(P[i] + R[i] * (math.cos(a) * Nn + math.sin(a) * Bn))
                uvs.append((j / segs, b['s'][i] / 1.1))
        for i in range(len(P) - 1):
            for j in range(segs):
                a = base + i * (segs + 1) + j
                faces.append((a, a + 1, a + segs + 2, a + segs + 1)); mats.append(m_)
        tip = len(verts)
        verts.append(P[-1] + T[-1] * R[-1] * 1.5); uvs.append((0.5, b['s'][-1] / 1.1 + 0.02))
        last = base + (len(P) - 1) * (segs + 1)
        for j in range(segs):
            faces.append((last + j, last + j + 1, tip)); mats.append(m_)
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.polygons.foreach_set('material_index', np.array(mats, np.int32))
    uv = me.uv_layers.new(name='UVMap')
    loops_v = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', loops_v)
    uv.data.foreach_set('uv', np.array(uvs, float)[loops_v].ravel())
    for p in me.polygons:
        p.use_smooth = True
    return me

def leaf_outline():
    """A birch leaf in its own plane: x across, y from the stalk (0) to the tip (1). Broad, almost straight base,
    widest at about a quarter, straight sides to a drawn-out tip; doubly toothed edge."""
    ys = np.linspace(0.0, 1.0, 13)
    def w(y):
        base = 0.37 * (y / 0.26) ** 0.55 if y < 0.26 else 0.37 * ((1 - y) / 0.74) ** 1.22
        tooth = 0.018 * abs(math.sin(y * math.pi * 9)) + 0.01 * abs(math.sin(y * math.pi * 18))
        return base + (tooth if 0.12 < y < 0.93 else 0.0)
    right = [(w(y), y) for y in ys[1:-1]]
    return [(0.0, 0.0)] + right + [(0.0, 1.0)] + [(-x, y) for (x, y) in reversed(right)]

OUTLINE = leaf_outline()
def leaf_mesh(name):
    """Each leaf: its outline fanned from a middle point, folded a little along the midrib, and a thin stalk."""
    verts, faces, cols = [], [], []
    no = len(OUTLINE)
    for (q, d, n, ll, col) in leaves:
        side = unit(np.cross(n, d))
        c = q + d * ll * 0.42 + n * ll * 0.04
        k0 = len(verts)
        verts.append(c); cols.append(col * 0.95)
        for (x, y) in OUTLINE:
            e = q + d * (y * ll) + side * (x * ll) - n * (0.12 * abs(x) * ll)
            verts.append(e); cols.append(col * (0.88 if y < 0.15 else 1.0))
        for j in range(no):
            faces.append((k0, k0 + 1 + j, k0 + 1 + (j + 1) % no))
        k1 = len(verts)                                    # the stalk: a thin strip back to the twig
        s0 = q - d * 0.012
        verts += [s0 - side * 0.0008, s0 + side * 0.0008, q + side * 0.0008, q - side * 0.0008]
        cols += [col * 0.6] * 4
        faces.append((k1, k1 + 1, k1 + 2, k1 + 3))
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    ca.data.foreach_set('color', np.c_[np.array(cols), np.ones(len(cols))].ravel())
    me.color_attributes.active_color = ca
    return me

def sock(node, name, kind, out=False):
    return next(x for x in (node.outputs if out else node.inputs) if x.name == name and x.type == kind)

def bark_material(name, base_rgb, lenticel=1.0, foot=True):
    """White birch bark (assumed colours): a creamy white with grey mottling, dark horizontal lenticels, and on the
    trunk a darker foot. Object coordinates: the trunk stands on z = 0."""
    m = bpy.data.materials.new(name)
    nt = m.node_tree; N = nt.nodes; Lk = nt.links
    bsdf = N.get('Principled BSDF')
    tc = N.new('ShaderNodeTexCoord')
    mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (22.0, 22.0, 210.0)   # lenticels 1-5 cm long, 1-3 mm high
    Lk.new(tc.outputs['Object'], mp.inputs['Vector'])
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.0; nz.inputs['Detail'].default_value = 2.0
    if 'Distortion' in nz.inputs:
        nz.inputs['Distortion'].default_value = 0.35
    Lk.new(mp.outputs['Vector'], nz.inputs['Vector'])
    lr = N.new('ShaderNodeValToRGB')                  # sparse dark dashes where the noise is low
    lr.color_ramp.elements[0].position = 0.0; lr.color_ramp.elements[0].color = (0.08, 0.07, 0.065, 1)
    lr.color_ramp.elements[1].position = 0.40; lr.color_ramp.elements[1].color = (1, 1, 1, 1)
    e = lr.color_ramp.elements.new(0.36); e.color = (0.1, 0.09, 0.08, 1)
    Lk.new(nz.outputs['Fac'], lr.inputs['Fac'])
    mz = N.new('ShaderNodeTexNoise'); mz.inputs['Scale'].default_value = 3.5; mz.inputs['Detail'].default_value = 4.0
    Lk.new(tc.outputs['Object'], mz.inputs['Vector'])
    mr = N.new('ShaderNodeValToRGB')                  # mottling: cream to pale grey
    mr.color_ramp.elements[0].position = 0.35; mr.color_ramp.elements[0].color = (*[c * 0.78 for c in base_rgb], 1)
    mr.color_ramp.elements[1].position = 0.7; mr.color_ramp.elements[1].color = (*base_rgb, 1)
    Lk.new(mz.outputs['Fac'], mr.inputs['Fac'])
    pn = N.new('ShaderNodeTexNoise'); pn.inputs['Scale'].default_value = 2.2; pn.inputs['Detail'].default_value = 3.0
    pm = N.new('ShaderNodeMapping'); pm.inputs['Scale'].default_value = (3.0, 3.0, 9.0)
    Lk.new(tc.outputs['Object'], pm.inputs['Vector']); Lk.new(pm.outputs['Vector'], pn.inputs['Vector'])
    pr = N.new('ShaderNodeValToRGB')                  # a few dark grey patches
    pr.color_ramp.elements[0].position = 0.27; pr.color_ramp.elements[0].color = (0.16, 0.15, 0.14, 1)
    pr.color_ramp.elements[1].position = 0.33; pr.color_ramp.elements[1].color = (1, 1, 1, 1)
    Lk.new(pn.outputs['Fac'], pr.inputs['Fac'])
    m2 = N.new('ShaderNodeMix'); m2.data_type = 'RGBA'; m2.blend_type = 'MULTIPLY'; m2.inputs['Factor'].default_value = 1.0
    Lk.new(mr.outputs['Color'], sock(m2, 'A', 'RGBA')); Lk.new(pr.outputs['Color'], sock(m2, 'B', 'RGBA'))
    mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = lenticel
    Lk.new(sock(m2, 'Result', 'RGBA', out=True), sock(mix, 'A', 'RGBA')); Lk.new(lr.outputs['Color'], sock(mix, 'B', 'RGBA'))
    col_out = sock(mix, 'Result', 'RGBA', out=True)
    if foot:                                           # the foot: grey-brown, rougher, up to about 0.3 m
        sx = N.new('ShaderNodeSeparateXYZ'); Lk.new(tc.outputs['Object'], sx.inputs['Vector'])
        mrg = N.new('ShaderNodeMapRange'); mrg.inputs['From Min'].default_value = 0.05; mrg.inputs['From Max'].default_value = 0.32
        mrg.inputs['To Min'].default_value = 1.0; mrg.inputs['To Max'].default_value = 0.0
        Lk.new(sx.outputs['Z'], mrg.inputs['Value'])
        fm = N.new('ShaderNodeMix'); fm.data_type = 'RGBA'
        sock(fm, 'B', 'RGBA').default_value = (0.12, 0.105, 0.095, 1)   # assumed: young Betula pendula greys at the foot
        Lk.new(mrg.outputs['Result'], fm.inputs['Factor']); Lk.new(col_out, sock(fm, 'A', 'RGBA'))
        col_out = sock(fm, 'Result', 'RGBA', out=True)
    Lk.new(col_out, bsdf.inputs['Base Color'])
    fz = N.new('ShaderNodeTexNoise'); fz.inputs['Scale'].default_value = 420.0; fz.inputs['Detail'].default_value = 3.0
    Lk.new(tc.outputs['Object'], fz.inputs['Vector'])
    fb = N.new('ShaderNodeBump'); fb.inputs['Strength'].default_value = 0.12; fb.inputs['Distance'].default_value = 0.0006
    Lk.new(fz.outputs['Fac'], fb.inputs['Height'])          # fine grain of the papery bark
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.35; bump.inputs['Distance'].default_value = 0.0015
    Lk.new(nz.outputs['Fac'], bump.inputs['Height']); Lk.new(fb.outputs['Normal'], bump.inputs['Normal'])
    Lk.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Roughness'].default_value = 0.55
    return m

def flat_material(name, rgb, rough):
    m = bpy.data.materials.new(name)
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*rgb, 1)
    bsdf.inputs['Roughness'].default_value = rough
    return m

def leaf_material():
    """Vertex colour, a soft sheen, light through the thin blade."""
    m = bpy.data.materials.new('BirchTree_leaves')
    nt = m.node_tree; N = nt.nodes; Lk = nt.links
    out = N.get('Material Output'); bsdf = N.get('Principled BSDF')
    vc = N.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
    Lk.new(vc.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.5
    bsdf.inputs['Specular IOR Level'].default_value = 0.45
    trl = N.new('ShaderNodeBsdfTranslucent')
    dim = N.new('ShaderNodeMix'); dim.data_type = 'RGBA'; dim.blend_type = 'MULTIPLY'; dim.inputs['Factor'].default_value = 1.0
    sock(dim, 'B', 'RGBA').default_value = (0.75, 1.0, 0.45, 1)
    Lk.new(vc.outputs['Color'], sock(dim, 'A', 'RGBA')); Lk.new(sock(dim, 'Result', 'RGBA', out=True), trl.inputs['Color'])
    mix = N.new('ShaderNodeMixShader'); mix.inputs['Fac'].default_value = 0.25
    Lk.new(bsdf.outputs['BSDF'], mix.inputs[1]); Lk.new(trl.outputs['BSDF'], mix.inputs[2])
    Lk.new(mix.outputs['Shader'], out.inputs['Surface'])
    return m

# ---------------------------------------------------------------- web export (the page's light version)
def cards_for_page():
    """Leaf cards for the page: along each side shoot and twig, each card a clump of small leaves (atlas CELL.ficus,
    tinted), kept only where the model has leaves."""
    cards = []
    C = V3(0, 0, CLEAR + (H - CLEAR) * 0.45)
    lv = np.array([l[0] for l in leaves])
    for b in secs:
        s = b['s']; L = s[-1]
        x = 0.3 * L + U(0, 0.12)
        while x < L:
            p, tan = at(b['pts'], s, x / L)
            nrm = unit(np.cross(tan, rng.standard_normal(3)))
            up = unit(tan + V3(0, 0, -0.15) + rng.standard_normal(3) * 0.3)
            up = unit(up - nrm * np.dot(up, nrm))
            cards.append((p, nrm, up, U(0.1, 0.14), U(0.9, 1.08), C))
            x += 0.15 * U(0.75, 1.25)
    if len(lv):
        kd = cKDTree(lv)
        d, _ = kd.query(np.array([c[0] + c[2] * c[3] * 0.55 for c in cards]))
        cards = [c for c, dd in zip(cards, d) if dd < 0.1]
    return cards

def web_export(path, top, R):
    P = lambda v: [int(round(v[0] * 100)), int(round(v[2] * 100)), int(round(-v[1] * 100))]
    wood = []
    for b in branches:
        if b['level'] >= 3 or b['s'][-1] < (0.15 if b['level'] <= 1 else 0.3):
            continue
        step = 0.15 if b['level'] <= 1 else 0.2
        keep, last = [0], 0.0
        for i in range(1, len(b['pts']) - 1):
            if b['s'][i] - last >= step:
                keep.append(i); last = b['s'][i]
        keep.append(len(b['pts']) - 1)
        flat = []
        for i in keep:
            flat += P(b['pts'][i]) + [int(round(b['radii'][i] * 10000))]
        wood.append(dict(l=b['level'], p=flat))
    cl = []
    cards = cards_for_page()
    for (c, nrm, up, h, tint, C) in cards:
        cc = c + up * h * 0.55
        sn = unit(nrm * 0.25 + unit(cc - c + V3(0, 0, 0.05)) * 0.3 + unit(cc - C) * 0.45)
        cl += P(c) + P(nrm) + P(up) + [int(round(h * 100))] + P(sn) + [int(round(tint * 100))]
    out = dict(variant=args.variant, top=round(top, 2), crown_radius=round(R, 2), wood=wood, cards=cl, fl=[],
               counts=dict(branches=len(wood), cards=len(cards)))
    with open(path, 'w') as f:
        json.dump(out, f, separators=(',', ':'))
    print('WEB', path, os.path.getsize(path), json.dumps(out['counts']))

# ---------------------------------------------------------------- scene
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
import mathutils
wood_o = bpy.data.objects.new('BirchTree_wood', tube_mesh('BirchTree_wood'))
wood_o.data.materials.append(bark_material('BirchTree_bark', (0.68, 0.67, 0.63)))
wood_o.data.materials.append(bark_material('BirchTree_limbs', (0.6, 0.57, 0.52), lenticel=0.8, foot=False))
wood_o.data.materials.append(flat_material('BirchTree_twigs', (0.11, 0.07, 0.055), 0.6))
leaf_o = bpy.data.objects.new('BirchTree_leaves', leaf_mesh('BirchTree_leaves'))
leaf_o.data.materials.append(leaf_material())
for o in (wood_o, leaf_o):
    sc.collection.objects.link(o)
allv = np.array([l[0] for l in leaves])
R = float(np.max(np.hypot(allv[:, 0], allv[:, 1]))) + 0.04
TOP = float(max(allv[:, 2].max(), max(b['pts'][:, 2].max() for b in branches))) + 0.03
stats = dict(variant=args.variant, H=round(H, 2), clear=round(CLEAR, 2), trunk_d=args.trunk_d, crown_w=args.crown_w,
             mains=len(mains), side_shoots=len(secs), twigs=len(twigs), leaves=len(leaves),
             crown_radius=round(R, 2), top=round(TOP, 2),
             tris=dict(wood=sum(len(p.vertices) - 2 for p in wood_o.data.polygons),
                       leaves=sum(len(p.vertices) - 2 for p in leaf_o.data.polygons)))
print('STATS', json.dumps(stats))
if args.json:
    with open(args.json, 'w') as f:
        json.dump(stats, f)
if args.web:
    web_export(args.web, TOP, R)

# ---------------------------------------------------------------- the planter around it (far and near views only)
WALL_TOP = 0.04           # the cap's top a little above the soil; the asphalt 0.70 m below the soil (the wall model)
GROUND = -0.70
setting = []
def planter():
    """A round planter like the site's: 4 courses of split-face blocks and a course of cap slabs, dry-laid,
    soil and short grass inside, asphalt outside."""
    Rw = 2.6
    blk = flat_material('block', (0.2, 0.195, 0.185), 0.9)
    cap = flat_material('cap', (0.25, 0.245, 0.23), 0.8)
    asph = flat_material('asphalt', (0.045, 0.045, 0.05), 0.95)
    grass = bpy.data.materials.new('grass'); nt = grass.node_tree
    nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 60.0; nz.inputs['Detail'].default_value = 6
    cr = nt.nodes.new('ShaderNodeValToRGB')
    cr.color_ramp.elements[0].color = (0.035, 0.07, 0.018, 1); cr.color_ramp.elements[1].color = (0.11, 0.19, 0.045, 1)
    nt.links.new(nz.outputs['Fac'], cr.inputs['Fac']); nt.links.new(cr.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
    bm = nt.nodes.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = 0.6
    nt.links.new(nz.outputs['Fac'], bm.inputs['Height']); nt.links.new(bm.outputs['Normal'], nt.nodes['Principled BSDF'].inputs['Normal'])
    nt.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.95
    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, GROUND))
    g = bpy.context.active_object; g.name = 'asphalt'; g.data.materials.append(asph); setting.append(g)
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=Rw - 0.3, depth=0.05, location=(0, 0, -0.025))
    s = bpy.context.active_object; s.name = 'soil and grass'; s.data.materials.append(grass); setting.append(s)
    bh, bl, bd = 0.15, 0.30, 0.30
    for course in range(5):
        is_cap = course == 4
        h = 0.14 if is_cap else bh
        z = GROUND + course * bh + h / 2
        n = int(2 * math.pi * Rw / bl)
        off = 0.5 * (course % 2)
        for k in range(n):
            a = 2 * math.pi * (k + off) / n
            r = Rw - bd / 2 + (0.02 if is_cap else -0.012 * course)
            bpy.ops.mesh.primitive_cube_add(size=1, location=(r * math.cos(a), r * math.sin(a), z))
            o = bpy.context.active_object
            o.scale = (bd * (1.07 if is_cap else 1.0), 2 * math.pi * r / n - 0.006, h - 0.004)
            o.rotation_euler = (0, 0, a)
            o.data.materials.append(cap if is_cap else blk)
            bv = o.modifiers.new('bevel', 'BEVEL'); bv.width = 0.008; bv.segments = 2
            setting.append(o)

def stage():
    w = bpy.data.worlds.new('World'); sc.world = w
    nt = w.node_tree
    bg = nt.nodes.get('Background')
    sky = nt.nodes.new('ShaderNodeTexSky')
    kinds = [e.identifier for e in sky.bl_rna.properties['sky_type'].enum_items]
    sky.sky_type = 'MULTIPLE_SCATTERING' if 'MULTIPLE_SCATTERING' in kinds else 'HOSEK_WILKIE'
    try:
        sky.sun_elevation = math.radians(40); sky.sun_disc = False
    except Exception:
        pass
    nt.links.new(sky.outputs['Color'], bg.inputs['Color']); bg.inputs['Strength'].default_value = args.sky
    sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
    sun.data.energy = args.sun; sun.data.angle = math.radians(1.5)
    sun.data.color = tuple(float(x) for x in args.sun_color.split(','))
    sc.collection.objects.link(sun)
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, -0.001))
    g = bpy.context.active_object; g.name = 'shadow catcher'; g.is_shadow_catcher = True
    planter()

def aim_sun(az, el):
    to_sun = mathutils.Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
    sc.objects['Sun'].rotation_euler = (-to_sun).to_track_quat('-Z', 'Y').to_euler()

def camera(name, loc, target, lens=35, ortho=None, res=(1100, 1375), setting_on=True):
    cam = bpy.data.cameras.new(name)
    if ortho:
        cam.type = 'ORTHO'; cam.ortho_scale = ortho
    else:
        cam.lens = lens
    cam.sensor_width = 36
    cam.sensor_fit = 'AUTO'
    cam.clip_start = 0.02
    o = bpy.data.objects.new(name, cam); sc.collection.objects.link(o)
    o.location = loc
    d = np.array(target, float) - np.array(loc, float)
    o.rotation_euler = mathutils.Vector(d).to_track_quat('-Z', 'Y').to_euler()
    o['res'] = res; o['setting'] = setting_on
    return o

def light_for(cam):
    """The sun 40 degrees to the left of the camera's back and 40 degrees up: soft daylight with modelling."""
    f = cam.matrix_world.to_3x3() @ mathutils.Vector((0, 0, -1))
    aim_sun(math.atan2(-f.y, -f.x) - math.radians(40), math.radians(40 if cam.name != 'top' else 60))
    on = bool(cam['setting'])
    for o in setting:
        o.hide_render = not on
    sc.objects['shadow catcher'].hide_render = on
    sc.render.film_transparent = not on

def render_setup(samples, fast=False):
    sc.render.engine = 'CYCLES'
    cy = sc.cycles
    cy.device = 'CPU'; cy.samples = samples; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.03 if not fast else 0.1
    cy.use_denoising = True
    try:
        cy.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    cy.max_bounces = 6; cy.diffuse_bounces = 2; cy.glossy_bounces = 1; cy.transmission_bounces = 2; cy.transparent_max_bounces = 8
    cy.caustics_reflective = False; cy.caustics_refractive = False
    sc.render.threads_mode = 'FIXED'; sc.render.threads = os.cpu_count() or 4
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    sc.view_settings.exposure = args.exposure
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'

def shoot_cam(cam, path, scale=1.0):
    sc.camera = cam
    w, h = cam['res']
    sc.render.resolution_x = int(w * scale); sc.render.resolution_y = int(h * scale); sc.render.resolution_percentage = 100
    t = time.time()
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print('RENDER', os.path.basename(path), f'{time.time() - t:.0f}s', flush=True)

if args.preview or args.final:
    os.makedirs(args.out, exist_ok=True)
    stage()
    span = max(TOP, 2 * R) * 1.08
    LV = allv
    band = (LV[:, 2] > CLEAR + 0.6) & (LV[:, 2] < CLEAR + 1.4)        # close-up: a spray on the crown's front
    j = int(np.argmax(np.where(band, -LV[:, 1] - 0.4 * np.abs(LV[:, 0]), -1e9)))
    pc = LV[j]; radial = unit(V3(pc[0], pc[1], 0.0))
    fork = V3(0, 0, CLEAR)
    cams = {
        'elev_front': camera('elev_front', (0, -40, span / 2), (0, 0, span / 2), ortho=span, setting_on=False),
        'elev_side': camera('elev_side', (40, 0, span / 2), (0, 0, span / 2), ortho=span, setting_on=False),
        'top': camera('top', (0, 0, 40), (0, 0.0001, 0), ortho=2 * R * 1.12, res=(1200, 1200), setting_on=False),
        'close_bark': camera('close_bark', (0.05, -0.42, 0.62), (0, 0, 0.6), lens=50, res=(1100, 1100)),
        'close_fork': camera('close_fork', (0.25, -1.0, CLEAR - 0.2), (0, 0, CLEAR + 0.1), lens=35, res=(1000, 1200)),
        'close_leaves': camera('close_leaves', tuple(pc + radial * 0.42 + V3(0, 0, -0.06)), tuple(pc), lens=50, res=(1200, 1000)),
        'close_base': camera('close_base', (0.3, -0.75, 0.32), (0, 0, 0.05), lens=35, res=(1200, 1000)),
        'far': camera('far', (0.0, -12.0, GROUND + 1.6), (0, 0, 1.7), lens=35, res=(1600, 1100)),
        'near': camera('near', (-1.3, -1.75, GROUND + 1.6), (0, 0, CLEAR + 0.9), lens=20, res=(1100, 1375)),
        # about where legend photo 3 was taken: 3 m in front, low, tilted up so the frame shows the soil to ~2.1 m
        'photo3': camera('photo3', (0.15, -3.0, 0.42), (0, 0, 0.98), lens=53, res=(832, 824)),
    }
    if args.preview:
        render_setup(16, fast=True)
        for k in (args.shots.split(',') if args.shots else ('elev_front', 'top', 'photo3')):
            light_for(cams[k]); shoot_cam(cams[k], os.path.join(args.out, f'pre_{k}.png'), 0.5 * args.scale)
    if args.final:
        render_setup(args.samples)
        for k in (args.shots.split(',') if args.shots else cams.keys()):
            light_for(cams[k]); shoot_cam(cams[k], os.path.join(args.out, f'{k}.png'), args.scale)

if args.blend:
    bpy.ops.wm.save_as_mainfile(filepath=args.blend)
