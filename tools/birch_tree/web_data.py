"""Writes site/data/birch_tree.js from the variants exported by build_birch_tree.py --web.

usage: python -I web_data.py OUT.js v0.json v1.json v2.json
"""
import json, sys

out, srcs = sys.argv[1], sys.argv[2:]
vs = [json.load(open(p)) for p in srcs]
lines = [
    '// The white birch ("White Birch Tree (S)" in the as-built legend, 18 trees), exported by',
    '// tools/birch_tree/build_birch_tree.py --web. Form from the legend photo (night, floodlights) and the drawing;',
    '// sizes are estimates: 5 m above the planter soil (the drawing says 4-6 m; the drawings\' table says 2.0-2.5 m),',
    '// first branches at about 1.45 m, trunk about 11 cm, crown 2.26 m across (the drawing\'s symbol).',
    '// Page axes (x, y up, z); positions in cm, radii in 0.1 mm, unit vectors x100.',
    '// wood: one entry per branch, l = level (0 trunk, 1 limbs, 2 side shoots), p = x, y, z, r per point.',
    '// cards: 14 numbers per leaf-clump card: attach point (3), card normal (3), card up (3), half size (1),',
    '// shading normal (3), tint x100 (1).',
    'export default {',
    '"variants": [',
]
for i, v in enumerate(vs):
    rec = dict(variant=v['variant'], top=v['top'], crown_radius=v['crown_radius'], wood=v['wood'], cards=v['cards'])
    lines.append(json.dumps(rec, separators=(',', ':')) + (',' if i < len(vs) - 1 else ''))
lines += [']', '};', '']
open(out, 'w').write('\n'.join(lines))
print('wrote', out, sum(len(l) for l in lines), 'bytes')
