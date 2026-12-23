"""Sky light inside the tree crowns, for the page's leaf cards.

A leaf deep inside a crown sees little of the sky, so it takes less of the sky's light than a leaf on the outside.
The page's light (three.js) does not know that by itself: the sun's shadow map darkens the inner leaves for the
sun only. This tool estimates, for every leaf card of every variant, how much of the sky the middle of the card
sees through the other cards of the same tree, and writes it to the variant as "ao" (one number per card, x100).
site/js/redtree.js multiplies each card's colour by it.

Method: the cards' leaf area is spread over a 10 cm grid (each card 2h x 2h, about half of it leaf), blurred by a
grid step, and turned into an extinction (half the leaf area per volume, as for leaves facing every way). From the
middle of each card 48 rays go out over the upper half of the sky, weighted towards the zenith as a diffuse sky
lights a surface; each ray is marched through the grid and the light it lets through is averaged (sky visibility
V, 0 to 1). The card's factor is FLOOR + (1 - FLOOR) * V, divided by the mean factor of the outer fifth of the cards,
so the outside of each crown keeps the colour it was matched to the photos with.

The tree builders' --web exports and web_data.py write the data files without "ao": run this again after them.
usage: python -I tools/crown_ao.py site/data/red_tree.js [more data files]
"""
import json
import sys

import numpy as np

STEP = 0.10          # grid step, m
LEAF = 0.5           # leaf share of a card
G = 0.5              # projection of leaf area along a ray, leaves facing every way
RAYS = 48
FLOOR = 0.42         # what a card that sees no sky keeps (light comes back from the leaves and the ground)
NOTE = '// ao: sky light the middle of each card gets inside the crown x100, one per card (tools/crown_ao.py).'


def directions(n, seed=7):
    rng = np.random.default_rng(seed)
    # cosine-weighted over the upper half, stratified in a ring layout
    k = int(np.ceil(np.sqrt(n)))
    u = (np.arange(n) % k + rng.random(n)) / k
    v = (np.arange(n) // k + rng.random(n)) / int(np.ceil(n / k))
    r, a = np.sqrt(u), 2 * np.pi * v
    x, z = r * np.cos(a), r * np.sin(a)
    y = np.sqrt(np.maximum(0.0, 1 - u))
    return np.stack([x, y, z], -1).astype(np.float32)


def blur(grid):
    k = np.array([0.25, 0.5, 0.25], np.float32)
    for ax in range(3):
        g = np.pad(grid, [(1, 1) if i == ax else (0, 0) for i in range(3)])
        sl = lambda a, b: tuple(slice(a, g.shape[i] - b) if i == ax else slice(None) for i in range(3))
        grid = k[0] * g[sl(0, 2)] + k[1] * g[sl(1, 1)] + k[2] * g[sl(2, 0)]
    return grid


def crown_ao(cards):
    C = np.asarray(cards, np.float64).reshape(-1, 14)
    att, up, h = C[:, 0:3] / 100, C[:, 6:9] / 100, C[:, 9] / 100
    up /= np.linalg.norm(up, axis=1, keepdims=True) + 1e-9
    mid = att + up * (h * 0.55)[:, None]
    lo, hi = mid.min(0) - 0.6, mid.max(0) + 0.6
    dims = np.ceil((hi - lo) / STEP).astype(int) + 1
    area = np.zeros(dims, np.float32)
    ijk = np.clip(np.floor((mid - lo) / STEP).astype(int), 0, dims - 1)
    np.add.at(area, (ijk[:, 0], ijk[:, 1], ijk[:, 2]), (LEAF * (2 * h) ** 2).astype(np.float32))
    sigma = blur(area) * (G / STEP ** 3)
    D = directions(RAYS)
    reach = float(np.linalg.norm(hi - lo))
    ts = np.arange(1.5 * STEP, reach, STEP * 0.5, dtype=np.float32)
    V = np.empty(len(mid), np.float32)
    for s in range(0, len(mid), 256):
        p = mid[s:s + 256].astype(np.float32)
        q = p[:, None, None, :] + D[None, :, None, :] * ts[None, None, :, None]
        g = np.floor((q - lo.astype(np.float32)) / STEP).astype(np.int32)
        inside = np.all((g >= 0) & (g < dims), -1)
        g = np.clip(g, 0, dims - 1)
        val = np.where(inside, sigma[g[..., 0], g[..., 1], g[..., 2]], 0.0)
        tau = val.sum(-1) * (STEP * 0.5)
        V[s:s + 256] = np.exp(-tau).mean(-1)
    f = FLOOR + (1 - FLOOR) * V
    outer = f >= np.quantile(f, 0.8)
    f = np.minimum(1.0, f / f[outer].mean())
    return V, f


def main(paths):
    for path in paths:
        lines = open(path, encoding='utf-8').read().split('\n')
        out = []
        for line in lines:
            t = line.rstrip()
            if t.startswith('{"variant"'):
                comma = t.endswith(',')
                v = json.loads(t[:-1] if comma else t)
                V, f = crown_ao(v['cards'])
                v['ao'] = [int(round(x * 100)) for x in f]
                q = np.percentile(V, [5, 25, 50, 75, 95]).round(2).tolist()
                print(path, 'variant', v['variant'], 'cards', len(f), 'sky seen', q, 'factor', np.percentile(f, [5, 50, 95]).round(2).tolist())
                out.append(json.dumps(v, separators=(',', ':')) + (',' if comma else ''))
            elif t.startswith('// ao:'):
                continue
            elif t == 'export default {':
                out.append(NOTE)
                out.append(line)
            else:
                out.append(line)
        open(path, 'w', encoding='utf-8').write('\n'.join(out))


if __name__ == '__main__':
    main(sys.argv[1:])
