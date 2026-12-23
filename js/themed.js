// "Themed area Trees (M)" of the as-built legend: five symbols, in P10, P12, P14, P20 and P42, with no height
// written. Taken (not confirmed) to be the stylised trees of two site photos of 20 Dec 2026 (uploads 8a9cfd9b and
// 41a74eb0, where they stand in planting beds): a bronze-gold column, narrow at the foot and widening upward, with a
// ring band below the top and a flared cup, carrying a large plume of dark purple spiky foliage; the whole leans a
// little. Sizes are estimates from one photo with a fitted camera (+-25%): about 6.5 m above the soil, the legend's
// M class being 6-8 m; the column about 4.3 m and 0.3-0.6 m across; the plume about 2.2 m tall and 1.5 m across.
// From the photos the plume is dark purple in sun (#392e36 on average, tips to #63525f) and the column's lit side
// a warm bronze (#a97347; gold under glare).
import * as THREE from 'three';
import { SOIL_TOP, wx, wz, lin, mulc } from './const.js?v=560248f2fa';
import { CELL } from './tex.js?v=560248f2fa';
import { mulberry32 } from './geo.js?v=560248f2fa';

const GOLD = new THREE.Color().setRGB(...lin('#b48c54'));
// much warmer than the photo's purple, because the page's sky light turns the shaded cards blue
const CORE = [lin('#4c2228'), lin('#562a30'), lin('#451f26')];
const ROOT = lin('#55242c'), TIP = lin('#b07e7c');
const columns = new Map();

// The column about its own axis (y up), from the soil (y = 0) to the top of the cup (y = yc).
function column(yc) {
  const key = yc.toFixed(2);
  if (columns.has(key)) return columns.get(key);
  const P = (r, y) => new THREE.Vector2(r, y);
  const rb = yc - 0.62;                                           // a double ring band, about 0.6 m below the top
  const ring = (y, r) => [P(r, y - 0.005), P(r + 0.035, y + 0.01), P(r + 0.04, y + 0.05), P(r + 0.035, y + 0.09), P(r, y + 0.105)];
  const pts = [
    P(0.001, 0), P(0.2, 0), P(0.2, 0.1), P(0.17, 0.13), P(0.15, 0.16),       // foot collar on the soil
    ...ring(rb - 0.13, 0.236), ...ring(rb, 0.24),
    P(0.252, yc - 0.22), P(0.27, yc - 0.12), P(0.31, yc - 0.02), P(0.3, yc + 0.02), P(0.18, yc + 0.02), P(0.001, yc - 0.06),   // cup
  ];
  const g = new THREE.LatheGeometry(pts, 20);
  columns.set(key, g);
  return g;
}

// Radius of the plume at height fraction s (0 at the cup, 1 at the top): as in both photos, narrow at the cup,
// flaring to its widest at about two thirds of its height, then a rounded dome, like a brush or a torch.
const plumeR = (s, Rp) => Rp * (s < 0.64 ? 0.4 + 0.6 * Math.sin((s / 0.64) * Math.PI / 2) : Math.sqrt(Math.max(0, 1 - ((s - 0.64) / 0.36) ** 2)));

// B: {wood: MeshBatch, metal: MeshBatch (optional), leaves: QuadBatch}. opts.lite: fewer cards, for afar.
// Returns the crown sphere for picking, like addTree.
export function addThemedTree(t, idx, B, opts = {}) {
  const rnd = mulberry32(7919 * (idx + 3) + 17);
  const lite = !!opts.lite;
  const H = 6.25 + rnd() * 0.5;                    // above the soil
  const yc = H * 0.67, Hp = H - yc, Rp = 0.9 + rnd() * 0.1;
  const base = new THREE.Vector3(wx(t.p[0]), SOIL_TOP - 0.02, wz(t.p[1]));
  const lean = THREE.MathUtils.degToRad(6 + rnd() * 3), la = rnd() * Math.PI * 2, yaw = rnd() * Math.PI * 2;
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(la), 0, Math.sin(la)), lean)
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw));
  const M = new THREE.Matrix4().compose(base, q, new THREE.Vector3(1, 1, 1));
  (B.metal || B.wood).add(column(yc), M, GOLD);

  // the plume, in the column's frame: cards rooted inside it, spreading up and out like the bristles of a brush,
  // over a core of dense dark cards so it reads as one mass from afar (thin blades alone thin out to dots there)
  const v = new THREE.Vector3();
  const W = (x, y, z) => { v.set(x, y, z).applyMatrix4(M); return [v.x, v.y, v.z]; };
  const D = (x, y, z) => { v.set(x, y, z).applyQuaternion(q).normalize(); return [v.x, v.y, v.z]; };
  const L = B.leaves, y0 = yc - 0.14;                // the plume's foot hangs over the cup
  const nCore = lite ? 50 : 80, nFringe = lite ? 190 : 320;
  for (let i = 0; i < nCore; i++) {
    const s = 0.05 + 0.88 * Math.pow(rnd(), 0.8), a = rnd() * Math.PI * 2, r = plumeR(s, Rp) * (0.3 + 0.5 * rnd());
    const ox = Math.cos(a), oz = Math.sin(a), y = y0 + s * Hp;
    const shade = 0.75 + 0.35 * s;
    L.disc(W(ox * r, y, oz * r), D(ox, 0.5 + s, oz), (0.55 + rnd() * 0.25) * Math.min(1.25, 0.6 + plumeR(s, Rp)),
      rnd() * 6.283, CELL.blob, mulc(CORE[i % CORE.length], shade * (0.9 + rnd() * 0.2)), 0.2);
  }
  for (let i = 0; i < nFringe; i++) {
    // more bristles where the plume is wide
    let s;
    do s = 0.02 + 0.95 * rnd(); while (rnd() > 0.35 + 0.65 * plumeR(s, Rp) / Rp);
    const a = rnd() * Math.PI * 2, R = plumeR(s, Rp), ox = Math.cos(a), oz = Math.sin(a);
    const root = R * (0.3 + 0.3 * rnd()), y = y0 + s * Hp;
    // out and up: up and out from the cup, about level at the widest part, up and out over the dome
    const up = s < 0.64 ? 0.9 - 0.9 * s : 0.35 + 1.6 * (s - 0.64);
    const dir = D(ox + (rnd() - 0.5) * 0.35, up + (rnd() - 0.5) * 0.25, oz + (rnd() - 0.5) * 0.35);
    const len = (R - root) * 1.25 + 0.2 + rnd() * 0.2, w = len * (0.6 + rnd() * 0.25);
    const sd = D(-oz + (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6, ox + (rnd() - 0.5) * 0.6), k = sd[0] * dir[0] + sd[1] * dir[1] + sd[2] * dir[2];
    let side = [sd[0] - dir[0] * k, sd[1] - dir[1] * k, sd[2] - dir[2] * k];
    const sl = Math.hypot(...side) || 1; side = side.map((x) => x / sl);
    const out = D(ox, 0.35 + s * 0.6, oz);
    const shade = 0.8 + 0.3 * s + (rnd() - 0.5) * 0.15;
    L.card(W(ox * root, y, oz * root), dir, side, w, len, CELL.grass, mulc(ROOT, shade), mulc(TIP, shade), 0.15, out);
  }
  const c = new THREE.Vector3(0, y0 + Hp * 0.48, 0).applyMatrix4(M);
  return { c, r: Math.max(Rp * 1.05, Hp * 0.55), H, R: Rp };
}
