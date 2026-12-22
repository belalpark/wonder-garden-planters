"""Mask of the orange-trunk tree (taken to be the as-built's "Cassia Flowering Tree (L)") in site photo upload
6b0fc067 (20 Dec 2026, 07:33), and the camera that took it, worked out from what the photo shows.

Camera: the phone's main lens (26 mm equivalent, 1155 px on the 1600 px side), held level (the truck's and the
posts' verticals are upright). The straight hook posts at the front of the planter are 2.60 m from soil to the
top of the bend (tools/stands, an estimate) and span 217 px (rows 618-835), so they stand 13.8 m away; the
trunk rises just behind them, taken 14.5 m away. The soil line (row 835) is 35 px below the image centre, so the
camera is 0.42 m above the planter soil. The trunk is at column 1037.
The mask: grey-green leaves, salmon branches and yellow flower clusters against the pale morning sky, in the crop (760, 0, 1200, 860);
above row 510 (the tent's edge); below it only the trunk (the ginkgos, posts, kiosk and people are left out).
usage: python -I front_mask.py PHOTO OUTDIR  -> front_mask.png (crop size) + front_mask.json
"""
import json, sys
import numpy as np
from PIL import Image
from scipy import ndimage

photo, out = sys.argv[1], sys.argv[2]
X0, Y0, X1, Y1 = 760, 0, 1200, 860
a = np.asarray(Image.open(photo).convert('RGB'))[Y0:Y1, X0:X1].astype(np.float32) / 255
r, g, b = a[..., 0], a[..., 1], a[..., 2]
mx, mn = a.max(-1), a.min(-1)
s = (mx - mn) / np.maximum(mx, 1e-3)
h = np.zeros_like(mx)
d = np.maximum(mx - mn, 1e-6)
h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
yy, xx = np.mgrid[Y0:Y1, X0:X1]
leaf = (mx < 0.68) & (g >= r * 0.97) & (s > 0.06)                   # grey-green (the gold truss and tent are warmer)
branch = (r > g * 1.08) & (r > b * 1.18) & (s > 0.15) & (h < 32) & (mx > 0.22)  # salmon bark (truss hue 36-40)
branch &= ~((xx < 880) & (yy > 410))                               # the gold truss's top edge
brown = (r > g * 1.05) & (r > b * 1.08) & (h < 34)                   # the trunk in shade; the black posts are grey
crown = (yy < 510) & ~((xx > 1140) & (yy > 465))                    # above the tent edge; no loudspeaker or pole
trunk = (yy >= 505) & (yy < 835) & (xx > 1018) & (xx < 1058)
flower = (r > 0.55) & (g > 0.45) & (b < g * 0.7) & (s > 0.35) & (yy < 400)   # yellow flower clusters at shoot tips
m = ((leaf | branch | flower) & crown) | ((branch | brown) & trunk)
m = ndimage.binary_opening(m, iterations=1)
m = ndimage.binary_closing(m, iterations=2)
lab, n = ndimage.label(m)
sizes = ndimage.sum(m, lab, range(1, n + 1))
keep = np.isin(lab, 1 + np.nonzero(sizes >= 25)[0])
Image.fromarray((keep * 255).astype(np.uint8)).save(f'{out}/front_mask.png')
fl = flower & crown                                                  # the flower clusters the photo shows: centre, pixels
flab, fn = ndimage.label(ndimage.binary_closing(fl, iterations=2))
blobs = [[round(float(c[1]) + X0, 1), round(float(c[0]) + Y0, 1), int(n)] for c, n in
         zip(ndimage.center_of_mass(fl, flab, range(1, fn + 1)), ndimage.sum(fl, flab, range(1, fn + 1))) if n >= 6]
cam = dict(photo='upload 6b0fc067, crop (760, 0, 1200, 860) of 1200 x 1600', crop=[X0, Y0, X1, Y1],
           f_px=1155.0, cx=600.0, cy=800.0, position=[round((600 - 1037) * 14.5 / 1155, 3), -14.5, 0.42],
           looks='+Y, level', note='tree soil = z 0 at the trunk; estimates +-20%', flowers=blobs)
json.dump(cam, open(f'{out}/front_mask.json', 'w'), indent=1)
print('mask px', int(keep.sum()), 'components', int((sizes >= 25).sum()), 'flower clusters', len(blobs))
