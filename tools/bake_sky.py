# Top-down sky-visibility bake for the garden page (Cycles, CPU).
# The camera looks straight down and sees only the ground and the planter tops; planting, trees, posts and the
# basket are hidden from the camera but still block the sky. Camera rays meet white diffuse, so each pixel is
# the sky light arriving at that point (1.0 = open sky), stored at exposure -1 (the viewer multiplies by 2).
# usage: python bake_sky.py <in.glb> <out.png> <resolution> <samples> [size_m] [centre_x centre_z] [resolution_y]
# (centre in the page's x and z, default 0 0; with resolution_y the picture is resolution x resolution_y and size_m
# is its width)
import bpy, sys, time
glb, out, res, samples = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
size = float(sys.argv[5]) if len(sys.argv) > 5 else 60.0
cx, cz = (float(sys.argv[6]), float(sys.argv[7])) if len(sys.argv) > 7 else (0.0, 0.0)
res_y = int(sys.argv[8]) if len(sys.argv) > 8 else res
t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
cy = sc.cycles
cy.device = 'CPU'; cy.samples = samples; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.02
cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'
cy.max_bounces = 4; cy.diffuse_bounces = 2; cy.glossy_bounces = 0; cy.transparent_max_bounces = 24
cy.caustics_reflective = False; cy.caustics_refractive = False

w = bpy.data.worlds.new('sky'); sc.world = w
try: w.use_nodes = True
except Exception: pass
nt = w.node_tree; nt.nodes.clear()
bg = nt.nodes.new('ShaderNodeBackground'); wo = nt.nodes.new('ShaderNodeOutputWorld')
bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1.0
nt.links.new(bg.outputs[0], wo.inputs['Surface'])

def rebuild(mat, albedo):
    img = None
    if mat.node_tree:
        for n in mat.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image: img = n.image
    try: mat.use_nodes = True
    except Exception: pass
    nt = mat.node_tree; nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial'); lp = nt.nodes.new('ShaderNodeLightPath')
    white = nt.nodes.new('ShaderNodeBsdfDiffuse'); white.inputs['Color'].default_value = (1, 1, 1, 1)
    real = nt.nodes.new('ShaderNodeBsdfDiffuse'); real.inputs['Color'].default_value = (albedo, albedo, albedo, 1)
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(lp.outputs['Is Camera Ray'], mix.inputs[0]); nt.links.new(real.outputs[0], mix.inputs[1]); nt.links.new(white.outputs[0], mix.inputs[2])
    last = mix
    if img:
        tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = img
        gt = nt.nodes.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = 0.36
        tr = nt.nodes.new('ShaderNodeBsdfTransparent'); m2 = nt.nodes.new('ShaderNodeMixShader')
        nt.links.new(tex.outputs['Alpha'], gt.inputs[0]); nt.links.new(gt.outputs[0], m2.inputs[0]); nt.links.new(tr.outputs[0], m2.inputs[1]); nt.links.new(mix.outputs[0], m2.inputs[2])
        last = m2
    nt.links.new(last.outputs[0], o.inputs['Surface'])
    return img is not None

for m in bpy.data.materials: print('material', m.name, 'alpha texture' if rebuild(m, 0.16) else 'plain', flush=True)
hidden = 0
for ob in bpy.data.objects:
    if ob.type == 'MESH' and ob.name.startswith('occ_'): ob.visible_camera = False; hidden += 1
print('objects', len(bpy.data.objects), 'hidden from camera', hidden, flush=True)

cam = bpy.data.cameras.new('top'); cam.type = 'ORTHO'; cam.ortho_scale = size; cam.clip_start = 1; cam.clip_end = 300
ob = bpy.data.objects.new('top', cam); sc.collection.objects.link(ob); ob.location = (cx, -cz, 120); ob.rotation_euler = (0, 0, 0); sc.camera = ob
sc.render.resolution_x = res; sc.render.resolution_y = res_y; cam.sensor_fit = 'HORIZONTAL'; sc.render.resolution_percentage = 100
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; sc.view_settings.exposure = -1; sc.view_settings.gamma = 1
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'BW'; sc.render.image_settings.color_depth = '8'
sc.render.filepath = out
print('setup', round(time.time() - t0, 1), 's; rendering', res, 'px', samples, 'samples', flush=True)
bpy.ops.render.render(write_still=True)
print('done in', round(time.time() - t0, 1), 's', flush=True)
