"""The yellow show tree of Wonder Garden 2026 ("ginkgo" in the as-built legend, height class 6-8 m), built in Blender.

Sources (site photos of 20 Dec 2026, used as references only, never shown on the page):
  upload 41a74eb0 (07:53): the whole crown from the front, behind the curved basket post; the camera worked out
    in front_mask.py (level phone, 26 mm equivalent, trunk 10.5 m away, camera 1.36 m above the tree's soil);
  upload ba9068be: the same kind of tree from another side, beside the red tree (crown and trunk form).
What the photos show: a single straight grey trunk, about 0.44 m thick at the base, clear to about 3.3 m above
the soil; a central leader to the top; ascending limbs, the lower ones long and flat (the longest reaches about
2 m to the photo's right); fan-shaped ginkgo leaves, 7-10 cm wide, in clusters of 3-6 on short spurs along thin
twigs; golden yellow leaves (amber in the 07:53 low sun, lemon-gold in the other photo), with gaps of sky
through the crown. Every size is an ESTIMATE of about +-20 %: the tree is taken as 8.0 m above its soil (the
as-built gives 6-8 m; the planter wall and the hook posts in the photos suggest about 8 m).
One photo gives no depth: limbs that face away from the camera are inferred, and the crown is taken about as
deep as it is wide. In the photo's own view every leaf that would show against the sky where the photo shows
sky is left out, so from that camera the model has the photo's outline and gaps.

usage (Blender as a Python module, bpy 5.0):
  python -I build_yellow_tree.py --tex DIR --out DIR [--variant 0] [--preview | --final] [--shots a,b]
                                 [--web FILE] [--blend FILE] [--json FILE]
  --tex: the bark textures written by tools/red_tree/textures.py (bark.png, bark_n.png).
"""
import bpy  # must come before bmesh / mathutils
import argparse, json, math, os, sys, time
import numpy as np
from PIL import Image as _Image
from scipy.spatial import cKDTree
from scipy import ndimage as _nd

ap = argparse.ArgumentParser()
ap.add_argument('--tex', required=True)
ap.add_argument('--out', required=True)
ap.add_argument('--variant', type=int, default=0)        # 0 = the photographed tree; 1.. = siblings for the other planters
ap.add_argument('--H', type=float, default=8.0)          # top of the crown above the soil, metres (estimate)
ap.add_argument('--clear', type=float, default=3.25)     # clear trunk: first limbs (estimate from the photo)
ap.add_argument('--preview', action='store_true')
ap.add_argument('--final', action='store_true')
ap.add_argument('--shots', default='')
ap.add_argument('--samples', type=int, default=48)
ap.add_argument('--exposure', type=float, default=-0.35)    # the photo's own view: its warm, low 07:53 sun
ap.add_argument('--view-exposure', type=float, default=0.8)  # every other view: plain daylight
ap.add_argument('--sun', type=float, default=4.0)
ap.add_argument('--sky', type=float, default=0.25)
ap.add_argument('--sun-az', type=float, default=165)     # azimuth, degrees from +x (photo right) toward +y (away from camera)
ap.add_argument('--sun-el', type=float, default=15)
ap.add_argument('--sun-color', default='1,0.7,0.46')
ap.add_argument('--view-sun-color', default='1,0.95,0.88')
ap.add_argument('--blend', default='')
ap.add_argument('--json', default='')
ap.add_argument('--web', default='')
args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])

rng = np.random.default_rng(2000 + args.variant)
U = lambda a, b: float(rng.uniform(a, b))
V3 = lambda x, y, z: np.array([x, y, z], float)

def unit(v):
    n = np.linalg.norm(v)
    return v / n if n > 1e-12 else v

def dir_from(theta, az):
    """Unit vector theta radians from vertical, toward azimuth az (0 = +X = the photo's right, 90 = away from the camera)."""
    return V3(math.sin(theta) * math.cos(az), math.sin(theta) * math.sin(az), math.cos(theta))

def catmull(ctrl, step):
    """Catmull-Rom through control points, resampled about every `step` metres."""
    P = [np.asarray(p, float) for p in ctrl]
    P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        n = max(2, int(math.ceil(np.linalg.norm(p2 - p1) / step)))
        for k in range(n):
            t = k / n
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(P[-2])
    return np.array(out)

def arclen(pts):
    return np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]

def at(pts, s_of, t):
    """Point and tangent at fraction t of the length."""
    L = s_of[-1] * t
    i = int(np.clip(np.searchsorted(s_of, L) - 1, 0, len(pts) - 2))
    f = (L - s_of[i]) / max(1e-9, s_of[i + 1] - s_of[i])
    return pts[i] * (1 - f) + pts[i + 1] * f, unit(pts[i + 1] - pts[i])

# ---------------------------------------------------------------- the photo and its camera
here = os.path.dirname(os.path.abspath(__file__))
CAM = json.load(open(os.path.join(here, 'front_mask.json')))
MASK = np.asarray(_Image.open(os.path.join(here, 'front_mask.png')).convert('L')) > 127     # crop (0, 0, 640, 1000)
MH, MW = MASK.shape
MASK_G1 = _nd.binary_dilation(MASK, iterations=1)
MASK_WIDE = _nd.binary_dilation(MASK, iterations=10)
CP = np.array(CAM['position']); FPX, CXP, CYP = CAM['f_px'], CAM['cx'], CAM['cy']

def project(P):
    """World points -> photo pixels (u right, v down) of the 1200 x 1600 frame; depth along +Y."""
    P = np.atleast_2d(P); d = P - CP
    dep = d[:, 1]
    return CXP + FPX * d[:, 0] / dep, CYP - FPX * d[:, 2] / dep, dep

def in_crop(u, v):
    """Inside the part of the photo the mask covers. Left of the frame (u < 0) and above it the photo says nothing."""
    return (u >= 0) & (u < MW) & (v >= 0) & (v < MH)

def mask_at(m, u, v):
    return m[np.clip(v.astype(int), 0, MH - 1), np.clip(u.astype(int), 0, MW - 1)]

def _turn(P, a):
    ca, sa = math.cos(a), math.sin(a)
    P = np.atleast_2d(P).copy(); x = P[:, 0] * ca - P[:, 1] * sa; y = P[:, 0] * sa + P[:, 1] * ca
    P[:, 0], P[:, 1] = x, y
    return P

# variant 0 is the photographed tree; siblings turn the whole tree and vary each limb a little
spin = 0.0 if args.variant == 0 else U(0.6, 2 * math.pi - 0.6)
jit = (lambda a, b: 0.0) if args.variant == 0 else U

# ---------------------------------------------------------------- skeleton
H, ZC = args.H, args.clear
branches = []          # dict(pts, s, radii, level, segs, name)

def add_branch(pts, r0, r1, level, segs, taper=1.0, name=''):
    s = arclen(pts)
    t = s / s[-1]
    radii = r1 + (r0 - r1) * (1 - t) ** taper
    branches.append(dict(pts=pts, s=s, radii=radii, level=level, segs=segs, name=name))
    return branches[-1]

# trunk (photo column 112-117 from the soil at row 950 to the first limbs at row 585) and the leader to the top
# (the crown's top is at column 85-100, row 70: about 0.2 m left of the trunk)
trunk = add_branch(catmull([(0, 0, -0.06), (0.0, 0.0, 0.9), (0.01, 0.0, 1.9), (0.02, 0.01, 2.8), (0.03, 0.0, ZC + 0.1)], 0.08),
                   0.225, 0.185, 0, 14, 0.8, 'trunk')
lead_ctrl = [(0.03, 0.0, ZC + 0.1), (0.07, 0.04, ZC + 1.0), (0.04, 0.07, ZC + 2.0), (-0.06, 0.04, ZC + 3.0),
             (-0.14, 0.0, H - 0.95), (-0.2, -0.02, H - 0.35)]
leader = add_branch(catmull(lead_ctrl, 0.08), 0.18, 0.025, 1, 10, 1.3, 'leader')

def on_leader(z):
    P, s = leader['pts'], leader['s']
    i = int(np.argmin(np.abs(P[:, 2] - z)))
    return P[i], float(leader['radii'][i])

# Limbs: (name, height on the leader, azimuth deg, angle from vertical at base / tip deg, length m, base radius m).
# Read off the photo with its camera: the long limb to the photo's right leaves at about 3.3 m and ends near
# (+2.0 m, 4.6 m) (image 345, 445); a low limb runs almost level to the left out of the frame; another low limb
# comes toward the camera on the right. The rest, behind and above, are inferred so that the crown is about
# as deep as it is wide, lower limbs long and flat, upper ones short and steep, as the other photo shows.
LIMBS = [
    ('R long', ZC + 0.05, 8, 64, 52, 2.35, 0.085),
    ('L low', ZC - 0.05, 178, 78, 66, 1.8, 0.08),
    ('F low R', ZC + 0.15, 322, 72, 60, 1.75, 0.075),
    ('B low', ZC + 0.3, 98, 68, 56, 1.95, 0.075),
    ('F mid L', ZC + 0.65, 238, 62, 50, 1.75, 0.065),
    ('L mid', ZC + 1.05, 158, 56, 46, 1.8, 0.062),
    ('R mid', ZC + 1.35, 30, 52, 40, 1.65, 0.058),
    ('B mid', ZC + 1.65, 122, 50, 40, 1.6, 0.055),
    ('F mid R', ZC + 1.95, 292, 48, 38, 1.45, 0.05),
    ('L up', ZC + 2.3, 200, 44, 34, 1.45, 0.045),
    ('B up', ZC + 2.65, 70, 40, 30, 1.25, 0.04),
    ('R up', ZC + 3.0, 15, 38, 28, 1.15, 0.036),
    ('F up', ZC + 3.35, 255, 34, 26, 0.95, 0.032),
    ('B top', ZC + 3.7, 140, 30, 22, 0.8, 0.028),
]
limbs = [leader]
for (name, z, az, th0, th1, L, r0) in LIMBS:
    z += jit(-0.15, 0.15); az = math.radians(az + jit(-25, 25)) + spin
    th0 = math.radians(th0 + jit(-6, 6)); th1 = math.radians(th1 + jit(-6, 6)); L *= 1 + jit(-0.12, 0.12)
    p0, rl = on_leader(z)
    ctrl = [p0 + dir_from(th0, az) * rl * 0.6]
    p = ctrl[0].copy()
    for k in range(1, 5):
        t = k / 4
        th = th0 + (th1 - th0) * t
        d = dir_from(th, az + math.radians(U(-9, 9)))
        p = p + d * (L / 4) + V3(U(-0.04, 0.04), U(-0.04, 0.04), U(-0.03, 0.05))
        ctrl.append(p.copy())
    limbs.append(add_branch(catmull(ctrl, 0.06), min(r0, rl * 0.75), 0.012, 1, 8, 1.0, name))

# ---------------------------------------------------------------- twigs: space colonisation into the crown
def envelope_radius(z):
    """Crown half-width (fraction of the widest) at height z: a broad ovoid, wide from the lowest limbs (the photo's
    crown is widest 1-2 m above them), rounded at the top. The photo's mask then carves the front view."""
    t = (z - (ZC - 0.3)) / (H - (ZC - 0.3))
    if t <= 0 or t >= 1:
        return 0.0
    return 0.75 + 0.25 * t / 0.35 if t < 0.35 else (1 - ((t - 0.35) / 0.65) ** 2) ** 0.6
RX, RY = 2.45, 1.9          # widest half-width across the photo and in depth (the as-built symbol: 1.69 m)

CLUMPS = None
def attraction_points(n):
    """Where the leafy twigs grow to: inside the crown's envelope, thicker in about 70 clumps (the photos show the
    leaves in masses with sky between), and, where the photo sees it, only where the photo shows leaves (the
    mask, grown 10 px). Left of the photo's frame the envelope alone decides."""
    global CLUMPS
    pts, cl = [], []
    while len(cl) < 70:
        z = U(ZC - 0.3, H); R = envelope_radius(z); a = U(0, 2 * math.pi); r = R * math.sqrt(U(0.05, 1.0))
        cl.append(V3(RX * r * math.cos(a), RY * r * math.sin(a), z))
    CLUMPS = cKDTree(np.array(cl))
    while len(pts) < n:
        z = U(ZC - 0.3, H)
        R = envelope_radius(z)
        if R <= 0.03:
            continue
        a = U(0, 2 * math.pi); r = R * math.sqrt(U(0.02, 1.0))
        P = V3(RX * r * math.cos(a) - 0.12 * (z - ZC) / (H - ZC), RY * r * math.sin(a), z)
        dc, _ = CLUMPS.query(P)
        if rng.uniform() > max(0.35, math.exp(-(dc / 0.6) ** 2)):
            continue
        u, v, dep = project(_turn(P, -spin) if spin else P)
        if in_crop(u, v)[0] and not mask_at(MASK_WIDE, u, v)[0]:
            continue
        pts.append(P)
    return np.array(pts)

def colonise(seed_nodes, attr, step=0.07, di=0.55, dk=0.12, iters=160):
    nodes = [np.asarray(p, float) for p in seed_nodes]
    parent = [-1] * len(nodes)
    fixed = len(nodes)
    alive = np.ones(len(attr), bool)
    for it in range(iters):
        idx = np.nonzero(alive)[0]
        if len(idx) == 0:
            break
        tree = cKDTree(np.array(nodes))
        dist, near = tree.query(attr[idx], distance_upper_bound=di)
        ok = np.isfinite(dist)
        if not ok.any():
            break
        grow = {}
        for j, n in zip(idx[ok], near[ok]):
            grow.setdefault(int(n), []).append(attr[j] - nodes[n])
        for n, vecs in grow.items():
            d = unit(np.sum([unit(v) for v in vecs], axis=0) + V3(0, 0, 0.1))   # ginkgo shoots lean upward
            nodes.append(nodes[n] + d * step); parent.append(n)
        tree = cKDTree(np.array(nodes))
        hit = tree.query_ball_point(attr[idx], dk)
        for j, hl in zip(idx, hit):
            if hl:
                alive[j] = False
    return np.array(nodes), np.array(parent), fixed

seed, seed_r = [], []
for lb in limbs:
    L = lb['s'][-1]
    x = 0.3 * L if lb['name'] != 'leader' else (ZC + 0.4 - lb['pts'][0][2])
    while x < L:
        p, _ = at(lb['pts'], lb['s'], x / L)
        seed.append(p); seed_r.append(float(np.interp(x / L, lb['s'] / L, lb['radii'])))
        x += 0.1
ATTR = attraction_points(4200)
nodes, parent, nfix = colonise(seed, ATTR)
kids = [[] for _ in nodes]
for i in range(nfix, len(nodes)):
    kids[parent[i]].append(i)
size = np.ones(len(nodes))
for i in range(len(nodes) - 1, nfix - 1, -1):
    if parent[i] >= 0:
        size[parent[i]] += size[i]
rad = np.full(len(nodes), 0.003)
for i in range(len(nodes) - 1, nfix - 1, -1):          # pipe model, children before parents
    ch = kids[i]
    if ch:
        rad[i] = min(0.02, (np.sum(rad[ch] ** 2.4) + 0.003 ** 2.4) ** (1 / 2.4))
twigs = []
starts = [c for i in range(nfix) for c in kids[i]]
while starts:
    i = starts.pop()
    chain = [parent[i], i]
    while kids[chain[-1]]:
        ch = sorted(kids[chain[-1]], key=lambda c: -size[c])
        starts.extend(ch[1:])
        chain.append(ch[0])
    if len(chain) < 3:
        continue
    P = nodes[chain]
    pts = catmull(P[::2] if len(P) > 6 else P, 0.04)
    lvl = 2 if parent[i] < nfix else 3
    r0 = float(min(rad[i] * 1.1, seed_r[parent[i]] * 0.6 if parent[i] < nfix else rad[i] * 1.1))
    twigs.append(add_branch(pts, max(0.004, r0), 0.0025, lvl, 6 if lvl == 2 else 4))
print('GROW', json.dumps(dict(attraction=len(ATTR), nodes=int(len(nodes) - nfix), twigs=len(twigs))))

# ---------------------------------------------------------------- leaves: clusters of fans on short spurs
# Colours: golden yellow (the 07:53 photo shows them amber in the warm low sun; the other photo lemon-gold).
LEAF_HEX = ('#dca42a', '#d39522', '#e6b83a', '#c98d20', '#e0ad30', '#cf9e30', '#bf8a22', '#e3b232')
def _lin(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
LEAF_LIN = [_lin(h) for h in LEAF_HEX]

leaves = []    # (petiole base, blade direction, blade normal, radius, colour index, shade)
def spurs_along(b, t0, t1, step):
    s = b['s']; L = s[-1]
    x = t0 * L + U(0, step)
    while x < t1 * L:
        p, tan = at(b['pts'], s, x / L)
        n = int(rng.integers(4, 9))
        base = p + unit(np.cross(tan, rng.standard_normal(3))) * b['radii'][min(len(s) - 1, int(np.searchsorted(s, x)))]
        out = unit(np.cross(tan, rng.standard_normal(3)))
        for k in range(n):
            d = unit(out * 0.7 + tan * U(-0.3, 0.6) + V3(0, 0, U(0.0, 0.5)) + rng.standard_normal(3) * 0.35)
            nrm = unit(np.cross(d, unit(np.cross(V3(0, 0, 1), d) + rng.standard_normal(3) * 0.4)))
            if nrm[2] < 0:
                nrm = -nrm
            leaves.append((base, d, nrm, U(0.04, 0.056), int(rng.integers(len(LEAF_LIN))), U(0.85, 1.08)))
        x += step * U(0.7, 1.3)

for b in branches:
    if b['level'] == 1 and b['name'] != 'leader':
        spurs_along(b, 0.4, 1.0, 0.06)
    elif b['name'] == 'leader':
        spurs_along(b, 0.55, 1.0, 0.06)
    elif b['level'] >= 2:
        spurs_along(b, 0.06, 1.0, 0.045)

# a leaf the photo shows as sky cannot be there: from the photo's camera it would be seen against the sky.
# Three points of each blade are checked (middle and both side tips); two must fall on the photo's leaves.
def _blade_pts(l, which):
    p0, d, nrm, r = l[0], l[1], l[2], l[3]
    q0 = p0 + d * r * 0.8; side = unit(np.cross(nrm, d))
    if which == 0:
        return q0 + d * r * 0.6
    a = 0.8 * (1 if which == 1 else -1)
    return q0 + r * (math.cos(a) * d + math.sin(a) * side)
ins = np.zeros(len(leaves), bool); hits = np.zeros(len(leaves), int)
for w in range(3):
    lc = np.array([_blade_pts(l, w) for l in leaves])
    u_, v_, d_ = project(_turn(lc, -spin) if spin else lc)
    i_ = in_crop(u_, v_) & (d_ > 0.5)
    ins |= i_
    hits += (i_ & mask_at(MASK_G1, u_, v_)).astype(int)
veto = ins & (hits < 2)
keep = ~veto | (rng.uniform(size=len(leaves)) < 0.03)
leaves = [l for l, k in zip(leaves, keep) if k]
print('LEAVES', json.dumps(dict(made=int(len(keep)), vetoed=int(veto.sum()), kept=len(leaves))))

# ---------------------------------------------------------------- meshes
def tube_mesh(name):
    verts, faces, uvs = [], [], []
    for b in branches:
        P, R, segs = b['pts'], b['radii'], b['segs']
        T = np.array([unit(P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]) for i in range(len(P))])
        Nn = unit(np.cross(T[0], V3(0.3, 0.7, 0.2)))
        base = len(verts)
        for i in range(len(P)):
            if i > 0:   # parallel transport
                ax = np.cross(T[i - 1], T[i]); s_ = np.linalg.norm(ax)
                if s_ > 1e-8:
                    ax /= s_; ang = math.atan2(s_, np.dot(T[i - 1], T[i]))
                    Nn = Nn * math.cos(ang) + np.cross(ax, Nn) * math.sin(ang) + ax * np.dot(ax, Nn) * (1 - math.cos(ang))
                Nn = unit(Nn - T[i] * np.dot(Nn, T[i]))
            Bn = np.cross(T[i], Nn)
            for j in range(segs + 1):
                ph = 2 * math.pi * j / segs
                verts.append(P[i] + R[i] * (math.cos(ph) * Nn + math.sin(ph) * Bn))
                uvs.append((j / segs, b['s'][i] / 1.1))
        for i in range(len(P) - 1):
            for j in range(segs):
                a = base + i * (segs + 1) + j
                faces.append((a, a + 1, a + segs + 2, a + segs + 1))
        tip = len(verts)
        verts.append(P[-1] + T[-1] * R[-1] * 1.5); uvs.append((0.5, b['s'][-1] / 1.1 + 0.02))
        last = base + (len(P) - 1) * (segs + 1)
        for j in range(segs):
            faces.append((last + j, last + j + 1, tip))
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    uv = me.uv_layers.new(name='UVMap')
    loops_v = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', loops_v)
    uv.data.foreach_set('uv', np.array(uvs, float)[loops_v].ravel())
    for p in me.polygons:
        p.use_smooth = True
    return me

def leaf_mesh(name):
    """Each leaf: a thin petiole and a fan blade (two lobes with a shallow notch), cupped a little.
    Colour per leaf, a little darker toward the petiole, as the photos show."""
    verts, faces, cols = [], [], []
    ANG = np.linspace(-1, 1, 9)
    for (p0, d, nrm, r, ci, shade) in leaves:
        side = unit(np.cross(nrm, d))
        lp = r * 0.8
        q0 = p0 + d * lp
        k = len(verts)
        w = 0.0012
        verts += [p0 - side * w, p0 + side * w, q0 + side * w, q0 - side * w]
        faces.append((k, k + 1, k + 2, k + 3))
        c = LEAF_LIN[ci] * shade
        stem = (c * 0.55 + np.array([0.08, 0.07, 0.02]))
        cols += [stem, stem, stem, stem]
        spread = math.radians(U(48, 62))
        k0 = len(verts)
        verts.append(q0); cols.append(c * 0.72)
        for a in ANG:
            ang = a * spread
            rr = r * (1.0 - 0.16 * math.exp(-(a / 0.12) ** 2)) * (1.0 - 0.1 * abs(a) ** 3)   # the middle notch
            e = q0 + rr * (math.cos(ang) * d + math.sin(ang) * side)
            e = e + nrm * (0.22 * rr * (a * a) + 0.12 * rr)                                     # cupped
            verts.append(e); cols.append(c * U(0.97, 1.03))
        for j in range(len(ANG) - 1):
            faces.append((k0, k0 + 1 + j, k0 + 2 + j))
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    ca.data.foreach_set('color', np.c_[np.array(cols), np.ones(len(cols))].ravel())
    me.color_attributes.active_color = ca
    return me

def image(path, colorspace='sRGB'):
    im = bpy.data.images.load(path, check_existing=True)
    im.colorspace_settings.name = colorspace
    return im

def sock(node, name, kind, out=False):
    return next(x for x in (node.outputs if out else node.inputs) if x.name == name and x.type == kind)

def bark_material():
    """Grey bark: the photo's trunk is #857264 in the sun and #41312a in the shade (greyer than the red tree's)."""
    m = bpy.data.materials.new('YellowTree_bark')
    nt = m.node_tree; N = nt.nodes; Lk = nt.links
    bsdf = N.get('Principled BSDF')
    tx = N.new('ShaderNodeTexImage'); tx.image = image(os.path.join(args.tex, 'bark.png'))
    nm = N.new('ShaderNodeTexImage'); nm.image = image(os.path.join(args.tex, 'bark_n.png'), 'Non-Color')
    nmap = N.new('ShaderNodeNormalMap'); nmap.inputs['Strength'].default_value = 0.9
    dk = N.new('ShaderNodeMix'); dk.data_type = 'RGBA'; dk.blend_type = 'MULTIPLY'; dk.inputs['Factor'].default_value = 1.0
    sock(dk, 'B', 'RGBA').default_value = (0.5, 0.46, 0.43, 1)
    Lk.new(tx.outputs['Color'], sock(dk, 'A', 'RGBA')); Lk.new(sock(dk, 'Result', 'RGBA', out=True), bsdf.inputs['Base Color'])
    Lk.new(nm.outputs['Color'], nmap.inputs['Color']); Lk.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Roughness'].default_value = 0.85
    return m

def leaf_material():
    """Fabric-like artificial leaves: vertex colour, a little sheen, light through the blade."""
    m = bpy.data.materials.new('YellowTree_leaves')
    nt = m.node_tree; N = nt.nodes; Lk = nt.links
    out = N.get('Material Output'); bsdf = N.get('Principled BSDF')
    vc = N.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
    Lk.new(vc.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.6
    bsdf.inputs['Specular IOR Level'].default_value = 0.15
    trl = N.new('ShaderNodeBsdfTranslucent')
    dim = N.new('ShaderNodeMix'); dim.data_type = 'RGBA'; dim.blend_type = 'MULTIPLY'; dim.inputs['Factor'].default_value = 1.0
    dim.inputs['B'].default_value = (0.8, 0.62, 0.3, 1)
    Lk.new(vc.outputs['Color'], dim.inputs['A']); Lk.new(dim.outputs['Result'], trl.inputs['Color'])
    mix = N.new('ShaderNodeMixShader'); mix.inputs['Fac'].default_value = 0.25
    Lk.new(bsdf.outputs['BSDF'], mix.inputs[1]); Lk.new(trl.outputs['BSDF'], mix.inputs[2])
    Lk.new(mix.outputs['Shader'], out.inputs['Surface'])
    return m

# ---------------------------------------------------------------- web export (the page's light version)
def cards_for_page():
    """Spray cards for the page: one card per 3-4 neighbouring spurs along each twig and limb, each a small spray
    of fan leaves (atlas cell CELL.ginkgo). Same layout as the red tree's cards."""
    cards = []
    C = V3(0, 0, ZC + (H - ZC) * 0.45)
    lv = np.array([l[0] for l in leaves])
    for b in branches:
        if b['level'] == 0:
            continue
        s = b['s']; L = s[-1]
        t0 = 0.08 if b['level'] >= 2 else (0.55 if b['name'] == 'leader' else 0.45)
        step = 0.27 if b['level'] >= 2 else 0.3
        x = t0 * L + U(0, step)
        while x < L:
            p, tan = at(b['pts'], s, x / L)
            nrm = unit(np.cross(tan, rng.standard_normal(3)))
            up = unit(tan + V3(0, 0, 0.35) + rng.standard_normal(3) * 0.25)
            up = unit(up - nrm * np.dot(up, nrm))
            h = U(0.2, 0.27)
            cards.append((p, nrm, up, h, U(0.9, 1.08), C))
            x += step * U(0.75, 1.25)
    # keep only the cards near kept leaves (so the page's crown has the photo's gaps)
    if len(lv):
        kd = cKDTree(lv)
        d, _ = kd.query(np.array([c[0] + c[2] * c[3] * 0.55 for c in cards]))
        cards = [c for c, dd in zip(cards, d) if dd < 0.16]
    return cards

def web_export(path, top, R):
    P = lambda v: [int(round(v[0] * 100)), int(round(v[2] * 100)), int(round(-v[1] * 100))]
    wood = []
    for b in branches:
        if b['level'] >= 3 or b['s'][-1] < (0.15 if b['level'] <= 1 else 0.8):
            continue
        step = 0.18 if b['level'] <= 1 else 0.3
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
    out = dict(variant=args.variant, top=round(top, 2), crown_radius=round(R, 2), wood=wood, cards=cl,
               counts=dict(branches=len(wood), cards=len(cards)))
    with open(path, 'w') as f:
        json.dump(out, f, separators=(',', ':'))
    print('WEB', path, os.path.getsize(path), json.dumps(out['counts']))

# ---------------------------------------------------------------- scene
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
import mathutils
wood_o = bpy.data.objects.new('YellowTree_wood', tube_mesh('YellowTree_wood'))
wood_o.data.materials.append(bark_material())
leaf_o = bpy.data.objects.new('YellowTree_leaves', leaf_mesh('YellowTree_leaves'))
leaf_o.data.materials.append(leaf_material())
for o in (wood_o, leaf_o):                 # siblings are already turned (limbs, twigs and leaves are built turned)
    sc.collection.objects.link(o)
allv = np.array([l[0] for l in leaves])
R = float(np.max(np.hypot(allv[:, 0], allv[:, 1]))) + 0.06
TOP = float(allv[:, 2].max()) + 0.06
stats = dict(variant=args.variant, H=H, clear=ZC, limbs=len(LIMBS), twigs=len(twigs), leaves=len(leaves),
             crown_radius=round(R, 2), top=round(TOP, 2),
             tris=dict(wood=sum(len(p.vertices) - 2 for p in wood_o.data.polygons), leaves=sum(len(p.vertices) - 2 for p in leaf_o.data.polygons)))
print('STATS', json.dumps(stats))
if args.json:
    with open(args.json, 'w') as f:
        json.dump(stats, f)
if args.web:
    web_export(args.web, TOP, R)

def stage():
    """Morning sun from the photo's left and a little behind (the trunk is lit on its left third); a sky for the shade."""
    w = bpy.data.worlds.new('World'); sc.world = w
    nt = w.node_tree
    bg = nt.nodes.get('Background')
    sky = nt.nodes.new('ShaderNodeTexSky')
    kinds = [e.identifier for e in sky.bl_rna.properties['sky_type'].enum_items]
    sky.sky_type = 'MULTIPLE_SCATTERING' if 'MULTIPLE_SCATTERING' in kinds else 'HOSEK_WILKIE'
    try:
        sky.sun_elevation = math.radians(args.sun_el); sky.sun_rotation = math.radians(args.sun_az); sky.sun_disc = False
    except Exception:
        pass
    nt.links.new(sky.outputs['Color'], bg.inputs['Color']); bg.inputs['Strength'].default_value = args.sky
    sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
    sun.data.energy = args.sun; sun.data.angle = math.radians(0.6); sun.data.color = tuple(float(x) for x in args.sun_color.split(','))
    sc.collection.objects.link(sun)
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, -0.002))
    g = bpy.context.active_object; g.name = 'soil (shadow catcher)'
    g.is_shadow_catcher = True

def aim_sun(az, el):
    to_sun = mathutils.Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
    sc.objects['Sun'].rotation_euler = (-to_sun).to_track_quat('-Z', 'Y').to_euler()

def light_for(cam):
    photo = cam.name == 'photo1'
    sc.objects['Sun'].data.color = tuple(float(x) for x in (args.sun_color if photo else args.view_sun_color).split(','))
    sc.view_settings.exposure = args.exposure if photo else args.view_exposure
    if photo:
        aim_sun(math.radians(args.sun_az), math.radians(args.sun_el))
    else:
        f = cam.matrix_world.to_3x3() @ mathutils.Vector((0, 0, -1))
        aim_sun(math.atan2(-f.y, -f.x) - math.radians(40), math.radians(35 if cam.name != 'top' else 55))

def camera(name, loc, target, lens=26, ortho=None, res=(1100, 1375)):
    cam = bpy.data.cameras.new(name)
    if ortho:
        cam.type = 'ORTHO'; cam.ortho_scale = ortho
    else:
        cam.lens = lens
    cam.sensor_width = 36
    cam.clip_start = 0.05
    o = bpy.data.objects.new(name, cam); sc.collection.objects.link(o)
    o.location = loc
    d = np.array(target, float) - np.array(loc, float)
    o.rotation_euler = mathutils.Vector(d).to_track_quat('-Z', 'Y').to_euler()
    o['res'] = res
    return o

def render_setup(samples, fast=False):
    sc.render.engine = 'CYCLES'
    cy = sc.cycles
    cy.device = 'CPU'; cy.samples = samples; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.03 if not fast else 0.1
    cy.use_denoising = True
    try:
        cy.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    cy.max_bounces = 6; cy.diffuse_bounces = 2; cy.glossy_bounces = 1; cy.transmission_bounces = 2; cy.transparent_max_bounces = 16
    cy.caustics_reflective = False; cy.caustics_refractive = False
    sc.render.threads_mode = 'FIXED'; sc.render.threads = os.cpu_count() or 4
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    sc.view_settings.exposure = args.exposure
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'

def shoot(cam, path, scale=1.0):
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
    # close-up: a leaf mass on the crown's front right, 1.4 m out from it
    LV = np.array([l[0] for l in leaves])
    band = (LV[:, 2] > ZC + 1.0) & (LV[:, 2] < ZC + 2.0)
    j = int(np.argmax(np.where(band, LV[:, 0] - 0.6 * LV[:, 1], -1e9)))
    pc = LV[j]; radial = unit(V3(pc[0], pc[1] - 0.8, 0.0))
    cams = {
        # the photo's own camera (front_mask.json): level, 26 mm equivalent, 1200 x 1600
        'photo1': camera('photo1', tuple(CP), tuple(CP + V3(0, 10, 0)), lens=26, res=(1200, 1600)),
        'q34': camera('q34', (-8.5, -9.5, 2.2), (0, 0, TOP * 0.5), lens=30),
        'q34_back': camera('q34_back', (9.0, 9.0, 2.2), (0, 0, TOP * 0.5), lens=30),
        'elev_front': camera('elev_front', (0, -40, span / 2), (0, 0, span / 2), ortho=span),
        'elev_side': camera('elev_side', (40, 0, span / 2), (0, 0, span / 2), ortho=span),
        'top': camera('top', (0, 0, 40), (0, 0.0001, 0), ortho=2 * R * 1.12, res=(1200, 1200)),
        'close_leaves': camera('close_leaves', tuple(pc + radial * 1.4 + V3(0, 0, -0.25)), tuple(pc - radial * 0.15), lens=50, res=(1200, 1000)),
        'close_crown': camera('close_crown', (1.2, -3.4, 2.0), (0.2, 0.0, ZC + 0.4), lens=30, res=(1000, 1200)),
    }
    if args.preview:
        render_setup(16, fast=True)
        for k in (args.shots.split(',') if args.shots else ('photo1', 'elev_front', 'top')):
            light_for(cams[k]); shoot(cams[k], os.path.join(args.out, f'pre_{k}.png'), 0.5)
    if args.final:
        render_setup(args.samples)
        for k in (args.shots.split(',') if args.shots else cams.keys()):
            light_for(cams[k]); shoot(cams[k], os.path.join(args.out, f'{k}.png'))

if args.blend:
    bpy.ops.wm.save_as_mainfile(filepath=args.blend)
