"""Still pictures of the garden in Cycles, from the GLB of tools/render/export_render_glb.mjs, with the page's sun.

The page draws in real time with a light model a phone can afford; these stills show the same models lit by path
tracing: light that bounces between the ground, the walls and the planting, a physical sky, soft contact shade,
light through the leaves and a little haze in the distance. They are renders of the page's models, not photos.

Sun: the page's SUN (const.js), about 41 degrees up (the winter noon sun in Riyadh, latitude 24.7 N, reaches about 42);
its compass direction follows the page's axes, not a measured north.
Sky: Blender's physical sky without its sun disc, at half its saturation (a dusty winter sky); a lamp stands for the
sun. Measured with a level white surface: at strength 1 and aerosol 2 that sky gives about 17 units of light, so
--sky 0.043 against --sun 4.5 makes the sky a quarter of the sun's light on level ground (clear winter day: 15 to 30
per cent), and shade on open ground about a fifth of the light in the sun.
Haze: light from the horizon sky in the view's direction mixes into what the camera sees, 1 - exp(-3.9 d / V), with V
the visibility (--vis, km; 8 km by default, a common winter value in Riyadh, not measured on the day).

usage: python -I render_stills.py SCENE.glb OUT_PREFIX --cam home|p02|mid|<camera.json> [--cam ...] [--res 1600x1000]
       [--samples 64] [--exposure 0] [--vis 8] [--sun 4.5] [--sky 0.043]
A camera.json is one of the reality-check cameras: {pos, dir, up, fov (vertical, degrees), W, H} in page axes; its own
W x H sets the shape of the picture (scaled to the width of --res). Page axes (x, y up, z) become Blender's (x, -z, y).
"""
import argparse
import json
import math
import os
import sys
import time

import bpy
from mathutils import Matrix, Vector

ap = argparse.ArgumentParser()
ap.add_argument('glb'); ap.add_argument('out')
ap.add_argument('--cam', action='append', default=[])
ap.add_argument('--res', default='1600x1000'); ap.add_argument('--samples', type=int, default=64)
ap.add_argument('--exposure', type=float, default=0.0); ap.add_argument('--dust', type=float, default=2.0)
ap.add_argument('--sun', type=float, default=4.5); ap.add_argument('--sky', type=float, default=0.043)
ap.add_argument('--sat', type=float, default=0.5); ap.add_argument('--vis', type=float, default=8.0)
ap.add_argument('--leaf', type=float, default=0.3, help='share of light that passes through a leaf card')
a = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])

B = lambda x, y, z: Vector((x, -z, y))          # page axes to Blender axes
SUN = B(-0.52, 0.66, 0.54).normalized()
VIEWS = {   # page views: position and target in page axes, vertical field of view (main.js HOME, shots of the board)
    'home': ((23, 13.5, 31), (0, 0.9, -0.5), 38),
    'p02': ((17, 2.0, 25), (10, 2.6, 17), 38),
    'mid': ((-6, 9, 60), (-2, 1.5, 20), 38),
}


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c)


t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=a.glb)
sc = bpy.context.scene
print('imported', len(bpy.data.objects), 'objects in', round(time.time() - t0, 1), 's', flush=True)


def node(nt, kind, **inputs):
    n = nt.nodes.new(kind)
    for k, v in inputs.items():
        if isinstance(v, bpy.types.NodeSocket):
            nt.links.new(v, n.inputs[k])
        else:
            n.inputs[k].default_value = v
    return n


def math_node(nt, op, x, y=None):
    n = nt.nodes.new('ShaderNodeMath'); n.operation = op
    for i, v in enumerate((x, y)):
        if v is None:
            continue
        if isinstance(v, bpy.types.NodeSocket):
            nt.links.new(v, n.inputs[i])
        else:
            n.inputs[i].default_value = v
    return n.outputs[0]


def principled(m):
    return next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)


def output(m):
    outs = [n for n in m.node_tree.nodes if n.type == 'OUTPUT_MATERIAL']
    return next((n for n in outs if n.is_active_output), outs[0] if outs else None)


# ---- the mulch: its mask came as the emissive picture; it is the alpha
for m in bpy.data.materials:
    if not m.name.startswith('wg_mulch') or not m.node_tree:
        continue
    b = principled(m); em = b.inputs.get('Emission Color')
    src = em.links[0].from_node if em and em.is_linked else None
    while src is not None and src.type != 'TEX_IMAGE':   # the importer may put a multiply between picture and socket
        src = next((l.from_node for i in src.inputs for l in i.links), None)
    if src is None:
        print('mulch mask not found in', m.name); continue
    for l in list(em.links):
        m.node_tree.links.remove(l)
    b.inputs['Emission Strength'].default_value = 0.0
    src.image.colorspace_settings.name = 'Non-Color'
    for l in list(b.inputs['Alpha'].links):
        m.node_tree.links.remove(l)
    m.node_tree.links.new(src.outputs['Color'], b.inputs['Alpha'])
# the mulch lies on the bed's own surface (the page draws it on top with a depth offset); in Cycles two surfaces in
# one plane shade each other black, so the mulch is lifted 6 mm
for o in bpy.data.objects:
    if o.type == 'MESH' and any(s.material and s.material.name.startswith('wg_mulch') for s in o.material_slots):
        o.location.z += 0.006

# ---- the ground: light paving outside the zone, as site.js zoneGround does on the page
zj = a.glb + '.zone.json'
if os.path.exists(zj):
    Z = json.load(open(zj)); bx, bz, sx, sz = Z['box']; pav = lin(Z['paving'])
    zimg = bpy.data.images.load(a.glb + '.zone.png'); zimg.colorspace_settings.name = 'Non-Color'
    for m in bpy.data.materials:
        if not m.name.startswith('wg_zone_ground'):
            continue
        nt = m.node_tree
        tex = next(n for n in nt.nodes if n.type == 'TEX_IMAGE' and any(l.to_node.type != 'NORMAL_MAP' for l in n.outputs['Color'].links))
        targets = [l.to_socket for l in tex.outputs['Color'].links]
        g = node(nt, 'ShaderNodeSeparateColor', Color=tex.outputs['Color']).outputs['Green']
        grain = math_node(nt, 'MINIMUM', math_node(nt, 'MAXIMUM', math_node(nt, 'DIVIDE', g, 0.11), 0.6), 1.5)
        f = math_node(nt, 'MULTIPLY_ADD', grain, 0.3); f.node.inputs[2].default_value = 0.7
        pv = nt.nodes.new('ShaderNodeVectorMath'); pv.operation = 'SCALE'; pv.inputs[0].default_value = pav; nt.links.new(f, pv.inputs['Scale'])
        pos = node(nt, 'ShaderNodeSeparateXYZ', Vector=nt.nodes.new('ShaderNodeNewGeometry').outputs['Position'])
        u = math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', pos.outputs['X'], bx), sx)
        zq = math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', math_node(nt, 'MULTIPLY', pos.outputs['Y'], -1.0), bz), sz)
        uv = node(nt, 'ShaderNodeCombineXYZ', X=u, Y=math_node(nt, 'SUBTRACT', 1.0, zq))
        mk = nt.nodes.new('ShaderNodeTexImage'); mk.image = zimg; mk.extension = 'CLIP'; mk.interpolation = 'Linear'
        nt.links.new(uv.outputs['Vector'], mk.inputs['Vector'])
        mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
        nt.links.new(mk.outputs['Color'], mix.inputs['Factor']); nt.links.new(pv.outputs['Vector'], mix.inputs['A']); nt.links.new(tex.outputs['Color'], mix.inputs['B'])
        for t in targets:
            nt.links.new(mix.outputs['Result'], t)
        print('zone ground set on', m.name, flush=True)
    # the land beyond the page's ground (1.4 km square): plain paving out to the horizon, just below it
    bpy.ops.mesh.primitive_plane_add(size=16000, location=(0, 0, -0.04))
    far = bpy.data.materials.new('far_ground'); fb = principled(far)
    fb.inputs['Base Color'].default_value = (pav[0] * 0.9, pav[1] * 0.9, pav[2] * 0.9, 1); fb.inputs['Roughness'].default_value = 0.95
    bpy.context.object.data.materials.append(far)

# ---- render settings
sc.render.engine = 'CYCLES'
cy = sc.cycles
cy.device = 'CPU'; cy.samples = a.samples; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.02
cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'
cy.max_bounces = 6; cy.diffuse_bounces = 3; cy.glossy_bounces = 2; cy.transmission_bounces = 2; cy.transparent_max_bounces = 48
cy.sample_clamp_indirect = 4; cy.caustics_reflective = False; cy.caustics_refractive = False
try:
    sc.view_settings.view_transform = 'AgX'
    for look in ('AgX - Medium High Contrast', 'Medium High Contrast'):
        try:
            sc.view_settings.look = look; break
        except TypeError:
            pass
except TypeError:
    sc.view_settings.view_transform = 'Filmic'
sc.view_settings.exposure = a.exposure
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGB'; sc.render.image_settings.color_depth = '8'

# ---- sky and sun
w = bpy.data.worlds.new('sky'); sc.world = w
nt = w.node_tree; nt.nodes.clear()
sky = nt.nodes.new('ShaderNodeTexSky')
for kind in ('MULTIPLE_SCATTERING', 'SINGLE_SCATTERING', 'NISHITA', 'HOSEK_WILKIE'):   # names differ between Blender versions
    try:
        sky.sky_type = kind; break
    except TypeError:
        continue
for k, v in (('sun_elevation', math.asin(SUN.z)), ('sun_rotation', math.atan2(SUN.x, SUN.y)), ('sun_disc', False),
             ('aerosol_density', a.dust), ('dust_density', a.dust), ('air_density', 1.0), ('altitude', 600.0)):
    if hasattr(sky, k):
        setattr(sky, k, v)
if sky.sky_type == 'HOSEK_WILKIE':
    sky.sun_direction = SUN; sky.turbidity = 3.0
hs = node(nt, 'ShaderNodeHueSaturation', Color=sky.outputs['Color'], Saturation=a.sat)
bg = node(nt, 'ShaderNodeBackground', Color=hs.outputs['Color'], Strength=a.sky)
node(nt, 'ShaderNodeOutputWorld', Surface=bg.outputs['Background'])
ld = bpy.data.lights.new('sun', 'SUN'); ld.energy = a.sun; ld.angle = math.radians(0.53); ld.color = (1.0, 0.95, 0.88)
lo = bpy.data.objects.new('sun', ld); sc.collection.objects.link(lo)
lo.rotation_euler = SUN.to_track_quat('Z', 'Y').to_euler()
print('sky', sky.sky_type, flush=True)

# ---- leaves pass some light through; every surface gets the haze for camera rays (alpha kept, so cards stay cards)
HAZE = []   # emission nodes whose colour is set per camera
beta = 3.912 / (a.vis * 1000.0)
leaves = 0
for m in list(bpy.data.materials):
    if not m.node_tree:
        continue
    b, out = principled(m), output(m)
    if b is None or out is None or not out.inputs['Surface'].is_linked:
        continue
    nt = m.node_tree
    ai = b.inputs['Alpha']
    alpha = ai.links[0].from_socket if ai.is_linked else (ai.default_value if ai.default_value < 0.999 else None)
    surf = out.inputs['Surface'].links[0].from_socket
    leafy = isinstance(alpha, bpy.types.NodeSocket) and any(n.type == 'VERTEX_COLOR' for n in nt.nodes) and not m.name.startswith('wg_mulch')
    if leafy and a.leaf > 0 and b.inputs['Base Color'].is_linked:
        for l in list(ai.links):
            nt.links.remove(l)
        ai.default_value = 1.0
        tl = node(nt, 'ShaderNodeBsdfTranslucent', Color=b.inputs['Base Color'].links[0].from_socket)
        mx = node(nt, 'ShaderNodeMixShader', Fac=a.leaf); nt.links.new(b.outputs['BSDF'], mx.inputs[1]); nt.links.new(tl.outputs['BSDF'], mx.inputs[2])
        cut = node(nt, 'ShaderNodeMixShader', Fac=alpha); nt.links.new(node(nt, 'ShaderNodeBsdfTransparent').outputs['BSDF'], cut.inputs[1]); nt.links.new(mx.outputs['Shader'], cut.inputs[2])
        surf = cut.outputs['Shader']; leaves += 1
    em = node(nt, 'ShaderNodeEmission', Strength=1.0); HAZE.append(em)
    second = em.outputs['Emission']
    if alpha is not None:
        ha = node(nt, 'ShaderNodeMixShader', Fac=alpha); nt.links.new(node(nt, 'ShaderNodeBsdfTransparent').outputs['BSDF'], ha.inputs[1]); nt.links.new(second, ha.inputs[2])
        second = ha.outputs['Shader']
    d = nt.nodes.new('ShaderNodeCameraData').outputs['View Distance']
    f = math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', 1.0, math_node(nt, 'EXPONENT', math_node(nt, 'MULTIPLY', d, -beta))),
                  nt.nodes.new('ShaderNodeLightPath').outputs['Is Camera Ray'])
    mh = node(nt, 'ShaderNodeMixShader', Fac=f); nt.links.new(surf, mh.inputs[1]); nt.links.new(second, mh.inputs[2])
    nt.links.new(mh.outputs['Shader'], out.inputs['Surface'])
print('haze on', len(HAZE), 'materials; light through leaves on', leaves, flush=True)

# ---- cameras and renders
W, H = (int(v) for v in a.res.split('x'))
cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
cam.sensor_fit = 'VERTICAL'; cam.clip_start = 0.1; cam.clip_end = 20000


def aim(P, f, up):
    r = f.cross(up).normalized(); u = r.cross(f)
    co.matrix_world = Matrix(((r.x, u.x, -f.x, P.x), (r.y, u.y, -f.y, P.y), (r.z, u.z, -f.z, P.z), (0, 0, 0, 1)))


def horizon_colour(f):
    """Linear colour of the sky 1.5 degrees above the horizon in the view's compass direction (tiny render)."""
    vs, rs, ims = sc.view_settings, sc.render, sc.render.image_settings
    keep = (rs.resolution_x, rs.resolution_y, cy.samples, cam.angle_y, co.matrix_world.copy(), cy.use_denoising, vs.view_transform, vs.look, vs.exposure, ims.file_format, ims.color_depth)
    hz = Vector((f.x, f.y, 0)).normalized(); e = math.radians(1.5)
    aim(Vector((0, 0, 900)), Vector((hz.x * math.cos(e), hz.y * math.cos(e), math.sin(e))), Vector((0, 0, 1)))
    rs.resolution_x = rs.resolution_y = 8; cy.samples = 64; cam.angle_y = math.radians(1); cy.use_denoising = False
    vs.view_transform = 'Standard'; vs.exposure = 0
    ims.file_format = 'OPEN_EXR'; ims.color_depth = '32'
    p = '/tmp/_horizon.exr'; rs.filepath = p
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(p, check_existing=False); px = list(im.pixels); n = len(px) // 4
    c = tuple(sum(px[i::4]) / n for i in range(3)); bpy.data.images.remove(im)
    (rs.resolution_x, rs.resolution_y, cy.samples, cam.angle_y, mw, cy.use_denoising, vt, lk, ex, ff, cd) = keep
    co.matrix_world = mw; vs.view_transform = vt; vs.look = lk; vs.exposure = ex; ims.file_format = ff; ims.color_depth = cd
    return c


for name in a.cam:
    w, h = W, H
    if name in VIEWS:
        pos, tgt, fov = VIEWS[name]
        P, f, up = B(*pos), (B(*tgt) - B(*pos)).normalized(), Vector((0, 0, 1))
    else:
        C = json.load(open(name)); name = os.path.basename(name).replace('.json', '')
        P, f, up, fov = B(*C['pos']), B(*C['dir']).normalized(), B(*C['up']), C['fov']
        if 'W' in C and 'H' in C:
            h = round(W * C['H'] / C['W'] / 2) * 2
    hc = horizon_colour(f)
    for em in HAZE:
        em.inputs['Color'].default_value = (*hc, 1)
    aim(P, f, up); cam.angle_y = math.radians(fov)
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = w, h, 100
    sc.render.filepath = f'{a.out}{name}.png'
    t1 = time.time()
    bpy.ops.render.render(write_still=True)
    print('rendered', name, w, 'x', h, a.samples, 'samples in', round(time.time() - t1, 1), 's; haze colour', [round(v, 3) for v in hc], flush=True)
print('done in', round(time.time() - t0, 1), 's', flush=True)
