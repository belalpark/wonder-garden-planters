# usage: python -I refine.py PHOTO   (the site photo of the curved post; not kept in the repository)
# Refine the traced centre line of the curved post against the photo's dark, neutral pixels.
import sys, json, math
import numpy as np
from PIL import Image
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import stands as S
ph = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(int)
H, W, _ = ph.shape
mx = ph.max(-1)
D = (mx < 105) & ((ph[..., 1] - ph[..., 0]) < 12) & ((ph[..., 1] - ph[..., 2]) < 18)
pts = S.catmull([tuple(map(float, p)) for p in S.TRACE], 8.0)       # pixels, every ~8 px
out, widths = [], []
for i in range(1, len(pts) - 1):
    x, y = pts[i]
    tx, ty = pts[i + 1][0] - pts[i - 1][0], pts[i + 1][1] - pts[i - 1][1]
    l = math.hypot(tx, ty); nx, ny = -ty / l, tx / l
    prof = []
    for s in range(-40, 41):
        X, Y = int(round(x + nx * s)), int(round(y + ny * s))
        prof.append(bool(D[Y, X]) if 0 <= X < W and 0 <= Y < H else False)
    prof = np.array(prof)
    if not prof.any():
        continue
    idx = np.flatnonzero(prof) - 40
    c = idx[np.argmin(np.abs(idx))]
    # the run containing c
    a = b = c
    while a - 1 >= -40 and prof[a - 1 + 40]: a -= 1
    while b + 1 <= 40 and prof[b + 1 + 40]: b += 1
    if b - a < 8 or b - a > 40:
        continue
    m = (a + b) / 2
    out.append((x + nx * m, y + ny * m, m, b - a + 1))
o = np.array(out)
print('samples', len(o), 'mean shift px', round(float(np.mean(o[:, 2])), 1), 'abs', round(float(np.mean(np.abs(o[:, 2]))), 1),
      'width px median', float(np.median(o[:, 3])), '-> tube diameter m', round(float(np.median(o[:, 3])) / S.K, 3))
# smoothed points every ~40 px along the refined line, keeping the original ends
from scipy.ndimage import gaussian_filter1d
sx = gaussian_filter1d(o[:, 0], 2.0); sy = gaussian_filter1d(o[:, 1], 2.0)
keep = [(round(float(sx[j]), 1), round(float(sy[j]), 1)) for j in range(0, len(sx), 5)]
print(json.dumps(keep))
for j in range(0, len(o), 6):
    print(int(o[j, 0]), int(o[j, 1]), 'shift', round(o[j, 2], 1), 'w', int(o[j, 3]))
