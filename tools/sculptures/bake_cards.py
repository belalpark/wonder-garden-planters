# Cuts the flower clusters and the painted sprays of the installations out of the reference images that belal had
# generated from the drawing's outlines (39 views, project file WonderGarden-39-Views.zip; not photos of the site).
#   python3 tools/sculptures/bake_cards.py VIEWS_DIR site/img/art
# Writes posy.webp (4 x 4 cells of clusters, see POSY in site/js/installations.js) and paint.webp (see PAINT there).
import sys, os
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

SRC, OUT = sys.argv[1], sys.argv[2]
V = {'A': 'A-Perspective', 'B': 'B-Front', 'C': 'C-Side'}
def load(n, v): return Image.open(f'{SRC}/{n}/{n}-{V[v]}.png').convert('RGB')
smooth = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def bleed(rgb, a):
    """Carry the colour of the solid pixels out under the clear ones, so mip levels keep it."""
    im = rgb * a[..., None]; w = a.copy(); out = rgb.copy(); done = a > 0.6
    I = Image.fromarray((np.clip(im, 0, 1) * 255).astype('uint8')); W = Image.fromarray((w * 255).astype('uint8'))
    for r in (2, 5, 12, 30, 80):
        i = np.asarray(I.filter(ImageFilter.GaussianBlur(r)), float) / 255; k = np.asarray(W.filter(ImageFilter.GaussianBlur(r)), float) / 255
        ok = ~done & (k > 0.04); out[ok] = np.clip(i[ok] / k[ok][:, None], 0, 1); done |= ok
    out[~done] = (im.sum((0, 1)) / max(1, w.sum()))
    return out

def to_rgba(rgb, a): return Image.fromarray((np.dstack([bleed(rgb, a), a]) * 255).round().astype('uint8'), 'RGBA')

def patch(n, v, cx, cy, s, seed):
    """A lumpy-edged round piece of a packed flower surface; the edge follows the blossoms, not the dark gaps."""
    x = np.asarray(load(n, v).crop((cx - s // 2, cy - s // 2, cx + s // 2, cy + s // 2)).resize((248, 248), Image.LANCZOS), float) / 255
    yy, xx = np.mgrid[0:248, 0:248]; dx, dy = (xx - 123.5) / 124, (yy - 123.5) / 124; r = np.hypot(dx, dy); t = np.arctan2(dy, dx)
    rnd = np.random.default_rng(seed); edge = 0.86 + sum(0.035 * np.cos(k * t + rnd.random() * 6.28) for k in (3, 5, 7, 11))
    lum = np.asarray(Image.fromarray((x.max(2) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(3)), float) / 255
    lum = (lum - np.percentile(lum, 5)) / (np.percentile(lum, 95) - np.percentile(lum, 5))
    return to_rgba(x, smooth(edge + 0.22 * (lum - 0.6) - r, -0.03, 0.03) * (r < 0.985))

def solid(a, hole, border=False, speck=30):
    """Fills small holes in a mask, drops specks and, with border, whatever runs into the edge of the cut."""
    m = a > 0.5; gaps, k = nd.label(~m); size = np.bincount(gaps.ravel()); a = np.where((size[gaps] < hole) & ~m, 1.0, a)
    parts, k = nd.label(nd.binary_dilation(a > 0.3, iterations=2)); size = np.bincount(parts.ravel()); keep = size > speck; keep[0] = False
    if border: keep[np.unique(np.concatenate([parts[0], parts[-1], parts[:, 0], parts[:, -1]]))] = False
    return a * keep[parts]

def keyed(n, v, box, size, pad=4, hole=60, trim=0):
    """A free-standing cluster or strand off the plain grey studio ground."""
    im = load(n, v); x = np.asarray(im.crop(box), float) / 255; bg = np.asarray(im.crop((im.width // 2 - 40, 8, im.width // 2 + 40, 30)), float).reshape(-1, 3).mean(0) / 255
    sat = x.max(2) - x.min(2); d = np.abs(x - bg).max(2) - 0.05
    a = smooth(np.maximum(sat * 0.9, d), 0.10, 0.2)
    a = solid(a, hole)
    if trim:                                                             # round off the sides where the cut runs through leaves
        h, w = a.shape; yy, xx = np.mgrid[0:h, 0:w]; dx, dy = xx / w * 2 - 1, yy / h * 2 - 1; t = np.arctan2(dy, dx)
        a *= smooth(0.93 + 0.04 * np.cos(5 * t + trim) + 0.035 * np.cos(11 * t + 2 * trim) + 0.03 * np.cos(17 * t) - (np.abs(dx) ** 2.8 + np.abs(dy) ** 2.8) ** (1 / 2.8), -0.02, 0.02)
    return fit(to_rgba(x, a), size, pad)

def fit(im, size, pad=4):
    im = im.resize((size[0] - 2 * pad, size[1] - 2 * pad), Image.LANCZOS); o = Image.new('RGBA', size, tuple(im.resize((1, 1)).getpixel((0, 0))[:3]) + (0,)); o.paste(im, (pad, pad)); return o

def painted(n, v, box, size, lo=0.10, hi=0.24, border=True):
    """Painted leaves and flowers off a cream ground: what is greener, darker or redder than the cream around it."""
    x = np.asarray(load(n, v).crop(box), float) / 255; h, w, _ = x.shape
    e = np.concatenate([x[:2].reshape(-1, 3), x[-2:].reshape(-1, 3), x[:, :2].reshape(-1, 3), x[:, -2:].reshape(-1, 3)]); bg = np.median(e, 0)
    gain = x.max(2) / bg.max(); chroma = np.abs(x / np.maximum(1e-3, x.max(2))[..., None] - bg / bg.max()).max(2)
    a = smooth(np.maximum(chroma, (0.8 - gain) * 0.9), lo, hi)
    m = Image.fromarray((a * 255).astype('uint8')).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3)); a = solid(np.asarray(m, float) / 255, 60, border, 60)
    return fit(to_rgba(x, a), size, 3)

P, T, K = '01-palette-P31', '02-turtle-P15', '03-peacock-P22'
G, C_, R, TR = '13-gate', '11-watering-can-P03', '06-rabbit-P20', '09-trellis-P30'
cells = [patch(P, 'B', 430, 287, 176, 1), patch(P, 'B', 712, 262, 176, 2), patch(P, 'B', 968, 280, 160, 3), patch(P, 'B', 372, 612, 180, 4),
         patch(P, 'B', 652, 590, 170, 5), patch(P, 'B', 916, 566, 160, 6), patch(P, 'B', 1336, 245, 180, 7), patch(T, 'A', 1125, 355, 190, 8),
         patch(T, 'A', 848, 362, 190, 9), patch(R, 'A', 880, 610, 190, 10), patch(K, 'B', 985, 742, 118, 11), keyed(G, 'B', (50, 590, 256, 802), (256, 256), 4, 500, 1),
         keyed(G, 'B', (1492, 395, 1622, 527), (256, 256), 4, 500, 2), keyed(C_, 'B', (72, 428, 152, 658), (256, 256)), keyed(C_, 'B', (1308, 292, 1466, 420), (256, 256)), keyed(G, 'B', (1492, 636, 1706, 800), (256, 256), 4, 500, 3)]
o = Image.new('RGBA', (1024, 1024))
for i, c in enumerate(cells): o.paste(c if c.size == (256, 256) else fit(c, (256, 256), 4), (i % 4 * 256, i // 4 * 256))
os.makedirs(OUT, exist_ok=True); o.save(f'{OUT}/posy.webp', quality=68, alpha_quality=80, method=6, exact=True)

# the white roses of the second panel, as pale as the lattice behind them: found by eye (x, y, radius in the picture)
ROSES = [(311, 199, 17), (364, 165, 15), (378, 251, 21), (436, 221, 17), (456, 252, 23), (486, 194, 15), (548, 200, 25), (578, 235, 25), (590, 203, 14), (645, 156, 17), (676, 177, 16), (411, 303, 17), (692, 284, 18),
         (604, 314, 20), (633, 329, 14), (534, 366, 16), (564, 379, 13), (686, 346, 14), (443, 390, 22), (396, 439, 25), (438, 436, 24), (437, 505, 20), (604, 454, 18), (666, 438, 24), (707, 419, 23), (738, 473, 26),
         (706, 505, 28), (791, 500, 22), (604, 584, 20), (656, 605, 23), (633, 640, 26), (793, 632, 24), (744, 666, 28), (712, 693, 21), (768, 707, 25), (804, 694, 24), (789, 763, 22), (859, 751, 20), (499, 737, 23),
         (502, 792, 24), (534, 776, 24), (575, 772, 15), (662, 752, 15), (1018, 733, 21), (1067, 748, 22), (912, 794, 20), (885, 854, 24), (910, 893, 17)]
def climbers(v, box, size):
    x = np.asarray(load(TR, v).crop(box), float) / 255; sat = (x.max(2) - x.min(2)) / np.maximum(0.05, x.max(2)); lum = x.max(2); warm = x[..., 0] - x[..., 2]; pink = x[..., 0] - x[..., 1]; lil = x[..., 2] - x[..., 1]; rose = np.zeros(lum.shape); yy, xx = np.mgrid[0:lum.shape[0], 0:lum.shape[1]]
    if v == 'C':
        for cx, cy, r in ROSES: d = np.hypot(xx + box[0] - cx, yy + box[1] - cy); rose = np.maximum(rose, (d < r + 5) * smooth(lum, 0.86, 0.9) * (d < r + 1) + (d < r - 3))
    a = np.maximum.reduce([smooth(sat, 0.26, 0.38), smooth(0.62 - lum, 0, 0.1), smooth(pink, 0.09, 0.15), smooth(lil, 0.05, 0.1), np.minimum(1, rose)])
    m = Image.fromarray((a * 255).astype('uint8')).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(0.8)); return fit(to_rgba(x, solid(np.asarray(m, float) / 255, 140, False, 400)), size, 2)

# name: image, place in the sheet (x, y, w, h). PAINT in installations.js lists the same places.
S = [(climbers('B', (158, 158, 1230, 990), (512, 424)), 0, 0), (climbers('C', (262, 142, 1280, 908), (512, 400)), 512, 0),
     (painted(G, 'B', (317, 300, 417, 588), (174, 500), 0.12, 0.26, False), 0, 440), (painted('07-garden-bag-P20', 'B', (306, 632, 1000, 842), (512, 156)), 176, 432),
     (painted('08-bed-P38', 'B', (636, 278, 1020, 432), (384, 154)), 176, 592), (painted('08-bed-P38', 'B', (614, 662, 1000, 802), (384, 140)), 176, 750),
     (painted(P, 'B', (206, 310, 280, 424), (74, 114)), 566, 592), (painted(P, 'B', (1024, 362, 1168, 536), (144, 174)), 646, 592),
     (painted(C_, 'B', (250, 338, 418, 504), (200, 198)), 692, 404), (painted('12-fork-trowel-P14', 'C', (264, 572, 444, 918), (110, 212)), 900, 404),
     (painted(K, 'B', (703, 566, 833, 780), (145, 238), 0.17, 0.3, False), 566, 770)]
o = Image.new('RGBA', (1024, 1024), (214, 190, 160, 0))
for im, x, y in S: o.paste(im, (x, y))
o.save(f'{OUT}/paint.webp', quality=72, alpha_quality=80, method=6, exact=True)
