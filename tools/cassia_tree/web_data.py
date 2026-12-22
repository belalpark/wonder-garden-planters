"""Writes site/data/cassia_tree.js from the variants exported by build_cassia_tree.py --web.

usage: python -I web_data.py OUT.js v0.json v1.json v2.json
"""
import json, sys

out, srcs = sys.argv[1], sys.argv[2:]
vs = [json.load(open(p)) for p in srcs]
lines = [
    '// The orange-trunk show tree (taken to be the as-built\'s "Cassia Flowering Tree (L)"), exported by',
    '// tools/cassia_tree/build_cassia_tree.py --web. Form fitted to a photo of one of the trees (20 Dec 2026); its depth is',
    '// inferred; sizes are estimates (about 10.3 m above the planter soil). Page axes (x, y up, z); positions in cm,',
    '// radii in 0.1 mm, unit vectors x100.',
    '// wood: one entry per branch, l = level (0 trunk, 1 leader and limbs, 2 twigs), p = x, y, z, r per point.',
    '// cards: 14 numbers per leaf-spray card: attach point (3), card normal (3), card up (3), half size (1),',
    '// shading normal (3), tint x100 (1). fl: the middle of each yellow flower cluster (3 numbers each).',
    'export default {',
    '"variants": [',
]
for i, v in enumerate(vs):
    rec = dict(variant=v['variant'], top=v['top'], crown_radius=v['crown_radius'], wood=v['wood'], cards=v['cards'], fl=v['fl'])
    lines.append(json.dumps(rec, separators=(',', ':')) + (',' if i < len(vs) - 1 else ''))
lines += [']', '};', '']
open(out, 'w').write('\n'.join(lines))
print('wrote', out, sum(len(l) for l in lines), 'bytes')
