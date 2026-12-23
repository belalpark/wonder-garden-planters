// The show trees modelled in Blender from site photos (20 Dec 2026): their fronts were fitted to a photo of
// one tree each; backs and tops, which no photo shows, are inferred; sizes are estimates.
//   maple ("Maple Tree (S)" in the as-built legend), tools/red_tree: the red tree, about 4.6 m above the
//     planter soil, crown about 3 m across, plumes of small red florets (atlas cell CELL.maple);
//   ginkgo (the as-built's 6-8 m class), tools/yellow_tree: the yellow tree, about 8 m above the soil, a clear
//     grey trunk to about 3.3 m, crown about 4.5 m across, sprays of golden fan leaves (CELL.ginkgo);
//   cassia (taken to be the as-built's "Cassia Flowering Tree (L)"), tools/cassia_tree: the orange-trunk tree, about
//     10.3 m above the soil, a smooth salmon trunk forking at about 4 m into four upright stems, clumps of small
//     grey-green leaflets (CELL.cassia) and a few yellow flower clusters at shoot tips (CELL.tiny);
//   ficus_s and ficus_m (taken to be the as-built's two "Ficus" classes, 4-6 m and 6-8 m), tools/ficus_tree: the green
//     tree of P12, about 6 m above the soil as photographed, a grey-brown twin trunk forking at about 3.3 m into
//     upright limbs, some ending in bare pale cut sticks, clumps of small pointed glossy grey-green leaves
//     (CELL.ficus); drawn at 0.92 (ficus_s, about 5.5 m) and 1.2 times (ficus_m, about 7.2 m) that size;
//   birch ("White Birch Tree (S)" in the as-built legend), tools/birch_tree: the white birch, about 5 m above the
//     soil (estimated: the drawing says 4-6 m), a white trunk clear to about 1.45 m, an oval crown about 2.3 m
//     across of grey limbs and dark side shoots, clumps of small toothed leaves (CELL.ficus tinted fresh green);
//     modelled from one night photo and the drawing, so its form is the least certain of these.
// Three variants of each, every tree turned and sometimes mirrored, so neighbouring trees differ.
import * as THREE from 'three';
import { SOIL_TOP, wx, wz, lin } from './const.js?v=560248f2fa';
import { CELL } from './tex.js?v=560248f2fa';
import { mulberry32 } from './geo.js?v=560248f2fa';
import RT from '../data/red_tree.js?v=560248f2fa';
import YT from '../data/yellow_tree.js?v=560248f2fa';
import CT from '../data/cassia_tree.js?v=560248f2fa';
import FT from '../data/ficus_tree.js?v=560248f2fa';
import BT from '../data/birch_tree.js?v=560248f2fa';

const KINDS = {
  // pale grey-brown bark (photos: shade #5b4335, sun #937360-#dbba9e)
  maple: { data: RT, bark: new THREE.Color('#9a846f'), cell: CELL.maple, c0: 1.0, c1: 1.25, liteR: 90, liteEvery: 1, liteGrow: 1.08, thin: 4 },
  // grey bark (photo: shade #41312a, sun #857264); golden leaves
  // afar: no twigs, every second spray card a third larger (20 trees, each about 8 m tall); thin branches
  // with three sides, hidden by the leaves anyway
  ginkgo: { data: YT, bark: new THREE.Color('#8e8276'), cell: CELL.ginkgo, c0: 1.05, c1: 1.32, liteR: 1e9, liteEvery: 2, liteGrow: 1.35, thin: 3 },
  // smooth salmon-orange bark (photo: lit side up to #ceb094, #734e3a on average at 3.5-4 m); clumps of grey-green
  // leaflets (CELL.cassia), every second card at 0.85 of its size near and afar, so the leaflets keep their 3-4 cm
  // and sky shows between the clumps as in the photo; yellow flower clusters, two small crossed cards each
  // (17 trees, each about 10 m tall; only the one in P01 is ever drawn near)
  cassia: { data: CT, bark: new THREE.Color('#b27458'), cell: CELL.cassia, c0: 1.4, c1: 1.55, liteR: 1e9, liteEvery: 2, liteGrow: 0.85, fullEvery: 2, fullGrow: 0.85, thin: 3,
            flowerCell: CELL.tiny, flower0: lin('#dfa51b'), flower1: lin('#f6cf45'), flowerSize: 0.07 },
  // pale grey-brown bark (photo: #84806b on average, shade #3b3d33, sun #aeafa1) and paler bare cut sticks (photo: mid
  // #967d74, sun #ebd5bc): both brighter than the shared bark map allows, so linear values above 1 (they multiply it);
  // grey clumps (CELL.ficus) tinted grey-green: from the photo's camera the page leaves measure #5f6c63 mid, as the photo.
  // Afar: no twigs, every second point of the limbs, every second card a third larger (41 of the 47 trees)
  ficus_s: { data: FT, sc: 0.92, bark: new THREE.Color(1.05, 0.97, 0.78), cut: new THREE.Color(2.0, 1.75, 1.45), cell: CELL.ficus, col: lin('#a3b098'), c0: 0.9, c1: 1.1,
             liteR: 1e9, liteEvery: 2, liteGrow: 1.3, liteWood: 2, thin: 3 },
};
KINDS.ficus_m = { ...KINDS.ficus_s, sc: 1.2 };
// White birch: its wood goes to the birch batch (the white bark map with dark lenticels), coloured per level: the
// trunk near white, the limbs paler grey, the side shoots dark brown (assumed: Betula pendula). Leaf clumps: the
// grey CELL.ficus tinted a fresh mid green (daylight assumed; the only photo is at night under floodlights).
// Afar: trunk and limbs only, every second card a third larger (10 of the 18 trees).
KINDS.birch = { data: BT, batch: 'birch', levels: [new THREE.Color(0.95, 0.95, 0.92), new THREE.Color(0.74, 0.71, 0.67), new THREE.Color(0.17, 0.12, 0.095)],
                cell: CELL.ficus, col: lin('#9aca4f'), c0: 0.9, c1: 1.1, liteR: 1e9, liteEvery: 2, liteGrow: 1.3, thin: 3 };
const woodCache = new Map();

// Joined tubes for every branch of variant vi of a kind, in the tree's own frame. lite: thin branches left out
// and fewer sides, for trees seen from afar.
function woodGeometry(K, kind, vi, lite) {
  const key = (K.data === FT ? 'ficus' : kind) + vi + (lite ? 'l' : 'f');
  if (woodCache.has(key)) return woodCache.get(key);
  const pos = [], nor = [], uv = [], idx = [], col = K.cut || K.levels ? [] : null;
  const P = [], N = new THREE.Vector3(), T = new THREE.Vector3(), Tp = new THREE.Vector3(), Bv = new THREE.Vector3(), ax = new THREE.Vector3();
  for (const b of K.data.variants[vi].wood) {
    if (lite && (b.l >= 3 || (b.l === 2 && b.p[3] < K.liteR))) continue;   // afar: only the thicker branches
    const all = b.p.length / 4, every = lite && (b.l >= 2 || K.liteWood) ? 2 : 1;
    const pick = [];
    for (let i = 0; i < all; i += every) pick.push(i);
    if (pick[pick.length - 1] !== all - 1) pick.push(all - 1);
    const n = pick.length;
    if (n < 2) continue;
    const segs = b.l === 0 ? (b.p[3] > 1500 && !lite ? 12 : 9) : b.l === 1 ? (lite ? 5 : 7) : (lite ? 3 : K.thin);
    P.length = 0;
    for (const i of pick) P.push(new THREE.Vector3(b.p[i * 4] / 100, b.p[i * 4 + 1] / 100, b.p[i * 4 + 2] / 100));
    const base = pos.length / 3, lc = K.levels ? K.levels[Math.min(b.l, K.levels.length - 1)] : null;
    let s = 0, len = 0;
    if (col) for (let i = 1; i < n; i++) len += P[i].distanceTo(P[i - 1]);
    for (let i = 0; i < n; i++) {
      if (i === 0) T.subVectors(P[1], P[0]); else if (i === n - 1) T.subVectors(P[i], P[i - 1]); else T.subVectors(P[i + 1], P[i - 1]);
      T.normalize();
      if (i === 0) {
        N.set(0.3, 0.7, 0.2).cross(T);
        if (N.lengthSq() < 1e-8) N.set(1, 0, 0);
      } else {                                   // parallel transport keeps the rings from twisting
        ax.crossVectors(Tp, T); const sn = ax.length();
        if (sn > 1e-8) N.applyAxisAngle(ax.divideScalar(sn), Math.atan2(sn, Tp.dot(T)));
        s += P[i].distanceTo(P[i - 1]);
      }
      N.addScaledVector(T, -N.dot(T)).normalize();
      Bv.crossVectors(T, N);
      const r = b.p[pick[i] * 4 + 3] / 10000;
      for (let j = 0; j <= segs; j++) {
        const a = (j / segs) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
        const nx = N.x * c + Bv.x * sn, ny = N.y * c + Bv.y * sn, nz = N.z * c + Bv.z * sn;
        pos.push(P[i].x + nx * r, P[i].y + ny * r, P[i].z + nz * r); nor.push(nx, ny, nz); uv.push(j / segs, s / 1.1);
        if (col) { const c = lc || (b.b !== undefined && s >= b.b * len ? K.cut : K.bark); col.push(c.r, c.g, c.b); }
      }
      Tp.copy(T);
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < segs; j++) {
      const a = base + i * (segs + 1) + j;
      idx.push(a, a + 1, a + segs + 1, a + 1, a + segs + 2, a + segs + 1);
    }
    const tip = pos.length / 3, last = base + (n - 1) * (segs + 1);     // close the end with a point
    const e = P[n - 1].clone().addScaledVector(T, b.p[(all - 1) * 4 + 3] / 10000 * 1.5);
    pos.push(e.x, e.y, e.z); nor.push(T.x, T.y, T.z); uv.push(0.5, s / 1.1 + 0.02);
    if (col) { const c = lc || (b.b !== undefined ? K.cut : K.bark); col.push(c.r, c.g, c.b); }
    for (let j = 0; j < segs; j++) idx.push(last + j, last + j + 1, tip);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  woodCache.set(key, g);
  return g;
}

// B: {wood: MeshBatch, birch: MeshBatch, leaves: QuadBatch}. opts.lite: lighter wood and single cards, for trees seen from afar.
// Returns the crown sphere for picking, like addTree.
export const SHOW_TREES = Object.keys(KINDS);
export function addShowTree(t, idx, B, opts = {}) {
  const K = KINDS[t.type];
  const rnd = mulberry32(7919 * (idx + 3));
  const vi = idx % K.data.variants.length, V = K.data.variants[vi];
  const yaw = rnd() * Math.PI * 2, mir = rnd() < 0.5 ? -1 : 1, k = (0.95 + rnd() * 0.1) * (K.sc || 1);
  const base = new THREE.Vector3(wx(t.p[0]), SOIL_TOP, wz(t.p[1]));
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  B[K.batch || 'wood'].add(woodGeometry(K, t.type, vi, !!opts.lite), new THREE.Matrix4().compose(base, q, new THREE.Vector3(k * mir, k, k)), K.cut || K.levels ? null : K.bark);
  // plume cards: mirror x, scale, turn about the trunk, move to the tree's place
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const pt = (x, y, z) => { x *= mir * k; y *= k; z *= k; return [base.x + x * cy + z * sy, base.y + y, base.z - x * sy + z * cy]; };
  const vec = (x, y, z) => { x *= mir; const X = x * cy + z * sy, Z = -x * sy + z * cy, l = Math.hypot(X, y, Z) || 1; return [X / l, y / l, Z / l]; };
  const C = V.cards, L = B.leaves;
  const grow = opts.lite ? K.liteGrow : K.fullGrow || 1;
  for (let i = 0, step = 14 * (opts.lite ? K.liteEvery : K.fullEvery || 1); i < C.length; i += step) {
    const c = [C[i] / 100, C[i + 1] / 100, C[i + 2] / 100];
    const n = [C[i + 3] / 100, C[i + 4] / 100, C[i + 5] / 100], u = [C[i + 6] / 100, C[i + 7] / 100, C[i + 8] / 100];
    // ao: the sky light the card gets inside the crown (tools/crown_ao.py); 1 where the data has none
    const h = C[i + 9] / 100, sn = vec(C[i + 10] / 100, C[i + 11] / 100, C[i + 12] / 100), tint = C[i + 13] / 100 * (V.ao ? V.ao[i / 14] / 100 : 1);
    const cc = K.col || [1, 1, 1];      // page light: matched to the photos
    const c1 = [cc[0] * tint * K.c1, cc[1] * tint * K.c1, cc[2] * tint * K.c1], c0 = [cc[0] * tint * K.c0, cc[1] * tint * K.c0, cc[2] * tint * K.c0];
    const quad = (nn, hh, flip) => {
      let sx = u[1] * nn[2] - u[2] * nn[1], sy2 = u[2] * nn[0] - u[0] * nn[2], sz = u[0] * nn[1] - u[1] * nn[0];
      const l = Math.hypot(sx, sy2, sz) || 1; sx /= l; sy2 /= l; sz /= l;
      if (flip) { sx = -sx; sy2 = -sy2; sz = -sz; }
      const mx = c[0] + u[0] * hh * 0.55, my = c[1] + u[1] * hh * 0.55, mz = c[2] + u[2] * hh * 0.55;
      const corner = (a, b) => pt(mx + sx * a * hh + u[0] * b * hh, my + sy2 * a * hh + u[1] * b * hh, mz + sz * a * hh + u[2] * b * hh);
      L.quad(corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1), sn, K.cell, c0, c1);
    };
    quad(n, h * grow, false);
    if (!opts.lite) quad([u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]], h * grow * 0.92, true);
  }
  if (K.flowerCell !== undefined && V.fl && !opts.lite) {        // flower clusters: two crossed cards, facing out from the trunk
    const h = K.flowerSize;
    for (let i = 0; i < V.fl.length; i += 3) {
      const x = V.fl[i] / 100, y = V.fl[i + 1] / 100, z = V.fl[i + 2] / 100, l = Math.hypot(x, z) || 1, ox = x / l, oz = z / l;
      const sn = vec(ox, 0.6, oz);
      for (const [sx, sz] of [[-oz, ox], [ox, oz]]) {
        const corner = (a, b) => pt(x + sx * a * h, y + b * h, z + sz * a * h);
        L.quad(corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1), sn, K.flowerCell, K.flower0, K.flower1);
      }
    }
  }
  const top = V.top * k, R = V.crown_radius * k;
  return { c: new THREE.Vector3(base.x, base.y + top * 0.55, base.z), r: Math.max(R * 0.85, top * 0.45), H: top, R };
}
export const addRedTree = addShowTree;
