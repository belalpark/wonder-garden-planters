"""The eight people side by side as in the reference images, full models in Cycles.

usage: MPFB2_DIR=... python render.py WORK_DIR OUT.jpg [turn=0] [frame=24] [people.blend]     turn: degrees, 90 = side view
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from web_data import ORDER, Look, srgb, tris

SKIN = 'd8ab88'
# tint of [clothes, trousers, skin, head cover or hair]: the colours of the reference images
WEAR = {'thobe': ('f4f3f0', 'f4f3f0', 'c99a76', 'ffffff'), 'ghutra': ('85878a', '85878a', 'c99a76', 'f6f5f1'), 'abaya': ('1b1b1d', '1b1b1d', SKIN, '19191b'), 'niqab': ('26304f', '26304f', SKIN, '19191b'),
        'polo': ('26304f', 'c3b393', 'cfa07c', '241a15'), 'coat': ('d3c2ac', '8d7d72', SKIN, 'b77884'), 'boy': ('e2a92c', '4a6f97', SKIN, '3a281d'), 'girl': ('2b7f84', '55575c', SKIN, '241a15')}
X = [0, .76, 1.47, 2.16, 2.88, 3.61, 4.26, 4.80]
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def finer(P, T, A):
    """Every triangle into four."""
    e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); u, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.reshape(3, -1) + len(P); a, b, c = T.T; ab, bc, ca = inv
    return np.concatenate([P, P[u].mean(1)]), np.concatenate([np.c_[a, ab, ca], np.c_[b, bc, ab], np.c_[c, ca, bc], np.c_[ab, bc, ca]]), np.concatenate([A, A[u].mean(1)])


def main(work, out, turn=0, frame=24, blend=None):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; people = []
    for name, x in zip(ORDER, X):
        d = np.load(os.path.join(work, name + '.npz')); look = Look(name, d); root = bpy.data.objects.new(name, None); sc.collection.objects.link(root); people.append((root, x))
        for i, nm in enumerate(map(str, d['names'])):
            P, T, A = d[f'P{i}'].astype(float), tris(d[f'F{i}']), d[f'A{i}'][frame].astype(float)
            for _ in range(2 if nm == 'skin' else 1 if nm in ('shemagh', 'robe', 'shirt', 'coat', 'igal') else 0): P, T, A = finer(P, T, A)
            t = int(d['part'][i]); tint = lin(srgb(WEAR[name][t])) if t < 4 else 1
            me = bpy.data.meshes.new(f'{name}-{nm}'); me.from_pydata(A.tolist(), [], T.tolist()); me.shade_smooth()
            col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); col.data.foreach_set('color', np.c_[np.clip(lin(np.clip(look(nm, P), 0, 1)) * tint, 0, 1), np.ones(len(P))].astype(np.float32).ravel())
            m = bpy.data.materials.new(me.name); m.use_nodes = True; N = m.node_tree; b = next(n for n in N.nodes if n.type == 'BSDF_PRINCIPLED'); v = N.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Col'
            N.links.new(v.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = {'eyes': .15, 'skin': .5, 'shoes': .5, 'hair': .5, 'tail': .5}.get(nm, .85)
            if nm == 'skin': b.inputs['Subsurface Weight'].default_value = .12; b.inputs['Subsurface Radius'].default_value = (.012, .005, .003)
            elif nm not in ('eyes', 'shoes', 'hair', 'tail'): b.inputs['Sheen Weight'].default_value = .12
            me.materials.append(m); o = bpy.data.objects.new(me.name, me); o.parent = root; sc.collection.objects.link(o)
    for r, x in people: r.location = (x - 2.40, 0, 0); r.rotation_euler = (0, 0, np.radians(turn))
    m = bpy.data.materials.new('ground'); m.use_nodes = True; next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (.56, .56, .57, 1)
    g = bpy.data.meshes.new('ground'); g.from_pydata([(-90, -90, 0), (90, -90, 0), (90, 900, 0), (-90, 900, 0)], [], [(0, 1, 2, 3)]); g.materials.append(m); sc.collection.objects.link(bpy.data.objects.new('ground', g))
    w = bpy.data.worlds.new('sky'); sc.world = w; w.use_nodes = True; b = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); b.inputs[0].default_value = (.60, .61, .62, 1); b.inputs[1].default_value = .95
    for loc, e, size in (((-4, -6, 5), 260, 4), ((5, -5, 4), 110, 5)):
        l = bpy.data.lights.new('soft', 'AREA'); l.energy, l.size = e, size; o = bpy.data.objects.new('soft', l); o.location = loc; o.rotation_euler = (-__import__('mathutils').Vector(loc) + __import__('mathutils').Vector((0, 0, 1))).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
    c = bpy.data.cameras.new('front'); c.type, c.ortho_scale = 'ORTHO', 5.75; c.clip_end = 2000; o = bpy.data.objects.new('front', c); o.location = (0, -40, 2.32); o.rotation_euler = (np.radians(88), 0, 0); sc.collection.objects.link(o); sc.camera = o
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 40; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3; sc.render.resolution_x, sc.render.resolution_y = 1920, 1084
    sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 93; sc.render.filepath = os.path.abspath(out)
    if blend: bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(blend), compress=True)
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__': a = sys.argv[1:]; main(a[0], a[1], float(a[2]) if len(a) > 2 else 0, int(a[3]) if len(a) > 3 else 24, a[4] if len(a) > 4 else None)
