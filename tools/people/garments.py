"""Clothes cut around a body: implicit shapes (slices of the body plus ease), meshed, and trimmed at neck, wrists and hem."""
import bpy, bmesh
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

ND = 40
TH = np.arange(ND) * 2 * np.pi / ND
DIR = np.stack([np.cos(TH), np.sin(TH)], 1)


class Slices:
    """Convex outline of a set of points in slices along one axis: the cloth hangs around it."""
    def __init__(self, pts, axis=2, step=.02, smooth=1.0):
        o = [i for i in range(3) if i != axis]; self.axis, self.o, self.step = axis, o, step
        self.lo = pts[:, axis].min(); n = int(np.ceil((pts[:, axis].max() - self.lo) / step)) + 1
        k = np.clip(((pts[:, axis] - self.lo) / step).round().astype(int), 0, n - 1)
        h = np.full((n, ND), np.nan); c = np.zeros((n, 2))
        for i in range(n):
            q = pts[np.abs(k - i) <= 1][:, o]
            if len(q) > 3: h[i] = (q @ DIR.T).max(0)
        ok = ~np.isnan(h[:, 0]); x = np.arange(n)
        for j in range(ND): h[:, j] = np.interp(x, x[ok], h[ok, j])
        self.h = gaussian_filter1d(h, smooth, axis=0) if smooth else h; self.n = n

    def z(self): return self.lo + np.arange(self.n) * self.step

    def d(self, P, ease=0.0, ends=True):
        """Signed distance (roughly) of points P (..., 3) to the outline grown by ease (a number or f(z))."""
        t = (P[..., self.axis] - self.lo) / self.step; i = np.clip(np.floor(t).astype(int), 0, self.n - 2); f = np.clip(t - i, 0, 1)[..., None]
        h = self.h[i] * (1 - f) + self.h[i + 1] * f
        r = (P[..., self.o] @ DIR.T - h).max(-1) - (ease(P[..., self.axis]) if callable(ease) else ease)
        if ends: r = np.maximum(r, np.maximum(self.lo - P[..., self.axis], P[..., self.axis] - (self.lo + (self.n - 1) * self.step)))
        return r


def cone(P, a, b, ra, rb):
    ab = b - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(P - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)


def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)


def field_mesh(f, lo, hi, step, name, voxel=None, smooth=0):
    """The surface f = 0 as a Blender object of even quads."""
    g = [np.arange(l - 3 * step, h + 3 * step, step) for l, h in zip(lo, hi)]
    D = np.stack([f(np.stack(np.meshgrid(g[0], g[1], [z], indexing='ij'), -1))[:, :, 0] for z in g[2]], 2)
    for ax in range(3):                              # closed at the edge of the grid
        for i in (0, -1): D[(slice(None),) * ax + (i,)] = np.maximum(D[(slice(None),) * ax + (i,)], step / 2)
    v, fa, _, _ = marching_cubes(D, 0, spacing=(step,) * 3); v += [q[0] for q in g]
    m = bpy.data.meshes.new(name); m.from_pydata(v.tolist(), [], fa[:, ::-1].tolist()); o = bpy.data.objects.new(name, m)
    bpy.context.scene.collection.objects.link(o)
    if voxel:
        r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = voxel; apply(o)
    if smooth:
        r = o.modifiers.new('s', 'SMOOTH'); r.iterations = smooth; r.factor = .5; apply(o)
    return o


def apply(o):
    dg = bpy.context.evaluated_depsgraph_get(); dg.update(); m = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = m


def cut(o, co, no, where=None):
    """Remove what lies beyond the plane (co, no) among the vertices where(P) allows."""
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
    P = np.array([v.co for v in bm.verts]); ok = np.ones(len(P), bool) if where is None else where(P)
    fs = [f for f in bm.faces if all(ok[v.index] for v in f.verts)]; es = {e for f in fs for e in f.edges}; vs = {v for f in fs for v in f.verts}
    bmesh.ops.bisect_plane(bm, geom=list(vs) + list(es) + fs, dist=1e-4, plane_co=co, plane_no=no, clear_outer=True)
    loose = [v for v in bm.verts if not v.link_faces]; bmesh.ops.delete(bm, geom=loose, context='VERTS')
    # keep the largest piece
    bm.verts.index_update(); seen, best = set(), []
    for v in bm.verts:
        if v in seen: continue
        st, comp = [v], []; seen.add(v)
        while st:
            q = st.pop(); comp.append(q)
            for e in q.link_edges:
                w = e.other_vert(q)
                if w not in seen: seen.add(w); st.append(w)
        if len(comp) > len(best): best = comp
    keep = set(best); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in keep], context='VERTS')
    bm.to_mesh(o.data); bm.free(); o.data.update()


def verts(o):
    a = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3).astype(float)


def weights(P, body_v, body_W, n=12):
    """Skin weights of cloth points: the average of the nearest body points."""
    d, i = cKDTree(body_v).query(P, n); w = 1 / (d + .01) ** 2; w /= w.sum(1, keepdims=True); return np.einsum('pn,pnb->pb', w, body_W[i])


# ---------------------------------------------------------------- cloth ----
def write_pc2(path, frames):
    import struct
    a = np.asarray(frames, '<f4')
    with open(path, 'wb') as f: f.write(struct.pack('<12siiffi', b'POINTCACHE2\0', 1, a.shape[1], 0.0, 1.0, a.shape[0])); f.write(a.tobytes())


def follow(o, frames, path):
    """The object's points follow the given frames (frame 1 is the first)."""
    write_pc2(path, frames); m = o.modifiers.new('cache', 'MESH_CACHE'); m.cache_format = 'PC2'; m.filepath = path; m.frame_start = 1; m.interpolation = 'NONE'
    m.forward_axis = 'POS_Y'; m.up_axis = 'POS_Z'


def simulate(o, base, pin, colliders, tmp, mass=.25, bend=.4, tension=12, dist=.006, quality=6, air=1.2, shrink=0.0, log=None):
    """Blender cloth over frames: base (frames, verts, 3) is the skinned motion that pinned points keep."""
    import os, time
    sc = bpy.context.scene; n = len(base); t0 = time.time(); extra = []
    for i, (faces, fr) in enumerate(colliders):
        m = bpy.data.meshes.new('col'); m.from_pydata(fr[0].tolist(), [], faces); c = bpy.data.objects.new('col', m); sc.collection.objects.link(c)
        follow(c, fr, os.path.join(tmp, f'col{i}.pc2')); k = c.modifiers.new('k', 'COLLISION'); c.collision.thickness_outer = .004; c.collision.cloth_friction = 2; c.collision.damping = .5; extra.append(c)
    follow(o, base, os.path.join(tmp, 'base.pc2'))
    g = o.vertex_groups.new(name='pin')
    for i, w in enumerate(pin):
        if w > .001: g.add([i], float(w), 'REPLACE')
    k = o.modifiers.new('cloth', 'CLOTH'); s = k.settings; s.quality = quality; s.mass = mass; s.air_damping = air; s.vertex_group_mass = 'pin'; s.pin_stiffness = 1.0
    s.tension_stiffness = s.compression_stiffness = tension; s.shear_stiffness = tension * .4; s.bending_stiffness = bend; s.tension_damping = s.compression_damping = 5; s.shear_damping = 3; s.bending_damping = .5; s.shrink_min = shrink
    k.collision_settings.distance_min = dist; k.collision_settings.collision_quality = 2; k.collision_settings.use_self_collision = False
    k.point_cache.frame_start = 1; k.point_cache.frame_end = n; sc.frame_start = 1; sc.frame_end = n; sc.render.fps = 30
    out = np.empty((n, len(o.data.vertices), 3), np.float32)
    for f in range(1, n + 1):
        sc.frame_set(f); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); a = np.empty(out.shape[1] * 3, np.float32); e.data.vertices.foreach_get('co', a); out[f - 1] = a.reshape(-1, 3)
    o.modifiers.clear(); o.vertex_groups.clear()
    for c in extra: bpy.data.objects.remove(c)
    if log: print(f'  {log}: {out.shape[1]} points, {n} frames, {time.time() - t0:.1f} s', flush=True)
    return out
