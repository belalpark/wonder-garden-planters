"""Eight invented visitors: bodies (human.py), clothes (garments.py), the cloth simulated while they stand, walk and sit.

usage: MPFB2_DIR=... python build_people.py WORK_DIR [name ...]      writes WORK_DIR/<name>.npz per person
Needs: bpy, numpy, scipy, scikit-image. About 3 minutes per person on one core; run several names at once.

Where the looks come from: the two generated reference images (front and side line-up) in the project files,
simulation/people-ref/. Heights, builds and cloth sizes are estimates of usual ones, not measurements.
"""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from scipy.spatial.transform import Rotation as Rot, Slerp
import human as H, garments as G

STRIDE = 24                                      # frames of one stride (two steps), 30 a second
CLOTH, CLOTH2, SKIN, COVER, FIXED = range(5)     # what the page may tint: clothes, trousers, skin, head cover or hair, nothing
def both(n, w): return [(f'{a}/{x}-{b}', w) for x in 'lr' for a, b in [n.split('/')]]
def unit(n, w): return [('expression/units/caucasian/' + n, w)]
SMILE = lambda w: unit('mouth-corner-puller', w) + unit('eye-left-slit', w * .35) + unit('eye-right-slit', w * .35) + both('cheek/cheek-volume-incr', w * .3)
HER = SMILE(.55) + both('eyes/eye-scale-incr', .35) + both('cheek/cheek-bones-incr', .25) + [('head/head-oval', .45), ('chin/chin-width-decr', .35), ('nose/nose-scale-horiz-decr', .45), ('nose/nose-width3-decr', .4), ('nose/nose-point-up', .25), ('nose/nose-scale-depth-decr', .2),
                             ('mouth/mouth-upperlip-volume-incr', .3), ('mouth/mouth-lowerlip-volume-incr', .3), ('mouth/mouth-scale-horiz-incr', .1), ('forehead/forehead-nubian-decr', .3)]
HIM = SMILE(.5) + both('eyes/eye-scale-incr', .15) + both('cheek/cheek-bones-incr', .3) + [('chin/chin-prominent-incr', .3), ('chin/chin-jaw-drop-incr', .15), ('nose/nose-width3-decr', .45), ('nose/nose-scale-horiz-decr', .3), ('nose/nose-hump-incr', .12), ('mouth/mouth-scale-horiz-incr', .15)]
KID = SMILE(.45) + both('eyes/eye-scale-incr', .2) + [('nose/nose-scale-horiz-decr', .25), ('head/head-fat-decr', .45), ('chin/chin-width-decr', .35), ('mouth/mouth-lowerlip-height-decr', .3), ('mouth/mouth-upperlip-height-decr', .2)]
FACE = {'thobe': HIM, 'ghutra': HIM + [('head/head-rectangular', .3), ('nose/nose-hump-incr', .2)], 'abaya': HER, 'niqab': HER, 'polo': HIM + [('head/head-square', .25), ('nose/nose-hump-decr', .25)], 'coat': HER + [('head/head-round', .25), ('nose/nose-curve-concave', .25)], 'boy': KID, 'girl': KID + [('head/head-oval', .3)]}
WHO = {
    'thobe':  dict(body=dict(height=1.75, sex='male', age=.55, weight=.56, muscle=.5), step=.90),
    'ghutra': dict(body=dict(height=1.74, sex='male', age=.68, weight=.68, muscle=.45), step=.88),
    'abaya':  dict(body=dict(height=1.62, sex='female', age=.5, weight=.55, muscle=.45), step=.88),
    'niqab':  dict(body=dict(height=1.62, sex='female', age=.6, weight=.62, muscle=.4), step=.86),
    'polo':   dict(body=dict(height=1.77, sex='male', age=.5, weight=.5, muscle=.6), step=1.05),
    'coat':   dict(body=dict(height=1.65, sex='female', age=.5, weight=.48, muscle=.5), step=.98),
    'boy':    dict(body=dict(height=1.28, sex='male', age=.15, weight=.5, muscle=.5), step=1.05),
    'girl':   dict(body=dict(height=1.20, sex='female', age=.135, weight=.48, muscle=.5), step=1.0),
}


class Person:
    def __init__(self, name, tmp):
        c = WHO[name]; self.name, self.tmp, self.step = name, tmp, c['step']; kw = dict(c['body'])
        self.b = b = H.Body(kw.pop('height'), extra=FACE[name], **kw); self.k = b.h / 1.75; N = self.N = b.names
        self.Md = H.ground(b, b.pose(H.dress(b, 1.5))); self.inv = np.linalg.inv(self.Md)
        self.V = H.Body.skin(b.v, b.W, self.Md); W = b.W
        col = lambda *t: sum(W[:, i] for i, n in enumerate(N) if any(x in n for x in t))
        self.wa, self.wh, self.whead, self.wf, self.wl = col('Arm', 'Hand'), col('Hand'), col('Head'), col('Foot', 'Toe'), col('Leg', 'Foot', 'Toe')
        self.wL = col('LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToe'); self.wR = col('RightUpLeg', 'RightLeg', 'RightFoot', 'RightToe')
        self.F = [f for f in H.base()[2] if max(f) < H.NV]; self.parts = []
        self.arms = [tuple(self.J(s + x) for x in ('Arm', 'ForeArm', 'Hand')) for s in ('Left', 'Right')]
        self.top = self.V[:, 2].max(); self.chin = self.V[(self.whead > .8) & (self.V[:, 1] < self.J('Head')[1] - .05 * self.k)][:, 2].min()
        self.neck, self.hip = self.J('Neck')[2], self.J('LeftUpLeg')[2]; self.collar = self.J('LeftArm')[2] + .068 * self.k     # where a stand-up collar ends
        he = [H.Body.skin(e, np.repeat(np.eye(len(N))[[N.index('Head')]], len(e), 0), self.Md) for e in b.eyes]; self.eyes = he
        self.eye = np.mean([e.mean(0) for e in he], 0); self.motion()

    def J(self, n): i = self.N.index(n); return self.Md[i][:3, :3] @ self.b.head[n] + self.Md[i][:3, 3]

    # ---- what the body does ----
    def motion(self):
        b, D = self.b, H.dress(self.b, 1.5); A = H.stand(b); B = H.stand(b, turn=14, arm=((8, 0), (5, 14)), arm_r=((7, 14), (-16, 100)))
        W0 = H.walk(b, 0, 0.0)
        def mix(P, Q, k):
            r = {}
            for n in set(P) | set(Q): r[n] = Slerp([0, 1], Rot.from_matrix(np.stack([P.get(n, np.eye(3)), Q.get(n, np.eye(3))])))(k).as_matrix()
            return r
        e = lambda x: x * x * (3 - 2 * x)
        seq = [mix(D, A, e(i / 15)) for i in range(16)] + [A] * 22; self.iA = len(seq) - 1
        seq += [mix(A, B, e(i / 9)) for i in range(1, 10)] + [B] * 14; self.iB = len(seq) - 1
        seq += [mix(B, W0, e(i / 9)) for i in range(1, 10)]; self.iW = len(seq)
        seq += [H.walk(b, i / STRIDE, self.step * min(1, i / STRIDE * 1.4), swing=.9) for i in range(3 * STRIDE)]
        self.M1 = [H.ground(b, b.pose(R)) for R in seq]
        S = H.sit(b); seq = [mix(D, A, e(i / 11)) for i in range(12)] + [A] * 6 + [mix(A, S, e(i / 23)) for i in range(24)] + [S] * 22
        self.M2 = [H.ground(b, b.pose(R)) for R in seq]
        self.B1, self.B2 = [np.stack([H.Body.skin(self.b.v, self.b.W, M) for M in Ms]) for Ms in (self.M1, self.M2)]
        q = self.B2[-1][(self.wl > .5) | (self.V[:, 2] > self.hip - .12 * self.k) & (self.wa < .3) & (self.whead < .1)]
        self.seat = q[(np.abs(q[:, 1]) < .12)][:, 2].min()

    def bodyfaces(self, m): return [f for f in self.F if all(m[i] for i in f)]

    # ---- shapes ----
    def torso(self, ease, flare=0.0, waist=.97):
        k = self.k; T = G.Slices(self.V[(self.wa < .35) & (self.whead < .3)], step=.02, smooth=1.5); row = lambda z: int((z - T.lo) / .02)
        a, b = row(self.hip - .02), row(self.J('Spine2')[2] + .08 * k)
        for i in range(b, a, -1): T.h[i] = np.maximum(T.h[i], T.h[i + 1] * waist)
        for i in range(a, -1, -1): T.h[i] = np.maximum(T.h[i], T.h[i + 1]) + .02 * flare
        return lambda P: T.d(P, lambda z: .010 + (ease - .010) * np.clip((self.neck - z) / (.12 * k), 0, 1))

    def sleeves(self, P, d, r, end=1.15, only_upper=False):
        k = self.k
        for a, e, w in self.arms:
            c = G.cone(P, a, e, r[0] * k, r[1] * k)
            if not only_upper: c = np.minimum(c, G.cone(P, e, w + (w - e) * .15, r[1] * k, r[2] * k))
            d = G.smin(d, c, .05 * k)
        return d

    def mesh(self, f, name, z0, z1, x=.85, y=.36, voxel=.017, smooth=3):
        k = self.k; return G.field_mesh(f, [-x * k, -y * k, z0], [x * k, y * k, z1], .02 * max(k, .8), name, voxel=voxel * max(k, .75), smooth=smooth)

    def cut_sleeves(self, o, t=1.06, upper=None):
        for s, (a, e, w) in zip((1, -1), self.arms):
            p, q = (a, e) if upper else (e, w); t_ = upper or t; n = (q - p) / np.linalg.norm(q - p)
            G.cut(o, p + (q - p) * t_, n, lambda P: ((P - a) @ n > .06 * self.k) & (P[:, 0] * s > 0) & (np.linalg.norm(np.cross(P - p, n), axis=1) < .13 * self.k))

    # ---- one cloth, simulated over both motions ----
    def cloth(self, o, part, tag, pin, under=(), W=None, arms=True, **kw):
        P = G.verts(o); W = G.weights(P, self.V, self.b.W) if W is None else W
        F = [list(p.vertices) for p in o.data.polygons]; res = []; keep = (self.wh < .6) & ((self.wa < .5) | arms)
        bf = self.bodyfaces(keep)
        for j, (Ms, B) in enumerate(((self.M1, self.B1), (self.M2, self.B2))):
            base = np.stack([H.Body.skin(P, W, M @ self.inv) for M in Ms]); col = [(bf, B)] + [(u['F'], u['sim'][j]) for u in under]
            if j:
                s, n = self.seat - .004, len(Ms); box = np.array([[x, y, z] for x in (-.7, .7) for y in (-.30 * self.k, .5) for z in (s - .06, s)])
                fr = np.repeat(box[None], n, 0); fr[:, :, 2] -= np.clip(1 - np.arange(n) / 38, 0, 1)[:, None] * .5
                col.append(([[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [1, 5, 7, 3], [0, 2, 6, 4]], fr))
            if os.environ.get('NO_SIM'): res.append(base.astype(np.float32)); continue             # shapes only, for a quick look
            res.append(G.simulate(o, base, pin(P), col, self.tmp, log=f'{self.name} {tag} {"sit" if j else "walk"}', **kw))
        d = dict(name=tag, part=part, P=P, F=F, W=W, sim=res); self.parts.append(d); return d

    def rigid(self, tag, part, P, F, W=None, bone=None):
        """Something that follows the bones without a simulation."""
        if bone: W = np.repeat(np.eye(len(self.N))[[self.N.index(bone)]], len(P), 0)
        if W is None: W = G.weights(P, self.V, self.b.W)
        res = [np.stack([H.Body.skin(P, W, M @ self.inv) for M in Ms]).astype(np.float32) for Ms in (self.M1, self.M2)]
        d = dict(name=tag, part=part, P=P, F=F, W=W, sim=res); self.parts.append(d); return d

    def skin(self, m, tag='skin', part=SKIN):
        f = self.bodyfaces(m); i = np.unique(np.concatenate([np.array(x) for x in f])); r = {j: n for n, j in enumerate(i)}
        return self.rigid(tag, part, self.V[i], [[r[j] for j in x] for x in f], self.b.W[i])

    # ---- the wardrobe ----
    def robe(self, tag='robe', ease=.035, flare=.075, hem=.07, r=(.078, .064, .06), part=CLOTH, short=None, open_front=0, bend=1.2, top=None, hold=0, **kw):
        k = self.k; T = self.torso(ease * k, flare); f = lambda P: self.sleeves(P, T(P), r, only_upper=bool(short))
        o = self.mesh(f, tag, 0, self.neck + .1 * k); G.cut(o, (0, 0, hem), (0, 0, -1)); G.cut(o, (0, -.02 * k, self.collar + .03 * k), (0, -.3, 1), lambda P: np.abs(P[:, 0]) < .13 * k)
        if top: self.neckline(o, top)
        self.cut_sleeves(o, upper=short)
        if open_front:
            import bmesh
            for s in (1, -1):                                         # lines for the two edges, then the strip between them goes
                bm = bmesh.new(); bm.from_mesh(o.data); fs = [q for q in bm.faces if q.calc_center_median().y < -.02 and abs(q.calc_center_median().x) < .12]
                bmesh.ops.bisect_plane(bm, geom=list({v for q in fs for v in q.verts}) + list({e for q in fs for e in q.edges}) + fs, dist=1e-4, plane_co=(s * open_front, 0, 0), plane_no=(1, 0, 0)); bm.to_mesh(o.data); bm.free()
            bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[q for q in bm.faces if q.calc_center_median().y < -.02 and abs(q.calc_center_median().x) < open_front], context='FACES'); bm.to_mesh(o.data); bm.free()
        z = self.collar - .07 * k
        def pin(P): return np.maximum(np.clip((P[:, 2] - z) / (.04 * k), 0, 1), np.clip((P[:, 2] - z + .1 * k) / (.04 * k), 0, 1) * (np.abs(P[:, 1]) < .06 * k) if open_front else hold)
        return self.cloth(o, part, tag, pin, bend=bend, **kw)

    def neckline(self, o, wide):
        """A round opening for the neck, wider than it by the given amount."""
        import bmesh
        q = self.V[(self.wa < .1) & (np.abs(self.V[:, 2] - self.collar - .035 * self.k) < .015 * self.k)]; c = (q[:, 1].min() + q[:, 1].max()) / 2; rx, ry = np.abs(q[:, 0]).max() + wide, np.ptp(q[:, 1]) / 2 + wide
        g = lambda v: np.hypot(v.x / rx, (v.y - c) / ry); low = self.collar - .16 * self.k; bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z > low and g(f.calc_center_median()) < 1], context='FACES')
        for v in bm.verts:
            if v.is_boundary and v.co.z > low and g(v.co) < 1.35: s = g(v.co); v.co.x /= s; v.co.y = c + (v.co.y - c) / s
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(o.data); bm.free()

    def shirt(self, ease=.028, hem=None, r=(.085, .078, .07), upper=.62, **kw):
        hem = hem or self.hip - .09 * self.k; return self.robe('shirt', ease, .05, hem, r, CLOTH, short=upper, hold=.06, top=.012 * self.k, **kw)

    def trousers(self, ease=.012, wide=0.0, hem=.05, part=CLOTH2, sim=True):
        k = self.k; body = (self.wa < .35) & (self.whead < .3); hipz = self.hip
        L, R = [G.Slices(self.V[body & (w > .45) & (self.wf < .6)], step=.02, smooth=1.5) for w in (self.wL, self.wR)]
        Tz = G.Slices(self.V[body & (self.V[:, 2] > hipz - .06 * k) & (self.V[:, 2] < hipz + .2 * k)], step=.02, smooth=1.5)
        e = lambda z: (ease + wide * np.clip((hipz - z) / hipz, 0, 1)) * k
        for S in (L, R):
            kn = int((self.J('LeftLeg')[2] - S.lo) / .02)              # the cloth falls straight from the knee
            for i in range(kn, -1, -1): S.h[i] = np.maximum(S.h[i], S.h[i + 1] * .3 + S.h[i] * .7)
        o = self.mesh(lambda P: G.smin(np.minimum(L.d(P, e), R.d(P, e)), Tz.d(P, ease * k), .03 * k), 'trousers', 0, hipz + .3 * k, x=.45, voxel=.016)
        G.cut(o, (0, 0, hem), (0, 0, -1)); G.cut(o, (0, 0, hipz + .13 * k), (0, 0, 1))
        if not sim: return self.rigid('trousers', part, G.verts(o), [list(p.vertices) for p in o.data.polygons])
        return self.cloth(o, part, 'trousers', lambda P: np.maximum(np.clip((P[:, 2] - hipz - .02 * k) / (.05 * k), 0, 1), .38 + .15 * np.clip(1 - (P[:, 2] - hem) / (.12 * k), 0, 1)), bend=1.5, tension=30)

    def yoke(self, up, off=.009):
        """The collar: the skin of neck and shoulders, raised a little and cut level; up: how high it stands on the neck."""
        k = self.k; z = self.collar + up * k; m = (self.wa < .3) & (self.V[:, 2] > self.collar - .12 * k) & (self.V[:, 2] < z + .08 * k); F = self.bodyfaces(m); i = np.unique(np.concatenate([np.array(f) for f in F])); r = {j: n for n, j in enumerate(i)}
        me = bpy.data.meshes.new('n'); me.from_pydata(self.V.tolist(), [], self.F); nrm = np.array([v.normal for v in me.vertices])
        me = bpy.data.meshes.new('collar'); me.from_pydata((self.V + nrm * off * k)[i].tolist(), [], [[r[j] for j in f] for f in F]); o = bpy.data.objects.new('collar', me); bpy.context.scene.collection.objects.link(o)
        G.cut(o, (0, -.02 * k, z), (0, -.3, 1)); self.rigid('collar', CLOTH, G.verts(o), [list(p.vertices) for p in o.data.polygons])

    def shoes(self, ease=.006, tag='shoes', high=.075, sandal=False):
        k = self.k; P, F = [], []; ank = self.J('LeftFoot')[2]
        for s in ('Left', 'Right'):
            w = sum(self.b.W[:, i] for i, n in enumerate(self.N) if n.startswith(s + 'Foot') or n.startswith(s + 'Toe')); q = self.V[(w > .5) & (self.V[:, 2] < high * k)]
            if not sandal: q = np.concatenate([q, np.c_[q[:, 0] * .85 + q[:, 0].mean() * .15, q[:, 1], np.full(len(q), .040 * k)][q[:, 1] < q[:, 1].min() + .20 * k], np.c_[q[:, :2], np.full(len(q), .004)]])   # a toe box and a sole
            S = G.Slices(q, axis=1, step=.01, smooth=1.5); y0 = q[:, 1].min(); f = lambda X: np.maximum(S.d(X, ease), .001 - X[..., 2])
            if sandal:                                                        # a sole and two bands
                g = f; f = lambda X: np.maximum(g(X), np.minimum.reduce([X[..., 2] - .017, np.abs(X[..., 1] - y0 - .085 * k) - .021, np.abs(X[..., 1] - y0 - .175 * k) - .013]))
            o = G.field_mesh(f, q.min(0) - .02, q.max(0) + .02, .008, 'shoe', voxel=.0095, smooth=2); G.cut(o, (0, ank, high * k * .97), (0, .25, 1))
            v = G.verts(o); F += [[i + sum(map(len, P)) for i in p.vertices] for p in o.data.polygons]; P.append(v)
        return self.rigid(tag, FIXED, np.concatenate(P), F)

    def headshape(self, ease):
        S = G.Slices(self.V[(self.whead > .6) & (self.V[:, 2] > self.chin)], step=.01, smooth=2); return S, (lambda P: S.d(P, ease, True))

    def shemagh(self, under):
        """A cloth over the head: held by the igal, open at the face, falling on the shoulders and the back."""
        k = self.k; S, _ = self.headshape(0); c = S.h.mean(1); zi = self.eye[2] + .075 * k; nt = 112; th = np.arange(nt) * 2 * np.pi / nt
        cy = self.V[(self.whead > .8)][:, 1]; cy = (cy.min() + cy.max()) / 2; tilt = .02 * k          # the ring is higher at the front
        def ring(z, e):                                                 # points of the head's outline at height z, grown by e
            h = np.interp(z, S.z(), np.arange(S.n)); i = int(np.clip(h, 0, S.n - 2)); H_ = S.h[i] * (1 - (h - i)) + S.h[i + 1] * (h - i)
            q = np.stack([np.cos(th), np.sin(th)], 1); H_ = H_ - G.DIR @ [0, cy]; r = np.min(np.maximum(H_ + e, .004)[None] / np.maximum(q @ G.DIR.T, 1e-3), 1)
            return np.c_[q * r[:, None] + [0, cy], np.full(nt, z)]
        rows = [];  ztop = self.top
        for u in np.linspace(0, 1, 10)[1:]:                              # the crown
            z = ztop + .006 - (ztop - zi) * (1 - np.cos(u * np.pi / 2)) ** 1.0; rows.append(ring(min(z, ztop - .004), .010) + [0, 0, .008 * (1 - u)])
        base = rows[-1].copy(); ang = np.abs((th - 1.5 * np.pi + np.pi) % (2 * np.pi) - np.pi)       # angle from the front (-y)
        op = np.radians(50); L = np.interp(ang, [op, np.radians(75), np.radians(120), np.pi], [.46, .50, .46, .58]) * k; m = 34
        out = np.stack([np.cos(th), np.sin(th)], 1)
        for j in range(1, m + 1):
            t = j / m; r = L * t; pt = base.copy(); fl = np.interp(ang, [op, np.pi], [.26, .50]); pt[:, :2] += out * (r * fl)[:, None]; pt[:, 2] -= r * np.sqrt(1 - fl ** 2); rows.append(pt)
        P = np.concatenate([np.array([[0, cy, ztop + .012]])] + rows); P[:, 2] += np.where(P[:, 2] > zi - .5, -(P[:, 1] - cy) * tilt / .1 * np.clip((P[:, 2] - zi + .05) / .05, 0, 1), 0)
        F = [[0, 1 + i, 1 + (i + 1) % nt] for i in range(nt)]; nr = len(rows); nc = nr - m
        for j in range(nr - 1):
            for i in range(nt):
                i2 = (i + 1) % nt
                if j >= nc and min(ang[i], ang[i2]) < op: continue
                F.append([1 + j * nt + i, 1 + (j + 1) * nt + i, 1 + (j + 1) * nt + i2, 1 + j * nt + i2])
        used = np.unique(np.concatenate([np.array(f) for f in F])); r = {a: n for n, a in enumerate(used)}; P = P[used]; F = [[r[a] for a in f] for f in F]; rowid = np.where(used == 0, 0, (used - 1) // nt)
        me = bpy.data.meshes.new('shemagh'); me.from_pydata(P.tolist(), [], F); o = bpy.data.objects.new('shemagh', me); bpy.context.scene.collection.objects.link(o)
        W = np.repeat(np.eye(len(self.N))[[self.N.index('Head')]], len(P), 0); pin = np.where(rowid <= nc, 1.0, np.where(rowid == nc + 1, .6, 0))
        self.cloth(o, COVER, 'shemagh', lambda P: pin, under=under, W=W, bend=.12, tension=10, dist=.012, mass=.2, quality=7)
        # the igal: two cords round the head
        R = []; T = []; n2 = 48; a2 = np.arange(n2) * 2 * np.pi / n2; q = ring(zi, .016)
        for lift in (0.0, .013):
            c = np.stack([np.interp(a2, np.r_[th, 2 * np.pi], np.r_[q[:, j], q[0, j]]) for j in range(3)], 1); c[:, 2] += lift + .006 - (c[:, 1] - cy) * tilt / .1
            n = np.c_[np.cos(a2), np.sin(a2), a2 * 0]
            tube = np.concatenate([c + .0085 * (np.cos(b) * n + np.sin(b) * np.array([0, 0, 1])) for b in np.arange(6) * np.pi / 3]); s = sum(len(x) for x in R)
            T += [[s + b * n2 + i, s + b * n2 + (i + 1) % n2, s + (b + 1) % 6 * n2 + (i + 1) % n2, s + (b + 1) % 6 * n2 + i] for b in range(6) for i in range(n2)]; R.append(tube)
        self.rigid('igal', FIXED, np.concatenate(R), T, bone='Head')

    def hijab(self, slit=False, chest=.20, over=0.0):
        """A scarf wrapped round head and neck and falling on the chest; with slit, a niqab open at the eyes only."""
        k = self.k; H0 = G.Slices(self.V[(self.whead > .6) & (self.V[:, 2] > self.chin - .01)], step=.01, smooth=2.5)
        body = (self.wa < .8) & (self.V[:, 2] > self.neck - .32 * k) & (self.V[:, 2] < self.chin + .02)
        B = G.Slices(self.V[body], step=.02, smooth=2.5); hd = self.J('Head'); bun = np.array([0, self.V[self.whead > .8][:, 1].max() - .035 * k, self.eye[2] - .005 * k])
        zc = self.chin; e1 = .015 * k; front = np.array([0, self.V[self.whead > .8][:, 1].min(), 0])
        if slit:
            veil = G.Slices(np.concatenate([self.V[(self.whead > .8) & (self.V[:, 2] < self.eye[2] - .01 * k)], self.V[body & (self.V[:, 1] < 0) & (np.abs(self.V[:, 0]) < .11 * k)]]), step=.02, smooth=2)
            for i in range(veil.n - 2, -1, -1): veil.h[i] = np.maximum(veil.h[i], veil.h[i + 1] - .002)
        skull = (self.whead > .8) & (self.V[:, 2] > self.eye[2] + .02 * k); m = bpy.data.meshes.new('n'); m.from_pydata(self.V.tolist(), [], self.F); nrm = np.array([v.normal for v in m.vertices])[skull]; tr = G.cKDTree(self.V[skull]); sv = self.V[skull]
        def f(P):
            z = P[..., 2]; d = H0.d(P, e1); up = np.clip((z - self.eye[2] - .045 * k) / (.03 * k), 0, 1); i = tr.query(P.reshape(-1, 3))[1]
            d = d * (1 - up) + (((P.reshape(-1, 3) - sv[i]) * nrm[i]).sum(1).reshape(z.shape) - e1) * up                        # the crown follows the skull d = G.smin(d, np.linalg.norm((P - bun) / [1, .8, 1.05], axis=-1) - .072 * k, .04 * k)
            b = B.d(P, lambda q: (over + .018 + .02 * np.clip((q - self.neck) / (zc - self.neck), 0, 1)) * k); d = G.smin(d, b, .055 * k)
            if slit: d = G.smin(d, veil.d(P, .012 * k), .02 * k)
            a = np.arctan2(P[..., 0], -(P[..., 1] - hd[1])); u = (zc + .03 * k - z) / k                                       # folds that swing from ear to ear under the chin
            w = np.clip(u / .05, 0, 1) * np.clip((.34 - u) / .12, 0, 1); return d - .0065 * k * w * np.sin(62 * (u + .10 * np.cos(a)) + 1.3 * np.sin(a * 2)) - .002 * k * np.sin(9 * a + 14 * u)
        o = self.mesh(f, 'hijab', self.neck - chest * k * 1.5, self.top + .05, x=.3, y=.26, voxel=.0095, smooth=1)
        G.cut(o, (0, 0, self.neck - chest * k), (0, .75 if not slit else .55, -1)); lim = .2 * k
        G.cut(o, (lim, 0, self.neck), (1, 0, -.5)); G.cut(o, (-lim, 0, self.neck), (-1, 0, -.5))
        # the opening at the face
        import bmesh
        c, rx, rz = ((self.eye[2] - .001 * k, .066 * k, .021 * k) if slit else ((self.chin + self.eye[2] + .055 * k) / 2 + .002, .063 * k, (self.eye[2] + .052 * k - self.chin) / 2 + .003))
        bm = bmesh.new(); bm.from_mesh(o.data); p = 2.0 if not slit else 3.0; yb = self.eye[1] + .055 * k
        g = lambda v: (abs(v.x / rx) ** p + abs((v.z - c) / rz) ** p) ** (1 / p)
        bmesh.ops.delete(bm, geom=[q for q in bm.faces if q.calc_center_median().y < yb and g(q.calc_center_median()) < 1], context='FACES')
        for v in bm.verts:
            if v.is_boundary and v.co.y < yb and g(v.co) < 1.5 and v.co.z > self.chin - .03: s = g(v.co); v.co.x /= s; v.co.z = c + (v.co.z - c) / s; v.co.y += .006
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(o.data); bm.free()
        P = G.verts(o); W = G.weights(P, self.V, self.b.W, 40); hw = np.clip((P[:, 2] - self.chin + .03 * k) / (.05 * k), 0, 1)[:, None]; W = W * (1 - hw) + np.eye(len(self.N))[self.N.index('Head')] * hw
        self.rigid('hijab', COVER, P, [list(q.vertices) for q in o.data.polygons], W)

    def hairline(self, V):
        """How far each point lies above the edge of the hair (metres); men's hair runs into the beard before the ear."""
        k, e = self.k, self.eye; hd = self.whead > .9; y0, y1 = self.V[hd][:, 1].min(), self.V[hd][:, 1].max(); s = (V[:, 1] - y0) / (y1 - y0); x = V[:, 0] / k      # s: 0 at the nose, 1 at the back
        low = .012 if self.name == 'girl' else 0; front = {'boy': .056 + .20 * x + .003 * np.sin(x * 260), 'girl': .064 + .12 * np.abs(x)}.get(self.name, .070 + .10 * np.abs(x))
        line = np.where(s < .26, front, np.interp(s, [.26, .34, .42, .52, .62, 1], [.066, .040, -.012 if self.name != 'girl' else .015, -.018, -.055 - low, -.078 - low])) * k + e[2]
        d = V[:, 2] - line; ear = np.hypot((s - .53) / .10, (V[:, 2] - e[2] + .012 * k) / (.040 * k)); return np.where((np.abs(x) > .055), np.minimum(d, (ear - 1) * .03 * k), d)

    def hair(self, thick=.022, curl=.006, tail=False):
        """The scalp of the head mesh, cut fine and raised by the thickness of the hair, with locks combed into it."""
        from web_data import tris, smooth
        from render import finer
        k = self.k; e = self.eye; hd = self.whead > .9; f = [q for q in self.F if all(hd[i] for i in q)]; i = np.unique(np.concatenate([np.array(x) for x in f])); r = {j: n for n, j in enumerate(i)}
        V = self.V[i]; T = tris([[r[j] for j in q] + [-1] * (4 - len(q)) for q in f])
        for _ in range(2): V, T, _a = finer(V, T, V)
        V = smooth(V[None], T, 3)[0]; m = bpy.data.meshes.new('h'); m.from_pydata(V.tolist(), [], T.tolist()); nrm = np.array([v.normal for v in m.vertices]); y1 = self.V[hd][:, 1].max()
        t = np.clip(self.hairline(V) / (.020 * k), 0, 1); up = np.clip((V[:, 2] - e[2]) / (.10 * k), 0, 1); P0 = V / k; a = np.arctan2(P0[:, 0] - .02, -(P0[:, 1] - (e[1] / k + .08)))
        lock = np.sin(P0 @ [95, 40, 60]) * np.sin(P0 @ [-30, 88, 75] + 1) + .6 * np.sin(P0 @ [150, -120, 90]) if curl > .004 else .6 * np.sin(a * 17 + 30 * P0[:, 2]) + .4 * np.sin(a * 31 - 40 * P0[:, 2] + 1)
        T2 = V + nrm * ((np.sqrt(np.maximum(t, 0)) * (thick * (.40 + .60 * up) + curl * lock * t) + .0015) * k)[:, None]; f = T[(t[T] > 0).all(1)]; i = np.unique(f); r = np.full(len(V), -1); r[i] = np.arange(len(i)); self.rigid('hair', COVER, T2[i], r[f].tolist(), bone='Head')
        if tail:
            c = np.array([0, y1 + .012 * k, e[2] + .045 * k]); pts = [c, c + [0, .055 * k, -.012 * k], c + [0, .075 * k, -.09 * k], c + [0, .062 * k, -.20 * k], c + [0, .05 * k, -.255 * k]]; rr = [.020, .030, .034, .026, .006]
            f = lambda P: np.minimum.reduce([G.cone(P, a, b, ra * k, rb * k) for a, b, ra, rb in zip(pts, pts[1:], rr, rr[1:])])
            o = G.field_mesh(f, np.min(pts, 0) - .05, np.max(pts, 0) + .05, .009, 'tail', voxel=.01, smooth=2); self.rigid('tail', COVER, G.verts(o), [list(q.vertices) for q in o.data.polygons], bone='Head')

    def eyeballs(self):
        P, F = [], []
        _, _, faces, _, gr = H.base()
        for e, g in zip(self.eyes, ('helper-l-eye', 'helper-r-eye')):
            r = {j: n + sum(map(len, P)) for n, j in enumerate(gr[g])}; F += [[r[j] for j in f] for f in faces if f[0] in r]; P.append(e)
        self.rigid('eyes', FIXED, np.concatenate(P), F, bone='Head')

    def save(self, path):
        for p in self.parts: p['F'] = [t for f in p['F'] for t in ([list(f)] if len(f) < 5 else [[f[0], f[i], f[i + 1]] for i in range(1, len(f) - 1)])]
        d = dict(names=[p['name'] for p in self.parts], part=[p['part'] for p in self.parts], eye=self.eye, chin=self.chin, top=self.top, neck=self.neck, hip=self.hip, k=self.k, seat=self.seat, step=self.step, eyeL=self.eyes[0].mean(0), eyeR=self.eyes[1].mean(0), wrist=self.arms[0][2])
        for i, p in enumerate(self.parts):
            a, b = p['sim']; s3, s2 = a[self.iW + 2 * STRIDE:], a[self.iW + STRIDE:self.iW + 2 * STRIDE]; loop = s3.copy()
            for j in range(9): w = (j + 1) / 9; q = STRIDE - 9 + j; loop[q] = s3[q] * (1 - w * .5) + s2[q] * w * .5
            d[f'P{i}'] = p['P'].astype(np.float32); d[f'F{i}'] = np.array([list(f) + [-1] * (4 - len(f)) for f in p['F']], np.int32)
            d[f'A{i}'] = np.concatenate([loop, a[[self.iA]], a[[self.iB]], b[[-1]]]).astype(np.float32)                  # stride, standing, standing 2, sitting
        np.savez_compressed(path, **d)




def make(name, out):
    t = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); tmp = os.path.join(out, 'tmp_' + name); os.makedirs(tmp, exist_ok=True)
    p = Person(name, tmp); V, k = p.V, p.k; head = p.whead > .45; hands = p.wa > .3; wrist = np.zeros(len(V), bool)
    for a, e, w in p.arms: wrist |= ((V - w) @ (w - e) / np.linalg.norm(w - e) > -.05 * k) & (p.wa > .5)
    face = (V[:, 1] < p.eye[1] + .075 * k) & (V[:, 2] > p.chin - .02) & (V[:, 2] < p.eye[2] + .085 * k) & head
    neck = (V[:, 2] > p.collar - .12 * k) & (p.wa < .2); forearm = np.zeros(len(V), bool)
    for a, e, w in p.arms: forearm |= ((V - a) @ (e - a) / ((e - a) @ (e - a)) > .45) & (p.wa > .5)
    shin = (V[:, 2] < .2 * k) & (p.wl > .5) & ((V[:, 2] > .055 * k) | (name == 'thobe'))
    if name in ('thobe', 'ghutra'):
        r = p.robe(ease=.036, flare=.085, hem=.06); p.shemagh([r]); p.yoke(.035); p.skin(neck | wrist | (shin if name == 'thobe' else shin)); p.shoes(ease=.006, sandal=name == 'thobe')
    elif name in ('abaya', 'niqab'):
        r = p.robe(ease=.05, flare=.12, hem=.045, r=(.10, .085, .085), bend=.7); p.hijab(slit=name == 'niqab', chest=.13 if name == 'abaya' else .2, over=.02); p.skin(face | wrist | shin); p.shoes()
    elif name == 'polo':
        t_ = p.trousers(ease=.014, wide=.012, hem=.065); p.shirt(under=[t_]); p.yoke(.028); p.skin(neck | forearm); p.hair(thick=.024, curl=.0045); p.shoes(ease=.009, high=.085)
    elif name == 'coat':
        t_ = p.trousers(ease=.018, wide=.05, hem=.06); p.robe('coat', .045, .06, .30, (.088, .075, .068), open_front=.035, bend=3, under=[t_]); p.hijab(chest=.10, over=.022)
        p.skin(face | wrist | shin); p.skin((p.wa < .5) & (p.whead < .3) & (V[:, 2] > p.hip + .02) & (V[:, 2] < p.neck), 'top', FIXED); p.shoes()
    elif name == 'boy':
        t_ = p.trousers(ease=.016, wide=.012, hem=.06); p.shirt(ease=.032, under=[t_], upper=.72); p.yoke(.004); p.skin(neck | forearm); p.hair(thick=.026, curl=.003); p.shoes(ease=.010, high=.09)
    else:
        t_ = p.trousers(ease=.005, wide=0, hem=.05, sim=False); p.robe('dress', .02, .20, .44 * k * 1.0, (.08, .072, .07), short=.55, bend=1.0, under=[t_], dist=.010, top=.016 * k, arms=False); p.yoke(0); p.skin(neck | forearm); p.hair(thick=.016, curl=.0015, tail=True); p.shoes(ease=.008, high=.085)
    p.eyeballs(); p.save(os.path.join(out, name + '.npz')); print(name, 'done', round(time.time() - t, 1), 's', flush=True)


if __name__ == '__main__':
    out = os.path.abspath(sys.argv[1]); os.makedirs(out, exist_ok=True)
    for n in sys.argv[2:] or WHO: make(n, out)
