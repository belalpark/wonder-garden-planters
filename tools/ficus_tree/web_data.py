"""Writes site/data/ficus_tree.js from the variants exported by build_ficus_tree.py --web.

usage: python -I web_data.py OUT.js v0.json v1.json v2.json
"""
import json, sys

out, srcs = sys.argv[1], sys.argv[2:]
vs = [json.load(open(p)) for p in srcs]
lines = [
    '// The green show tree (taken to be the as-built\'s "Ficus"), exported by tools/ficus_tree/build_ficus_tree.py --web.',
    '// Form fitted to a photo of one of the trees in P12 (20 Dec 2026); its depth is inferred; sizes are estimates (about',
    '// 6 m above the planter soil as modelled; the page scales it per height class). Page axes (x, y up, z); positions in',
    '// cm, radii in 0.1 mm, unit vectors x100.',
    '// wood: one entry per branch, l = level (0 trunks, 1 leader and limbs, 2 twigs), p = x, y, z, r per point,',
    '// b (cut sticks only) = fraction of the length from which the stick is bare pale wood.',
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
