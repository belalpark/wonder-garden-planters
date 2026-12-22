"""Silhouette of the yellow crown in a site photo of the tree, for build_yellow_tree.py.

Input: upload 41a74eb0 (20 Dec 2026, 07:53, 1200 x 1600; the tree stands at its top left, behind the curved
basket post). Output: a black and white PNG of the yellow crown only, for the crop (0, 0, 640, 1000) (no people,
no signs: the worker and the partners' board are right of x 640 or below the crown), plus the camera worked
out for that photo. Leaves = hue 12..62 degrees and saturation > 0.45 (the shaded amber leaves, hue about 20), or hue 26..62 and
saturation > 0.38 (the sunlit gold ones); the bark is the same hue but greyer (saturation about 0.35).

usage: python -I front_mask.py PHOTO.jpg OUT.png
"""
import json, sys
import numpy as np
from PIL import Image, ImageFilter, ImageOps

src, out = sys.argv[1:3]
im = ImageOps.exif_transpose(Image.open(src)).convert('RGB')
assert im.size == (1200, 1600), im.size
a = np.asarray(im.crop((0, 0, 640, 1000))).astype(np.float32) / 255
r, g, b = a[..., 0], a[..., 1], a[..., 2]
mx, mn = a.max(-1), a.min(-1); d = mx - mn + 1e-6
h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
s = (mx - mn) / (mx + 1e-6)
m = ((h > 12) & (h < 62) & (s > 0.45) & (mx > 0.2)) | ((h >= 26) & (h < 62) & (s > 0.38) & (mx > 0.28))
yy, xx = np.mgrid[0:1000, 0:640]
m &= (yy < 660) & (xx < 480) & ~((xx > 85) & (xx < 150) & (yy >= 615))   # the crown only: not the trunk, baskets, board, ground
mi = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))
mi.save(out)
# Camera (see build_yellow_tree.py): phone level (verticals stay parallel; the curved post fitted with a level
# camera, horizon at row 800), 26 mm equivalent (f 1155 px for 1600 px). The tree's soil meets the trunk at row
# 950 and the crown's top is at row 70; with the tree taken as 8.0 m above its soil (the as-built gives 6-8 m;
# the photos, scaled by the planter wall and the hook posts, suggest about 8 m), the trunk is 10.5 m away and the
# camera 1.36 m above the tree's soil (the photographer stood on the next planter). The trunk is at column 114.
Dt = 10.5; hc = 150 * Dt / 1155.0; cxo = (600 - 114) * Dt / 1155.0
cam = dict(photo='upload 41a74eb0, crop (0, 0, 640, 1000) of 1200 x 1600', crop=[0, 0, 640, 1000], f_px=1155.0, cx=600.0, cy=800.0,
           position=[round(cxo, 3), -Dt, round(hc, 3)], looks='+Y, level', note='tree soil = z 0 at the trunk; estimates +-20%')
with open(out.rsplit('.', 1)[0] + '.json', 'w') as f:
    json.dump(cam, f, indent=1)
print('mask px', int(m.sum()), json.dumps(cam))
