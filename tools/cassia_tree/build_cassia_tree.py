"""The orange-trunk show tree of Wonder Garden 2026, taken to be the as-built's "Cassia Flowering Tree (L)" (17 trees),
built in Blender.

Sources (site photos of 20 Dec 2026, used as references only, never shown on the page):
  upload 6b0fc067 (07:33): the whole tree from the front left, in the planter beside the Drop Tower; its camera is
    worked out in front_mask.py (level phone, 26 mm equivalent, trunk 14.5 m away, camera 0.42 m above the soil);
  upload faa115ff (07:55): the same tree closer (bark, leaves); the daylight video 034f67d2: the same planter.
Why "cassia" (an inference, not confirmed): the planter beside the Drop Tower holds a ginkgo and a cassia in the
as-built, this is the tree that is not the ginkgo, and the photo shows what cassias have: leaves made of small paired
leaflets and clusters of yellow flowers at the shoot tips.
What the photos show: one smooth salmon-orange trunk, about 0.3 m thick, forking at about 4 m into four long,
nearly straight stems that rise and spread a little (a vase), the tallest about 10.3 m above the soil; along their
upper parts, side shoots with sprays of small oval leaflets, grey-green in the morning light, loose, with much sky
between; a few clusters of yellow flowers at shoot tips, most of them high in the crown. Every size is an ESTIMATE
of about +-20 % (the scale comes from the hook posts in front of the tree, themselves estimated).
One photo gives no depth: the stems' depth is inferred, two more stems hidden behind the traced ones are added, and
the crown is taken about as deep as it is wide. Seen from the photo's camera, every leaf that would show against the
sky where the photo shows sky is left out, so from that camera the model has the photo's outline and gaps.

usage (Blender as a Python module, bpy 5.0):
  python -I build_cassia_tree.py --tex DIR --out DIR [--variant 0] [--preview | --final] [--shots a,b]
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
ap.add_argument('--H', type=float, default=10.3)         # top of the crown above the soil, metres (estimate)
ap.add_argument('--fork', type=float, default=4.0)       # where the trunk forks (estimate from the photo)
ap.add_argument('--preview', action='store_true')
ap.add_argument('--final', action='store_true')
ap.add_argument('--shots', default='')
ap.add_argument('--samples', type=int, default=48)
ap.add_argument('--exposure', type=float, default=-0.2)     # the photo's own view: low 07:33 sun, hazy
ap.add_argument('--view-exposure', type=float, default=0.8)  # every other view: plain daylight
ap.add_argument('--sun', type=float, default=4.0)
ap.add_argument('--sky', type=float, default=0.3)
ap.add_argument('--sun-az', type=float, default=170)     # azimuth, degrees from +x (photo right) toward +y (away from camera)
ap.add_argument('--sun-el', type=float, default=11)
ap.add_argument('--sun-color', default='1,0.74,0.52')
ap.add_argument('--view-sun-color', default='1,0.95,0.88')
ap.add_argument('--blend', default='')
ap.add_argument('--json', default='')
ap.add_argument('--web', default='')
args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])

rng = np.random.default_rng(3000 + args.variant)
U = lambda a, b: float(rng.uniform(a, b))
V3 = lambda x, y, z: np.array([x, y, z], float)

def unit(v):
    n = np.linalg.norm(v)
    return v / n if n > 1e-12 else v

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
X0, Y0, X1, Y1 = CAM['crop']
MASK = np.asarray(_Image.open(os.path.join(here, 'front_mask.png')).convert('L')) > 127     # the crop
MH, MW = MASK.shape
MASK_G1 = _nd.binary_dilation(MASK, iterations=1)
MASK_WIDE = _nd.binary_dilation(MASK, iterations=4)
CP = np.array(CAM['position']); FPX, CXP, CYP = CAM['f_px'], CAM['cx'], CAM['cy']

def project(P):
    """World points -> photo pixels (u right, v down) of the 1200 x 1600 frame; depth along +Y."""
    P = np.atleast_2d(P); d = P - CP
    dep = d[:, 1]
    return CXP + FPX * d[:, 0] / dep, CYP - FPX * d[:, 2] / dep, dep

def in_crop(u, v):
    """Inside the part of the photo the mask covers. Right of the frame (u >= 1200) the photo says nothing."""
    return (u >= X0) & (u < X1) & (v >= Y0) & (v < Y1)

def mask_at(m, u, v):
    return m[np.clip((v - Y0).astype(int), 0, MH - 1), np.clip((u - X0).astype(int), 0, MW - 1)]

def ph(u, v, y=0.0):
    """The point seen at photo pixel (u, v), y metres behind the trunk's plane (negative: in front of it)."""
    D = y - CP[1]
    return V3(CP[0] + (u - CXP) * D / FPX, y, CP[2] + (CYP - v) * D / FPX)

# siblings (variant > 0): every traced point moves a little, the tree is a little taller or shorter, and at the end
# the whole tree is turned about its trunk so neighbouring trees differ
sib = args.variant > 0
JP = (lambda: U(-14, 14)) if sib else (lambda: 0.0)
JY = (lambda: U(-0.3, 0.3)) if sib else (lambda: 0.0)
spin = U(0.6, 2 * math.pi - 0.6) if sib else 0.0
hk = U(0.92, 1.06) if sib else 1.0

# ---------------------------------------------------------------- skeleton
H, ZF = args.H * hk, args.fork
branches = []          # dict(pts, s, radii, level, segs, name)

def add_branch(pts, r0, r1, level, segs, taper=1.0, name=''):
    s = arclen(pts)
    t = s / s[-1]
    radii = r1 + (r0 - r1) * (1 - t) ** taper
    branches.append(dict(pts=pts, s=s, radii=radii, level=level, segs=segs, name=name))
    return branches[-1]

def traced(path, first_fixed=False):
    """Pixel path [(u, v, depth m)] -> world control points (siblings: moved a little, heights scaled)."""
    out = []
    for i, (u, v, y) in enumerate(path):
        jit = (0.0, 0.0, 0.0) if (first_fixed and i == 0) else (JP(), JP() * 0.6, JY())
        p = ph(u + jit[0], v + jit[1], y + jit[2])
        if i or not first_fixed:
            p[2] = p[2] * hk if p[2] > ZF else p[2]
        out.append(p)
    return out

# The trunk: photo column 1035-1037 from the soil (row 835) to the fork (row 510, 4.0 m); about 18-20 px (0.23-0.25 m) wide.
trunk = add_branch(catmull([(0, 0, -0.06), (0.0, 0.0, 1.0), (0.0, 0.0, 2.0), (-0.01, 0.0, 3.0), (-0.02, 0.0, ZF)], 0.08),
                   0.115, 0.095, 0, 14, 0.8, 'trunk')
FORK = trunk['pts'][-1]

# The stems, traced on the photo's salmon branch pixels (pixel u, v) with an inferred depth (metres behind the trunk's
# plane). Each starts at the fork (row 510, about 4.0 m). Four stems rise close together: the leader to the top
# (row 8, 10.3 m), a centre stem beside it, one that leans left and then rises straight, and one that leans right
# toward the frame's edge. The leaves reach far out from them on side shoots.
STEMS = [
    ('leader', [(1048, 430, 0.05), (1052, 380, 0.08), (1057, 300, 0.12), (1062, 200, 0.16), (1052, 150, 0.2),
                (1040, 100, 0.22), (1030, 50, 0.25), (1022, 10, 0.28)], 0.07),
    ('centre', [(1024, 450, 0.2), (1022, 400, 0.3), (1020, 310, 0.45), (1017, 260, 0.52), (1010, 210, 0.6),
                (995, 155, 0.66), (985, 110, 0.7), (975, 72, 0.72)], 0.065),
    ('up left', [(1005, 460, -0.15), (985, 415, -0.3), (975, 385, -0.38), (970, 330, -0.45), (966, 260, -0.52),
                 (960, 150, -0.58), (950, 82, -0.6)], 0.07),
    ('right', [(1068, 455, 0.15), (1080, 400, 0.25), (1095, 330, 0.35), (1103, 290, 0.4), (1118, 220, 0.45),
               (1137, 165, 0.5), (1158, 120, 0.55), (1180, 95, 0.58)], 0.06),
    # inferred: in the photo each hides behind a traced stem (the same pixels, nearer or farther), so from every
    # other side the crown has depth
    ('front right', [(1069, 452, -0.3), (1081, 398, -0.6), (1096, 328, -0.9), (1104, 288, -1.05), (1119, 222, -1.2)], 0.045),
    ('back left', [(1006, 458, 0.3), (986, 414, 0.6), (976, 384, 0.8), (971, 330, 1.0), (967, 262, 1.25), (961, 160, 1.45)], 0.045),
]
# Side limbs, traced: (name, stem, pixel path from the stem outward, base radius). The low left limb carries the big
# leaf mass on the photo's left (rows 300-430); the low right one the mass at the frame's right edge.
SIDE = [
    ('low left', 'up left', [(1000, 455, -0.2), (945, 445, -0.45), (900, 412, -0.6), (860, 370, -0.7), (830, 330, -0.8)], 0.04),
    ('low right', 'right', [(1072, 445, 0.2), (1110, 440, 0.1), (1135, 430, 0.0), (1165, 390, -0.1), (1192, 330, -0.2)], 0.035),
    ('leader right', 'leader', [(1051, 372, 0.08), (1080, 345, 0.0), (1105, 325, -0.1)], 0.025),
    ('top left', 'up left', [(966, 258, -0.52), (940, 200, -0.56), (915, 145, -0.6), (897, 90, -0.62)], 0.025),
]
stems = {}
for name, path, r0 in STEMS:
    ctrl = [FORK + V3(0, 0, -0.05)] + traced(path)
    stems[name] = add_branch(catmull(ctrl, 0.06), r0, 0.008, 1, 8, 1.35, name)
for name, stem, path, r0 in SIDE:
    ctrl = traced(path)
    b = stems[stem]
    i = int(np.argmin(np.linalg.norm(b['pts'] - ctrl[0], axis=1)))
    ctrl[0] = b['pts'][i]
    add_branch(catmull(ctrl, 0.06), min(r0, float(b['radii'][i]) * 0.7), 0.01, 1, 7, 1.0, name)
limbs = [b for b in branches if b['level'] == 1]

# ---------------------------------------------------------------- shoots: grown toward the photo's leaves
# The shoots grow (space colonisation) from the stems and limbs toward points taken on the photo's own leaf masses:
# each point lies on the camera ray through a pixel of the photo's tree, at a depth near the stem it is seen beside,
# spread about 0.6 m in front and behind (the depth the photo cannot give). So from the photo's camera the crown
# fills the photo's leaf masses and keeps its gaps, while from every other side it is as deep as it is wide.
# Right of the photo's frame (the crown goes on past it) the points come from a vase-shaped envelope instead.
# A shoot that would cross the photo's sky for more than 35 % of its length is not grown, nor anything on it.
Z0 = ZF + 0.2             # the lowest leaves (photo: about row 490 on both sides, 4.3 m)
XC = -0.3                 # the crown's middle, a little left of the trunk (the top is at x -0.3)
STEM_NAMES = [s_[0] for s_ in STEMS]
SP = np.concatenate([b_['pts'][b_['pts'][:, 2] > Z0 - 0.3] for b_ in limbs])
_su, _sv, _ = project(SP)
_stem_px = cKDTree(np.c_[_su, _sv])
_mv, _mu = np.nonzero(MASK)
_crown = (_mv + Y0) < 505
_mu, _mv = _mu[_crown] + X0, _mv[_crown] + Y0

def envelope_radius(z):
    t = (z - Z0) / (H - Z0)
    if t <= 0 or t >= 1:
        return 0.0
    return 0.7 + 0.3 * t / 0.55 if t < 0.55 else (1 - ((t - 0.55) / 0.45) ** 2) ** 0.55

def attraction_points(n_photo, n_beyond):
    pts = []
    pick = rng.choice(len(_mu), size=n_photo, replace=True)
    _, near = _stem_px.query(np.c_[_mu[pick], _mv[pick]])
    for i, j in zip(pick, near):
        u, v = _mu[i] + U(-0.5, 0.5), _mv[i] + U(-0.5, 0.5)
        y_max = (H - CP[2]) * FPX / max(1e-6, CYP - v) + CP[1] if v < CYP else 9.0   # deeper would be above the top
        y = float(np.clip(SP[j][1] + rng.normal(0, 0.6), -2.0, min(2.4, y_max)))
        pts.append(ph(u, v, y))
    while len(pts) < n_photo + n_beyond:
        z = U(Z0, H); R = envelope_radius(z)
        a = U(0, 2 * math.pi); r = R * math.sqrt(U(0.05, 1.0))
        P = V3(XC + 2.7 * r * math.cos(a), 2.2 * r * math.sin(a), z)
        u, v, dep = project(P)
        if u[0] >= X1 - 3:
            pts.append(P)
    return np.array(pts)

def colonise(seed_nodes, attr, step=0.06, di=0.7, dk=0.1, iters=200):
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
            d = unit(np.sum([unit(v) for v in vecs], axis=0) + V3(0, 0, 0.02))
            nodes.append(nodes[n] + d * step); parent.append(n)
        tree = cKDTree(np.array(nodes))
        hit = tree.query_ball_point(attr[idx], dk)
        for j, hl in zip(idx, hit):
            if hl:
                alive[j] = False
    return np.array(nodes), np.array(parent), fixed

def sky_frac(pts):
    u, v, dep = project(pts)
    inn = in_crop(u, v) & (dep > 0.5)
    return float((inn & ~mask_at(MASK_WIDE, u, v)).sum()) / len(pts)

seed, seed_r = [], []
for lb in limbs:
    L = lb['s'][-1]
    x = 0.05 * L
    while x < L:
        p, _ = at(lb['pts'], lb['s'], x / L)
        if p[2] > Z0 - 0.1:
            seed.append(p); seed_r.append(float(np.interp(x / L, lb['s'] / L, lb['radii'])))
        x += 0.08
ATTR = attraction_points(3200, 450)
nodes, parent, nfix = colonise(seed, ATTR)
kids = [[] for _ in nodes]
for i in range(nfix, len(nodes)):
    kids[parent[i]].append(i)
size = np.ones(len(nodes))
for i in range(len(nodes) - 1, nfix - 1, -1):
    if parent[i] >= 0:
        size[parent[i]] += size[i]
rad = np.full(len(nodes), 0.0025)
for i in range(len(nodes) - 1, nfix - 1, -1):          # pipe model, children before parents
    ch = kids[i]
    if ch:
        rad[i] = min(0.014, (np.sum(rad[ch] ** 2.4) + 0.0025 ** 2.4) ** (1 / 2.4))
twigs = []
chain_of = {}                 # node -> chain number; a chain is dropped with everything that grows on it
dropped_chains = set()
starts = [c for i in range(nfix) for c in kids[i]]
ci = 0; grown = dropped = 0
while starts:
    i = starts.pop()
    chain = [parent[i], i]
    while kids[chain[-1]]:
        ch = sorted(kids[chain[-1]], key=lambda c: -size[c])
        starts.extend(ch[1:])
        chain.append(ch[0])
    for n_ in chain[1:]:
        chain_of[n_] = ci
    up = chain_of.get(parent[i], -1)
    ci += 1
    if up in dropped_chains or (len(chain) >= 3 and sky_frac(nodes[chain]) > 0.35):
        dropped_chains.add(ci - 1); dropped += 1
        continue
    if len(chain) < 3:
        continue
    P = nodes[chain]
    pts = catmull(P[::2] if len(P) > 6 else P, 0.04)
    lvl = 2 if parent[i] < nfix else 3
    r0 = float(min(rad[i] * 1.1, seed_r[parent[i]] * 0.6 if parent[i] < nfix else rad[i] * 1.1))
    twigs.append(add_branch(pts, max(0.0035, r0), 0.002, lvl, 5 if lvl == 2 else 4)); grown += 1
print('GROW', json.dumps(dict(attraction=len(ATTR), nodes=int(len(nodes) - nfix), shoots=grown, not_grown=dropped)))

# ---------------------------------------------------------------- leaves: pinnate sprays of small oval leaflets
# Colours: grey-green (the photo's leaves average #61665f in the low sun's shade, under a pale blue sky).
LEAF_HEX = ('#7d8f84', '#728379', '#8b9a8c', '#697970', '#96a497', '#77897e', '#849488', '#6d7e74')
FLOWER_HEX = ('#f2c12e', '#e9b31f', '#f6cf45', '#edb928')
def _lin(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
LEAF_LIN = [_lin(h) for h in LEAF_HEX]
FLOWER_LIN = [_lin(h) for h in FLOWER_HEX]

leaves = []    # (base, direction, normal, length, colour, rachis id)
rachis = []    # thin stalks of the sprays: (start, end)
def sprays_along(b, t0, t1, step):
    """Pinnate leaves along a shoot: a stalk 10-18 cm long leaving the shoot outward, drooping a little, with 3-6
    pairs of oval leaflets 3-5 cm long (the photo's close view: small paired leaflets in loose sprays)."""
    s = b['s']; L = s[-1]
    x = t0 * L + U(0, step)
    while x < t1 * L:
        p, tan = at(b['pts'], s, x / L)
        out = unit(np.cross(tan, rng.standard_normal(3)))
        rd = unit(out * 0.75 + tan * U(0.1, 0.6) + V3(0, 0, U(-0.2, 0.3)))
        Lr = U(0.10, 0.2); npair = int(rng.integers(4, 9))
        side = unit(np.cross(rd, V3(0, 0, 1)) + rng.standard_normal(3) * 0.2)
        nrm0 = unit(np.cross(side, rd))
        if nrm0[2] < 0:
            nrm0 = -nrm0
        col = LEAF_LIN[int(rng.integers(len(LEAF_LIN)))] * U(0.85, 1.08)
        droop = U(0.0, 0.25)
        rid = len(rachis)
        end = p + rd * Lr + V3(0, 0, -droop * Lr)
        rachis.append((p, end))
        for k in range(npair):
            f = (k + 0.7) / (npair + 0.4)
            q = p + (end - p) * f
            ll = U(0.028, 0.045) * (1.0 - 0.2 * f)
            for sgn in (-1, 1):
                d = unit(side * sgn * 0.85 + rd * 0.5 + rng.standard_normal(3) * 0.12)
                n = unit(nrm0 + rng.standard_normal(3) * 0.25)
                n = unit(n - d * np.dot(n, d))
                leaves.append((q, d, n, ll, col * U(0.95, 1.05), rid))
        x += step * U(0.7, 1.3)

for b in branches:
    if b['level'] == 1:
        sprays_along(b, 0.4, 1.0, 0.06)
    elif b['level'] >= 2:
        sprays_along(b, 0.1, 1.0, 0.026)

# yellow flower clusters at some shoot tips (the photo shows a few, 6-8 cm across, most high in the crown): for the
# photographed tree, one at the shoot tip seen nearest to each cluster the photo shows; then as many again behind,
# where the photo cannot see (inferred); siblings get the same number at random tips, weighted to the top
flowers = []   # (centre, normal, petal length, colour)
tips = [(b['pts'][-1], unit(b['pts'][-1] - b['pts'][-3])) for b in branches if b['level'] >= 2 and b['pts'][-1][2] > ZF + 2.0]
TP = np.array([t[0] for t in tips])
tu, tv, td = project(TP)
chosen = []
blobs = CAM.get('flowers', [])
if not sib:
    for (bu, bv, bn) in blobs:
        dd = np.hypot(tu - bu, tv - bv) + 3.0 * np.maximum(0, td - 14.5)      # nearest on the photo, front first
        i = int(np.argmin(dd))
        if dd[i] < 25 and i not in chosen:
            chosen.append(i)
    behind = np.nonzero(td > 14.5 + 0.6)[0]
    w = (TP[behind, 2] - ZF) ** 1.5
    if len(behind):
        chosen += [int(behind[i]) for i in rng.choice(len(behind), size=min(len(behind), len(blobs)), replace=False, p=w / w.sum())]
else:
    w = (TP[:, 2] - ZF) ** 1.5
    chosen = [int(i) for i in rng.choice(len(TP), size=min(len(TP), 2 * max(6, len(blobs))), replace=False, p=w / w.sum())]
clusters = []  # the middle of each flower cluster (the page draws one small card of flowers there)
for i in chosen:
    p, d = tips[i]
    ax = unit(d + V3(0, 0, 0.4))
    clusters.append(p + ax * 0.04)
    for k in range(int(rng.integers(7, 13))):
        c = p + ax * U(0.0, 0.08) + rng.standard_normal(3) * 0.018
        nrm = unit(rng.standard_normal(3) + ax * 0.6)
        flowers.append((c, nrm, U(0.011, 0.015), FLOWER_LIN[int(rng.integers(len(FLOWER_LIN)))] * U(0.92, 1.05)))

# a leaf the photo shows as sky cannot be there: from the photo's camera it would be seen against the sky.
# Three points of each leaflet are checked (middle, tip, base); all three must fall on the photo's tree.
def _leaf_pts(l, which):
    q, d, n, ll = l[0], l[1], l[2], l[3]
    return q + d * ll * (0.5, 0.95, 0.12)[which]
ins = np.zeros(len(leaves), bool); hits = np.zeros(len(leaves), int)
for w_ in range(3):
    lc = np.array([_leaf_pts(l, w_) for l in leaves])
    u_, v_, d_ = project(lc)
    i_ = in_crop(u_, v_) & (d_ > 0.5)
    ins |= i_
    hits += (i_ & mask_at(MASK_G1, u_, v_)).astype(int)
veto = ins & (hits < 3)
keep = ~veto | (rng.uniform(size=len(leaves)) < 0.02)
leaves = [l for l, k in zip(leaves, keep) if k]
reach = {}                    # each stalk ends just past its last kept leaflet
for l in leaves:
    a_, e_ = rachis[l[5]]
    f_ = float(np.dot(l[0] - a_, e_ - a_) / max(1e-9, np.dot(e_ - a_, e_ - a_)))
    reach[l[5]] = max(reach.get(l[5], 0.0), f_)
rachis = [(rachis[i][0], rachis[i][0] + (rachis[i][1] - rachis[i][0]) * min(1.0, reach[i] + 0.04)) for i in sorted(reach)]
print('LEAVES', json.dumps(dict(made=int(len(keep)), vetoed=int(veto.sum()), kept=len(leaves), sprays=len(rachis),
                                flower_clusters=len(chosen), flowers=len(flowers))))

# siblings: turn the whole tree about its trunk
if spin:
    ca, sa = math.cos(spin), math.sin(spin)
    Rz = np.array([[ca, -sa, 0], [sa, ca, 0], [0, 0, 1]])
    for b in branches:
        b['pts'] = b['pts'] @ Rz.T
    leaves = [(Rz @ q, Rz @ d, Rz @ n, ll, c, r) for (q, d, n, ll, c, r) in leaves]
    rachis = [(Rz @ a, Rz @ b) for (a, b) in rachis]
    flowers = [(Rz @ c, Rz @ n, s, col) for (c, n, s, col) in flowers]
    clusters = [Rz @ c for c in clusters]

# ---------------------------------------------------------------- meshes
def tube_mesh(name):
    """Every branch as a tube; material 0 (bark) for the trunk, stems and limbs, 1 (young shoot) for the side
    shoots and the leaf stalks."""
    verts, faces, uvs, mats = [], [], [], []
    for b in branches:
        m_ = 0 if b['level'] <= 1 else 1
        f0 = len(faces)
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
                ph_ = 2 * math.pi * j / segs
                verts.append(P[i] + R[i] * (math.cos(ph_) * Nn + math.sin(ph_) * Bn))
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
        mats += [m_] * (len(faces) - f0)
    # the leaf stalks: thin three-sided tubes
    for (a, e) in rachis:
        d = unit(e - a); n1 = unit(np.cross(d, V3(0.3, 0.6, 0.7))); n2 = np.cross(d, n1)
        k = len(verts)
        for c in (a, e):
            for j in range(3):
                ang = 2 * math.pi * j / 3
                verts.append(c + 0.0013 * (math.cos(ang) * n1 + math.sin(ang) * n2)); uvs.append((j / 3, 0.0))
        for j in range(3):
            faces.append((k + j, k + (j + 1) % 3, k + 3 + (j + 1) % 3, k + 3 + j)); mats.append(1)
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.polygons.foreach_set('material_index', np.array(mats, np.int32))
    uv = me.uv_layers.new(name='UVMap')
    loops_v = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', loops_v)
    uv.data.foreach_set('uv', np.array(uvs, float)[loops_v].ravel())
    for p in me.polygons:
        p.use_smooth = True
    return me

def leaf_mesh(name):
    """Each leaflet: an oval blade (8 triangles), folded a little along its midrib, a little darker at its base."""
    verts, faces, cols = [], [], []
    A = np.linspace(0, 2 * math.pi, 9)[:-1]
    for (q, d, n, ll, col, _) in leaves:
        side = unit(np.cross(n, d))
        c = q + d * ll * 0.5
        k0 = len(verts)
        verts.append(c + n * ll * 0.06); cols.append(col * 0.9)
        for a in A:
            ca, sa = math.cos(a), math.sin(a)
            wv = 0.26 * ll * sa * (1.0 - 0.2 * ca)
            e = c + d * (0.5 * ll * ca) + side * wv - n * (0.1 * abs(sa) * ll)
            verts.append(e); cols.append(col * (0.85 if ca < -0.5 else 1.0))
        for j in range(8):
            faces.append((k0, k0 + 1 + j, k0 + 1 + (j + 1) % 8))
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    ca.data.foreach_set('color', np.c_[np.array(cols), np.ones(len(cols))].ravel())
    me.color_attributes.active_color = ca
    return me

def flower_mesh(name):
    """Each flower: five rounded petals around a darker eye, a shallow cup."""
    verts, faces, cols = [], [], []
    for (c, n, r, col) in flowers:
        a0 = unit(np.cross(n, rng.standard_normal(3))); b0 = np.cross(n, a0)
        k0 = len(verts)
        verts.append(c); cols.append(col * 0.55)
        for j in range(5):
            ang = 2 * math.pi * j / 5
            dvec = math.cos(ang) * a0 + math.sin(ang) * b0
            svec = -math.sin(ang) * a0 + math.cos(ang) * b0
            k = len(verts)
            verts += [c + dvec * r * 0.35 + svec * r * 0.28, c + dvec * r + svec * r * 0.42 + n * r * 0.3,
                      c + dvec * r * 1.15 + n * r * 0.4, c + dvec * r - svec * r * 0.42 + n * r * 0.3,
                      c + dvec * r * 0.35 - svec * r * 0.28]
            cols += [col * 0.9, col, col * 1.02, col, col * 0.9]
            faces += [(k0, k, k + 1), (k0, k + 1, k + 2), (k0, k + 2, k + 3), (k0, k + 3, k + 4)]
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    ca.data.foreach_set('color', np.c_[np.array(cols), np.ones(len(cols))].ravel() if cols else np.zeros(0))
    me.color_attributes.active_color = ca
    return me

def image(path, colorspace='sRGB'):
    im = bpy.data.images.load(path, check_existing=True)
    im.colorspace_settings.name = colorspace
    return im

def sock(node, name, kind, out=False):
    return next(x for x in (node.outputs if out else node.inputs) if x.name == name and x.type == kind)

def bark_material():
    """Smooth salmon-orange bark (photo: #734e3a on average at 3.5-4 m, lit side up to #ceb094): a flat colour, mottled by
    the brightness of the shared bark texture, with only a faint relief."""
    m = bpy.data.materials.new('CassiaTree_bark')
    nt = m.node_tree; N = nt.nodes; Lk = nt.links
    bsdf = N.get('Principled BSDF')
    tx = N.new('ShaderNodeTexImage'); tx.image = image(os.path.join(args.tex, 'bark.png'))
    nm = N.new('ShaderNodeTexImage'); nm.image = image(os.path.join(args.tex, 'bark_n.png'), 'Non-Color')
    nmap = N.new('ShaderNodeNormalMap'); nmap.inputs['Strength'].default_value = 0.22
    bw = N.new('ShaderNodeRGBToBW')
    mt = N.new('ShaderNodeMath'); mt.operation = 'MULTIPLY_ADD'; mt.use_clamp = False
    mt.inputs[1].default_value = 2.4; mt.inputs[2].default_value = 0.6          # about 0.6 + 2.4 x 0.168 = 1.0 on average
    cl = N.new('ShaderNodeClamp'); cl.inputs['Min'].default_value = 0.6; cl.inputs['Max'].default_value = 1.3
    mul = N.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs['Factor'].default_value = 1.0
    sock(mul, 'A', 'RGBA').default_value = (0.11, 0.032, 0.008, 1)
    comb = N.new('ShaderNodeCombineColor')
    Lk.new(tx.outputs['Color'], bw.inputs['Color']); Lk.new(bw.outputs['Val'], mt.inputs[0]); Lk.new(mt.outputs['Value'], cl.inputs['Value'])
    for ch in ('Red', 'Green', 'Blue'):
        Lk.new(cl.outputs['Result'], comb.inputs[ch])
    Lk.new(comb.outputs['Color'], sock(mul, 'B', 'RGBA')); Lk.new(sock(mul, 'Result', 'RGBA', out=True), bsdf.inputs['Base Color'])
    Lk.new(nm.outputs['Color'], nmap.inputs['Color']); Lk.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Roughness'].default_value = 0.55
    return m

def shoot_material():
    """Young shoots and leaf stalks: green-brown, smooth (they read dark against the sky in the photo)."""
    m = bpy.data.materials.new('CassiaTree_shoots')
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (0.085, 0.072, 0.04, 1)
    bsdf.inputs['Roughness'].default_value = 0.6
    return m

def vc_material(name, rough, trans, tint):
    """Vertex colour, a little sheen, light through the blade (thin leaflets and petals)."""
    m = bpy.data.materials.new(name)
    nt = m.node_tree; N = nt.nodes; Lk = nt.links
    out = N.get('Material Output'); bsdf = N.get('Principled BSDF')
    vc = N.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
    Lk.new(vc.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Specular IOR Level'].default_value = 0.25
    trl = N.new('ShaderNodeBsdfTranslucent')
    dim = N.new('ShaderNodeMix'); dim.data_type = 'RGBA'; dim.blend_type = 'MULTIPLY'; dim.inputs['Factor'].default_value = 1.0
    sock(dim, 'B', 'RGBA').default_value = tint
    Lk.new(vc.outputs['Color'], sock(dim, 'A', 'RGBA')); Lk.new(sock(dim, 'Result', 'RGBA', out=True), trl.inputs['Color'])
    mix = N.new('ShaderNodeMixShader'); mix.inputs['Fac'].default_value = trans
    Lk.new(bsdf.outputs['BSDF'], mix.inputs[1]); Lk.new(trl.outputs['BSDF'], mix.inputs[2])
    Lk.new(mix.outputs['Shader'], out.inputs['Surface'])
    return m

# ---------------------------------------------------------------- web export (the page's light version)
def cards_for_page():
    """Spray cards for the page: one card per two or three neighbouring sprays along each shoot and stem, each a
    small spray of leaflets (atlas cell CELL.cassia). Same layout as the other show trees."""
    cards = []
    C = V3(XC, 0, Z0 + (H - Z0) * 0.5)
    if spin:
        C = V3(XC * math.cos(spin), XC * math.sin(spin), C[2])
    lv = np.array([l[0] for l in leaves])
    for b in branches:
        if b['level'] == 0:
            continue
        s = b['s']; L = s[-1]
        t0 = 0.08 if b['level'] >= 2 else 0.5
        step = 0.26 if b['level'] >= 2 else 0.3
        x = t0 * L + U(0, step)
        while x < L:
            p, tan = at(b['pts'], s, x / L)
            nrm = unit(np.cross(tan, rng.standard_normal(3)))
            up = unit(tan + V3(0, 0, 0.15) + rng.standard_normal(3) * 0.3)
            up = unit(up - nrm * np.dot(up, nrm))
            h = U(0.19, 0.26)
            cards.append((p, nrm, up, h, U(0.9, 1.08), C))
            x += step * U(0.75, 1.25)
    if len(lv):      # keep only the cards near kept leaflets (so the page's crown has the photo's gaps)
        kd = cKDTree(lv)
        d, _ = kd.query(np.array([c[0] + c[2] * c[3] * 0.55 for c in cards]))
        cards = [c for c, dd in zip(cards, d) if dd < 0.15]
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
    fl = [x for c in clusters for x in P(c)]
    out = dict(variant=args.variant, top=round(top, 2), crown_radius=round(R, 2), wood=wood, cards=cl, fl=fl,
               counts=dict(branches=len(wood), cards=len(cards), flower_clusters=len(clusters)))
    with open(path, 'w') as f:
        json.dump(out, f, separators=(',', ':'))
    print('WEB', path, os.path.getsize(path), json.dumps(out['counts']))

# ---------------------------------------------------------------- scene
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
import mathutils
wood_o = bpy.data.objects.new('CassiaTree_wood', tube_mesh('CassiaTree_wood'))
wood_o.data.materials.append(bark_material())
wood_o.data.materials.append(shoot_material())
leaf_o = bpy.data.objects.new('CassiaTree_leaves', leaf_mesh('CassiaTree_leaves'))
leaf_o.data.materials.append(vc_material('CassiaTree_leaves', 0.5, 0.3, (0.75, 0.9, 0.45, 1)))
objs = [wood_o, leaf_o]
if flowers:
    fl_o = bpy.data.objects.new('CassiaTree_flowers', flower_mesh('CassiaTree_flowers'))
    fl_o.data.materials.append(vc_material('CassiaTree_flowers', 0.55, 0.3, (1.0, 0.85, 0.4, 1)))
    objs.append(fl_o)
for o in objs:
    sc.collection.objects.link(o)
allv = np.array([l[0] for l in leaves])
R = float(np.max(np.hypot(allv[:, 0], allv[:, 1]))) + 0.06
TOP = float(max(allv[:, 2].max(), max(b['pts'][:, 2].max() for b in branches))) + 0.04
stats = dict(variant=args.variant, H=round(H, 2), fork=ZF, stems=len(STEMS), side_limbs=len(SIDE), twigs=len(twigs),
             leaflets=len(leaves), sprays=len(rachis), flowers=len(flowers), crown_radius=round(R, 2), top=round(TOP, 2),
             tris=dict(wood=sum(len(p.vertices) - 2 for p in wood_o.data.polygons), leaves=sum(len(p.vertices) - 2 for p in leaf_o.data.polygons)))
print('STATS', json.dumps(stats))
if args.json:
    with open(args.json, 'w') as f:
        json.dump(stats, f)
if args.web:
    web_export(args.web, TOP, R)

def stage():
    """Low morning sun from the photo's left and a little behind (the trunk is lit on its left); a sky for the shade."""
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
    cam.clip_start = 0.03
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
    span = max(TOP, 2 * R) * 1.06
    LV = np.array([l[0] for l in leaves])
    band = (LV[:, 2] > ZF + 2.0) & (LV[:, 2] < ZF + 3.2)          # close-up: a spray on the crown's front left
    j = int(np.argmax(np.where(band, -LV[:, 0] - 0.6 * LV[:, 1], -1e9)))
    pc = LV[j]; radial = unit(V3(pc[0] - XC, pc[1] - 0.8, 0.0))
    cams = {
        # the photo's own camera (front_mask.json): level, 26 mm equivalent, 1200 x 1600
        'photo1': camera('photo1', tuple(CP), tuple(CP + V3(0, 10, 0)), lens=26, res=(1200, 1600)),
        'q34': camera('q34', (-10.5, -12.0, 2.4), (XC, 0, TOP * 0.5), lens=30),
        'q34_back': camera('q34_back', (11.5, 11.0, 2.4), (XC, 0, TOP * 0.5), lens=30),
        'elev_front': camera('elev_front', (XC, -40, span / 2), (XC, 0, span / 2), ortho=span),
        'elev_side': camera('elev_side', (40, 0, span / 2), (0, 0, span / 2), ortho=span),
        'top': camera('top', (XC, 0, 40), (XC, 0.0001, 0), ortho=2 * R * 1.1, res=(1200, 1200)),
        'close_leaves': camera('close_leaves', tuple(pc + radial * 1.3 + V3(0, 0, -0.2)), tuple(pc - radial * 0.15), lens=50, res=(1200, 1000)),
        'close_fork': camera('close_fork', (-1.6, -3.6, 2.2), (0.0, 0.0, ZF + 0.5), lens=30, res=(1000, 1200)),
    }
    if flowers:
        FC = np.array([f[0] for f in flowers]); k = int(np.argmax(FC[:, 2] - 0.3 * np.abs(FC[:, 1])))
        fcp = FC[k]; rr = unit(V3(fcp[0] - XC, fcp[1] - 1.0, 0.25))
        cams['close_flowers'] = camera('close_flowers', tuple(fcp + rr * 0.65), tuple(fcp), lens=50, res=(1200, 1000))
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
