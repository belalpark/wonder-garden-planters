// Trees. Positions, species and canopy sizes come from the as-built drawing; the height classes from
// its attributes (4-6 m, 6-8 m). The trees on site are artificial show trees, so crowns are tidy.
import * as THREE from 'three';
import { SOIL_TOP, wx, wz, lin, mulc } from './const.js';
import { CELL } from './tex.js';
import { mulberry32 } from './geo.js';
import { addShowTree, SHOW_TREES } from './redtree.js';
import { addThemedTree } from './themed.js';

const C = (l) => l.map(lin);
const SPEC = {
  ginkgo:  { H: [6.3, 7.0], trunk: 0.44, cell: CELL.ginkgo, cols: C(['#f2cf3a', '#e9b926', '#f7de62', '#d9a21e']), bark: '#8a7660', n: 250, size: [0.5, 0.78], rk: 0.95, vk: 1.2, nb: 6 },
  birch:   { H: [4.7, 5.5], trunk: 0.46, cell: CELL.ficus, cols: C(['#b7cf55', '#9dbb45', '#cddc74', '#86a83c']), birch: true, n: 170, size: [0.55, 0.85], rk: 0.95, vk: 1.15, nb: 5 },
  maple:   { H: [4.2, 4.8], trunk: 0.36, cell: CELL.maple, cols: C(['#d9482f', '#e8663b', '#c23a2c', '#f08a4b']), bark: '#b8aa96', n: 230, size: [0.5, 0.72], rk: 1.2, vk: 0.82, nb: 6 },
  ficus_s: { H: [4.5, 5.2], trunk: 0.46, cell: CELL.blob, cols: C(['#2f6a2e', '#3c7f37', '#27562a', '#4a8f3f']), bark: '#7a6c5c', n: 250, size: [0.5, 0.72], rk: 1.05, vk: 1.0, nb: 5 },
  ficus_m: { H: [6.1, 6.8], trunk: 0.46, cell: CELL.blob, cols: C(['#2f6a2e', '#3c7f37', '#27562a', '#4a8f3f']), bark: '#7a6c5c', n: 340, size: [0.58, 0.85], rk: 1.0, vk: 1.0, nb: 6 },
  cassia:  { H: [5.8, 6.3], trunk: 0.42, cell: CELL.ficus, cols: C(['#2f6a2e', '#3f7d36', '#2a5a2b']), bark: '#e9e5d8', branch: '#8c4d3c', n: 330, size: [0.6, 0.9], rk: 0.92, vk: 0.9, nb: 7, flowers: C(['#f6d21f', '#f9e04c']) },
};

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// B: {wood: MeshBatch, birch: MeshBatch, metal: MeshBatch, leaves: QuadBatch}. Returns the crown sphere for picking.
export function addTree(t, idx, B, opts) {
  if (t.type === 'themed') return addThemedTree(t, idx, B, opts);           // the bronze column with a purple plume, see themed.js
  if (SHOW_TREES.includes(t.type)) return addShowTree(t, idx, B, opts);   // the red, yellow, orange-trunk and green (ficus) show trees: Blender models, see redtree.js
  const sp = SPEC[t.type] || SPEC.ficus_s, rnd = mulberry32(7919 * (idx + 3));
  const base = V(wx(t.p[0]), SOIL_TOP - 0.04, wz(t.p[1]));
  const H = sp.H[0] + rnd() * (sp.H[1] - sp.H[0]);
  const R = t.cr * sp.rk;
  const r0 = Math.max(0.055, Math.min(0.115, t.trunk * 0.5));
  const hT = H * sp.trunk, crownH = (H - hT) * 0.5 * sp.vk > R * 1.6 ? R * 1.6 : (H - hT) * 0.5;   // half height of the crown
  const cc = V(base.x, H - crownH, base.z);
  const wood = sp.birch ? B.birch : B.wood;
  const wcol = new THREE.Color(sp.bark), bcol = new THREE.Color(sp.branch || sp.bark);
  // trunk
  let p = base.clone(), r = r0;
  const lx = (rnd() - 0.5) * 0.1, lz = (rnd() - 0.5) * 0.1, segs = 4;
  for (let i = 0; i < segs; i++) {
    const q = p.clone().add(V(lx + (rnd() - 0.5) * 0.07, 1, lz + (rnd() - 0.5) * 0.07).multiplyScalar(hT / segs));
    wood.bar(p, q, r, r * 0.9, wcol, 9, [1, hT / segs / 0.7]);
    p = q; r *= 0.9;
  }
  wood.bar(base.clone().add(V(0, -0.02, 0)), base.clone().add(V(0, 0.12, 0)), r0 * 1.5, r0 * 1.02, wcol, 9);
  const top = p.clone(), tip = V(cc.x + lx * 2, cc.y + crownH * 0.55, cc.z + lz * 2);
  wood.bar(top, tip, r, r * 0.22, bcol, 7, [1, 2]);
  // main branches and twigs; their ends seed the foliage
  const ends = [tip.clone()], a0 = rnd() * 6.283;
  for (let i = 0; i < sp.nb; i++) {
    const a = a0 + (i / sp.nb) * 6.283 + (rnd() - 0.5) * 0.5;
    const start = top.clone().lerp(tip, 0.02 + rnd() * 0.4);
    const reach = R * (0.5 + rnd() * 0.32);
    const end = V(cc.x + Math.cos(a) * reach, cc.y + (rnd() - 0.4) * crownH * 0.7, cc.z + Math.sin(a) * reach);
    const mid = start.clone().lerp(end, 0.55).add(V(0, -0.1 * reach, 0));
    wood.bar(start, mid, r * 0.5, r * 0.3, bcol, 6, [1, 2]);
    wood.bar(mid, end, r * 0.3, r * 0.1, bcol, 5, [1, 2]);
    ends.push(mid.clone().lerp(end, 0.5), end.clone());
    for (let k = 0; k < 2; k++) {
      const from = mid.clone().lerp(end, 0.2 + rnd() * 0.6);
      const e2 = from.clone().add(V((rnd() - 0.5) * 0.9, 0.15 + rnd() * 0.55, (rnd() - 0.5) * 0.9));
      wood.bar(from, e2, r * 0.13, r * 0.05, bcol, 4);
      ends.push(e2);
    }
  }
  // foliage: clusters at the branch ends, the rest on the crown shell
  const q = B.leaves, rx = R, ry = crownH;
  const leaf = (px, py, pz, k = 1) => {
    let ox = (px - cc.x) / rx, oy = (py - cc.y) / ry, oz = (pz - cc.z) / rx;
    const rad = Math.min(1, Math.hypot(ox, oy, oz)), l = Math.hypot(ox, oy, oz) || 1;
    ox /= l; oy /= l; oz /= l;
    const nx = ox + (rnd() - 0.5) * 0.35, ny = oy + (rnd() - 0.5) * 0.35, nz = oz + (rnd() - 0.5) * 0.35, nl = Math.hypot(nx, ny, nz) || 1;
    const shade = 0.5 + 0.5 * Math.min(1, rad * 0.75 + (oy * 0.5 + 0.5) * 0.4);
    const col = mulc(sp.cols[Math.floor(rnd() * sp.cols.length)], shade * (0.9 + rnd() * 0.2));
    q.disc([px, py, pz], [nx / nl, ny / nl, nz / nl], (sp.size[0] + rnd() * (sp.size[1] - sp.size[0])) * k, rnd() * 6.283, sp.cell, col, 0.22);
  };
  const nEnds = Math.round(sp.n * 0.42);
  for (let i = 0; i < nEnds; i++) {
    const e = ends[Math.floor(rnd() * ends.length)], s = 0.42 * Math.cbrt(rnd());
    const u = rnd() * 2 - 1, a = rnd() * 6.283, c = Math.sqrt(1 - u * u);
    leaf(e.x + c * Math.cos(a) * s, e.y + u * s * 0.8, e.z + c * Math.sin(a) * s);
  }
  for (let i = nEnds; i < sp.n; i++) {
    const u = rnd() * 2 - 1, a = rnd() * 6.283, c = Math.sqrt(1 - u * u), k = 0.62 + 0.38 * Math.cbrt(rnd());
    if (u < -0.72) { i--; continue; }
    leaf(cc.x + c * Math.cos(a) * rx * k, cc.y + u * ry * k, cc.z + c * Math.sin(a) * rx * k);
  }
  if (sp.flowers) for (let i = 0; i < 110; i++) {
    const u = rnd() * 1.5 - 0.6, a = rnd() * 6.283, c = Math.sqrt(Math.max(0, 1 - u * u));
    const px = cc.x + c * Math.cos(a) * rx * 1.02, py = cc.y + u * ry * 1.02, pz = cc.z + c * Math.sin(a) * rx * 1.02;
    q.disc([px, py, pz], [c * Math.cos(a), u, c * Math.sin(a)], 0.26, rnd() * 6.283, CELL.tiny, mulc(sp.flowers[i % sp.flowers.length], 0.9 + rnd() * 0.2), 0.2);
  }
  return { c: cc, r: Math.max(rx, ry), H, R };
}
