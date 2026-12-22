"""The red show tree of Wonder Garden 2026 ("Maple Tree (S)" in the as-built legend), built in Blender.

The shape is read from a site photo of the tree taken from the front (upload 7825a418, 20 Dec 2026, 07:52), with the
camera worked out from the scene: phone held level about 0.4 m above the planter soil (1.5 m above the
ground, the soil being 1.085 m up), 3.3 m in front of the trunk, 26 mm equivalent lens. The scale comes
from the planter top and the hanging pots (taken as 0.35-0.40 m wide). So every size below is an ESTIMATE
of about +-20 %, not a measurement:
  the trunk splits in two about 0.55 m above the soil, each stem splits into limbs at about 1.25 m;
  nine limbs, one of them a leader to the top (about 4.5 m above the soil; the photo cuts the top off);
  the crown spreads about 1.6 m to the photo's left and 1.1 m to its right; the trunk is about 0.14 m thick.
Limbs that face away from the camera cannot be seen in any photo: the three at the back are inferred.
Depth, which one photo cannot give: each red part of the photo is put at the depth of the limb nearest to it
in the photo, so the plumes run along the limbs in 3D as the photo of the second red tree shows them.
Foliage: plumes of small red florets along the limbs and side branches, wiry bare twig tips. The renders
build every plume in 3D from pompons (balls of florets about 4-7 cm across, as the close-up photos show);
the page gets the light version with flat plume cards (textures.py, --web).

usage (Blender as a Python module, bpy 5.0):
  python build_red_tree.py --tex DIR --out DIR [--variant 0] [--preview] [--final --shots a,b] [--cards] [--web FILE]
"""
import bpy  # must come before bmesh / mathutils
import argparse, json, math, os, sys, time
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument('--tex', required=True)
ap.add_argument('--out', required=True)
ap.add_argument('--variant', type=int, default=0)       # 0 = the photographed tree; 1.. = siblings for the other planters
ap.add_argument('--H', type=float, default=4.5)          # top of the leader's plume above the soil, metres (estimate)
ap.add_argument('--fork1', type=float, default=0.55)     # trunk splits in two (estimate)
ap.add_argument('--fork2', type=float, default=1.07)     # the left stem splits into limbs (estimate)
ap.add_argument('--preview', action='store_true')
ap.add_argument('--final', action='store_true')
ap.add_argument('--shots', default='')
ap.add_argument('--samples', type=int, default=64)
ap.add_argument('--exposure', type=float, default=0.85)
ap.add_argument('--sun', type=float, default=4.0)
ap.add_argument('--sky', type=float, default=0.3)
# the photo's light (07:52, 20 Dec): a low warm sun from the photo's left, a little behind the tree (trunk lit on
# its left side, the crown's camera side partly in shade); chosen by comparing renders with the photo region by region
ap.add_argument('--sun-az', type=float, default=160)     # azimuth, degrees from +x (photo right) toward +y (away from camera)
ap.add_argument('--sun-el', type=float, default=15)
ap.add_argument('--sun-color', default='1,0.82,0.66')
ap.add_argument('--glb', default='')
ap.add_argument('--blend', default='')
ap.add_argument('--json', default='')
ap.add_argument('--web', default='')        # write the light version for the page (JSON, page axes)
ap.add_argument('--cards', action='store_true')   # render the page's flat plume cards instead of the 3D pompons
args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])

rng = np.random.default_rng(1000 + args.variant)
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

# ---------------------------------------------------------------- skeleton
H, F1, F2 = args.H, args.fork1, args.fork2
branches = []          # dict(pts, s, radii, level, segs, name)

def add_branch(pts, r0, r1, level, segs, taper=1.0, name=''):
    s = arclen(pts)
    t = s / s[-1]
    radii = r1 + (r0 - r1) * (1 - t) ** taper
    branches.append(dict(pts=pts, s=s, radii=radii, level=level, segs=segs, name=name))
    return branches[-1]

# variant 0 is the photographed tree; siblings turn the whole plan and vary each limb a little
spin = 0.0 if args.variant == 0 else U(0, 2 * math.pi)
jit = (lambda a, b: 0.0) if args.variant == 0 else U
# Read off the front photo with its camera (image x, y of the 1200 x 1000 crop -> metres, at the trunk's depth):
#   left stem leans about 27 degrees to the photo's left and splits at about 1.07 m (image 530, 570);
#   limb A ends near (-1.6, 1.9 m), limb E runs almost level at about 1.1 m to x -1.2, limb B leaves the top
#   of the photo at (-0.8, 2.7 m); the right stem goes straight up as the leader; limb C leaves the photo's
#   top at (+0.66, 2.64 m), limb D ends near (+0.96, 2.36 m). Everything above 2.7 m is outside the photo.
# The photo gives no depth: the limbs it shows are spread around the trunk (E and D toward the camera, B and C
# away from it) so that, with the inferred front and back limbs, the crown is about as deep as it is wide.
# limbs: (name, stem, height on the right stem, azimuth deg, angle from vertical at base / at tip deg, length m)
LIMBS = [
    ('A long left',   'L', None, 180, 60, 55, 1.5),
    ('E low left',    'L', None, 225, 80, 93, 1.1),
    ('B up left',     'L', None, 160, 20, 14, 3.0),
    ('F back left',   'L', None, 120, 30, 20, 2.5),
    ('C up right',    'R', 1.5, 15, 30, 18, 2.8),
    ('D right',       'R', 1.33, 320, 44, 36, 1.75),
    ('H front',       'R', 1.4, 270, 50, 42, 1.0),
    ('G back right',  'R', 1.6, 55, 32, 22, 2.4),
    ('K back',        'R', 1.9, 85, 40, 30, 1.8),
]
PENDANT = {'A long left': 0.11, 'E low left': 0.11, 'D right': 0.11, 'H front': 0.1, 'K back': 0.14, 'C up right': 0.22, 'B up left': 0.3}
# trunk to the first fork; the right stem carries on as the leader; the left stem splits into four limbs
trunk = add_branch(catmull([V3(0, 0, -0.1), V3(0.0, 0.0, F1 * 0.5), V3(0, 0, F1 + 0.05)], 0.05), 0.072, 0.066, 0, 24, taper=1.0, name='trunk')
fl = np.clip(1 - (trunk['pts'][:, 2] + 0.1) / 0.32, 0, 1)
trunk['radii'] = trunk['radii'] * (1 + 0.5 * fl ** 2)          # root flare
azL = math.radians(190 + jit(-10, 10)) + spin
thL = math.radians(27 + jit(-5, 5))
SL = V3(0, 0, F1 - 0.05) + dir_from(thL, azL) * ((F2 - F1 + 0.05) / math.cos(thL))
add_branch(catmull([V3(0, 0, F1 - 0.08), V3(0, 0, F1 - 0.05) + dir_from(thL, azL) * 0.25, SL, SL + dir_from(thL * 0.6, azL) * 0.08], 0.04), 0.055, 0.046, 0, 20, name='stem L')
lead_top = H - 0.2
wob = lambda: V3(U(-0.05, 0.05), U(-0.05, 0.05), 0)
leader = add_branch(catmull([V3(0, 0, F1 - 0.08), V3(0.01, 0, 1.0), V3(0.0, 0.01, 1.6) + wob() * 0.4, V3(0, 0, 2.4) + wob(), V3(0, 0, 3.3) + wob(), V3(0, 0, lead_top) + wob()], 0.05),
                    0.058, 0.01, 1, 16, taper=0.8, name='leader')
def on_leader(z):
    i = int(np.argmin(np.abs(leader['pts'][:, 2] - z)))
    return leader['pts'][i], float(leader['radii'][i])

limbs = [leader]
for (name, stem, zr, azd, th0d, th1d, L) in LIMBS:
    if args.variant and rng.uniform() < 0.12:
        continue                                            # siblings sometimes lack a limb
    az = math.radians(azd + jit(-14, 14)) + spin
    th0, th1 = math.radians(th0d + jit(-6, 6)), math.radians(th1d + jit(-6, 6))
    L *= 1 + jit(-0.12, 0.12)
    if stem == 'L':
        p0, r0 = SL + V3(0, 0, U(-0.03, 0.05)), 0.04
    else:
        p0, rl = on_leader(zr + jit(-0.15, 0.15)); r0 = min(0.04, rl * 0.85)
    wig = lambda: V3(U(-1, 1), U(-1, 1), U(-0.5, 0.5)) * 0.03 * L
    p1 = p0 + dir_from(th0, az) * L * 0.36
    p2 = p1 + dir_from((th0 + th1) / 2, az + U(-0.06, 0.06)) * L * 0.34 + wig()
    p3 = p2 + dir_from(th1, az + U(-0.08, 0.08)) * L * 0.30 + wig()
    lb = add_branch(catmull([p0 - dir_from(th0, az) * 0.06, p0, p1, p2, p3], 0.05), r0, 0.01, 1, 14, taper=0.85, name=name)
    limbs.append(lb)

def wire(p, d, L, r0=0.0045):
    """A wiry bare twig tip, as the photos show beyond the plumes."""
    d = unit(d + V3(U(-0.25, 0.25), U(-0.25, 0.25), U(-0.1, 0.25)))
    q1 = p + d * L * 0.5 + V3(U(-0.03, 0.03), U(-0.03, 0.03), U(-0.02, 0.03))
    q2 = q1 + unit(d + V3(U(-0.3, 0.3), U(-0.3, 0.3), U(-0.1, 0.2))) * L * 0.5
    add_branch(catmull([p, q1, q2], 0.04), r0, 0.0015, 4, 4)

# ---------------------------------------------------------------- the thin flowering branches
# Grown by space colonisation (Runions et al. 2007) from the limbs toward attraction points. In front of
# the photo's camera the points come from the photo itself: each red pixel of the crown silhouette
# (front_mask.png) is pushed out along its camera ray to a depth around the trunk's plane, so the model
# seen from that camera has its flowers where the photo has them. Above the photo's top edge and outside
# its frame the points fill a plausible envelope instead (inferred, not seen).
from PIL import Image as _Image
from scipy.spatial import cKDTree
here = os.path.dirname(os.path.abspath(__file__))
MASK = np.asarray(_Image.open(os.path.join(here, 'front_mask.png')).convert('L')) > 127
CAM = json.load(open(os.path.join(here, 'front_mask.json')))
CP = np.array(CAM['position']); FPX, CXP, CYP = CAM['f_px'], CAM['cx'], CAM['cy']

def project(P):
    """World points -> photo pixels (u right, v down) of the 1200 x 1600 frame; depth along +Y."""
    P = np.atleast_2d(P); d = P - CP
    dep = d[:, 1]
    return CXP + FPX * d[:, 0] / dep, CYP - FPX * d[:, 2] / dep, dep

def in_photo(u, v):
    return (u >= 0) & (u < 1200) & (v >= 0) & (v < 1000)

def mask_at(u, v, grow=0):
    ui = np.clip(u.astype(int), 0, 1199); vi = np.clip(v.astype(int), 0, 999)
    m = MASK if grow == 0 else MASK_GROWN
    return m[vi, ui]

from scipy import ndimage as _nd
MASK_GROWN = _nd.binary_dilation(MASK, iterations=8)
MASK_ATTR = _nd.binary_erosion(MASK, iterations=4)    # keep the branch ends inside, the plumes reach the edge
MASK_HULL = _nd.binary_erosion(MASK, iterations=4)    # pompon centres 4 px inside: their 4-7 cm reach the photo's edge

def _turn(P, a):
    """Turn points about the vertical axis (the siblings are turned copies of the photographed tree)."""
    ca, sa = math.cos(a), math.sin(a)
    P = np.atleast_2d(P).copy(); x = P[:, 0] * ca - P[:, 1] * sa; y = P[:, 0] * sa + P[:, 1] * ca
    P[:, 0], P[:, 1] = x, y
    return P

def _limb_samples():
    """Points every 4 cm along every limb, in the photo's frame (siblings turned back)."""
    pts = []
    for lb in limbs:
        P, s_ = np.asarray(lb['pts']), lb['s']
        for x in np.arange(0.05, s_[-1], 0.04):
            pts.append(at(P, s_, x / s_[-1])[0])
    return _turn(np.array(pts), -spin)

def attraction_points(n_photo, n_env):
    """Where the flowering twigs grow to. In the photo's frame: each red pixel of the crown, put at the depth of
    the limb nearest to it in the photo (one of the nearest when several limbs pass close, as front and back
    limbs do), so the plumes follow the limbs in 3D the way the photos of both red trees show them. Above and
    beside the photo: around the limbs' own continuation (inferred)."""
    pts = []
    LP = _limb_samples()
    lu, lv, ld = project(LP)
    lok = ld > 0.5
    vy, ux = np.nonzero(MASK_ATTR)
    pick = rng.choice(len(ux), size=n_photo, replace=False)
    for i in pick:
        u, v = ux[i] + rng.uniform(-0.5, 0.5), vy[i] + rng.uniform(-0.5, 0.5)
        d2 = np.where(lok, (lu - u) ** 2 + (lv - v) ** 2, np.inf)
        m = d2.min()
        cand = np.nonzero(d2 <= max(m * 1.7, m + 400.0))[0]
        j = cand[int(rng.integers(len(cand)))]
        y = LP[j, 1] + rng.normal(0.0, 0.16)
        ray = unit(np.array([(u - CXP) / FPX, 1.0, (CYP - v) / FPX]))
        t = (y - CP[1]) / ray[1]
        P = CP + ray * t
        if P[2] > 0.65:
            pts.append(P)
    # outside the photo's frame: around the limbs' continuation, as plume arms
    inph = in_photo(lu, lv) & lok
    cand = np.nonzero(~inph)[0]
    k = 0
    while k < n_env and len(cand):
        j = cand[int(rng.integers(len(cand)))]
        P = LP[j] + unit(rng.standard_normal(3)) * min(abs(rng.normal(0.0, 0.2)), 0.5)
        u, v, dep = project(P)
        if in_photo(u, v)[0] and dep[0] > 0.5:
            continue                                       # inside the photo the photo decides
        pts.append(P); k += 1
    return np.array(pts)

def colonise(seed_nodes, attr, step=0.06, di=0.55, dk=0.13, iters=140):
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
        added = 0
        for n, vecs in grow.items():
            d = unit(np.sum([unit(v) for v in vecs], axis=0) + V3(0, 0, -0.12))
            q = nodes[n] + d * step
            nodes.append(q); parent.append(n); added += 1
        tree = cKDTree(np.array(nodes))
        hit = tree.query_ball_point(attr[idx], dk)
        for j, hl in zip(idx, hit):
            if hl:
                alive[j] = False
        if added == 0:
            break
    return np.array(nodes), np.array(parent), fixed

seed, seed_r = [], []
for lb in limbs:
    L = lb['s'][-1]
    x = 0.12 if lb['name'] != 'leader' else 0.55
    while x < L:
        p, _ = at(lb['pts'], lb['s'], x / L)
        seed.append(p); seed_r.append(float(np.interp(x / L, lb['s'] / L, lb['radii'])))
        x += 0.08
ATTR = attraction_points(1500, 450)
_spin = _turn
if spin:
    ATTR = _spin(ATTR, spin)
nodes, parent, nfix = colonise(seed, ATTR)
# chains: follow each new node's heaviest child; other children start new chains
kids = [[] for _ in nodes]
for i in range(nfix, len(nodes)):
    kids[parent[i]].append(i)
size = np.ones(len(nodes))
for i in range(len(nodes) - 1, nfix - 1, -1):
    if parent[i] >= 0:
        size[parent[i]] += size[i]
rad = np.full(len(nodes), 0.0028)
for i in range(len(nodes) - 1, nfix - 1, -1):          # pipe model, children before parents
    ch = kids[i]
    if ch:
        rad[i] = min(0.016, (np.sum(rad[ch] ** 2.3) + 0.0028 ** 2.3) ** (1 / 2.3))
sc_branches = []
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
    r0 = float(min(rad[i] * 1.1, seed_r[parent[i]] * 0.7 if parent[i] < nfix else rad[i] * 1.1))
    b_ = add_branch(pts, max(0.0035, r0), 0.0022, lvl, 6 if lvl == 2 else 5)
    sc_branches.append(b_)
    if rng.uniform() < 0.35:
        wire(pts[-1], unit(pts[-1] - pts[-2]), U(0.08, 0.2), 0.0028)
for lb in limbs:
    if lb['name'] != 'E low left':
        wire(lb['pts'][-1], unit(lb['pts'][-1] - lb['pts'][-2]), U(0.15, 0.3))
print('GROW', json.dumps(dict(attraction=len(ATTR), nodes=int(len(nodes) - nfix), chains=len(sc_branches))))

# ---------------------------------------------------------------- foliage plumes
cards = []      # (centre, normal, up, half size, tile, tint, branch point)
C = V3(0, 0, F2 + (H - F2) * 0.5)
def place_along(b, t0, t1, step, size, jitter):
    s = b['s']; L = s[-1]
    x = t0 * L + U(0, step)
    while x < t1 * L:
        p, tan = at(b['pts'], s, x / L)
        rr = unit(np.cross(tan, rng.standard_normal(3)))
        c = p + rr * U(0, jitter) + tan * U(-0.02, 0.02)
        nrm = unit(np.cross(tan, rng.standard_normal(3)))
        up = unit(tan - nrm * np.dot(tan, nrm))
        a = U(-0.45, 0.45)                         # the plume runs roughly along its branch
        side = np.cross(nrm, up)
        up = unit(up * math.cos(a) + side * math.sin(a))
        h = size * U(0.85, 1.15) / 2
        cards.append((c, nrm, up, h, int(rng.integers(4)), U(0.92, 1.1), p))
        x += step * U(0.75, 1.25)

def pendants(b, step, t0=0.2, t1=0.96):
    """Plumes hanging below a limb, as the photo shows under the flatter limbs (some 0.4-0.6 m long)."""
    s = b['s']; L = s[-1]
    x = t0 * L + U(0, step)
    while x < t1 * L:
        p, tan = at(b['pts'], s, x / L)
        up = unit(V3(U(-0.25, 0.25), U(-0.25, 0.25), -1.0) + tan * U(-0.2, 0.2))
        nrm = unit(np.cross(up, rng.standard_normal(3)))
        h = U(0.42, 0.62) / 2
        cards.append((p + V3(0, 0, -0.02), nrm, up, h, int(rng.integers(4)), U(0.9, 1.08), p))
        x += step * U(0.7, 1.3)

for b in branches:
    lv = b['level']
    if lv == 1:
        place_along(b, 0.3 if b['name'] == 'leader' else 0.2, 0.98, 0.11, 0.42, 0.05)
        if b['name'] in PENDANT:
            pendants(b, PENDANT[b['name']] * 1.6)
    elif lv == 2:
        place_along(b, 0.05, 1.0, 0.075, 0.32, 0.03)
    elif lv == 3:
        place_along(b, 0.1, 1.0, 0.08, 0.28, 0.03)
# a card the front photo shows as sky cannot be there: it would be seen against the sky from that camera
def _probe(c, k):
    side = unit(np.cross(c[2], c[1]))
    mid = c[0] + c[2] * c[3] * 0.55
    return mid + side * c[3] * 0.45 * k
out_count = np.zeros(len(cards), int)
inside = np.zeros(len(cards), bool)
for k in (-1, 0, 1):
    u_, v_, d_ = project(_spin(np.array([_probe(c, k) for c in cards]), -spin))
    ins = in_photo(u_, v_) & (d_ > 0.5)
    inside |= ins
    out_count += (ins & ~mask_at(u_, v_, grow=1)).astype(int)
veto = inside & (out_count >= 1)
cards = [c for c, x in zip(cards, veto) if not x or rng.uniform() < 0.08]
print('VETO', int(veto.sum()), 'kept', len(cards))

stats = dict(variant=args.variant, branches=len(branches), limbs=len(limbs), cards=len(cards), H=H, fork1=F1, fork2=F2)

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
        tip = len(verts)          # close the tip with a point
        verts.append(P[-1] + T[-1] * R[-1] * 1.5); uvs.append((0.5, b['s'][-1] / 1.1 + 0.02))
        last = base + (len(P) - 1) * (segs + 1)
        for j in range(segs):
            faces.append((last + j, last + j + 1, tip))
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    uv = me.uv_layers.new(name='UVMap')
    loops_v = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', loops_v)
    uv.data.foreach_set('uv', np.array(uvs, float)[loops_v].ravel())
    me.shade_smooth() if hasattr(me, 'shade_smooth') else None
    for p in me.polygons:
        p.use_smooth = True
    return me

def card_mesh(name):
    verts, faces, uvs, cols, nrms = [], [], [], [], []
    quads = []
    for (c, nrm, up, h, tile, tint, bp) in cards:
        quads.append((c, nrm, up, h, tile, tint, bp))
        quads.append((c, unit(np.cross(up, nrm)), up, h * 0.92, (tile + 1) % 4, tint * 0.97, bp))
    for (c, nrm, up, h, tile, tint, bp) in quads:
        side = unit(np.cross(up, nrm))
        k = len(verts)
        # the stem enters at the bottom of each tile: shift the card so its lower edge is near the branch
        cc = c + up * h * 0.55
        for (sx, sy) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            verts.append(cc + side * sx * h + up * sy * h)
        faces.append((k, k + 1, k + 2, k + 3))
        col, row = tile % 2, tile // 2
        u0, v0, e = col * 0.5, 1 - (row + 1) * 0.5, 0.004
        uvs += [(u0 + e, v0 + e), (u0 + 0.5 - e, v0 + e), (u0 + 0.5 - e, v0 + 0.5 - e), (u0 + e, v0 + 0.5 - e)]
        # shading normal: mostly away from the plume's own branch, some from the crown centre (soft, volumetric light)
        sn = unit(nrm * 0.25 + unit(cc - bp) * 0.45 + unit(cc - C) * 0.3)
        for _ in range(4):
            cols.append((tint, tint, tint, 1.0)); nrms.append(tuple(sn))
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    uv = me.uv_layers.new(name='UVMap')
    loops_v = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', loops_v)
    uv.data.foreach_set('uv', np.array(uvs, float)[loops_v].ravel())
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    ca.data.foreach_set('color', np.array(cols, float).ravel())
    me.color_attributes.active_color = ca
    for p in me.polygons:
        p.use_smooth = True
    me.normals_split_custom_set_from_vertices(nrms)
    return me

# ---------------------------------------------------------------- 3D plumes for the renders
# Close-ups (d_foliage, the night as-built photo) show each plume as a mass of round pompons about 4-7 cm
# across, each a ball of small ruffled florets, with a few bare twig tips. For the renders every plume card
# becomes such a mass in 3D: six pompon shapes (a ball of 17 florets of 11 rounded petals over a dark core),
# instanced over the plume's volume. Florets use the colours measured from the photo (textures.py).
def _lin(hexs):
    c = np.array([int(hexs[i:i + 2], 16) for i in (1, 3, 5)]) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)

FLORET_LIN = [_lin(h) for h in ('#ea2a3a', '#e02436', '#f2404a', '#d01c30', '#bc1428', '#f45656', '#e6303f')]

def pompon_mesh(name, rp, seed):
    import bmesh
    r = np.random.default_rng(seed)
    bm = bmesh.new()
    col = bm.loops.layers.float_color.new('Col')
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=rp * 0.62)
    dark = FLORET_LIN[4] * 0.6
    for f in bm.faces:
        for lp in f.loops:
            lp[col] = (*dark, 1.0)
    ga = math.pi * (3 - math.sqrt(5)); dirs = []
    for k in range(44):          # floret directions: a Fibonacci sphere without the bottom, where the twig enters
        z = 1 - 2 * (k + 0.5) / 44; rr = math.sqrt(1 - z * z)
        if z > -0.5:
            dirs.append(np.array([rr * math.cos(ga * k), rr * math.sin(ga * k), z]))
    for i in r.choice(len(dirs), size=17, replace=False):
        d = unit(dirs[i] + r.normal(0, 0.12, 3))
        e1 = unit(np.cross(d, [0.37, 0.61, 0.7])); e2 = np.cross(d, e1)
        rf = rp * r.uniform(0.5, 0.66)
        p = d * rp * r.uniform(0.85, 1.05)
        base = FLORET_LIN[int(r.integers(len(FLORET_LIN)))] * r.uniform(0.9, 1.08)
        def petal(phi, rad, lift, half):
            # a rounded, slightly ruffled petal: a fan from its base to five points on a round outer edge
            b = p - d * 0.12 * rf
            edge = []
            for a_, k_ in ((-1.0, 0.62), (-0.6, 0.9), (0.0, 1.0), (0.6, 0.9), (1.0, 0.62)):
                ang = phi + a_ * half
                edge.append(p + (math.cos(ang) * e1 + math.sin(ang) * e2) * rad * k_ + d * (lift * k_ + r.normal(0, 0.08) * rf))
            vs = [bm.verts.new(tuple(v)) for v in [b] + edge]
            for j in range(1, 5):
                f = bm.faces.new((vs[0], vs[j], vs[j + 1]))
                for lp, sh in zip(f.loops, (0.72, 0.94 + 0.03 * j, 0.94 + 0.03 * (j + 1))):
                    lp[col] = (*(base * min(sh, 1.06)), 1.0)
        a0 = r.uniform(0, 2 * math.pi)
        for k in range(6):
            petal(a0 + 2 * math.pi * k / 6 + r.normal(0, 0.12), rf, 0.3 * rf, 0.55)
        for k in range(5):
            petal(a0 + math.pi / 6 + 2 * math.pi * k / 5 + r.normal(0, 0.15), rf * 0.66, 0.55 * rf, 0.62)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return me

def floret_material():
    m = bpy.data.materials.new('RedTree_florets')
    nt = m.node_tree; N = nt.nodes; Lk = nt.links
    out = N.get('Material Output'); bsdf = N.get('Principled BSDF')
    ca = N.new('ShaderNodeVertexColor'); ca.layer_name = 'Col'
    ti = N.new('ShaderNodeAttribute'); ti.attribute_type = 'INSTANCER'; ti.attribute_name = 'tint'
    mul = N.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs['Factor'].default_value = 1.0
    Lk.new(ca.outputs['Color'], sock(mul, 'A', 'RGBA')); Lk.new(ti.outputs['Fac'], sock(mul, 'B', 'RGBA'))
    res = sock(mul, 'Result', 'RGBA', out=True)
    Lk.new(res, bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.6
    bsdf.inputs['Specular IOR Level'].default_value = 0.12
    trl = N.new('ShaderNodeBsdfTranslucent')      # thin fabric petals glow where the sun is behind them
    dim = N.new('ShaderNodeMix'); dim.data_type = 'RGBA'; dim.blend_type = 'MULTIPLY'; dim.inputs['Factor'].default_value = 1.0
    sock(dim, 'B', 'RGBA').default_value = (0.75, 0.5, 0.45, 1)
    Lk.new(res, sock(dim, 'A', 'RGBA')); Lk.new(sock(dim, 'Result', 'RGBA', out=True), trl.inputs['Color'])
    mix = N.new('ShaderNodeMixShader'); mix.inputs['Fac'].default_value = 0.32
    Lk.new(bsdf.outputs['BSDF'], mix.inputs[1]); Lk.new(trl.outputs['BSDF'], mix.inputs[2])
    Lk.new(mix.outputs['Shader'], out.inputs['Surface'])
    return m

def pompon_object(name):
    """Every plume card as a mass of pompons in 3D, instanced with geometry nodes."""
    mat = floret_material()
    shapes = bpy.data.collections.new(name + '_shapes')
    sizes = (0.022, 0.025, 0.028, 0.022, 0.025, 0.028)
    tris = []
    for i, rp in enumerate(sizes):
        o = bpy.data.objects.new(f'{name}_shape{i}', pompon_mesh(f'{name}_shape{i}', rp, 77 + i))
        o.data.materials.append(mat); shapes.objects.link(o)
        tris.append(sum(len(pl.vertices) - 2 for pl in o.data.polygons))
    P, ROT, SCL, VAR, TINT = [], [], [], [], []
    for (c, nrm, up, h, tile, tint, bp) in cards:
        side = unit(np.cross(up, nrm))
        cc = c + up * h * 0.5
        n = int(round(30 * (h / 0.17) ** 2))
        got = np.zeros((0, 3)); tries = 0
        while len(got) < n and tries < 5 * n:
            tries += 1
            d = unit(rng.standard_normal(3)); r_ = U(0, 1) ** 0.3
            q = cc + (up * d[0] * 0.95 * h + side * d[1] * 0.7 * h + nrm * d[2] * 0.7 * h) * r_
            if len(got) and np.min(np.sum((got - q) ** 2, 1)) < 0.03 ** 2:
                continue
            got = np.vstack([got, q])
        for q in got:
            o_ = unit(unit(q - cc) * 0.75 + up * 0.25)
            qq = mathutils.Vector(tuple(o_)).to_track_quat('Z', 'Y') @ mathutils.Quaternion((0, 0, 1), U(0, 2 * math.pi))
            P.append(q); ROT.append(tuple(qq.to_euler('XYZ'))); SCL.append(U(0.8, 1.2))
            VAR.append(int(rng.integers(len(sizes)))); TINT.append(tint * U(0.9, 1.1))
    # a pompon the photo's camera would see against the sky cannot be there (the tree's visual hull)
    P = np.array(P); u_, v_, d_ = project(_spin(P, -spin))
    keep = ~(in_photo(u_, v_) & (d_ > 0.5) & ~MASK_HULL[np.clip(v_.astype(int), 0, 999), np.clip(u_.astype(int), 0, 1199)])
    print('HULL removed', int((~keep).sum()), 'of', len(P))
    P = P[keep]; ROT = [r_ for r_, k_ in zip(ROT, keep) if k_]; SCL = [x_ for x_, k_ in zip(SCL, keep) if k_]
    VAR = [x_ for x_, k_ in zip(VAR, keep) if k_]; TINT = [x_ for x_, k_ in zip(TINT, keep) if k_]
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(P)); me.vertices.foreach_set('co', np.array(P, np.float32).ravel())
    for nm_, typ, vals in (('rot', 'FLOAT_VECTOR', np.array(ROT, np.float32)), ('scl', 'FLOAT', np.array(SCL, np.float32)),
                           ('var', 'INT', np.array(VAR, np.int32)), ('tint', 'FLOAT', np.array(TINT, np.float32))):
        a = me.attributes.new(nm_, typ, 'POINT')
        a.data.foreach_set('vector' if typ == 'FLOAT_VECTOR' else 'value', vals.ravel())
    ob = bpy.data.objects.new(name, me)
    ng = bpy.data.node_groups.new(name + '_instances', 'GeometryNodeTree')
    ng.interface.new_socket(name='Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    ng.interface.new_socket(name='Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    N, L = ng.nodes, ng.links
    gi, go = N.new('NodeGroupInput'), N.new('NodeGroupOutput')
    iop, ci = N.new('GeometryNodeInstanceOnPoints'), N.new('GeometryNodeCollectionInfo')
    ci.inputs['Collection'].default_value = shapes
    ci.inputs['Separate Children'].default_value = True; ci.inputs['Reset Children'].default_value = True
    def named(n_, t_):
        x = N.new('GeometryNodeInputNamedAttribute'); x.data_type = t_; x.inputs['Name'].default_value = n_; return x
    e2r = N.new('FunctionNodeEulerToRotation')
    L.new(gi.outputs['Geometry'], iop.inputs['Points']); L.new(ci.outputs[0], iop.inputs['Instance'])
    iop.inputs['Pick Instance'].default_value = True
    L.new(named('var', 'INT').outputs['Attribute'], iop.inputs['Instance Index'])
    L.new(named('rot', 'FLOAT_VECTOR').outputs['Attribute'], e2r.inputs[0]); L.new(e2r.outputs[0], iop.inputs['Rotation'])
    L.new(named('scl', 'FLOAT').outputs['Attribute'], iop.inputs['Scale'])
    L.new(iop.outputs['Instances'], go.inputs['Geometry'])
    ob.modifiers.new('instances', 'NODES').node_group = ng
    print('POMPONS', len(P), 'tris per pompon', tris)
    return ob, len(P) * int(np.mean(tris))

def image(path, colorspace='sRGB'):
    im = bpy.data.images.load(path, check_existing=True)
    im.colorspace_settings.name = colorspace
    return im

def sock(node, name, kind, out=False):
    """A mix node has one socket of each name per data type: pick the one of this type."""
    return next(x for x in (node.outputs if out else node.inputs) if x.name == name and x.type == kind)

def bark_material():
    m = bpy.data.materials.new('RedTree_bark')
    nt = m.node_tree; N = nt.nodes; Lk = nt.links
    bsdf = N.get('Principled BSDF')
    tx = N.new('ShaderNodeTexImage'); tx.image = image(os.path.join(args.tex, 'bark.png'))
    nm = N.new('ShaderNodeTexImage'); nm.image = image(os.path.join(args.tex, 'bark_n.png'), 'Non-Color')
    nmap = N.new('ShaderNodeNormalMap'); nmap.inputs['Strength'].default_value = 1.2
    dk = N.new('ShaderNodeMix'); dk.data_type = 'RGBA'; dk.blend_type = 'MULTIPLY'; dk.inputs['Factor'].default_value = 1.0
    sock(dk, 'B', 'RGBA').default_value = (0.56, 0.44, 0.34, 1)
    Lk.new(tx.outputs['Color'], sock(dk, 'A', 'RGBA')); Lk.new(sock(dk, 'Result', 'RGBA', out=True), bsdf.inputs['Base Color'])
    Lk.new(nm.outputs['Color'], nmap.inputs['Color']); Lk.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Roughness'].default_value = 0.86
    return m

def leaf_material():
    m = bpy.data.materials.new('RedTree_leaves')
    nt = m.node_tree; N = nt.nodes; Lk = nt.links
    out = N.get('Material Output'); bsdf = N.get('Principled BSDF')
    tx = N.new('ShaderNodeTexImage'); tx.image = image(os.path.join(args.tex, 'clusters.png')); tx.interpolation = 'Cubic'
    tx.image.alpha_mode = 'STRAIGHT'
    at_ = N.new('ShaderNodeVertexColor'); at_.layer_name = 'Col'
    mul = N.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs['Factor'].default_value = 1.0
    Lk.new(tx.outputs['Color'], mul.inputs['A']); Lk.new(at_.outputs['Color'], mul.inputs['B'])
    Lk.new(mul.outputs['Result'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.72
    bsdf.inputs['Specular IOR Level'].default_value = 0.08
    trl = N.new('ShaderNodeBsdfTranslucent')
    dim = N.new('ShaderNodeMix'); dim.data_type = 'RGBA'; dim.blend_type = 'MULTIPLY'; dim.inputs['Factor'].default_value = 1.0
    dim.inputs['B'].default_value = (0.55, 0.5, 0.5, 1)
    Lk.new(mul.outputs['Result'], dim.inputs['A']); Lk.new(dim.outputs['Result'], trl.inputs['Color'])
    mix = N.new('ShaderNodeMixShader'); mix.inputs['Fac'].default_value = 0.22
    Lk.new(bsdf.outputs['BSDF'], mix.inputs[1]); Lk.new(trl.outputs['BSDF'], mix.inputs[2])
    tr = N.new('ShaderNodeBsdfTransparent')
    mx2 = N.new('ShaderNodeMixShader')
    Lk.new(tx.outputs['Alpha'], mx2.inputs['Fac']); Lk.new(tr.outputs['BSDF'], mx2.inputs[1]); Lk.new(mix.outputs['Shader'], mx2.inputs[2])
    Lk.new(mx2.outputs['Shader'], out.inputs['Surface'])
    return m

# fresh scene
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
import mathutils
wood = bpy.data.objects.new('RedTree_wood', tube_mesh('RedTree_wood'))
wood.data.materials.append(bark_material())
if args.cards:
    leaves = bpy.data.objects.new('RedTree_leaves', card_mesh('RedTree_leaves'))
    leaves.data.materials.append(leaf_material()); leaf_tris = 2 * len(leaves.data.polygons)
else:
    leaves, leaf_tris = pompon_object('RedTree_florets')
for o in (wood, leaves):
    sc.collection.objects.link(o)
allv = np.array([c[0] for c in cards])
stats['extent_xy'] = [round(float(allv[:, 0].min()), 2), round(float(allv[:, 0].max()), 2), round(float(allv[:, 1].min()), 2), round(float(allv[:, 1].max()), 2)]
stats['top'] = round(float(allv[:, 2].max()), 2)
stats['tris'] = dict(wood=sum(len(p.vertices) - 2 for p in wood.data.polygons), leaves=leaf_tris)
print('STATS', json.dumps(stats))

# ---------------------------------------------------------------- stage, light, cameras

def stage():
    """Morning sun from the photo's left (see --sun-az); a sky for the shade."""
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
    to_sun = mathutils.Vector((math.cos(math.radians(225)) * math.cos(math.radians(18)), math.sin(math.radians(225)) * math.cos(math.radians(18)), math.sin(math.radians(18))))
    sun.rotation_euler = (-to_sun).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(sun)
    # planter soil around the tree (the planter top is 1.085 m above the ground)
    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -0.002))
    g = bpy.context.active_object; gm = bpy.data.materials.new('soil')
    gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.06, 0.042, 0.03, 1)
    gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1.0; g.data.materials.append(gm)

def light_for(cam):
    """The photo's own view keeps the photo's morning sun; every other view is lit from its front left."""
    sun = sc.objects['Sun']
    if cam.name == 'photo1':
        az, el = math.radians(args.sun_az), math.radians(args.sun_el)
    else:
        f = cam.matrix_world.to_3x3() @ mathutils.Vector((0, 0, -1))
        az = math.atan2(-f.y, -f.x) - math.radians(40); el = math.radians(35 if cam.name != 'top' else 55)
    to_sun = mathutils.Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
    sun.rotation_euler = (-to_sun).to_track_quat('-Z', 'Y').to_euler()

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
    cy.max_bounces = 6; cy.diffuse_bounces = 2; cy.glossy_bounces = 1; cy.transmission_bounces = 2; cy.transparent_max_bounces = 64
    cy.caustics_reflective = False; cy.caustics_refractive = False
    sc.render.threads_mode = 'FIXED'; sc.render.threads = os.cpu_count() or 4
    # 'Standard' keeps the saturated reds the way phone photos show them (AgX greys them)
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    sc.view_settings.exposure = args.exposure
    sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 90

def shoot(cam, path, scale=1.0):
    sc.camera = cam
    w, h = cam['res']
    sc.render.resolution_x = int(w * scale); sc.render.resolution_y = int(h * scale); sc.render.resolution_percentage = 100
    t = time.time()
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print('RENDER', os.path.basename(path), f'{time.time() - t:.0f}s', flush=True)

os.makedirs(args.out, exist_ok=True)
R = float(np.max(np.hypot(allv[:, 0], allv[:, 1]))) + 0.25
TOP = float(allv[:, 2].max()) + 0.25
stats.update(crown_radius=round(R, 2), top=round(TOP, 2))
print('SIZE', json.dumps(dict(crown_radius=round(R, 2), top=round(TOP, 2), extent=stats['extent_xy'])))
if args.json:
    with open(args.json, 'w') as f:
        json.dump(stats, f)

def web_export(path):
    """The page's version: Blender (x, y, z up) -> page (x, y up, z) = (x, z, -y). Positions in cm, radii in
    0.1 mm, unit vectors x100. Wires are left out (3 mm, below a pixel from the paths); each branch keeps a
    point about every 10-15 cm."""
    P = lambda v: [int(round(v[0] * 100)), int(round(v[2] * 100)), int(round(-v[1] * 100))]
    D = lambda v: [int(round(v[0] * 100)), int(round(v[2] * 100)), int(round(-v[1] * 100))]
    wood = []
    for b in branches:
        if b['level'] >= 4 or b['s'][-1] < 0.12:
            continue
        step = 0.1 if b['level'] <= 1 else 0.14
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
    for (c, nrm, up, h, tile, tint, bp) in cards:
        cc = c + up * h * 0.55
        sn = unit(nrm * 0.25 + unit(cc - bp) * 0.45 + unit(cc - C) * 0.3)
        cl += P(c) + D(nrm) + D(up) + [int(round(h * 100))] + D(sn) + [int(round(tint * 100))]
    out = dict(variant=args.variant, top=round(TOP, 2), crown_radius=round(R, 2), wood=wood, cards=cl,
               counts=dict(branches=len(wood), cards=len(cards)))
    with open(path, 'w') as f:
        json.dump(out, f, separators=(',', ':'))
    print('WEB', path, os.path.getsize(path), json.dumps(out['counts']))

if args.web:
    web_export(args.web)
if args.preview or args.final:
    stage()
    # a plume on limb C at about half its length, for the close-up of the florets
    lc = next((b for b in branches if b['name'] == 'C up right'), branches[-1])
    pc, tc = at(lc['pts'], lc['s'], 0.55)
    out = unit(V3(pc[0], pc[1], 0) + V3(0, -0.6, 0))
    span = max(TOP, 2 * R) * 1.1
    cams = {
        # the front photo's own camera (see the docstring): level, 3.3 m out, 0.415 m above the soil, 26 mm
        'photo1': camera('photo1', (-0.114, -3.3, 0.415), (-0.114, 0.0, 0.415), lens=26, res=(1200, 1600)),
        'q34': camera('q34', (-5.6, -6.0, 1.7), (0, 0, TOP * 0.48), lens=32),
        'q34_back': camera('q34_back', (5.8, 5.6, 1.7), (0, 0, TOP * 0.48), lens=32),
        'elev_front': camera('elev_front', (0, -30, span / 2), (0, 0, span / 2), ortho=span),
        'elev_side': camera('elev_side', (30, 0, span / 2), (0, 0, span / 2), ortho=span),
        'top': camera('top', (0, 0, 40), (0, 0.0001, 0), ortho=2 * R * 1.12, res=(1200, 1200)),
        'close_bloom': camera('close_bloom', tuple(pc + out * 0.95 + V3(0, 0, -0.15)), tuple(pc), lens=55, res=(1200, 1000)),
        'close_fork': camera('close_fork', (0.75, -1.55, 0.55), (0.0, 0.0, (F1 + F2) / 2 + 0.1), lens=32, res=(1000, 1200)),
        'close_trunk': camera('close_trunk', (0.35, -1.5, 0.5), (0, 0, 0.32), lens=40, res=(1000, 1200)),
    }
    if args.preview:
        render_setup(16, fast=True)
        for k in (args.shots.split(',') if args.shots else ('photo1', 'elev_front', 'top')):
            light_for(cams[k]); shoot(cams[k], os.path.join(args.out, f'pre_{k}.jpg'), 0.5)
    if args.final:
        render_setup(args.samples)
        for k in (args.shots.split(',') if args.shots else cams.keys()):
            light_for(cams[k]); shoot(cams[k], os.path.join(args.out, f'{k}.jpg'))

if args.blend:
    bpy.ops.wm.save_as_mainfile(filepath=args.blend)

if args.glb:
    for o in sc.objects:
        o.select_set(o.name.startswith('RedTree'))
    bpy.ops.export_scene.gltf(filepath=args.glb, export_format='GLB', use_selection=True, export_materials='NONE',
                              export_vertex_color='ACTIVE', export_normals=True, export_texcoords=True, export_yup=True, export_apply=False)
    print('GLB', args.glb, os.path.getsize(args.glb))
