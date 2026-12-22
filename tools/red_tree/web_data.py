"""Writes site/data/red_tree.js from the variants exported by build_red_tree.py --web.

usage: python -I web_data.py OUT.js v0.json v1.json v2.json
"""
import json, sys

out, srcs = sys.argv[1], sys.argv[2:]
vs = [json.load(open(p)) for p in srcs]
lines = [
    '// The red show tree ("Maple Tree (S)" in the as-built legend), exported by tools/red_tree/build_red_tree.py --web.',
    '// Form fitted to the front photo of one of the trees (20 Dec 2026); its back and top are inferred; sizes are',
    '// estimates. Page axes (x, y up, z); positions in cm, radii in 0.1 mm, unit vectors x100.',
    '// wood: one entry per branch, l = level (0 trunk and stems, 1 limbs, 2-3 thin branches), p = x, y, z, r per point.',
    '// cards: 14 numbers per plume card: attach point (3), card normal (3), card up (3), half size (1),',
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
