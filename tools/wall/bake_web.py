# Turns the Blender wall (build_wall.py) into what the web page draws: one texture atlas (colour with baked
# ambient light, and normals) and the outline relief of the block faces.
#   python bake_web.py SITE_DIR
# Atlas 1536 x 1024: left two columns, 4 rows of 512 x 256: block faces (rows 0-1), cap fronts (rows 2-3);
# right column, 2 cells of 512 x 512: smooth cast concrete for tops and sides.
import json, math, os, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
import build_wall as B

SITE = os.path.abspath(sys.argv[1]); TMP = tempfile.mkdtemp()
NX, NZ = 12, 6                                  # relief grid of one face
FACE, CAPF, TOP = (B.W - 0.004, B.H - B.GAP), (B.W - 0.004, B.CAP_H), 0.40
bpy.ops.wm.read_factory_settings(use_empty=True)
M = B.concrete(); sc = bpy.context.scene; relief = []


def grid(w, h, seed):
    X, Z = np.meshgrid(np.linspace(-w / 2, w / 2, NX + 1), np.linspace(0, h, NZ + 1), indexing='ij'); acc = 0
    for dx in (-.3, 0, .3):
        for dz in (-.3, 0, .3): acc = acc + B.split_relief(np.clip(X + dx * w / NX, -w / 2, w / 2), np.clip(Z + dz * h / NZ, 0, h), w, h, seed)
    return [[round(float(v), 4) for v in np.maximum(acc[:, j] / 9, 0)] for j in range(NZ + 1)]


for i in range(4):                              # block faces, two columns x two rows
    x, z = (i % 2) * 1.0, 4 - (i // 2)
    B.put(B.block_mesh(f'b{i}', 611 + 10 * i, tongues=False, grooves_top=False, step=0.0009), (x, 0, z), 0, M, None, 0.0016)
    relief.append(grid(B.W - 0.004 - 2 * B.CHAMF_X, B.H - B.GAP, 611 + 10 * i))
for i in range(4):
    x, z, w = (i % 2) * 1.0, 2 - (i // 2), CAPF[0]
    B.put(B.cap_mesh(f'c{i}', 811 + 10 * i, (-B.W / 2, 0), (B.W / 2, 0), (B.W / 2, .3), (-B.W / 2, .3), step=0.0009, tongues=False), (x, 0, z), 0, M, None, 0.0022)
    relief.append(grid(w, B.CAP_H, 811 + 10 * i))
for i in range(2): B.put(B.mesh_from(f't{i}', [(-1, 0, -1), (1, 0, -1), (1, 0, 1), (-1, 0, 1)], [(0, 1, 2, 3)]), (6 + 3 * i, 0, 0), 0, M)

w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
bg = next((n for n in w.node_tree.nodes if n.type == 'BACKGROUND'), None) or w.node_tree.nodes.new('ShaderNodeBackground')
wo = next((n for n in w.node_tree.nodes if n.type == 'OUTPUT_WORLD'), None) or w.node_tree.nodes.new('ShaderNodeOutputWorld')
w.node_tree.links.new(bg.outputs[0], wo.inputs[0]); bg.inputs[0].default_value = (1, 1, 1, 1)
sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.max_bounces = 2; cy.use_denoising = False
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.rotation_euler = (math.pi / 2, 0, 0)
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGB'


def shot(cx, cz, w, h, rx, ry, name):
    cam.location = (cx, -2, cz); cam.data.ortho_scale = w; sc.render.resolution_x, sc.render.resolution_y = rx, ry
    sc.render.pixel_aspect_x, sc.render.pixel_aspect_y = 1, 1
    k = (h / w) * (rx / ry)                     # texel height over texel width
    sc.render.pixel_aspect_x, sc.render.pixel_aspect_y = (1, k) if k >= 1 else (1 / k, 1)
    if k < 1: cam.data.sensor_fit = 'HORIZONTAL'
    cam.data.sensor_fit = 'HORIZONTAL'
    sc.render.filepath = os.path.join(TMP, name + '.png'); bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(sc.render.filepath); im.colorspace_settings.name = 'Non-Color'
    a = np.array(im.pixels[:], np.float32).reshape(ry, rx, -1)[::-1, :, :3]; bpy.data.images.remove(im); return a


def atlas(tag):
    A = np.zeros((1024, 1536, 3), np.float32)
    for i in range(4):
        r, c = divmod(i, 2)
        A[r * 256:r * 256 + 256, c * 512:c * 512 + 512] = shot(c, 4 - r + FACE[1] / 2, *FACE, 512, 256, f'{tag}f{i}')
        A[512 + r * 256:768 + r * 256, c * 512:c * 512 + 512] = shot(c, 2 - r + CAPF[1] / 2, *CAPF, 512, 256, f'{tag}c{i}')
    for i in range(2): A[i * 512:i * 512 + 512, 1024:] = shot(6 + 3 * i, 0, TOP, TOP, 512, 512, f'{tag}t{i}')
    return A


sc.view_settings.view_transform = 'Standard'; cy.samples = 48; col = atlas('c')
nt = M.node_tree; out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); bu = next(n for n in nt.nodes if n.type == 'BUMP')
mul = nt.nodes.new('ShaderNodeVectorMath'); mul.operation = 'MULTIPLY_ADD'; mul.inputs[1].default_value = (.5, .5, .5); mul.inputs[2].default_value = (.5, .5, .5)
em = nt.nodes.new('ShaderNodeEmission'); nt.links.new(bu.outputs[0], mul.inputs[0]); nt.links.new(mul.outputs[0], em.inputs[0]); nt.links.new(em.outputs[0], out.inputs['Surface'])
sc.view_settings.view_transform = 'Raw'; cy.samples = 16; bg.inputs[0].default_value = (.5, 0, .5, 1); n = atlas('n')
nor = np.stack([n[..., 0], n[..., 2], 1 - n[..., 1]], -1)     # world (x, -y, z) seen from the front -> tangent x, y, z
from PIL import Image
os.makedirs(os.path.join(SITE, 'img/wall'), exist_ok=True)
for a, f, q in ((col, 'wall_c', 80), (nor, 'wall_n', 72)):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)); im.save(os.path.join(SITE, f'img/wall/{f}.webp'), quality=q, method=5)
with open(os.path.join(SITE, 'data/wall.js'), 'w') as f:
    f.write('// Relief of the split faces in metres (4 blocks, then 4 caps), rows bottom to top. Written by tools/wall/bake_web.py.\n')
    f.write('export default ' + json.dumps(dict(W=B.W, H=B.H, D=B.D, WB=B.WB, courses=B.COURSES, capH=B.CAP_H, capOut=B.CAP_OUT, chamf=B.CHAMF_X, gap=B.GAP, nx=NX, nz=NZ, relief=relief), separators=(',', ':')) + ';\n')
