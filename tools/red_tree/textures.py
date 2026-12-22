"""Textures for the red show tree (Maple Tree (S) in the as-built legend).

The close-ups in the daylight site photos (uploads 7825a418 and ba9068be, 20 Dec 2026) show no
maple leaves: the crown is made of small red artificial florets packed into round pompons that run in
plumes along thin twigs, with bare wiry twig tips sticking out. That is what is drawn here.
Measured in those photos (hue/saturation/value of the red pixels): hue about -7 degrees (a touch
towards crimson), saturation about 0.77, value 0.32-0.91 from shade to sun. Bark: shade #473226 to
#5b4335, sunlit #937360 to #dbba9e (pale tan). Everything is drawn here; nothing is copied from the web.

usage: python textures.py OUT_DIR      writes clusters.png (RGBA atlas, 2x2 tiles), bark.png, bark_n.png
"""
import math, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = sys.argv[1] if len(sys.argv) > 1 else '.'

def hexc(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)

FLORET = [hexc(h) for h in ('#ea2a3a', '#e02436', '#f2404a', '#d01c30', '#bc1428', '#f45656', '#e6303f')]
TWIG = hexc('#6b5646')

def polyline_point(pts, t):
    d = np.r_[0, np.cumsum([math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1)])]
    x = t * d[-1]
    i = int(np.clip(np.searchsorted(d, x) - 1, 0, len(pts) - 2))
    f = (x - d[i]) / max(1e-9, d[i + 1] - d[i])
    return (pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f)

def cluster_tile(size, seed):
    """One plume: a thin twig carrying 28-40 pompons of small five-petal florets, drawn at 2x."""
    r = np.random.default_rng(seed)
    S = size * 2
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    c = S / 2
    tw = tuple(int(v) for v in TWIG) + (255,)
    # the twig: in from the lower edge, up through the middle, a little bent
    bend = r.uniform(-0.08, 0.08) * S
    stem = [(c + r.uniform(-0.04, 0.04) * S, S * 0.99), (c + bend, S * 0.55), (c + bend * 0.4 + r.uniform(-0.05, 0.05) * S, S * 0.08)]
    d.line(stem, fill=tw, width=max(2, int(S * 0.008)), joint='curve')
    paths = [stem]
    for k in range(int(r.integers(4, 7))):
        t = r.uniform(0.2, 0.8)
        x0, y0 = polyline_point(stem, t)
        ang = -math.pi / 2 + r.choice([-1, 1]) * r.uniform(0.45, 1.05)
        L = S * r.uniform(0.14, 0.27)
        tip = (x0 + math.cos(ang) * L, y0 + math.sin(ang) * L)
        d.line([(x0, y0), tip], fill=tw, width=max(2, int(S * 0.005)))
        paths.append([(x0, y0), tip])
    # pompons along the twigs, kept inside the tile's circle so card corners stay empty
    poms = []
    for k in range(int(r.integers(28, 40))):
        path = paths[0] if r.uniform() < 0.45 else paths[int(r.integers(len(paths)))]
        t = r.uniform(0.12, 1.0) if path is paths[0] else r.uniform(0.35, 1.0)
        x, y = polyline_point(path, t)
        x += r.normal(0, 0.04) * S; y += r.normal(0, 0.03) * S
        R = r.uniform(0.034, 0.06) * S
        if math.hypot(x - c, y - c) + R < S * 0.48:
            poms.append((x, y, R, r.uniform()))
    poms.sort(key=lambda p: p[3])                                  # paint order = depth, back first
    L = np.array([-0.42, -0.5, 0.76]); L /= np.linalg.norm(L)       # light from upper left, in front
    for (px, py, R, depth) in poms:
        base_pom = FLORET[int(r.integers(len(FLORET)))] * (0.8 + 0.22 * depth)
        # a dark core first, so gaps between florets read as depth rather than holes
        core = tuple(np.clip(base_pom * 0.5, 0, 255).astype(int)) + (255,)
        d.ellipse([px - R * 0.8, py - R * 0.8, px + R * 0.8, py + R * 0.8], fill=core)
        flor = []
        for j in range(int(r.integers(9, 14))):
            rr = R * 0.78 * math.sqrt(r.uniform())
            a = r.uniform(0, 2 * math.pi)
            flor.append((px + rr * math.cos(a), py + rr * math.sin(a), r.uniform(0.34, 0.48) * R))
        flor.sort(key=lambda f: -math.hypot(f[0] - px, f[1] - py))   # rim florets first, centre on top
        for (fx, fy, rf) in flor:
            dx, dy = (fx - px) / R, (fy - py) / R
            nz = math.sqrt(max(0.0, 1 - min(1.0, dx * dx + dy * dy)))
            lam = max(0.0, dx * L[0] + dy * L[1] + nz * L[2])
            shade = (0.5 + 0.62 * lam) * r.uniform(0.92, 1.08)
            col = np.clip(FLORET[int(r.integers(len(FLORET)))] * 0.35 + base_pom * 0.65, 0, 255) * shade
            edge = tuple(np.clip(col * 0.8, 0, 255).astype(int)) + (255,)
            fill = tuple(np.clip(col, 0, 255).astype(int)) + (255,)
            a0 = r.uniform(0, 2 * math.pi)
            pr = rf * 0.56
            for q in range(5):                                       # outline pass, then the petals
                ax, ay = fx + math.cos(a0 + q * 1.2566) * rf * 0.48, fy + math.sin(a0 + q * 1.2566) * rf * 0.48
                d.ellipse([ax - pr * 1.07, ay - pr * 1.07, ax + pr * 1.07, ay + pr * 1.07], fill=edge)
            for q in range(5):
                ax, ay = fx + math.cos(a0 + q * 1.2566) * rf * 0.48, fy + math.sin(a0 + q * 1.2566) * rf * 0.48
                d.ellipse([ax - pr, ay - pr, ax + pr, ay + pr], fill=fill)
            ce = tuple(np.clip(col * 0.7 + np.array([30, 20, 0]), 0, 255).astype(int)) + (255,)
            d.ellipse([fx - rf * 0.16, fy - rf * 0.16, fx + rf * 0.16, fy + rf * 0.16], fill=ce)
    img = img.resize((size, size), Image.LANCZOS)
    # keep alpha crisp enough for alpha testing, soft enough for alpha to coverage
    a = np.asarray(img).copy()
    al = a[..., 3].astype(float) / 255
    al = np.clip((al - 0.18) / 0.64, 0, 1)
    a[..., 3] = (al * 255).astype(np.uint8)
    # bleed colour into transparent texels so filtering never pulls in black
    rgb = Image.fromarray(a[..., :3])
    mask = Image.fromarray(a[..., 3])
    bled = rgb
    for _ in range(6):
        blur = bled.filter(ImageFilter.MaxFilter(5))
        bled = Image.composite(bled, blur, mask.point(lambda v: 255 if v > 8 else 0))
        mask = mask.filter(ImageFilter.MaxFilter(5))
    out = np.dstack([np.asarray(bled), a[..., 3]])
    return Image.fromarray(out.astype(np.uint8), 'RGBA')

def periodic_noise(h, w, fy, fx, power=1.6, seed=0):
    """Tileable noise: filtered white noise in frequency space; fy, fx = feature size in texels."""
    r = np.random.default_rng(seed)
    wn = r.standard_normal((h, w))
    ky = np.fft.fftfreq(h)[:, None] * fy
    kx = np.fft.fftfreq(w)[None, :] * fx
    k = np.sqrt(kx ** 2 + ky ** 2)
    filt = 1.0 / (1.0 + k ** 2) ** power
    n = np.real(np.fft.ifft2(np.fft.fft2(wn) * filt))
    n = (n - n.mean()) / (n.std() + 1e-9)
    return n

def bark(w=512, h=1024):
    # vertical fissures: long along v, short across u; plus finer grain and plates
    ridges = periodic_noise(h, w, 110, 12, 1.4, 1)
    fine = periodic_noise(h, w, 30, 4, 1.2, 2)
    plates = periodic_noise(h, w, 60, 28, 1.8, 3)
    hgt = 0.55 * np.tanh(ridges * 1.3) + 0.25 * fine + 0.3 * plates
    hgt = (hgt - hgt.min()) / (hgt.max() - hgt.min())
    dark, mid, lite = hexc('#57463a'), hexc('#837061'), hexc('#ab9479')
    t = hgt[..., None]
    col = np.where(t < 0.5, dark + (mid - dark) * (t / 0.5), mid + (lite - mid) * ((t - 0.5) / 0.5))
    tint = periodic_noise(h, w, 4, 4, 2.0, 4)[..., None]
    col = col * (1 + 0.06 * tint) + np.array([0, 2, 0]) * tint      # a hint of grey-green as in photo 2
    col = np.clip(col, 0, 255).astype(np.uint8)
    # normal map from the height field (wrapping)
    gx = (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)) * 2.2
    gy = (np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0)) * 2.2
    nz = np.ones_like(hgt)
    nrm = np.dstack([-gx, gy, nz])
    nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
    nmap = ((nrm * 0.5 + 0.5) * 255).astype(np.uint8)
    return Image.fromarray(col, 'RGB'), Image.fromarray(nmap, 'RGB')

if __name__ == '__main__':
    T = 1024
    atlas = Image.new('RGBA', (2 * T, 2 * T), (0, 0, 0, 0))
    for i in range(4):
        atlas.paste(cluster_tile(T, 100 + i), ((i % 2) * T, (i // 2) * T))
    atlas.save(f'{OUT}/clusters.png')
    b, bn = bark()
    b.save(f'{OUT}/bark.png'); bn.save(f'{OUT}/bark_n.png')
    print('ok', atlas.size, b.size)
