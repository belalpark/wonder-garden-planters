"""Mask of the green show tree with small dark leaves (taken to be the as-built's "Ficus (S)", 30 trees, and
"Ficus (M)", 17) in site photo upload ba9068be (20 Dec 2026), and the camera that took it, worked out from what the
photo shows.

Which tree: the photo looks north at the planter P12 from the asphalt to its south. Its red tree and yellow tree
are the drawing's maple and ginkgo beside the planter's notch (the green kiosk wall stands in the notch); the
green tree on the photo's left stands where the drawing puts a "Ficus (S)" (fitted from the trees' columns: the
best fit puts the camera about 9 m south of the red tree; a "White Birch (S)" spot fits less well). An inference.
Camera: the phone's main lens in a 9:16 frame (866 px focal length on the 900 px side, an assumption); turned
about 3.5 degrees (the kiosk's vertical corner and the trunks lean right) and pitched about 7 degrees down (the
people far behind, about as tall as the camera is high, have their heads at row 690). The trunk meets the lawn at
row 748 (the planting hides the soil in front of it); it stands where the tree's height comes out at 6.0 m above
that soil (the top of the drawing's 4-6 m class): about 8.6 m away, with the camera about 0.8 m above the trunk's
soil. Every size is an ESTIMATE of about +-25 %.
The mask: dark grey-green leaves and grey-brown wood against the sky, above row 478 (the tent's top edge) and
left of column 300 (right of it the red tree hides the crown); below row 478 only the two trunks.
usage: python -I front_mask.py PHOTO OUTDIR  -> front_mask.png (crop size) + front_mask.json
"""
import json, math, sys
import numpy as np
from PIL import Image
from scipy import ndimage

photo, out = sys.argv[1], sys.argv[2]
X0, Y0, X1, Y1 = 0, 40, 330, 760
F, CX, CY = 866.0, 450.0, 800.0
PITCH, ROLL, HTREE = math.radians(7.2), math.radians(3.5), 6.0
a = np.asarray(Image.open(photo).convert('RGB'))[Y0:Y1, X0:X1].astype(np.float32) / 255
r, g, b = a[..., 0], a[..., 1], a[..., 2]
mx, mn = a.max(-1), a.min(-1); d = np.maximum(mx - mn, 1e-6)
s = (mx - mn) / np.maximum(mx, 1e-3)
h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
yy, xx = np.mgrid[Y0:Y1, X0:X1]
sky = (b > r * 1.15) & (b > g * 1.02) & (h > 190) & (h < 235) & (s > 0.2) & (mx > 0.5)
red = (r > g * 1.6) & (r > b * 1.6) & (s > 0.45)                    # the red tree's florets
tree = ~sky & ~red & ((mx < 0.86) | (r > b * 1.05))                  # leaves, wood (darker than the sky, or the sunlit bare wood)
post = (mx < 0.2) & (s < 0.35) & (yy > 405)                         # the black hook posts' arches below the crown
crown = (yy < 478) & (xx < 300) & ~((xx < 32) & (yy < 185))    # top-left corner: a neighbour's leaves
# the two trunks below the crown: the front one from (100, 450) to (72, 742), the one behind from (132, 500) to (112, 690)
def band(x0, y0, x1, y1, w):
    t = np.clip((yy - y0) / (y1 - y0), 0, 1)
    return (yy >= y0) & (yy <= y1) & (np.abs(xx - (x0 + (x1 - x0) * t)) < w)
trunks = band(100, 440, 72, 742, 15) | band(132, 470, 112, 690, 11)
barkish = (r >= b * 0.95) & (mx > 0.12) & (mx < 0.8) & (s < 0.5)
m = (tree & crown & ~post) | (barkish & trunks)
m = ndimage.binary_opening(m, iterations=1)
m = ndimage.binary_closing(m, iterations=2)
lab, n = ndimage.label(m)
sizes = ndimage.sum(m, lab, range(1, n + 1))
keep = np.isin(lab, 1 + np.nonzero(sizes >= 25)[0])
Image.fromarray((keep * 255).astype(np.uint8)).save(f'{out}/front_mask.png')
unknown = ndimage.binary_dilation(red, iterations=3) | (xx >= 300)   # the photo cannot tell sky from tree there
Image.fromarray((unknown * 255).astype(np.uint8)).save(f'{out}/front_unknown.png')

# camera axes in the world (x right, y away, z up), then the trunk's distance from the tree's height
fwd = np.array([0, math.cos(PITCH), -math.sin(PITCH)]); up = np.array([0, math.sin(PITCH), math.cos(PITCH)]); rt = np.array([1.0, 0, 0])
R_ = rt * math.cos(ROLL) + up * math.sin(ROLL); U_ = -rt * math.sin(ROLL) + up * math.cos(ROLL)
ray = lambda u, v: R_ * (u - CX) / F + fwd + U_ * (CY - v) / F
vt, ut = np.nonzero(keep); top = int(np.argmin(vt)); u_top, v_top = float(ut[top] + X0), float(vt[top] + Y0)
U_BASE, V_BASE = 72.0, 748.0                     # the front trunk meets the lawn (the planting hides the soil in front)
w1, w2 = ray(u_top, v_top), ray(U_BASE, V_BASE)
D = HTREE / (w1[2] / w1[1] - w2[2] / w2[1])      # the top HTREE above the base, both D away (along y)
HC = -D * w2[2] / w2[1]                           # the camera's height above the trunk's soil
xt = D * w2[0] / w2[1]
cam = dict(photo='upload ba9068be, crop (0, 40, 330, 760) of 900 x 1600', crop=[X0, Y0, X1, Y1], f_px=F, cx=CX, cy=CY,
           pitch_deg=round(math.degrees(PITCH), 2), roll_deg=round(math.degrees(ROLL), 2),
           position=[round(-xt, 3), round(-D, 3), round(HC, 3)], top_px=[u_top, v_top], base_px=[U_BASE, V_BASE],
           note='tree soil = z 0 at the front trunk; y away from the camera; estimates +-25%')
json.dump(cam, open(f'{out}/front_mask.json', 'w'), indent=1)
print('mask px', int(keep.sum()), 'components', int((sizes >= 25).sum()), 'top px', (u_top, v_top), 'trunk distance', round(D, 2),
      'trunk x', round(xt, 2), 'camera above soil', round(HC, 2))
