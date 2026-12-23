"""The bodies under the clothes: the MakeHuman base mesh, shaped by age, sex, build and height, and posed.

The mesh, its shape targets, rig and weights are the MakeHuman / MPFB2 assets, released as CC0. They come in the
Python package `anny` (pip download --no-deps anny; unzip), folder anny/data/mpfb2; give that folder in MPFB2_DIR.
Nobody in particular: the bodies are averages of the targets, never fitted to a photo or a person.

Units: metres, z up, facing -y, the person's left at +x, feet on z = 0.
"""
import functools, gzip, json, os
import numpy as np

DATA = os.environ.get('MPFB2_DIR', '')
NV = 13380                                       # body vertices; helpers and joint cubes follow
to_z_up = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1) * 0.1


@functools.lru_cache(None)
def base():
    v, uv, faces, fuv, groups, g = [], [], [], [], {}, None
    for l in open(os.path.join(DATA, '3dobjs/base.obj')):
        t = l.split()
        if not t: continue
        if t[0] == 'v': v.append([float(x) for x in t[1:4]])
        elif t[0] == 'vt': uv.append([float(x) for x in t[1:3]])
        elif t[0] == 'g': g = t[1]
        elif t[0] == 'f':
            c = [p.split('/') for p in t[1:]]; i = [int(p[0]) - 1 for p in c]
            groups.setdefault(g, set()).update(i)
            if g in ('body', 'helper-l-eye', 'helper-r-eye'): faces.append(i); fuv.append([int(p[1]) - 1 for p in c])
    return np.array(v), np.array(uv), faces, fuv, {k: np.array(sorted(s)) for k, s in groups.items()}


@functools.lru_cache(None)
def target(name):
    p = os.path.join(DATA, 'targets', name + '.target.gz')
    if not os.path.exists(p): return None
    i, d = [], []
    for l in gzip.open(p, 'rt'):
        t = l.split()
        if len(t) == 4 and t[0][0] != '#': i.append(int(t[0])); d.append([float(x) for x in t[1:]])
    return np.array(i, int), np.array(d).reshape(-1, 3)


def mix(x, stops):
    """Weights of the named stops around x (0..1)."""
    for (a, na), (b, nb) in zip(stops, stops[1:]):
        if x <= b: k = (x - a) / (b - a); return {na: 1 - k, nb: k}
    return {stops[-1][1]: 1.0}


def shape(sex, age, muscle=.5, weight=.5, height=.5, cup=.5, race=(('caucasian', .6), ('african', .15), ('asian', .25)), extra=()):
    """All vertices (helpers too) of one body, z up, before the final height."""
    v = base()[0].copy()
    ages = mix(age, [(0, 'baby'), (.1875, 'child'), (.5, 'young'), (1, 'old')])
    mus = mix(muscle, [(0, 'minmuscle'), (.5, 'averagemuscle'), (1, 'maxmuscle')])
    wei = mix(weight, [(0, 'minweight'), (.5, 'averageweight'), (1, 'maxweight')])
    hei = mix(height, [(0, 'minheight'), (.5, ''), (1, 'maxheight')])
    cups = mix(cup, [(0, 'mincup'), (.5, 'averagecup'), (1, 'maxcup')])

    def add(name, w):
        if w < 1e-4: return
        t = target(name)
        if t is not None: v[t[0]] += t[1] * w
    for a, wa in ages.items():
        for r, wr in race: add(f'macrodetails/{r}-{sex}-{a}', wa * wr)
        for m, wm in mus.items():
            for q, wq in wei.items():
                w = wa * wm * wq
                add(f'macrodetails/universal-{sex}-{a}-{m}-{q}', w)
                for h, wh in hei.items():
                    if h: add(f'macrodetails/height/{sex}-{a}-{m}-{q}-{h}', w * wh)
                if sex == 'female':
                    for c, wc in cups.items(): add(f'breast/{sex}-{a}-{m}-{q}-{c}-averagefirmness', w * wc)
    for name, w in extra: add(name, w)
    return to_z_up(v)


@functools.lru_cache(None)
def rig():
    d = json.load(open(os.path.join(DATA, 'rigs/standard/rig.mixamo.json'))); d = d.get('bones', d)
    w = json.load(open(os.path.join(DATA, 'rigs/standard/weights.mixamo.json')))['weights']
    short = lambda n: n.replace('mixamorig:', '')
    order, left = [], dict(d)
    while left:
        for n in list(left):
            if not left[n]['parent'] or short(left[n]['parent']) in order: order.append(short(n)); del left[n]
    W = np.zeros((NV, len(order)))
    for n, l in w.items():
        for i, x in l:
            if i < NV: W[i, order.index(short(n))] = x
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    return order, {short(n): short(b['parent']) for n, b in d.items()}, {short(n): b for n, b in d.items()}, W


class Body:
    def __init__(self, height, **kw):
        a = shape(**kw); _, _, faces, _, groups = base()
        b = a[:NV]; k = height / (b[:, 2].max() - b[:, 2].min()); a = (a - [0, 0, b[:, 2].min()]) * k
        self.h, self.all, self.v = height, a, a[:NV]
        self.names, self.parent, bones, self.W = rig()
        at = lambda e: a[groups[e['cube_name']]].mean(0) if e['strategy'] == 'CUBE' else a[e.get('vertex_indices') or [e['vertex_index']]].mean(0)
        self.head = {n: at(bones[n]['head']) for n in self.names}
        self.tail = {n: at(bones[n]['tail']) for n in self.names}
        self.eyes = [a[groups[g]] for g in ('helper-l-eye', 'helper-r-eye')]

    def pose(self, rot, root=(0, 0, 0)):
        """rot: {bone: 3x3 rotation about the body's own axes, applied at the bone's head}. Returns 4x4 per bone."""
        M = {}
        for n in self.names:
            R = np.eye(4); R[:3, :3] = rot.get(n, np.eye(3)); h = self.head[n]
            R[:3, 3] = h - R[:3, :3] @ h
            M[n] = (M[self.parent[n]] if self.parent[n] else np.eye(4)) @ R
        T = np.eye(4); T[:3, 3] = root
        return np.stack([T @ M[n] for n in self.names])

    @staticmethod
    def skin(v, W, M):
        T = (W @ M.reshape(len(M), 16)).reshape(-1, 4, 4); return (T[:, :3, :3] @ v[:, :, None])[:, :, 0] + T[:, :3, 3]


def rx(d): c, s = np.cos(np.radians(d)), np.sin(np.radians(d)); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def ry(d): c, s = np.cos(np.radians(d)), np.sin(np.radians(d)); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rz(d): c, s = np.cos(np.radians(d)), np.sin(np.radians(d)); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


# ---------------------------------------------------------------- poses ----
# Rotations are about the body's axes, each relative to its parent bone. Facing -y: rx(+) on a leg swings it
# FORWARD is rx(-) for a limb hanging down (its foot goes to -y).
def gait(p, period, pts):
    """A smooth periodic curve through (phase %, value) points."""
    from scipy.interpolate import CubicSpline
    x = [q[0] for q in pts] + [100]; y = [q[1] for q in pts] + [pts[0][1]]
    return float(CubicSpline(x, y, bc_type='periodic')((p / period * 100) % 100))


# usual walking angles over one stride from heel strike, degrees (rounded from textbook gait curves)
HIP = [(0, 27), (12, 22), (30, 3), (50, -17), (60, -10), (75, 19), (87, 29)]
KNEE = [(0, 4), (13, 16), (38, 5), (52, 14), (62, 38), (73, 58), (88, 20)]
ANKLE = [(0, 0), (8, -5), (30, 6), (46, 10), (62, -16), (78, 1), (90, 1)]       # + toes up


def aim(a, b):
    """The smallest rotation that turns direction a into direction b."""
    a, b = a / np.linalg.norm(a), np.asarray(b, float) / np.linalg.norm(b); v, c = np.cross(a, b), a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)


def down(out, fwd):
    """Direction of a hanging limb: degrees outward (to +x) and forward (to -y)."""
    return rx(-fwd) @ ry(-out) @ np.array([0, 0, -1.0])


def about(axis, deg):
    x, y, z = axis / np.linalg.norm(axis); K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); a = np.radians(deg); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K


def limbs(b, arm=((9, -2), (4, 12)), arm_r=None, leg=((1.5, 0), (1.5, 0)), leg_r=None, foot=(0, 0), curl=26, trunk=np.eye(3), twist=(18, 34)):
    """Rotations that aim arms and legs. arm, leg: (outward, forward) degrees for the upper and the lower part of
    the left limb (and *_r of the right; the same if left out). foot: toes up, left and right.
    twist: turns the forearm and the hand so that the thumbs point forward."""
    R, F = {}, np.diag([-1.0, 1, 1])
    for s, S, A, L, toe in ((1, 'Left', arm, leg, foot[0]), (-1, 'Right', arm_r or arm, leg_r or leg, foot[1])):
        side = np.eye(3) if s == 1 else F
        for up, lo, D, P in ((S + 'Arm', S + 'ForeArm', A, trunk), (S + 'UpLeg', S + 'Leg', L, np.eye(3))):
            W1 = P @ aim(b.tail[up] - b.head[up], side @ down(*D[0])); W2 = P @ aim(b.tail[lo] - b.head[lo], side @ down(*D[1]))
            R[up] = P.T @ W1; R[lo] = W1.T @ W2
            if up.endswith('UpLeg'): R[S + 'Foot'] = W2.T @ rz(s * 4) @ rx(-toe)
        turn = lambda a: about(b.tail[S + 'ForeArm'] - b.head[S + 'ForeArm'], -s * a); R[S + 'ForeArm'] = R[S + 'ForeArm'] @ turn(twist[0]); R[S + 'Hand'] = turn(twist[1])
        ax = b.head[S + 'HandPinky1'] - b.head[S + 'HandIndex1']; ax /= np.linalg.norm(ax)
        K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]])
        for f, m in (('Index', .7), ('Middle', .9), ('Ring', 1), ('Pinky', 1.1)):
            for j in (1, 2, 3): a = np.radians(curl * m) * s; R[f'{S}Hand{f}{j}'] = np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
    return R


def dress(b, leg=1.5):
    """The pose the clothes are made in: arms as in the rest pose, legs brought together."""
    R = limbs(b, leg=((leg, 0), (leg, 0)), curl=0, twist=(0, 0))
    return {n: r for n, r in R.items() if 'Leg' in n or 'Foot' in n}


def stand(b, turn=0.0, arm=((9, -2), (4, 10)), arm_r=None, leg=1.5):
    R = limbs(b, arm, arm_r, leg=((leg, 0), (leg, 0))); R['Head'] = rz(turn); return R


def walk(b, t, k=1.0, swing=1.0, out=10.0):
    """t: 0..1 of a stride; the left heel strikes at 0, the right at 0.5. k: size of the step, 0 standing."""
    A, L, toe = [], [], []
    for ph in (t, t + .5):
        h, n, a = gait(ph, 1, HIP) * k, gait(ph, 1, KNEE) * (.2 + .8 * k), gait(ph, 1, ANKLE) * k
        L.append(((1, h), (1, h - n))); toe.append(h - n + a)
        c = -np.cos(2 * np.pi * ph) * swing * k                       # opposite to its own leg
        A.append(((out, 17 * c - 3), (out - 5, 17 * c + 11 + 9 * max(0, c))))
    tw = 5 * np.cos(2 * np.pi * t) * k                                  # the forward leg takes its hip forward
    H = rz(-tw) @ ry(2 * np.sin(2 * np.pi * t) * k)
    R = limbs(b, A[0], A[1], L[0], L[1], toe)
    R['Hips'] = H; R['Spine'] = rz(tw) @ H.T @ rz(0) @ rx(2 * k); R['Spine2'] = rz(tw * .8); R['Neck'] = rz(-tw * .8)
    for S in ('Left', 'Right'): R[S + 'UpLeg'] = H.T @ R[S + 'UpLeg']
    return R


def sit(b):
    R = limbs(b, arm=((9, 22), (-14, 68)), leg=((5, 85), (3, 2)), twist=(0, 0))
    R['Spine'] = rx(3); return R


def ground(b, M, v=None):
    """Lift or lower the pose so that its lowest point is on z = 0."""
    q = Body.skin(b.v, b.W, M) if v is None else v
    M = M.copy(); M[:, 2, 3] -= q[:, 2].min(); return M
