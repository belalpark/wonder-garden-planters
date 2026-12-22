"""Site context of the as-built drawing: the Wonder Garden zone, its perimeter hoarding, the fenced VIP lounge
and Sela offices, the existing softscape and the outlines around the zone. Writes site/data/site.js.

The as-built's own block (DAWWEDSDASDAWS, site/data/garden.js) holds the planters only; these outlines are in
the drawing's model space, layer A-0, picked here by entity handle. Plan frame as in garden.js: model space
rotated by -frame.th about frame.T, then moved by -centre.

  python3 tools/site/site_ctx.py ENTS.ndjson site/data/garden.js site/data/site.js
ENTS.ndjson: one JSON entity per line, as dumped from the drawing with @mlightcad/libredwg-web (model space
entities carry ownerBlockRecordSoftId "1F").
"""
import json, math, sys

ENTS, GARDEN, OUT = sys.argv[1:4]
src = open(GARDEN, encoding='utf-8').read()
G = json.loads(src[src.index('{'):src.rindex('}') + 1])
T, th = G['meta']['frame']['T'], G['meta']['frame']['th']
CX, CY = G['meta']['centre']
c0, s0 = math.cos(-th), math.sin(-th)

def to_plan(x, y):
    dx, dy = x - T[0], y - T[1]
    return (c0 * dx - s0 * dy - CX, s0 * dx + c0 * dy - CY)

HANDLES = {
    'left0': '7E9D9',      # west edge of the zone, down to the entrance corner (w 0.5)
    'outer': '7ECF9',      # perimeter, west and north (w 0.8)
    'outerN': '7EE1B',     # perimeter, north-east (w 0.3)
    'outerE': '7EE1C',     # perimeter, east (w 0.3)
    'inner': '7ED23',      # dashed red line between the zone and the block inside the L
    'vip': '7ED58', 'sela': '7ED14',
    'soft1': '7EE03', 'soft2': '7ED96',
    'west': '7E9FE', 'gateA': '7EA02', 'gateB': '7ED95', 'access': '7EA1B',
}
GATES = ['7EDE8', '7EDEA', '7EDEC', '7EDEE', '7EDF0', '7EDF4', '7EDF8', '7EDFA']   # small hatched gaps in the perimeter
SOFT_HATCH = '7EE05'                                                             # a third patch of existing softscape

def expand(verts, closed):
    """LWPOLYLINE vertices with bulges to plan points (arcs sampled about every 1 m)."""
    out, n = [], len(verts)
    for i in range(n if closed else n - 1):
        a, b = verts[i], verts[(i + 1) % n]
        pa, pb = (a['x'], a['y']), (b['x'], b['y'])
        out.append(pa)
        bu = a.get('bulge', 0) or 0
        if abs(bu) > 1e-6:
            ang = 4 * math.atan(bu); ch = math.dist(pa, pb)
            if ch > 1e-9:
                r = ch / (2 * math.sin(abs(ang) / 2))
                mx, my = (pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2
                d = math.sqrt(max(r * r - (ch / 2) ** 2, 0)) * (1 if abs(ang) < math.pi else -1)
                ux, uy = (pb[0] - pa[0]) / ch, (pb[1] - pa[1]) / ch
                sg = 1 if bu > 0 else -1
                cx, cy = mx - uy * d * sg, my + ux * d * sg
                a0 = math.atan2(pa[1] - cy, pa[0] - cx)
                steps = max(2, int(abs(ang) * r))
                for k in range(1, steps):
                    t = a0 + ang * k / steps
                    out.append((cx + r * math.cos(t), cy + r * math.sin(t)))
    if not closed: out.append((verts[-1]['x'], verts[-1]['y']))
    return [to_plan(x, y) for x, y in out]

ents = {}
for line in open(ENTS, encoding='utf-8'):
    try: e = json.loads(line)
    except ValueError: continue
    if e.get('ownerBlockRecordSoftId') == '1F' and e.get('handle'): ents[e['handle']] = e

def poly(name):
    e = ents[HANDLES[name]]
    return expand(e['vertices'], bool(e.get('flag', 0) & 1))

def hatch_pts(h):
    e, pts = ents[h], []
    for loop in e.get('boundaryPaths') or []:
        for v in loop.get('vertices') or (loop.get('polyline') or {}).get('vertices') or []:
            pts.append(to_plan(v['x'], v['y']))
        for ed in loop.get('edges') or []:
            for k in ('start', 'startPoint'):
                if isinstance(ed.get(k), dict): pts.append(to_plan(ed[k]['x'], ed[k]['y']))
    return pts

def area(p):
    return sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p))) / 2

def inside(pt, ring):
    x, y, c = pt[0], pt[1], False
    for i in range(len(ring)):
        (x1, y1), (x2, y2) = ring[i], ring[i - 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: c = not c
    return c

# The zone: up the west edge from the entrance corner, along the perimeter, down the line inside the L, and
# back along y of the entrance corner (the drawing leaves the south side open there: existing softscape).
left0, outer, outerN, outerE, inner = poly('left0'), poly('outer'), poly('outerN'), poly('outerE'), poly('inner')
south = left0[-1][1]
cut = []
for i, p in enumerate(inner):
    if p[1] > south: cut.append(p); continue
    a = inner[i - 1]; t = (a[1] - south) / (a[1] - p[1]); cut.append((a[0] + (p[0] - a[0]) * t, south)); break
# the drawing leaves the north-east corner open, where the Drop Tower stands: square it off
corner = [outerN[-1], (outerE[1][0], outerN[-1][1])]
zone = list(reversed(left0[1:])) + outer + outerN[1:] + corner[1:] + outerE[1:] + cut[1:]
if area(zone) < 0: zone.reverse()

# Perimeter hoarding: the west and north lines, the squared north-east corner and the east line, cut at the
# hatched gaps.
gates = []
for h in GATES:
    p = hatch_pts(h); xs = [q[0] for q in p]; ys = [q[1] for q in p]
    ex, ey = (1.0, 0.2) if max(xs) - min(xs) < max(ys) - min(ys) else (0.2, 1.0)   # reach across the line, not along it
    gates.append((min(xs) - ex, min(ys) - ey, max(xs) + ex, max(ys) + ey))
run = outer + outerN[1:] + corner[1:] + outerE[1:]
pieces, cur, STEP = [], [], 0.25
def in_gate(q): return any(g[0] <= q[0] <= g[2] and g[1] <= q[1] <= g[3] for g in gates)
for i in range(len(run) - 1):
    a, b = run[i], run[i + 1]; L = math.dist(a, b); n = max(1, int(L / STEP))
    for k in range(n + (1 if i == len(run) - 2 else 0)):
        q = (a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n)
        if in_gate(q):
            if len(cur) > 1: pieces.append(cur)
            cur = []
        else:
            cur.append(q)
if len(cur) > 1: pieces.append(cur)
def simplify(p):      # drop points on a straight run
    out = [p[0]]
    for i in range(1, len(p) - 1):
        a, b, c = out[-1], p[i], p[i + 1]
        if abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) > 1e-4: out.append(b)
    out.append(p[-1]); return out
hoarding = [simplify(p) for p in pieces if sum(math.dist(p[i], p[i + 1]) for i in range(len(p) - 1)) > 1.0]

def ring(name):
    p = poly(name)
    if math.dist(p[0], p[-1]) < 1e-3: p = p[:-1]
    return p if area(p) > 0 else p[::-1]
soft3 = hatch_pts(SOFT_HATCH)
out = {
    'note': 'Site context of WG-ASBUILT-00.dwg (model space, layer A-0) in the plan frame of garden.js, metres. Shapes from the drawing; what stands on them (hoarding, fences, heights) is estimated.',
    'zone': zone,
    'hoarding': hoarding,
    'enclosures': [{'name': 'VIP Lounge', 'pts': ring('vip')}, {'name': 'Sela Offices', 'pts': ring('sela')}],
    'softscape': [ring('soft1'), ring('soft2'), soft3 if area(soft3) > 0 else soft3[::-1]],
    'outlines': [ring('west'), ring('gateA'), ring('access')],
}
# every planter, ride, kiosk and game booth must lie in the zone
bad = []
for p in G['planters']:
    if not all(inside(q, zone) for q in p['outer']): bad.append(p['id'])
for r in G['rides']:
    x0, y0, x1, y1 = r['bb']
    if not all(inside(q, zone) for q in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))): bad.append(r['name'])
for k in G['kiosks'] + G['games']:
    if not all(inside(q, zone) for q in k['fp']): bad.append('stand')
print('zone points', len(zone), 'area m2', round(area(zone)), 'hoarding pieces', len(hoarding), 'length m', round(sum(math.dist(p[i], p[i + 1]) for p in hoarding for i in range(len(p) - 1))), 'outside the zone:', bad)
r2 = lambda v: round(v, 2)
def rnd(o):
    if isinstance(o, (list, tuple)): return [rnd(x) for x in o]
    if isinstance(o, dict): return {k: rnd(v) for k, v in o.items()}
    return r2(o) if isinstance(o, float) else o
body = ',\n'.join(json.dumps(k) + ': ' + json.dumps(rnd(v), separators=(',', ':'), ensure_ascii=False) for k, v in out.items())
open(OUT, 'w', encoding='utf-8').write('// Site context written by tools/site/site_ctx.py. One top-level key per line.\nexport default {\n' + body + '\n};\n')
