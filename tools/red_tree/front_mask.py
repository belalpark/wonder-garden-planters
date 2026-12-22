"""Silhouette of the red crown in the front site photo of the tree, for build_red_tree.py.

Input: the 1200 x 1000 crop (0, 0, 1200, 1000) of upload 7825a418 (20 Dec 2026, 07:52). Output: a black and
white PNG of the red crown only (no people, no signs; the small red tree far left and the pink baskets are
left out), plus the camera worked out for that photo. Red = hue -22..20 degrees, saturation > 0.45.

usage: python -I front_mask.py PHOTO_CROP.jpg OUT.png
"""
import json, sys
import numpy as np
from PIL import Image, ImageFilter

src, out = sys.argv[1:3]
a = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255
assert a.shape[:2] == (1000, 1200), a.shape
r, g, b = a[..., 0], a[..., 1], a[..., 2]
mx, mn = a.max(-1), a.min(-1); d = mx - mn + 1e-6
h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
h = np.where(h > 180, h - 360, h); s = (mx - mn) / (mx + 1e-6)
m = (h > -22) & (h < 20) & (s > 0.45) & (mx > 0.2)
yy, xx = np.mgrid[0:1000, 0:1200]
m &= (yy < 700) & ~((xx < 330) & (yy > 560))          # not the small tree far left, not below the crown
im = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
im.save(out)
cam = dict(photo='upload 7825a418, crop (0, 0, 1200, 1000) of 1200 x 1600', f_px=1155.0, cx=600.0, cy=800.0,
           position=[-0.114, -3.3, 0.415], looks='+Y, level', note='soil top = z 0 (1.085 m above the ground); estimates')
with open(out.rsplit('.', 1)[0] + '.json', 'w') as f:
    json.dump(cam, f, indent=1)
print('mask px', int((np.asarray(im) > 0).sum()))
