# Turns the flat-colour ID render of the layer perspective into data the page uses to know which layer is under
# the pointer: a run-length encoded index map (0 none, 1 soil, 2 gravel, 3 liner, 4 wall, 5 pipe, 6 asphalt) and,
# for each layer, a point well inside its area for the numbered marker.
# usage: python layers_map.py <layers_id.png> <out.js>
import json, sys
import numpy as np
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
a = np.array(Image.open(src).convert('RGBA')).astype(int)
H, W = a.shape[:2]
pal = np.array([(255, 0, 0), (0, 255, 0), (0, 0, 255), (255, 255, 0), (255, 0, 255), (0, 255, 255)])
d = ((a[:, :, None, :3] - pal[None, None]) ** 2).sum(-1)
idx = (d.argmin(-1) + 1).astype(np.uint8)
idx[a[:, :, 3] < 128] = 0

letters = 'abcdefg'
parts = []
for y in range(H):
    row, x = idx[y], 0
    while x < W:
        v, n = row[x], 1
        while x + n < W and row[x + n] == v:
            n += 1
        parts.append(letters[v] + (str(n) if n > 1 else ''))
        x += n
rle = ''.join(parts)

def deepest(mask):
    # erode one pixel at a time; the last pixels standing are the deepest, take the one nearest their centre
    m = mask.copy()
    while True:
        e = m.copy()
        e[1:] &= m[:-1]; e[:-1] &= m[1:]; e[:, 1:] &= m[:, :-1]; e[:, :-1] &= m[:, 1:]
        if not e.any():
            ys, xs = np.nonzero(m)
            cy, cx = ys.mean(), xs.mean()
            i = ((ys - cy) ** 2 + (xs - cx) ** 2).argmin()
            return float(xs[i]), float(ys[i])
        m = e

# the soil's top is covered in planting, so its marker goes on the cut face: only rows below the planting count.
anchors = {}
for v, key in enumerate(['soil', 'gravel', 'liner', 'wall', 'pipe', 'asphalt'], start=1):
    mask = idx == v
    if key == 'soil':
        ys = np.nonzero(mask.any(1))[0]
        mask[: ys.min() + int(0.45 * (ys.max() - ys.min()))] = False
    if key == 'liner':   # the marker goes where the sheet rises up the wall, the part that shows it reaches the cap
        mask[int(0.6 * H):] = False
    x, y = deepest(mask)
    anchors[key] = [round((x + 0.5) / W, 4), round((y + 0.5) / H, 4)]

js = ('// Which layer is where in img/layers_960.webp and img/layers_1600.webp, made by tools/layers_map.py from the ID render.\n'
      'export default ' + json.dumps({'w': W, 'h': H, 'rle': rle, 'anchors': anchors}, separators=(',', ':')) + ';\n')
open(out, 'w').write(js)
print('anchors', anchors, 'bytes', len(js))
