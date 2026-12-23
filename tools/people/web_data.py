"""From the simulated people (build_people.py) to what the web page draws.

usage: MPFB2_DIR=... python web_data.py WORK_DIR SITE_DIR            writes SITE_DIR/data/people.js and SITE_DIR/img/people.webp
       MPFB2_DIR=... python web_data.py WORK_DIR --one NAME          bakes one person into WORK_DIR/web_NAME.npz (run several at once)

Every person gets three versions: near (textured), middle and far (colours at the points). Their points are tied to
the full model's surface, so all three move with the simulated cloth. A frame is a picture of the whole body: 12 of
the stride, then standing, standing with a hand raised, sitting.
"""
import base64, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.ndimage import distance_transform_edt
from scipy.spatial import cKDTree
import human as H, build_people as B

ORDER = ['thobe', 'ghutra', 'abaya', 'niqab', 'polo', 'coat', 'boy', 'girl']
CELL, TRIS, STAND = 512, (3600, 850, 220), 12
FRAMES = list(range(0, 24, 2)) + [24, 25, 26]
# share of the triangles by part, near / middle / far
SHARE = {'robe': (.40, .42, .40), 'dress': (.36, .36, .34), 'coat': (.34, .34, .32), 'shirt': (.24, .26, .26), 'trousers': (.18, .2, .22), 'shemagh': (.19, .20, .22), 'hijab': (.19, .2, .22),
         'hair': (.16, .12, .12), 'tail': (.03, .04, .04), 'face': (.32, .14, .12), 'skin': (.14, .13, .12), 'igal': (.03, .03, .03), 'shoes': (.08, .07, .08), 'eyes': (.015, 0, 0), 'top': (.03, .03, .03), 'collar': (.08, .03, .03)}


def srgb(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


class Look:
    """The colour of any point of a person, from where it lies on the body. Tinted parts are painted near white."""
    def __init__(self, name, d):
        self.n, self.d, self.k = name, d, float(d['k']); self.eL, self.eR = d['eyeL'], d['eyeR']
        P = B.Person.__new__(B.Person); motion, B.Person.motion = B.Person.motion, lambda s: None
        try: P.__init__(name, '/tmp')
        finally: B.Person.motion = motion
        im = bpy.data.images.load(os.path.join(H.DATA, 'textures/mpfb_lips.jpg')); w, h = im.size; a = np.array(im.pixels[:], np.float32).reshape(h, w, -1)[:, :, 0]
        uv = np.zeros((H.NV, 2)); _, U, F, FU, _ = H.base()
        for f, fu in zip(F, FU):
            if max(f) < H.NV: uv[f] = U[fu]
        lip = a[np.clip((uv[:, 1] * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * w).astype(int), 0, w - 1)] * (P.whead > .5)
        if np.median(lip[P.whead > .5]) > .5: lip = (1 - lip) * (P.whead > .5)
        self.p = P; self.tree, self.lip = cKDTree(P.V), lip; q = P.V[lip > .5]; self.mouth = q.mean(0); self.face_y = P.V[P.whead > .8][:, 1].min(); self.head_y = P.V[P.whead > .8][:, 1].max()

    def noise(self, P, f): return sum(np.sin(P @ np.array(v) * f + i) for i, v in enumerate(([1, 2.1, .7], [-1.7, .9, 1.9], [.6, -1.5, 2.3]))) / 3

    def skin(self, P):
        k, n = self.k, self.n; c = np.ones((len(P), 3)); e = (self.eL + self.eR) / 2; x, y, z = P.T; ax = np.abs(x); head = z > self.d['chin'] - .02 * k; female = n in ('abaya', 'niqab', 'coat', 'girl'); child = n in ('boy', 'girl')
        c *= 1 + .018 * self.noise(P, 60 / k)[:, None] + .012 * self.noise(P, 900)[:, None]
        front = step(e[1] + .05 * k, e[1] + .02 * k, y); ex = abs(self.eL[0]); mz = self.mouth[2]
        glow = lambda cx, cz, rx, rz: np.exp(-(((ax - cx * k) / (rx * k)) ** 2 + ((z - cz) / (rz * k)) ** 2)) * front
        c *= 1 - glow(.040, mz + .030 * k, .019, .015)[:, None] * np.array([.01, .08, .07]) * (1 if female or child else .7)                                     # cheeks, nose, chin
        c *= 1 - glow(0, mz + .034 * k, .012, .009)[:, None] * np.array([0, .06, .05]); c *= 1 + .05 * glow(0, e[2] + .045 * k, .03, .02)[:, None] + .05 * glow(.036, mz + .046 * k, .014, .007)[:, None]
        di, ii = self.tree.query(P, 12); w = np.exp(-(di / (.0032 * k)) ** 2) + 1e-9; lip = (self.lip[ii] * w).sum(1) / w.sum(1) * head; lip = step(.25, .75, lip)
        c *= 1 - lip[:, None] * (np.array([.10, .32, .26]) if female and not child else np.array([.07, .19, .15])) * (1 + .10 * np.sin(x / k * 1500) * .5)[:, None]
        # eyebrows: hairs that lean outwards, dense in the middle, fading at both ends
        u = (ax - ex) / (.026 * k); arch = e[2] + (.0222 - .0026 * (u - .35) ** 2 - .0042 * np.maximum(u - .55, 0)) * k; th = (.0030 if female or child else .0043) * k * np.clip(1.05 - .62 * np.maximum(u, 0) ** 1.4, .22, 1.1)
        hair = .5 + .5 * np.sin((ax * (1.0 + .8 * np.clip(u, 0, 1)) - (z - arch) * np.clip(.4 + 1.1 * u, .2, 1.8)) / k * 3600 + 2 * self.noise(P, 500))
        brow = step(-.80, -.25, u) * step(1.18, .75, u) * step(th * 1.15, th * .35, np.abs(z - arch)) * front; c *= 1 - (brow * (.72 + .28 * hair))[:, None] * (np.array([.62, .68, .72]) if female or child else np.array([.76, .81, .84]))
        # eyes: a dark upper lash line, a soft crease above it, a light lower line
        dx, dz = (ax - ex) / k, (z - e[2]) / k; r = np.hypot(dx / 1.45, dz / .78); up = step(-.002, .002, dz); lash = step(.0142, .0112, r) * front; c *= 1 - (lash * (.30 + .52 * up) * (1 if female else .64))[:, None]
        wing = step(.0022, .0006, np.abs(dz - .0035 - .22 * (dx - .017))) * step(.0165, .0185, dx) * step(.0255, .0205, dx) * front * (.6 if female and not child else 0); c *= 1 - wing[:, None]
        crease = np.exp(-((r - .0175) / .0016) ** 2) * up * front; c *= 1 - crease[:, None] * np.array([.16, .22, .24]); soc = step(.027, .013, r) * front; c *= 1 - soc[:, None] * np.array([.05, .09, .09])
        if n in ('thobe', 'ghutra', 'polo'):                                                                              # a short trimmed beard: single hairs, thin towards the cheek
            s = (y - self.face_y) / (self.head_y - self.face_y); hi = np.interp(s, [0, .12, .22, .34, .46, .52], [.0175, .014, -.002, .010, .045, .06]) * k + mz
            lo = self.d['chin'] + np.interp(s, [.05, .5], [-.016, .010]) * k; b = step(.0065 * k, -.0065 * k, z - hi + .0022 * k * self.noise(P, 420)) * step(-.012 * k, .008 * k, z - lo) * step(.57, .49, s) * (1 - np.clip(lip * 2.2, 0, 1))
            hr = .5 + .5 * np.sin((x * .9 + y * 1.6 + z * .35) / k * 2600 + 3 * self.noise(P, 260)); a = {'thobe': .86, 'ghutra': .82, 'polo': .70}[n]; c *= 1 - (b * a * (.80 + .20 * hr))[:, None] * np.array([.91, .97, 1.0])
        if n in ('polo', 'boy', 'girl'): h = self.p.hairline(P); c *= 1 - (step(-.004 * k, .006 * k, h + .0025 * k * self.noise(P, 700)) * head)[:, None] * np.array([.62, .68, .72])      # the roots under the edge of the hair
        return np.clip(c, .02, 1.12)

    def __call__(self, part, P):
        n, k = self.n, self.k; x, y, z = P.T; one = np.ones((len(P), 3)); weave = 1 + .018 * self.noise(P, 900)[:, None]
        if part in ('skin', 'face'): return self.skin(P)
        if part == 'eyes':
            c = np.tile(srgb('ded6cc'), (len(P), 1)); ctr = np.where(x[:, None] > 0, self.eL, self.eR); r = np.hypot(x - ctr[:, 0], z - ctr[:, 2]) / k; f = y < ctr[:, 1]
            dx, dz = (x - ctr[:, 0]) / k, (z - ctr[:, 2]) / k; mix = lambda c, q, w: c * (1 - w[:, None]) + q * w[:, None]; c = c * (1 - .30 * step(.002, .0065, dz)[:, None]) * (1 - .12 * step(.006, .011, np.abs(dx))[:, None])
            c = mix(c, srgb('1d130d'), step(.0071, .0063, r) * f); c = mix(c, srgb('6b452b') * (1 + .15 * np.sin(np.arctan2(dz, dx) * 22))[:, None] * (1 - 45 * np.clip(dz, 0, 1))[:, None], step(.0061, .0052, r) * f)
            c = mix(c, srgb('0b0908'), step(.0031, .0025, r) * f); return mix(c, np.ones(3), step(.0014, .0007, np.hypot(dx + .0017, dz - .0021)) * f)
        if part == 'shemagh' and n == 'thobe':                                           # red on white, small checks, a plain edge
            a = np.arctan2(x, -(y - .0)); u, v = a * 38 / np.pi, z / .013; ch = (np.sin(u * np.pi) * np.sin(v * np.pi)); m = step(-.55, .35, ch + .35 * np.sin(u * np.pi * .5) * np.sin(v * np.pi * .5) + .25)
            return (one * srgb('f4efea') * (1 - m[:, None]) + srgb('b3242f') * m[:, None]) * weave
        if part == 'hijab': return one * weave * .98
        if part in ('hair', 'tail'): return np.clip(1 + (.16 * np.sin(np.arctan2(x - .02 * k, -(y - self.d['eye'][1] - .08 * k)) * 150 + 5 * self.noise(P, 40 / k)) + .14 * self.noise(P, 300) + .10 * self.noise(P, 90 / k))[:, None], .5, 1.4) * one
        if part == 'igal': return np.tile(srgb('121214'), (len(P), 1)) * (1 + .3 * self.noise(P, 800)[:, None])
        if part == 'top': return np.tile(srgb('efece6'), (len(P), 1))
        if part == 'shoes':
            up, sole, h = {'thobe': ('4a2f1e', '2c1d14', .016), 'ghutra': ('1b1715', '0f0d0c', .012), 'abaya': ('17161a', '0e0d10', .008), 'niqab': ('17161a', '0e0d10', .008), 'polo': ('eceae6', 'f6f5f2', .022),
                           'coat': ('d9cbb3', 'a98e6c', .010), 'boy': ('4b4e55', 'dcdcda', .022), 'girl': ('eeece9', 'f7f6f4', .018)}[n]
            return np.where((z < h * k)[:, None], srgb(sole), srgb(up)) * (1 - .12 * step(.004, .0, np.abs(z - h * k))[:, None])
        c = one * weave
        if part == 'robe' and n in ('thobe', 'ghutra'):
            f = y < 0; line = step(.0045, .001, np.abs(np.abs(x) - .014)) * (z > self.d['neck'] - .40 * k) * f; c *= 1 - .13 * line[:, None]
            for i in range(4): c *= 1 - .3 * (step(.007, .004, np.hypot(x, z - self.d['neck'] + (.05 + .09 * i) * k)) * f)[:, None]
            c *= 1 - .10 * step(.004, .001, np.abs(z - .06 - .028))[:, None]
        if part == 'coat': c *= 1 - .14 * (step(.006, .002, np.abs(np.abs(x) - .085 + .10 * np.clip(z - self.d['neck'] + .30 * k, 0, 1))) * (z > self.d['neck'] - .34 * k) * (y < 0))[:, None]
        if part == 'shirt' and n == 'polo':
            c *= 1 - .22 * (step(.005, .0015, np.abs(np.abs(x) - .016)) * (z > self.d['neck'] - .16 * k) * (y < 0))[:, None]
            c *= 1 - .22 * step(.005, .0015, np.abs(z - self.d['neck'] + .012 * k))[:, None]
        if part == 'trousers' and n == 'boy':
            c *= 1 + (.22 * np.exp(-((z - .27) / .12) ** 2) * (y < -.0) + .06 * self.noise(P, 40))[:, None]; c *= 1 - .25 * step(.005, .0015, np.abs(z - .075))[:, None]
        if part == 'dress': c *= 1 - .16 * step(.006, .002, np.abs(z - self.d['hip'] - .115 * k))[:, None]
        return c


def tris(F): a = np.array([[f[0], f[i], f[i + 1]] for f in F for i in range(1, 3) if f[i + 1] >= 0], int); return a


def normals(P, T):
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); out = np.zeros_like(P)
    for i in range(3): np.add.at(out, T[:, i], n)
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)


def smooth(A, T, it=2, f=.5):
    """Takes the crumples a page cannot show out of simulated cloth. A: (frames, points, 3)."""
    n = A.shape[1]; from scipy.sparse import coo_matrix, diags
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); M = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); M.data[:] = 1
    M = diags(1 / np.maximum(np.asarray(M.sum(1)).ravel(), 1)) @ M
    for _ in range(it): A = np.stack([a + f * (M @ a - a) for a in A])
    return A


def lay(parts, k):
    """A clean neck opening: the rough edge of the cloth is drawn onto an even curve round the neck, and a sewn band sits on it.
    Both follow the skin under them in every picture."""
    c = next((p for p in parts if p['name'] == 'collar'), None); s = next(p for p in parts if p['name'] == 'skin')
    if c is None: return
    low = lambda a: a - normals(a, c['T']) * .009 * k                                               # the shoulders under the cloth: the old collar, put back on the skin
    s = dict(P=np.concatenate([s['P'], low(c['P'])]), T=np.concatenate([s['T'], c['T'] + len(s['P'])]), A=np.stack([np.concatenate([a, low(b)]) for a, b in zip(s['A'], c['A'])])); top = c['P'][:, 2].max()
    tree = BVHTree.FromPolygons(s['P'].tolist(), s['T'].tolist()); N = [normals(a, s['T']) for a in s['A']]
    def on(q, lift):
        """points of the standing body pinned to the skin, then carried through all pictures at a height above it"""
        hit = [tree.find_nearest(Vector(v)) for v in q]; t = s['T'][[h[2] for h in hit]]; q = np.array([h[0][:] for h in hit]); a, b, g = (s['P'][t[:, j]] for j in range(3))
        w = np.linalg.solve(np.stack([b - a, g - a, np.cross(b - a, g - a)], 2), (q - a)[:, :, None])[:, :2, 0]; w = np.c_[1 - w.sum(1), w]
        return np.stack([((A[t] + n[t] * np.reshape(lift, (-1, 1, 1))) * w[:, :, None]).sum(1) for A, n in zip(s['A'], N)])
    for p in parts:
        if p['name'] not in ('robe', 'dress', 'shirt'): continue
        e = np.sort(np.concatenate([p['T'][:, [0, 1]], p['T'][:, [1, 2]], p['T'][:, [2, 0]]]), 1); u, n = np.unique(e, axis=0, return_counts=True); rim = np.unique(u[n == 1]); R = p['P'][rim]
        rim = rim[(R[:, 2] > top - .14 * k) & (np.abs(R[:, 0]) < .14 * k)]; R = p['P'][rim]; cy = (R[:, 1].min() + R[:, 1].max()) / 2
        turn = lambda v: np.arctan2(v[:, 0], v[:, 1] - cy); wave = lambda t: np.stack([np.ones_like(t), np.cos(t), np.sin(t), np.cos(2 * t), np.sin(2 * t), np.cos(3 * t)], 1)
        fit = np.linalg.lstsq(wave(turn(R)), R, rcond=None)[0]; fit[:, 0] *= 1 if k > .85 else .84; edge = lambda t: wave(t) @ fit
        move = on(edge(turn(R)), .006 * k) - p['A'][:, rim]; far, near = cKDTree(R).query(p['P'], 6); w = step(.06 * k, .004 * k, far[:, 0]); i = np.where(w > 0)[0]; g = 1 / (far[i] + .002 * k); g /= g.sum(1, keepdims=True)
        p['A'][:, i] += (move[:, near[i]] * g[None, :, :, None]).sum(2) * w[None, i, None]
        m = 40; t = np.arange(m) * 2 * np.pi / m; q = edge(t); up = np.c_[-q[:, 0], cy - q[:, 1], np.full(m, .09 * k)]; up /= np.linalg.norm(up, axis=1, keepdims=True); tall = .030 if p['name'] == 'robe' else .014
        ring = [(-.010, .005), (-.009, .0105), (tall * .4, .0105), (tall, .0095), (tall + .001, .002)]; Q = np.concatenate([q + up * h * k for h, _ in ring]); lift = np.repeat([l * k for _, l in ring], m); j = np.arange(m); T = []
        for r in range(len(ring) - 1): x, y = r * m + j, r * m + (j + 1) % m; T += [np.c_[x, x + m, y], np.c_[y, x + m, y + m]]
        c['T'] = np.concatenate(T); A = on(Q, lift).reshape(len(s['A']), len(ring), m, 3); c['P'] = Q
        for _ in range(3): A = .5 * A + .25 * (np.roll(A, 1, 2) + np.roll(A, -1, 2))
        c['A'] = A.reshape(len(A), -1, 3)
        if (normals(Q, c['T'])[2 * m:3 * m] * (Q[2 * m:3 * m] - [0, cy, 0]) * [1, 1, 0]).sum() < 0: c['T'] = c['T'][:, ::-1]


def load(work, name):
    d = np.load(os.path.join(work, name + '.npz')); parts = []; tints = d['part']
    for i, nm in enumerate(d['names']):
        P, T, A = d[f'P{i}'].astype(float), tris(d[f'F{i}']), d[f'A{i}'][FRAMES].astype(float); nm = str(nm)
        if nm in ('robe', 'coat', 'dress', 'shirt', 'trousers', 'shemagh'): A = smooth(A, T)
        parts.append(dict(name=nm, tint=int(tints[i]), P=P, T=T, A=A))
    lay(parts, float(d['k']))
    parts = [q for p in parts for q in (split(p, float(d['chin']) - .03 * float(d['k'])) if p['name'] == 'skin' else [p])]
    return d, parts


def take(p, keep):
    u = np.unique(p['T'][keep]); r = np.full(len(p['P']), -1); r[u] = np.arange(len(u)); q = dict(p, P=p['P'][u], T=r[p['T'][keep]], A=p['A'][:, u])
    if 'ao' in p: q['ao'] = p['ao'][u]
    return q


def split(p, z): f = p['P'][p['T']][:, :, 2].mean(1); return [dict(take(p, m), name=n) for m, n in ((f > z, 'face'), (f < z + .025, 'skin')) if m.any()]      # overlapping, so that no crack shows


def ao(parts, chin, rays=20):
    """How much sky each point sees, 0..1, standing and at two moments of the stride; drops what nobody can see."""
    T = np.concatenate([p['T'] + o for p, o in zip(parts, np.cumsum([0] + [len(p['P']) for p in parts]))]); rnd = np.random.default_rng(3)
    D = rnd.normal(size=(rays, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True)
    for p in parts: p['sky'] = []
    for f in (STAND, 0, 3):
        V = np.concatenate([p['A'][f] for p in parts] + [[[-9, -9, 0], [9, -9, 0], [9, 9, 0], [-9, 9, 0]]]); n = len(V) - 4
        cast = BVHTree.FromPolygons(V.tolist(), np.concatenate([T, [[n, n + 1, n + 2], [n, n + 2, n + 3]]]).tolist()).ray_cast
        for p in parts:
            P = p['A'][f]; N = normals(P, p['T']); O = P + N * .004; r = np.zeros(len(P))
            for i in range(len(P)):
                o = Vector(O[i]); s = 0
                for v in (D + N[i]).tolist(): h = cast(o, v, .45)[3]; s += 1 if h is None else h / .45
                r[i] = s / rays
            p['sky'].append(smooth(r[None, :, None].repeat(3, 2), p['T'], 2)[0, :, 0])
    for i, p in enumerate(parts):
        a, b, c = p.pop('sky'); p['ao'] = np.maximum(.6 * a + .2 * b + .2 * c, .3); m = np.maximum(np.maximum(a, b), c)
        if p['name'] in ('face', 'skin', 'top', 'shoes', 'trousers', 'collar'): keep = (m[p['T']] > (.12 if p['name'] in ('trousers', 'skin') else .06)).any(1); parts[i] = take(p, keep) if keep.any() else p


def decimate(p, n, front=None):
    """front: for the head, the depth where the face begins; it is magnified there while triangles are taken away, so that the
    face keeps more of them than the ears and the back of the head."""
    P = p['A'][STAND]; zc = P[:, 2].mean() if len(P) else 0; grow = lambda v: 1 + 1.5 * step(front[0] + .05, front[0] - .01, v[:, 1:2])
    def warp(v, inv): return v if front is None else (lambda g: np.c_[v[:, 0:1] * g, v[:, 1:2], zc + (v[:, 2:3] - zc) * g])(1 / grow(v) if inv else grow(v))
    m = bpy.data.meshes.new('d'); m.from_pydata(warp(P, False).tolist(), [], p['T'].tolist()); o = bpy.data.objects.new('d', m); bpy.context.scene.collection.objects.link(o)
    if n < len(p['T']):
        k = o.modifiers.new('d', 'DECIMATE'); k.ratio = n / len(p['T'])
    dg = bpy.context.evaluated_depsgraph_get(); dg.update(); e = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); v = np.array([q.co[:] for q in e.vertices]).reshape(-1, 3); e.calc_loop_triangles(); t = np.array([q.vertices[:] for q in e.loop_triangles], int).reshape(-1, 3)
    bpy.data.objects.remove(o); used = np.unique(t); r = np.full(len(v), -1); r[used] = np.arange(len(used)); return warp(v[used], True), r[t]


def tie(p, Q):
    """Triangle and barycentric weights on the full part's standing surface for each point of Q."""
    P, T = p['A'][STAND], p['T']
    if 'bvh' not in p: p['bvh'] = BVHTree.FromPolygons(P.tolist(), T.tolist())
    idx = np.empty(len(Q), int); hit = np.empty((len(Q), 3))
    for i, q in enumerate(Q): h = p['bvh'].find_nearest(Vector(q)); idx[i] = h[2]; hit[i] = h[0]
    t = T[idx]; a, b, c = P[t[:, 0]], P[t[:, 1]], P[t[:, 2]]; u, v, w = b - a, c - a, hit - a
    d00, d01, d11, d20, d21 = [(m * n).sum(1) for m, n in ((u, u), (u, v), (v, v), (w, u), (w, v))]; de = np.maximum(d00 * d11 - d01 * d01, 1e-18); y = (d11 * d20 - d01 * d21) / de; z = (d00 * d21 - d01 * d20) / de
    bc = np.clip(np.stack([1 - y - z, y, z], 1), 0, 1); return t, bc / bc.sum(1, keepdims=True)


def at(X, t, b): return (X[t] * b[:, :, None]).sum(1) if X.ndim == 2 else (X[t] * b).sum(1)


def unwrap(parts):
    """UVs of the near version, all but the face, in one square. Returns per-corner uv."""
    V = np.concatenate([p['v'] for p in parts]); o = np.cumsum([0] + [len(p['v']) for p in parts]); T = np.concatenate([p['t'] + o[i] for i, p in enumerate(parts)]); pid = np.concatenate([np.full(len(p['t']), i) for i, p in enumerate(parts)])
    m = bpy.data.meshes.new('u'); m.from_pydata(V.tolist(), [], T.tolist()); ob = bpy.data.objects.new('u', m); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    m.uv_layers.new(name='uv'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=np.radians(76), island_margin=0, area_weight=0.3, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    uv = np.empty(len(m.loops) * 2, np.float32); m.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 3, 2)
    for i, p in enumerate(parts):
        s = np.ones(len(p['t'])); 
        if p['name'] in ('hair', 'shemagh', 'hijab'): s[:] = 1.25
        if p['name'] in ('igal',): s[:] = .6
        uv[pid == i] *= s[:, None, None]
    m.uv_layers[0].data.foreach_set('uv', uv.ravel()); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.006); bpy.ops.object.mode_set(mode='OBJECT')
    m.uv_layers[0].data.foreach_get('uv', uv := np.empty(len(m.loops) * 2, np.float32)); return uv.reshape(-1, 3, 2), T, pid


def facetile(p, d):
    """Which triangles of a part go into the person's own picture of the face, and where: the front of the head unrolled
    like a label from a tin, the eyes flat in a strip above it."""
    k, e = float(d['k']), d['eye']; q = p['v'][p['t']]
    if p['name'] == 'eyes':
        uv = np.zeros(q.shape[:2] + (2,)); left = q[:, :, 0].mean(1) > 0
        for m, c, o in ((left, d['eyeL'], .75), (~left, d['eyeR'], .25)): uv[m] = np.stack([(q[m][:, :, 0] - c[0]), (q[m][:, :, 2] - c[2])], 2) / (.034 * k) * .17 + [o, .905]
        return np.ones(len(q), bool), uv
    if p['name'] != 'face': return np.zeros(len(q), bool), np.zeros(q.shape[:2] + (2,))
    a = np.arctan2(q[:, :, 0], -(q[:, :, 1] - e[1] - .065 * k)); z = (q[:, :, 2] - float(d['chin']) + .03 * k) / (float(e[2]) - float(d['chin']) + .125 * k)
    return (np.abs(a) < 1.75).all(1), np.stack([.5 + a / 3.55, np.clip(z, 0, 1) * .80 + .003], 2)


def bake(parts, uv, pid, look, size=CELL):
    img = np.zeros((size, size, 3)); mask = np.zeros((size, size), bool); ti = 0; J = [(i, k) for i, p in enumerate(parts) for k in range(len(p['t']))]
    rec = {i: ([], [], []) for i in range(len(parts))}
    for (i, k), t in zip(J, uv * size):
        lo, hi = np.floor(t.min(0) - .5).astype(int), np.ceil(t.max(0) + .5).astype(int); lo = np.maximum(lo, 0); hi = np.minimum(hi, size)
        if (hi <= lo).any(): continue
        gx, gy = np.meshgrid(np.arange(lo[0], hi[0]), np.arange(lo[1], hi[1])); q = np.stack([gx.ravel() + .5, gy.ravel() + .5], 1); a, b, c = t; de = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(de) < 1e-9: continue
        v = ((q[:, 0] - a[0]) * (c[1] - a[1]) - (q[:, 1] - a[1]) * (c[0] - a[0])) / de; w = ((b[0] - a[0]) * (q[:, 1] - a[1]) - (b[1] - a[1]) * (q[:, 0] - a[0])) / de; e = .5 * np.abs(de) ** -.5; ok = (v > -e) & (w > -e) & (v + w < 1 + e)
        p = parts[i]; tr = p['v'][p['t'][k]]; rec[i][0].append(tr[0] + v[ok, None] * (tr[1] - tr[0]) + w[ok, None] * (tr[2] - tr[0])); rec[i][1].append(q[ok, 0].astype(int)); rec[i][2].append(q[ok, 1].astype(int))
    for i, p in enumerate(parts):
        if not rec[i][0]: continue
        X, x, y = np.concatenate(rec[i][0]), np.concatenate(rec[i][1]), np.concatenate(rec[i][2]); t, b = tie(p, X); c = look(p['name'], at(p['P'], t, b)); img[y, x] = c * shade(p, at(p['ao'], t, b))[:, None]; mask[y, x] = True
    ix = distance_transform_edt(~mask, return_distances=False, return_indices=True); return np.clip(img[ix[0], ix[1]], 0, 1)[::-1], mask.mean()


def shade(p, a): return .42 + .58 * np.clip(a / .80, 0, 1) ** 1.1


def one(work, name):
    bpy.ops.wm.read_factory_settings(use_empty=True); d, parts = load(work, name); k = float(d['k']); look = Look(name, d)
    ao(parts, float(d['chin'])); out = {}
    for L in range(3):
        for p in parts:
            hide = L > 0 and p['name'] == 'eyes'; sh = SHARE[p['name']][L]; ks = [q for q in parts if SHARE[q['name']][L] > 0]; tot = sum(SHARE[q['name']][L] for q in ks)
            p['v'], p['t'] = decimate(p, int(TRIS[L] * sh / tot), [float(d['eye'][1]) + .02 * k] if p['name'] == 'face' else None) if sh and not hide else (np.zeros((0, 3)), np.zeros((0, 3), int))
        use = [p for p in parts if len(p['t'])]; ties = [tie(p, p['v']) for p in use]; A = np.concatenate([np.stack([at(a, *t) for a in p['A']]) for p, t in zip(use, ties)], 1)
        tint = np.concatenate([np.full(len(p['v']), p['tint']) for p in use]); o = np.cumsum([0] + [len(p['v']) for p in use]); T = np.concatenate([p['t'] + o[i] for i, p in enumerate(use)])
        out.update({f'A{L}': A, f'T{L}': T, f'tint{L}': tint})
        if L == 0:
            tile = [facetile(p, d) for p in use]; m = np.concatenate([q[0] for q in tile]); uv = np.concatenate([q[1] for q in tile])
            rest = [dict(p, t=p['t'][~q[0]]) for p, q in zip(use, tile) if not q[0].all()]; u, _, pid = unwrap(rest); uv[~m] = u; img, cover = bake(rest, u, pid, look)
            front, fu = [], []
            for p, (q, w) in zip(use, tile):                                                        # what lies further out is painted last
                if q.any(): c = p['v'][p['t'][q]].mean(1); by = np.argsort(np.hypot(c[:, 0], c[:, 1] - d['eye'][1] - .065 * k)); front.append(dict(p, t=p['t'][q][by])); fu.append(w[q][by])
            face, _ = bake(front, np.concatenate(fu), None, look); out.update(uv=uv, tile=m, img=img, face=face); print(name, 'texture used', round(cover, 2))
        else:
            r = (.02, .045)[L - 1] * k; C = []
            for p in use:                                                                          # the mean colour of the part around each point
                if 'col' not in p: p['col'] = np.clip(look(p['name'], p['P']) * shade(p, p['ao'])[:, None], 0, 1) ** 2.2
                tr = cKDTree(p['A'][STAND]); C += [p['col'][i].mean(0) if len(i) else p['col'][tr.query(q)[1]] for q, i in zip(p['v'], tr.query_ball_point(p['v'], r))]
            out[f'col{L}'] = np.array(C) ** (1 / 2.2)
        print(name, 'version', L, len(T), 'triangles', A.shape[1], 'points', flush=True)
    # the length of a step: how far the standing foot travels under the body between two heel strikes
    sh = [p for p in parts if p['name'] == 'shoes'][0]; L_ = sh['P'][:, 0] > 0; y = sh['A'][:12, L_, 1].mean(1); z = sh['A'][:12, L_, 2].mean(1); v = np.diff(np.r_[y, y[0]]); on = np.argsort(z)[:5]; out['stepLen'] = float(np.median(v[on]) * 6)
    out.update(h=float(d['top']), seat=float(d['seat'])); print(name, 'step', round(out['stepLen'], 2), 'm, seat', round(out['seat'], 2)); np.savez_compressed(os.path.join(work, f'web_{name}.npz'), **out)


def pack(work, site):
    """One binary, little endian, base64: see js/people.js for the reader."""
    from PIL import Image
    buf, meta = bytearray(), []
    def put(a, t):
        a = np.ascontiguousarray(a, t)
        while len(buf) % 4: buf.append(0)
        o = len(buf); buf.extend(a.tobytes()); return o
    atlas = np.zeros((4 * CELL, 4 * CELL, 3))         # bodies in the upper half, faces in the lower
    for i, name in enumerate(ORDER):
        w = np.load(os.path.join(work, f'web_{name}.npz')); m = dict(name=name, h=round(float(w['h']), 3), step=round(float(w['stepLen']), 3), seat=round(float(w['seat']), 3), lod=[]); cx, cy = i % 4, i // 4
        atlas[cy * CELL:(cy + 1) * CELL, cx * CELL:(cx + 1) * CELL] = w['img']; atlas[(cy + 2) * CELL:(cy + 3) * CELL, cx * CELL:(cx + 1) * CELL] = w['face']
        for L in range(3):
            A = w[f'A{L}']; A = np.stack([A[:, :, 0], A[:, :, 2], -A[:, :, 1]], 2); T = w[f'T{L}']; mid = (A.max(0) + A.min(0)) / 2; amp = np.maximum((A.max(0) - A.min(0)) / 2, 1e-4)     # page axes: y up, facing +z
            lo, hi = mid.min(0), mid.max(0); am = amp.max(); e = dict(n=A.shape[1], t=len(T), lo=[round(float(x), 4) for x in lo], hi=[round(float(x), 4) for x in hi], am=round(float(am), 4))
            e['mid'] = put(np.round((mid - lo) / (hi - lo) * 65535), '<u2'); qa = np.ceil(amp / am * 65535); e['amp'] = put(qa, '<u2'); e['d'] = put(np.clip(np.round((A - mid) / (qa / 65535 * am) * 127), -127, 127), 'i1')
            e['idx'] = put(T, '<u2') if L else 0; e['part'] = put(w[f'tint{L}'], 'u1')
            if L == 0:                                                                              # a point on a seam of the texture is needed once for each side
                u = w['uv'].reshape(-1, 2); row = cy + 2 * np.repeat(w['tile'], 3); q = np.round(np.stack([(cx + u[:, 0]) / 4, 1 - (row + 1 - u[:, 1]) / 4], 1).clip(0, 1) * 65535).astype(int)
                key, first, inv = np.unique(np.c_[T.ravel(), q], axis=0, return_index=True, return_inverse=True); e['uv'] = put(key[:, 1:], '<u2'); e['of'] = put(key[:, 0], '<u2'); e['idx'] = put(inv.ravel(), '<u2'); e['m'] = len(key)
            else: e['col'] = put(np.round(w[f'col{L}'] * 255), 'u1')
            m['lod'].append(e)
        meta.append(m)
    js = '// Eight invented visitors, modelled and simulated in Blender: built by tools/people/web_data.py, read by js/people.js.\n' + 'export const PEOPLE = ' + json.dumps(dict(frames=len(FRAMES), stride=12, who=meta), separators=(',', ':')) + ';\nexport const DATA = \'' + base64.b64encode(bytes(buf)).decode() + '\';\n'
    open(os.path.join(site, 'data/people.js'), 'w').write(js); im = Image.fromarray((atlas * 255 + .5).astype(np.uint8)); im.save(os.path.join(site, 'img/people.webp'), quality=86, method=6); im.save(os.path.join(work, 'atlas.png'))
    print('people.js', len(js) // 1024, 'KB; people.webp', os.path.getsize(os.path.join(site, 'img/people.webp')) // 1024, 'KB')


if __name__ == '__main__':
    if sys.argv[2] == '--one': one(sys.argv[1], sys.argv[3])
    else: pack(sys.argv[1], sys.argv[2])
