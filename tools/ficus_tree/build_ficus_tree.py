"""The green show tree with small dark leaves of Wonder Garden 2026, taken to be the as-built's "Ficus (S)" (30 trees)
and "Ficus (M)" (17), built in Blender.

Sources (site photos of 20 Dec 2026, used as references only, never shown on the page):
  upload ba9068be: the whole tree, left of the red and yellow trees of the planter P12, seen from the asphalt to the
    south; its camera is worked out in front_mask.py (phone main lens, trunk about 8.6 m away, tilted about 7 degrees
    down and turned 3.5 degrees, about 0.8 m above the trunk's soil);
  upload 56ee17b8 (right edge, behind the giant basket): another tree of the kind, nearer (its leaves and twigs).
Why "ficus" (an inference, not confirmed): where this tree stands the drawing has a "Ficus (S)", and the photos show
what artificial ficus trees are made of: a natural trunk carrying sprays of small, pointed, glossy oval leaves.
What the photos show: a natural grey-brown trunk about 0.25 m thick that leans a little to the right, with a thinner
second stem rising behind it; at about 3.3 m it parts into straight, upright limbs; several end in bare, pale sticks
with cut tips poking out of the leaves (the top right one, two on the left, one long one reaching out to the left);
along the limbs, sprays of small pointed oval leaves (about 5 cm), dark grey-green and glossy (they mirror the sky),
loose, with much sky between; the lowest leaves at about 2.5 m. Every size is an ESTIMATE of about +-25 %: the scale
comes from the drawing's height class (the top taken 6.0 m above the soil), not from a measurement.
One photo gives no depth: the limbs' depth is inferred, two more limbs hidden behind the traced ones are added, and
the crown is taken about as deep as it is wide. Seen from the photo's camera, every leaf that would show against the
sky where the photo shows sky is left out, so from that camera the model has the photo's outline and gaps.

usage (Blender as a Python module, bpy 5.0):
  python -I build_ficus_tree.py --tex DIR --out DIR [--variant 0] [--preview | --final] [--shots a,b]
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
ap.add_argument('--H', type=float, default=6.0)          # top of the crown above the soil, metres (estimate)
ap.add_argument('--preview', action='store_true')
ap.add_argument('--final', action='store_true')
ap.add_argument('--shots', default='')
ap.add_argument('--samples', type=int, default=48)
ap.add_argument('--exposure', type=float, default=0.0)      # the photo's own view: morning sun, clear sky
ap.add_argument('--view-exposure', type=float, default=0.3)  # every other view: plain daylight
ap.add_argument('--sun', type=float, default=14.0)      # the photo's view: hard low sun, deep shade (phone photo)
ap.add_argument('--sky', type=float, default=0.06)
ap.add_argument('--view-sun', type=float, default=10.0)  # every other view: the photo's sun-to-sky ratio
ap.add_argument('--view-sky', type=float, default=0.045)
ap.add_argument('--sun-az', type=float, default=-25)     # azimuth, degrees from +x (photo right) toward +y (away from camera)
ap.add_argument('--sun-el', type=float, default=18)
ap.add_argument('--sun-color', default='1,0.86,0.7')
ap.add_argument('--view-sun-color', default='1,0.95,0.88')
ap.add_argument('--blend', default='')
ap.add_argument('--json', default='')
ap.add_argument('--web', default='')
ap.add_argument('--sweep', default='')     # JSON list of {sun, sky, rough, spec, tint}: photo-view previews for tuning
ap.add_argument('--leaf-tint', default='1.1,1.25,1.35')
ap.add_argument('--leaf-rough', type=float, default=0.35)
ap.add_argument('--leaf-spec', type=float, default=1.5)
args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])

rng = np.random.default_rng(4000 + args.variant)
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
UNKNOWN = np.asarray(_Image.open(os.path.join(here, 'front_unknown.png')).convert('L')) > 127
MH, MW = MASK.shape
MASK_G1 = _nd.binary_dilation(MASK, iterations=1)
MASK_WIDE = _nd.binary_dilation(MASK, iterations=4)
CP = np.array(CAM['position']); FPX, CXP, CYP = CAM['f_px'], CAM['cx'], CAM['cy']
_p, _r = math.radians(CAM['pitch_deg']), math.radians(CAM['roll_deg'])
FWD = V3(0, math.cos(_p), -math.sin(_p)); _UP = V3(0, math.sin(_p), math.cos(_p)); _RT = V3(1, 0, 0)
RX = _RT * math.cos(_r) + _UP * math.sin(_r)      # the photo's right and up, in the world
UY = -_RT * math.sin(_r) + _UP * math.cos(_r)
CROWN_ROW = 478                                    # below it the photo shows the tent and the posts, not sky

def project(P):
    """World points -> photo pixels (u right, v down) of the 900 x 1600 frame, and depth along the camera's axis."""
    P = np.atleast_2d(P); d = P - CP
    dep = d @ FWD
    return CXP + FPX * (d @ RX) / dep, CYP - FPX * (d @ UY) / dep, dep

def known(u, v):
    """Where the photo shows sky or this tree: inside the mask's crop, above the tent's edge, not behind the red tree.
    Elsewhere (left of the frame, behind the red tree, below the tent's edge) the photo says nothing."""
    ins = (u >= X0) & (u < X1) & (v >= Y0) & (v < min(Y1, CROWN_ROW))
    return ins & ~mask_at(UNKNOWN, u, v)

def mask_at(m, u, v):
    return m[np.clip((v - Y0).astype(int), 0, MH - 1), np.clip((u - X0).astype(int), 0, MW - 1)]

def ph(u, v, y=0.0):
    """The point seen at photo pixel (u, v), y metres behind the trunk's plane (negative: in front of it)."""
    w = RX * (u - CXP) / FPX + FWD + UY * (CYP - v) / FPX
    return CP + w * ((y - CP[1]) / w[1])

# siblings (variant > 0): every traced point moves a little, the tree is a little taller or shorter, and at the end
# the whole tree is turned about its trunk so neighbouring trees differ
sib = args.variant > 0
JP = (lambda: U(-9, 9)) if sib else (lambda: 0.0)
JY = (lambda: U(-0.25, 0.25)) if sib else (lambda: 0.0)
spin = U(0.6, 2 * math.pi - 0.6) if sib else 0.0
hk = U(0.92, 1.06) if sib else 1.0

# ---------------------------------------------------------------- skeleton
H = args.H * hk
ZF = 3.3                # where the trunk parts into limbs (row 405)
branches = []           # dict(pts, s, radii, level, segs, name, bare)

def add_branch(pts, r0, r1, level, segs, taper=1.0, name='', bare=1.0):
    s = arclen(pts)
    t = s / s[-1]
    radii = r1 + (r0 - r1) * (1 - t) ** taper
    branches.append(dict(pts=pts, s=s, radii=radii, level=level, segs=segs, name=name, bare=bare))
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

# The trunks, traced on the photo: the front one from the lawn (column 72, row 748) to where it parts (column 122,
# row 405, 3.3 m), 20-28 px (0.2-0.28 m) thick, leaning a little to the right; a thinner one (12-15 px) rising
# behind it from the same root, seen between rows 690 and 470, that bends into the crown's right side.
trunk = add_branch(catmull([ph(72, 760, 0.0), ph(72, 748, 0.0)] + traced([(80, 700, 0.0), (88, 640, 0.0), (95, 580, 0.0),
                                                                          (102, 520, 0.0), (108, 470, 0.0), (115, 432, 0.0),
                                                                          (122, 405, 0.0)]), 0.08), 0.135, 0.1, 0, 14, 0.7, 'trunk')
FORK = trunk['pts'][-1]
rear = add_branch(catmull([ph(80, 752, 0.2), ph(98, 745, 0.35)] + traced([(112, 690, 0.35), (122, 580, 0.35), (132, 470, 0.35),
                                                                          (146, 440, 0.45), (170, 410, 0.6), (200, 385, 0.75),
                                                                          (226, 360, 0.85), (250, 340, 0.9)]), 0.07),
                  0.075, 0.012, 0, 11, 1.1, 'rear stem')

# Limbs from where the trunk parts, traced on the photo's wood pixels (pixel u, v) with an inferred depth (metres behind
# the trunk's plane). bare: from that fraction of its length on the limb is a bare stick with a cut tip (the photo
# shows the pale sticks poking out of the leaves).
STEMS = [
    ('leader', [(126, 385, 0.05), (133, 350, 0.08), (140, 310, 0.1), (145, 270, 0.12), (146, 230, 0.12), (143, 190, 0.1),
                (140, 150, 0.08), (138, 115, 0.06), (136, 95, 0.05)], 0.07, 1.0),
    ('right stick', [(132, 372, 0.15), (148, 320, 0.25), (162, 270, 0.32), (176, 220, 0.38), (190, 170, 0.42),
                     (201, 130, 0.45), (210, 98, 0.48)], 0.05, 0.8),
    ('left stick', [(120, 376, -0.15), (114, 330, -0.25), (110, 285, -0.32), (107, 240, -0.38), (105, 195, -0.42),
                    (104, 150, -0.45), (106, 112, -0.48)], 0.05, 0.78),
    # inferred: in the photo each hides behind a traced limb (the same pixels, nearer or farther), so from every
    # other side the crown has depth
    ('back', [(128, 382, 0.4), (136, 330, 0.75), (146, 260, 1.0), (156, 190, 1.15), (164, 140, 1.22)], 0.045, 1.0),
    ('front', [(124, 384, -0.35), (118, 334, -0.65), (122, 262, -0.9), (128, 200, -1.05), (130, 160, -1.1)], 0.04, 1.0),
]
# Side limbs, traced: (name, limb, pixel path from the limb outward, base radius, bare from)
SIDE = [
    ('low left', 'trunk', [(112, 430, -0.05), (92, 398, -0.2), (72, 362, -0.35), (52, 322, -0.45), (32, 288, -0.5),
                           (14, 265, -0.55)], 0.042, 1.0),
    ('mid left', 'leader', [(132, 350, 0.05), (112, 322, 0.15), (92, 302, 0.25), (72, 284, 0.3), (52, 272, 0.32)], 0.03, 1.0),
    ('long left stick', 'leader', [(141, 208, 0.1), (110, 208, -0.05), (80, 215, -0.2), (40, 222, -0.4), (2, 230, -0.6),
                                   (-30, 236, -0.75)], 0.034, 0.25),
    ('top left stick', 'left stick', [(107, 255, -0.38), (85, 240, -0.5), (62, 215, -0.6), (45, 185, -0.65), (36, 160, -0.68)],
     0.022, 0.55),
    ('low right', 'trunk', [(126, 422, 0.1), (150, 414, 0.0), (180, 404, -0.15), (212, 394, -0.3), (242, 380, -0.4),
                            (268, 366, -0.45)], 0.036, 1.0),
    ('upper right', 'leader', [(146, 290, 0.12), (172, 280, 0.0), (200, 266, -0.12), (230, 256, -0.22), (258, 250, -0.28)],
     0.03, 1.0),
    ('right high', 'right stick', [(186, 185, 0.41), (210, 176, 0.32), (232, 168, 0.24), (250, 162, 0.18)], 0.02, 1.0),
]
limbs_by = {'trunk': trunk}
for name, path, r0, bare in STEMS:
    ctrl = [FORK + V3(0, 0, -0.05)] + traced(path)
    limbs_by[name] = add_branch(catmull(ctrl, 0.06), r0, 0.012 if bare < 1 else 0.008, 1, 8, 1.2, name, bare)
for name, limb, path, r0, bare in SIDE:
    ctrl = traced(path)
    b = limbs_by[limb]
    i = int(np.argmin(np.linalg.norm(b['pts'] - ctrl[0], axis=1)))
    ctrl[0] = b['pts'][i]
    limbs_by[name] = add_branch(catmull(ctrl, 0.06), min(r0, float(b['radii'][i]) * 0.7), 0.01 if bare < 1 else 0.007, 1, 7,
                                1.0, name, bare)
limbs = [b for b in branches if b['level'] == 1] + [rear]

# ---------------------------------------------------------------- twigs: grown toward the photo's leaves
# The twigs grow (space colonisation) from the limbs toward points taken on the photo's own leaf masses: each point
# lies on the camera ray through a pixel of the photo's crown, at a depth near the limb it is seen beside, spread
# about 0.5 m in front and behind (the depth the photo cannot give). So from the photo's camera the crown fills the
# photo's leaf masses and keeps its gaps, while from every other side it is as deep as it is wide. Where the photo
# cannot see (left of the frame, behind the red tree, below the tent's edge) the points come from an upright egg
# instead. A twig that would cross the photo's sky for more than 35 % of its length is not grown, nor anything on it.
Z0 = 2.45                # the lowest leaves (photo: rows 480-500 on the right, 2.4-2.6 m)
XC = 0.6                 # the crown's middle, right of the trunk's foot (the trunk leans; the top is at x 0.55)
SP = np.concatenate([b_['pts'][b_['pts'][:, 2] > Z0 - 0.3] for b_ in limbs])
_su, _sv, _ = project(SP)
_stem_px = cKDTree(np.c_[_su, _sv])
_mv, _mu = np.nonzero(MASK)
_crown = (_mv + Y0) < CROWN_ROW
_mu, _mv = _mu[_crown] + X0, _mv[_crown] + Y0

def envelope(z):
    """Half-width of the crown at height z: an upright egg, widest a little above the middle."""
    t = (z - Z0) / (H - Z0)
    if t <= 0 or t >= 1:
        return 0.0
    return 1.45 * math.sin(math.pi * t ** 0.85) ** 0.6

def attraction_points(n_photo, n_beyond):
    pts = []
    pick = rng.choice(len(_mu), size=n_photo, replace=True)
    _, near = _stem_px.query(np.c_[_mu[pick], _mv[pick]])
    for i, j in zip(pick, near):
        u, v = _mu[i] + U(-0.5, 0.5), _mv[i] + U(-0.5, 0.5)
        y = float(np.clip(SP[j][1] + rng.normal(0, 0.5), -1.5, 1.6))
        P = ph(u, v, y)
        if P[2] < H + 0.05:
            pts.append(P)
    while len(pts) < n_photo + n_beyond:
        z = U(Z0, H); R = envelope(z)
        a = U(0, 2 * math.pi); r = R * math.sqrt(U(0.05, 1.0))
        P = V3(XC + r * math.cos(a), 0.15 + r * math.sin(a), z)
        u, v, dep = project(P)
        if not known(u, v)[0]:
            pts.append(P)
    return np.array(pts)

def colonise(seed_nodes, attr, step=0.06, di=0.65, dk=0.1, iters=200):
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
            d = unit(np.sum([unit(v) for v in vecs], axis=0) + V3(0, 0, 0.05))
            nodes.append(nodes[n] + d * step); parent.append(n)
        tree = cKDTree(np.array(nodes))
        hit = tree.query_ball_point(attr[idx], dk)
        for j, hl in zip(idx, hit):
            if hl:
                alive[j] = False
    return np.array(nodes), np.array(parent), fixed

def sky_frac(pts):
    u, v, dep = project(pts)
    kn = known(u, v) & (dep > 0.5)
    return float((kn & ~mask_at(MASK_WIDE, u, v)).sum()) / len(pts)

seed, seed_r = [], []
for lb in limbs:
    L = lb['s'][-1]
    x = 0.05 * L
    while x < L * min(1.0, lb['bare']):
        p, _ = at(lb['pts'], lb['s'], x / L)
        if p[2] > Z0 - 0.1:
            seed.append(p); seed_r.append(float(np.interp(x / L, lb['s'] / L, lb['radii'])))
        x += 0.08
ATTR = attraction_points(2400, 700)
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
        rad[i] = min(0.016, (np.sum(rad[ch] ** 2.4) + 0.003 ** 2.4) ** (1 / 2.4))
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
    if up in dropped_chains or (len(chain) >= 3 and sky_frac(nodes[chain]) > 0.28):
        dropped_chains.add(ci - 1); dropped += 1
        continue
    if len(chain) < 3:
        continue
    P = nodes[chain]
    pts = catmull(P[::2] if len(P) > 6 else P, 0.04)
    lvl = 2 if parent[i] < nfix else 3
    r0 = float(min(rad[i] * 1.1, seed_r[parent[i]] * 0.6 if parent[i] < nfix else rad[i] * 1.1))
    twigs.append(add_branch(pts, max(0.004, r0), 0.0025, lvl, 5 if lvl == 2 else 4)); grown += 1
print('GROW', json.dumps(dict(attraction=len(ATTR), nodes=int(len(nodes) - nfix), twigs=grown, not_grown=dropped)))

# ---------------------------------------------------------------- leaves: sprays of small pointed oval leaves
# Colours: dark grey-green (the photo's crown leaves: #2e2d2d-ish in deep shade, #61-#6e mid tones that carry the sky's
# sheen, glossy). The blade's own colour is darker and greener; the gloss adds the grey-blue.
LEAF_HEX = ('#4f5f50', '#5a6b5a', '#465647', '#627360', '#3f4f42', '#677866', '#536453', '#4b5b4c')
def _lin(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
LEAF_LIN = [_lin(h) for h in LEAF_HEX]

leaves = []    # (base, direction, normal, length, colour, stalk id)
stalks = []    # thin stems of the sprays: (start, end)
def sprays_along(b, t0, t1, step):
    """Sprays along a twig or limb: a thin stem 15-30 cm long leaving it outward and a little up, with 4-8 leaves
    on alternate sides and one at the tip; each leaf 6.5-9 cm long, about 0.45 as wide, pointed (the photo: 7-9 px
    long at about 8 m, pointed oval leaves in loose sprays along the limbs)."""
    s = b['s']; L = s[-1]
    x = t0 * L + U(0, step)
    while x < t1 * L:
        p, tan = at(b['pts'], s, x / L)
        out = unit(np.cross(tan, rng.standard_normal(3)))
        rd = unit(out * 0.7 + tan * U(0.2, 0.7) + V3(0, 0, U(-0.05, 0.35)))
        Lr = U(0.15, 0.3); nl = int(rng.integers(4, 9))
        side = unit(np.cross(rd, V3(0, 0, 1)) + rng.standard_normal(3) * 0.25)
        nrm0 = unit(np.cross(side, rd))
        if nrm0[2] < 0:
            nrm0 = -nrm0
        col = LEAF_LIN[int(rng.integers(len(LEAF_LIN)))] * U(0.85, 1.1)
        droop = U(0.0, 0.3)
        sid = len(stalks)
        end = p + rd * Lr + V3(0, 0, -droop * Lr)
        stalks.append((p, end))
        for k in range(nl + 1):
            f = (k + 0.6) / (nl + 0.6) if k < nl else 1.0
            q = p + (end - p) * f
            ll = U(0.065, 0.09) * (1.0 - 0.15 * f)
            sgn = (-1, 1)[k % 2] if k < nl else 0
            d = unit(side * sgn * 0.8 + rd * (0.6 if sgn else 1.0) + V3(0, 0, 0.15) + rng.standard_normal(3) * 0.15)
            n = unit(nrm0 + rng.standard_normal(3) * 0.3)
            n = unit(n - d * np.dot(n, d))
            leaves.append((q, d, n, ll, col * U(0.92, 1.08), sid))
        x += step * U(0.7, 1.3)

for b in branches:
    if b['level'] == 0 and b['name'] != 'rear stem':
        continue
    if b['level'] <= 1 or b['name'] == 'rear stem':
        sprays_along(b, 0.35, min(1.0, b['bare']) - 0.02, 0.12)
    else:
        sprays_along(b, 0.1, 1.0, 0.075)

# a leaf the photo shows as sky cannot be there: from the photo's camera it would be seen against the sky.
# Three points of each leaf are checked (middle, tip, base); all three must fall on the photo's tree.
def _leaf_pts(l, which):
    q, d, n, ll = l[0], l[1], l[2], l[3]
    return q + d * ll * (0.5, 0.95, 0.12)[which]
kn = np.zeros(len(leaves), bool); hits = np.zeros(len(leaves), int)
for w_ in range(3):
    lc = np.array([_leaf_pts(l, w_) for l in leaves])
    u_, v_, d_ = project(lc)
    k_ = known(u_, v_) & (d_ > 0.5)
    kn |= k_
    hits += (k_ & mask_at(MASK_G1, u_, v_)).astype(int)
veto = kn & (hits < 3)
keep = ~veto | (rng.uniform(size=len(leaves)) < 0.02)
leaves = [l for l, k in zip(leaves, keep) if k]
reach = {}                    # each stem ends just past its last kept leaf
for l in leaves:
    a_, e_ = stalks[l[5]]
    f_ = float(np.dot(l[0] - a_, e_ - a_) / max(1e-9, np.dot(e_ - a_, e_ - a_)))
    reach[l[5]] = max(reach.get(l[5], 0.0), f_)
stalks = [(stalks[i][0], stalks[i][0] + (stalks[i][1] - stalks[i][0]) * min(1.0, reach[i] + 0.03)) for i in sorted(reach)]
print('LEAVES', json.dumps(dict(made=int(len(keep)), vetoed=int(veto.sum()), kept=len(leaves), sprays=len(stalks))))

# siblings: turn the whole tree about its trunk
if spin:
    ca, sa = math.cos(spin), math.sin(spin)
    Rz = np.array([[ca, -sa, 0], [sa, ca, 0], [0, 0, 1]])
    for b in branches:
        b['pts'] = b['pts'] @ Rz.T
    leaves = [(Rz @ q, Rz @ d, Rz @ n, ll, c, r) for (q, d, n, ll, c, r) in leaves]
    stalks = [(Rz @ a, Rz @ b) for (a, b) in stalks]

# ---------------------------------------------------------------- meshes
def tube_mesh(name):
    """Every branch as a tube; material 0 (bark) for the trunks and limbs, 1 (twig) for the twigs and the spray stems,
    2 (bare wood) for the cut tips of the bare sticks."""
    verts, faces, uvs, mats = [], [], [], []
    for b in branches:
        m_ = 0 if b['level'] <= 1 else 1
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
        Lb = b['s'][-1] * b['bare']
        for i in range(len(P) - 1):
            for j in range(segs):
                a = base + i * (segs + 1) + j
                faces.append((a, a + 1, a + segs + 2, a + segs + 1))
                mats.append(2 if b['s'][i] >= Lb else m_)
        tip = len(verts)
        cut = b['bare'] < 1.0                          # a cut stick: flat end, pale
        verts.append(P[-1] + T[-1] * R[-1] * (0.2 if cut else 1.5)); uvs.append((0.5, b['s'][-1] / 1.1 + 0.02))
        last = base + (len(P) - 1) * (segs + 1)
        for j in range(segs):
            faces.append((last + j, last + j + 1, tip))
        mats += [2 if cut else m_] * segs
    for (a, e) in stalks:                               # the spray stems: thin three-sided tubes
        d = unit(e - a); n1 = unit(np.cross(d, V3(0.3, 0.6, 0.7))); n2 = np.cross(d, n1)
        k = len(verts)
        for c in (a, e):
            for j in range(3):
                ang = 2 * math.pi * j / 3
                verts.append(c + 0.0015 * (math.cos(ang) * n1 + math.sin(ang) * n2)); uvs.append((j / 3, 0.0))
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
    """Each leaf: a pointed oval blade (10 triangles), folded a little along its midrib, darker at its base."""
    verts, faces, cols = [], [], []
    A = np.linspace(0, 2 * math.pi, 11)[:-1]
    for (q, d, n, ll, col, _) in leaves:
        side = unit(np.cross(n, d))
        c = q + d * ll * 0.5
        k0 = len(verts)
        verts.append(c + n * ll * 0.05); cols.append(col * 0.92)
        for a in A:
            ca, sa = math.cos(a), math.sin(a)
            wv = 0.24 * ll * sa * (1.0 - 0.25 * ca) * (1.0 - 0.55 * max(0.0, ca) ** 3)   # narrower toward the tip
            e = c + d * (0.5 * ll * ca * (1.08 if ca > 0.9 else 1.0)) + side * wv - n * (0.09 * abs(sa) * ll)
            verts.append(e); cols.append(col * (0.86 if ca < -0.5 else 1.0))
        for j in range(10):
            faces.append((k0, k0 + 1 + j, k0 + 1 + (j + 1) % 10))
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
    """Natural grey-brown bark (photo: the trunk #84806b on average, lit side up to #aeafa1, shade #3b3d33): the shared
    bark texture, greyed and darkened, with its relief."""
    m = bpy.data.materials.new('FicusTree_bark')
    nt = m.node_tree; N = nt.nodes; Lk = nt.links
    bsdf = N.get('Principled BSDF')
    tx = N.new('ShaderNodeTexImage'); tx.image = image(os.path.join(args.tex, 'bark.png'))
    nm = N.new('ShaderNodeTexImage'); nm.image = image(os.path.join(args.tex, 'bark_n.png'), 'Non-Color')
    nmap = N.new('ShaderNodeNormalMap'); nmap.inputs['Strength'].default_value = 0.5
    bw = N.new('ShaderNodeRGBToBW')
    mt = N.new('ShaderNodeMath'); mt.operation = 'MULTIPLY_ADD'; mt.use_clamp = False
    mt.inputs[1].default_value = 2.4; mt.inputs[2].default_value = 0.6
    cl = N.new('ShaderNodeClamp'); cl.inputs['Min'].default_value = 0.55; cl.inputs['Max'].default_value = 1.35
    mul = N.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs['Factor'].default_value = 1.0
    sock(mul, 'A', 'RGBA').default_value = (0.08, 0.076, 0.06, 1)
    comb = N.new('ShaderNodeCombineColor')
    Lk.new(tx.outputs['Color'], bw.inputs['Color']); Lk.new(bw.outputs['Val'], mt.inputs[0]); Lk.new(mt.outputs['Value'], cl.inputs['Value'])
    for ch in ('Red', 'Green', 'Blue'):
        Lk.new(cl.outputs['Result'], comb.inputs[ch])
    Lk.new(comb.outputs['Color'], sock(mul, 'B', 'RGBA')); Lk.new(sock(mul, 'Result', 'RGBA', out=True), bsdf.inputs['Base Color'])
    Lk.new(nm.outputs['Color'], nmap.inputs['Color']); Lk.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Roughness'].default_value = 0.75
    return m

def flat_material(name, rgb, rough):
    m = bpy.data.materials.new(name)
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*rgb, 1)
    bsdf.inputs['Roughness'].default_value = rough
    return m

def leaf_material():
    """Vertex colour, glossy (the artificial leaves mirror the sky), a little light through the blade."""
    m = bpy.data.materials.new('FicusTree_leaves')
    nt = m.node_tree; N = nt.nodes; Lk = nt.links
    out = N.get('Material Output'); bsdf = N.get('Principled BSDF')
    vc = N.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
    gain = N.new('ShaderNodeMix'); gain.name = 'tint'; gain.data_type = 'RGBA'; gain.blend_type = 'MULTIPLY'
    gain.inputs['Factor'].default_value = 1.0
    sock(gain, 'B', 'RGBA').default_value = (*[float(x) for x in args.leaf_tint.split(',')], 1)
    Lk.new(vc.outputs['Color'], sock(gain, 'A', 'RGBA'))
    Lk.new(sock(gain, 'Result', 'RGBA', out=True), bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = args.leaf_rough
    bsdf.inputs['Specular IOR Level'].default_value = args.leaf_spec
    trl = N.new('ShaderNodeBsdfTranslucent')
    dim = N.new('ShaderNodeMix'); dim.data_type = 'RGBA'; dim.blend_type = 'MULTIPLY'; dim.inputs['Factor'].default_value = 1.0
    sock(dim, 'B', 'RGBA').default_value = (0.6, 0.85, 0.4, 1)
    Lk.new(sock(gain, 'Result', 'RGBA', out=True), sock(dim, 'A', 'RGBA')); Lk.new(sock(dim, 'Result', 'RGBA', out=True), trl.inputs['Color'])
    mix = N.new('ShaderNodeMixShader'); mix.inputs['Fac'].default_value = 0.15
    Lk.new(bsdf.outputs['BSDF'], mix.inputs[1]); Lk.new(trl.outputs['BSDF'], mix.inputs[2])
    Lk.new(mix.outputs['Shader'], out.inputs['Surface'])
    return m

# ---------------------------------------------------------------- web export (the page's light version)
def cards_for_page():
    """Leaf cards for the page: one card per one or two neighbouring sprays along each twig and limb, each a clump of
    small pointed leaves (atlas cell CELL.ficus). Same layout as the other show trees."""
    cards = []
    C = V3(XC, 0.15, Z0 + (H - Z0) * 0.5)
    if spin:
        C = V3(XC * math.cos(spin) - 0.15 * math.sin(spin), XC * math.sin(spin) + 0.15 * math.cos(spin), C[2])
    lv = np.array([l[0] for l in leaves])
    for b in branches:
        if b['level'] == 0 and b['name'] != 'rear stem':
            continue
        s = b['s']; L = s[-1]
        lim = b['level'] <= 1 or b['name'] == 'rear stem'
        t0, t1 = (0.35, min(1.0, b['bare'])) if lim else (0.08, 1.0)
        step = 0.3 if lim else 0.24
        x = t0 * L + U(0, step)
        while x < t1 * L:
            p, tan = at(b['pts'], s, x / L)
            nrm = unit(np.cross(tan, rng.standard_normal(3)))
            up = unit(tan + V3(0, 0, 0.25) + rng.standard_normal(3) * 0.3)
            up = unit(up - nrm * np.dot(up, nrm))
            h = U(0.16, 0.22)
            cards.append((p, nrm, up, h, U(0.9, 1.08), C))
            x += step * U(0.75, 1.25)
    if len(lv):      # keep only the cards near kept leaves (so the page's crown has the photo's gaps)
        kd = cKDTree(lv)
        d, _ = kd.query(np.array([c[0] + c[2] * c[3] * 0.55 for c in cards]))
        cards = [c for c, dd in zip(cards, d) if dd < 0.14]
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
        e = dict(l=b['level'], p=flat)
        if b['bare'] < 1.0:
            e['b'] = round(float(b['bare']), 3)     # a cut stick: bare pale wood from this fraction of its length
        wood.append(e)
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
wood_o = bpy.data.objects.new('FicusTree_wood', tube_mesh('FicusTree_wood'))
wood_o.data.materials.append(bark_material())
wood_o.data.materials.append(flat_material('FicusTree_twigs', (0.075, 0.062, 0.045), 0.65))
wood_o.data.materials.append(flat_material('FicusTree_cut', (0.42, 0.33, 0.24), 0.8))
leaf_o = bpy.data.objects.new('FicusTree_leaves', leaf_mesh('FicusTree_leaves'))
leaf_o.data.materials.append(leaf_material())
objs = [wood_o, leaf_o]
for o in objs:
    sc.collection.objects.link(o)
allv = np.array([l[0] for l in leaves])
R = float(np.max(np.hypot(allv[:, 0], allv[:, 1]))) + 0.06
TOP = float(max(allv[:, 2].max(), max(b['pts'][:, 2].max() for b in branches))) + 0.04
stats = dict(variant=args.variant, H=round(H, 2), fork=ZF, limbs=len(STEMS) + len(SIDE), twigs=len(twigs),
             leaves=len(leaves), sprays=len(stalks), crown_radius=round(R, 2), top=round(TOP, 2),
             tris=dict(wood=sum(len(p.vertices) - 2 for p in wood_o.data.polygons), leaves=sum(len(p.vertices) - 2 for p in leaf_o.data.polygons)))
print('STATS', json.dumps(stats))
if args.json:
    with open(args.json, 'w') as f:
        json.dump(stats, f)
if args.web:
    web_export(args.web, TOP, R)

def stage():
    """Morning sun from the photo's right and a little in front (the trunk is lit on its right); a sky for the shade."""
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
    sc.objects['Sun'].data.energy = args.sun if photo else args.view_sun
    sc.world.node_tree.nodes['Background'].inputs['Strength'].default_value = args.sky if photo else args.view_sky
    if photo:
        aim_sun(math.radians(args.sun_az), math.radians(args.sun_el))
    else:
        f = cam.matrix_world.to_3x3() @ mathutils.Vector((0, 0, -1))
        aim_sun(math.atan2(-f.y, -f.x) - math.radians(40), math.radians(35 if cam.name != 'top' else 55))

def camera(name, loc, target, lens=26, ortho=None, res=(1100, 1375), axes=None):
    cam = bpy.data.cameras.new(name)
    if ortho:
        cam.type = 'ORTHO'; cam.ortho_scale = ortho
    else:
        cam.lens = lens
    cam.sensor_width = 36
    cam.clip_start = 0.03
    o = bpy.data.objects.new(name, cam); sc.collection.objects.link(o)
    o.location = loc
    if axes is not None:          # the photo's camera: its right, up and backward axes in the world
        M = mathutils.Matrix([[axes[0][i], axes[1][i], axes[2][i]] for i in range(3)])
        o.rotation_euler = M.to_euler()
    else:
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

if args.preview or args.final or args.sweep:
    os.makedirs(args.out, exist_ok=True)
    stage()
    span = max(TOP, 2 * R) * 1.06
    LV = np.array([l[0] for l in leaves])
    band = (LV[:, 2] > 4.0) & (LV[:, 2] < 5.0)          # close-up: a spray on the crown's front
    j = int(np.argmax(np.where(band, -LV[:, 1] - 0.3 * np.abs(LV[:, 0] - XC), -1e9)))
    pc = LV[j]; radial = unit(V3(pc[0] - XC, pc[1] - 0.8, 0.0))
    cams = {
        # the photo's own camera (front_mask.json): 866 px focal length on the 900 px side, 900 x 1600
        'photo1': camera('photo1', tuple(CP), None, lens=FPX / 1600 * 36, res=(900, 1600), axes=(RX, UY, -FWD)),
        'q34': camera('q34', (-7.0, -8.0, 2.0), (XC, 0, TOP * 0.5), lens=30),
        'q34_back': camera('q34_back', (8.0, 7.5, 2.0), (XC, 0, TOP * 0.5), lens=30),
        'elev_front': camera('elev_front', (XC, -40, span / 2), (XC, 0, span / 2), ortho=span),
        'elev_side': camera('elev_side', (40, 0, span / 2), (0, 0, span / 2), ortho=span),
        'top': camera('top', (XC, 0, 40), (XC, 0.0001, 0), ortho=2 * R * 1.1, res=(1200, 1200)),
        'close_leaves': camera('close_leaves', tuple(pc + radial * 0.9 + V3(0, 0, -0.15)), tuple(pc - radial * 0.1), lens=50, res=(1200, 1000)),
        'close_fork': camera('close_fork', (-1.4, -3.2, 2.0), (0.3, 0.0, ZF), lens=30, res=(1000, 1200)),
        'close_top': camera('close_top', (-0.8, -2.6, 5.2), (0.6, 0.2, 5.6), lens=35, res=(1200, 1000)),
    }
    if args.sweep:
        render_setup(32)
        lm = bpy.data.materials['FicusTree_leaves'].node_tree.nodes
        for i, c in enumerate(json.loads(args.sweep)):
            light_for(cams['photo1'])
            sc.objects['Sun'].data.energy = c.get('sun', args.sun)
            sc.world.node_tree.nodes['Background'].inputs['Strength'].default_value = c.get('sky', args.sky)
            lm['Principled BSDF'].inputs['Roughness'].default_value = c.get('rough', args.leaf_rough)
            lm['Principled BSDF'].inputs['Specular IOR Level'].default_value = c.get('spec', args.leaf_spec)
            sock(lm['tint'], 'B', 'RGBA').default_value = (*c.get('tint', [float(x) for x in args.leaf_tint.split(',')]), 1)
            shoot(cams['photo1'], os.path.join(args.out, f'sweep{i}.png'), 1.0)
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
