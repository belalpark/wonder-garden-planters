// The art installations known only from the as-built drawing, where their layer (Sela_Arch_Schematic) holds a
// detailed line drawing of each from above. Outlines, places and directions follow those lines (about +-0.1 m).
// The drawing gives no heights, colours or names: heights, colours and flowers here are assumptions in the manner
// of the basket and the boots, and the names are read from the outlines.
//   AI08 P31 painter's palette and brush (a site photo, 7825a418, shows the palette's left edge)
//   AI12 P15 turtle            AI15 P20 peacock           AI05 P24 hummingbird at a flower
//   AI04 P21 water tap on the tree, over a tub of flowers, with a small flowered figure whose subject is unclear
//   AI06 P20 rabbit in bushes  AI11 P20 open garden bag round the tree   AI09 P38 flower bed and bedside table
//   AI07 P30 two flowered trellises
// AI01 beside P09, two blocks joined by a bar, could not be identified and is not shown.
// Every frame: origin at the plan point `p`, +x to plan east, +z to plan south, y up from the bed.
import * as THREE from 'three';
import { lin, mulc } from './const.js';
import { CELL } from './tex.js';
import { mulberry32 } from './geo.js';
import { MeshBatch } from './batch.js';
import { V, col, grid, norm, pick, Local, PINK, WHITE, MIX, CORAL, MAGENTA, LEAFY } from './sculpt_kit.js';

const PEARL = col('#f0dfc6'), GOLD = col('#dba94c'), RIM = col('#a9834f'), DARK = col('#4a3527'), GREEN = col('#3f6a3a'), WOOD = col('#c08a58');
const C = (l) => l.map(lin);
const RED = MIX[2], ORANGE = MIX[3], LILAC = MIX[4], BLUE = C(['#6f8fd8', '#8aa6e6', '#5b78c4']), YELLOW = C(['#f4cf4e', '#f7dc7c']);

// Solid parts through a matrix.
const at = (x, y, z, yaw = 0, pitch = 0, roll = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), V(1, 1, 1));
// A surface point function of an ellipsoid, for u round it and v from e0 to pole.
function ell(m, rx, ry, rz, e0 = -Math.PI / 2, mod) {
  const q = V();
  return (u, v) => { const a = u * 6.2832, e = e0 + v * (Math.PI / 2 - e0), k = mod ? mod(a, e) : 1; q.set(Math.sin(a) * Math.cos(e) * rx * k, Math.sin(e) * ry, Math.cos(a) * Math.cos(e) * rz * k).applyMatrix4(m); return [q.x, q.y, q.z]; };
}
const solid = (B, k, M, fn, c, nu = 24, nv = 12) => B[k].add(grid(nu, nv, (u, v) => [...fn(u, v), u, v], true), M, c);
const ball = (B, k, M, m, rx, ry, rz, c, nu, nv) => solid(B, k, M, ell(m, rx, ry, rz), c, nu, nv);
function tube(B, k, M, pts, r, c, lite, closed = false) {
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), closed), lite ? pts.length * 3 : pts.length * 6, r, lite ? 6 : 10, closed); B[k].add(g, M, c); g.dispose();
}
const bar = (B, k, M, a, b, r0, r1, c, n = 10) => { const P = new MeshBatch(); P.bar(V(...a), V(...b), r0, r1, c, n, [1, 2]); B[k].add(P.build(), M, null); };
// Blossoms over a surface: cols(p, u, v) gives the palette there, or null to leave it bare.
function blooms(L, fn, n, rnd, cols, o = {}) {
  const size = o.size || 0.17, E = 0.004, v0 = o.v0 || 0, v1 = o.v1 || 0.985;
  for (let i = 0; i < n; i++) {
    const u = (i * 0.618034 + rnd() * 0.02) % 1, w = (i + rnd()) / n, v = o.flat ? v0 + (v1 - v0) * w : v0 + (v1 - v0) * (1 - Math.acos(Math.min(1, Math.max(-1, w))) / (Math.PI / 2));
    const p = fn(u, v), c = cols(p, u, v); if (!c) continue;
    const a = fn(u + E, v), b = fn(u, v + E), d = [a[0] - p[0], a[1] - p[1], a[2] - p[2]], e = [b[0] - p[0], b[1] - p[1], b[2] - p[2]];
    const k = norm([d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]]);
    const j = [k[0] + (rnd() - 0.5) * 0.5, k[1] + (rnd() - 0.5) * 0.5, k[2] + (rnd() - 0.5) * 0.5];
    if (rnd() < (o.leaf ?? 0.3)) L.disc([p[0] + k[0] * 0.02, p[1] + k[1] * 0.02, p[2] + k[2] * 0.02], k, size * 1.7, rnd() * 6.283, CELL.blob, mulc(LEAFY, 0.75 + rnd() * 0.7), 0.3);
    const h = 0.03 + rnd() * 0.04;
    L.disc([p[0] + k[0] * h, p[1] + k[1] * h, p[2] + k[2] * h], norm(j), size * (0.8 + rnd() * 0.45), rnd() * 6.283, rnd() < 0.5 ? CELL.rose : rnd() < 0.5 ? CELL.petunia : CELL.pompon, mulc(pick(c, rnd), 0.88 + rnd() * 0.24), 0.3);
  }
}
// A round bush: leafy ball with flowers.
function bush(B, M, L, x, y, z, r, cols, n, rnd, ry = r) { const f = ell(at(x, y, z), r, ry, r); solid(B, 'grain', M, f, GREEN, 12, 7); blooms(L, f, n, rnd, () => cols, { size: 0.15, leaf: 0.6, v0: 0.2 }); }

function palette(M, B, lite, S) {
  const rnd = mulberry32(801), W = at(0, 0, 0, Math.atan2(-0.85, 0.528)).premultiply(M), L = new Local(B.leaves, W), cy = 2.35, a = 2.14, b = 1.72;   // +z: the painted side
  const edge = (t) => { const c = Math.cos(t), s = Math.sin(t), n = 1 - 0.3 * Math.exp(-(((t - 5.35) / 0.3) ** 2)); return [c * a * n, cy + s * b * n]; };
  const pts = []; for (let i = 0; i < 72; i++) pts.push(edge(i / 72 * 6.2832));
  const sh = new THREE.Shape(pts.map((p) => new THREE.Vector2(...p)));
  const thumb = [1.12, cy - 0.42]; const hole = new THREE.Path(); hole.absellipse(thumb[0], thumb[1], 0.3, 0.2, 0, 6.2832, true); sh.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -0.08); B.pearl.add(g, W, col('#f6efe4'));
  tube(B, 'gold', W, pts.filter((_, i) => i % 2 === 0).map((p) => [p[0], p[1], 0]), 0.12, RIM, lite, true);
  B.gold.add(new THREE.TorusGeometry(0.26, 0.045, 6, 24).scale(1.15, 0.8, 1).translate(thumb[0], thumb[1], 0.08), W, RIM);
  for (const [x, y, r, cols] of [[-1.35, 0.42, 0.5, RED], [-1.2, -0.68, 0.52, BLUE], [-0.32, 0.98, 0.46, YELLOW], [0.72, 0.92, 0.46, PINK], [1.55, 0.35, 0.36, ORANGE], [-0.12, -1.0, 0.44, LILAC]]) {
    const f = ell(at(x, cy + y, 0.06, 0, Math.PI / 2), r, 0.2, r, 0); B.gold.add(new THREE.TorusGeometry(r + 0.02, 0.05, 6, 30).translate(x, cy + y, 0.09), W, RIM);
    solid(B, 'grain', W, f, GREEN, 20, 5); blooms(L, f, Math.round(75 * S * r / 0.46), rnd, () => cols, { size: 0.17, leaf: 0.5 });
  }
  for (const [x, y, k] of [[-1.86, -0.12, 0.3], [-0.55, 0.1, 0.32], [0.45, 0.12, 0.26]]) for (let i = 0; i < 7; i++) {   // small painted leaves
    const sd = i % 2 ? 1 : -1, yy = cy + y + (i - 3) * k * 0.22; B.pearl.add(new THREE.CircleGeometry(k * 0.24, 10).scale(1, 0.5, 1).rotateZ(sd * 0.6).translate(x + (i === 6 ? 0 : sd * k * 0.18), yy, 0.092), W, col('#2f7a44'));
  }
  for (const x of [-0.95, 0.95]) bar(B, 'grain', W, [x, -0.1, -0.2], [x * 0.8, cy - 1.0, -0.2], 0.11, 0.1, DARK);
  // the brush leans out from under the board's right end, where its flowered head shows in the drawing
  const tip = [2.84, 2.3, -0.24], butt = [1.85, -0.1, -0.06], on = (t) => butt.map((q, i) => q + (tip[i] - q) * t);
  bar(B, 'grain', W, on(0), on(0.8), 0.06, 0.12, WOOD); bar(B, 'gold', W, on(0.8), on(0.92), 0.14, 0.2, GOLD);
  const head = ell(at(tip[0] + 0.1, tip[1] + 0.25, tip[2], 0, 0, -0.38), 0.4, 0.58, 0.4); solid(B, 'grain', W, head, GREEN, 16, 10); blooms(L, head, Math.round(170 * S), rnd, (p) => p[1] > tip[1] + 0.2 ? MAGENTA : PINK, { size: 0.17, leaf: 0.3, flat: true });
}

function turtle(M, B, lite, S) {
  const rnd = mulberry32(802), yaw = Math.atan2(-0.55, -0.835), W = at(0, 0, 0, yaw).scale(V(0.87, 0.9, 0.87)).premultiply(M), L = new Local(B.leaves, W), nu = lite ? 28 : 48;   // +z: the head
  const lobes = (a, e) => 1 + (e < 0.12 ? 0.02 * Math.cos(a * 22) : 0), dome = ell(at(0, 0.72, 0), 1.42, 1.3, 2.05, 0);
  solid(B, 'gold', W, dome, GOLD, nu, 14);
  solid(B, 'pearl', W, ell(at(0, 0.72, 0), 1.62, 0.17, 2.28, -1.5708, lobes), PEARL, lite ? 44 : 88, 8);   // the scalloped rim
  solid(B, 'pearl', W, ell(at(0, 0.62, 0), 1.35, 0.32, 1.95), col('#d9c39c'), 24, 6);
  // the shell's plates, each with its own flowers, gold between them
  const seeds = [[0, 1.45, PINK], [0, 0.72, RED], [0, -0.05, WHITE], [0, -0.8, LILAC], [0, -1.5, PINK]];
  for (const s of [-1, 1]) seeds.push([s * 0.78, 1.08, YELLOW], [s * 0.92, 0.35, LILAC], [s * 0.92, -0.42, ORANGE], [s * 0.78, -1.15, WHITE], [s * 1.25, 0.72, WHITE], [s * 1.32, -0.05, PINK], [s * 1.25, -0.8, RED]);
  blooms(L, dome, Math.round(1500 * S), rnd, (p) => { let b = null, d0 = 9, d1 = 9; for (const q of seeds) { const d = Math.hypot(p[0] - q[0], p[2] - q[1]); if (d < d0) { d1 = d0; d0 = d; b = q; } else if (d < d1) d1 = d; } return d1 - d0 > 0.13 ? b[2] : null; }, { size: 0.15, leaf: 0.12, flat: false, v0: 0.05 });
  // neck and head, turned a little to one side
  tube(B, 'pearl', W, [[0.1, 0.75, 1.7], [0.22, 0.95, 2.25], [0.31, 1.2, 2.6]], 0.27, PEARL, lite);
  ball(B, 'pearl', W, at(0.35, 1.33, 2.86, 0.2, 0.1), 0.35, 0.31, 0.47, PEARL, 22, 14);
  for (const s of [-1, 1]) { const m = at(0.35, 1.33, 2.86, 0.2, 0.1), e = V(s * 0.27, 0.12, 0.2).applyMatrix4(m); ball(B, 'pearl', W, at(e.x, e.y, e.z), 0.085, 0.1, 0.085, col('#1c1713'), 10, 8); }
  for (const [x, z, y] of [[1.3, 1.65, 0.7], [-1.3, 1.65, -0.7], [1.25, -1.6, 2.4], [-1.25, -1.6, -2.4]]) {
    tube(B, 'pearl', W, [[x * 0.72, 0.8, z * 0.86], [x * 0.93, 0.6, z * 0.96], [x, 0.25, z]], 0.3, PEARL, lite); ball(B, 'pearl', W, at(x, 0.14, z, y), 0.34, 0.2, 0.46, PEARL, 16, 8);
    for (let i = -1; i <= 1; i++) { const p = V(i * 0.17, -0.06, 0.42).applyMatrix4(at(x, 0.14, z, y)); ball(B, 'gold', W, at(p.x, p.y, p.z), 0.075, 0.07, 0.11, GOLD, 8, 6); }
  }
  ball(B, 'pearl', W, at(0, 0.5, -2.35, 0, -0.3), 0.15, 0.12, 0.35, PEARL, 10, 8);
}

function peacock(M, B, lite, S) {
  const rnd = mulberry32(803), L = new Local(B.leaves, M), cy = 0.75;   // faces east (+x)
  // the open tail: five flat layers, each a scalloped fan, biggest at the back
  [[0.015, 2.4, 13, BLUE, '#2f6f6a'], [0.07, 2.195, 0, null, '#f0dfc6'], [0.125, 1.815, 11, LILAC, '#3c7f5c'], [0.175, 1.3, 9, PINK, '#f0dfc6'], [0.24, 0.66, 7, YELLOW, '#2f6f6a']].forEach(([x, r, n, cols, c], li) => {
    const sh = new THREE.Shape(), a0 = -0.28, a1 = Math.PI + 0.28, k = n || 13, N = k * 8, line = [];
    for (let i = 0; i <= N; i++) { const t = i / N, a = a0 + (a1 - a0) * t, q = r * (0.93 + 0.07 * Math.abs(Math.sin(t * k * Math.PI))); line.push([Math.cos(a) * q, cy + Math.sin(a) * q]); }
    sh.moveTo(0, cy - 0.25); line.forEach((p) => sh.lineTo(...p)); sh.closePath();
    const place = (g) => g.rotateY(Math.PI / 2);                       // drawn in x-y, turned to face east
    B.pearl.add(place(new THREE.ExtrudeGeometry(sh, { depth: 0.045, bevelEnabled: false })).translate(x - 0.03, 0, 0), M, col(c));
    tube(B, 'gold', M, line.filter((_, i) => i % 2 === 0).map((p) => [x + 0.02, p[1], -p[0]]), 0.026, GOLD, lite);
    if (!n) return;
    for (let i = 0; i < n; i++) {                                       // an eye of flowers on each feather, and a line of small ones down to it
      const a = a0 + (a1 - a0) * (i + 0.5) / n, e = r * 0.86, inner = [1.3, 0, 0.72, 0.4, 0][li] || 0.3;
      for (let q = 0; q < Math.round((li ? 9 : 14) * S) + 3; q++) { const b = q * 2.4, rr = Math.sqrt(q / 14) * r * 0.085, center = q < 3; L.disc([x + 0.06 + rnd() * 0.03, cy + Math.sin(a) * e + Math.sin(b) * rr, -(Math.cos(a) * e + Math.cos(b) * rr)], norm([1, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5]), 0.15, rnd() * 6.283, center ? CELL.pompon : CELL.rose, mulc(pick(center ? YELLOW : cols, rnd), 0.9 + rnd() * 0.2), 0.3); }
      for (let q = inner; q < e - 0.22; q += 0.12 / S) L.disc([x + 0.05, cy + Math.sin(a) * q, -Math.cos(a) * q], norm([1, (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.4]), 0.1, rnd() * 6.283, CELL.petunia, mulc(pick(WHITE, rnd), 0.95), 0.3);
    }
  });
  // body, neck and head in front of it, tail coverts behind
  const teal = col('#2a7f8a'), body = ell(at(0.72, 0.95, 0, 0, 0, 0.2), 0.78, 0.52, 0.54); solid(B, 'pearl', M, body, teal, 26, 16);
  blooms(L, body, Math.round(230 * S), rnd, (p) => (p[0] < 0.75 ? BLUE.concat(LILAC) : null), { size: 0.15, leaf: 0.15, flat: true, v0: 0.1 });
  tube(B, 'pearl', M, [[1.15, 1.05, 0], [1.36, 1.4, 0], [1.33, 1.8, 0], [1.42, 2.12, 0]], 0.17, teal, lite);
  ball(B, 'pearl', M, at(1.46, 2.18, 0), 0.23, 0.2, 0.18, teal, 16, 10); bar(B, 'gold', M, [1.62, 2.17, 0], [1.86, 2.1, 0], 0.075, 0.012, GOLD, 8);
  for (const z of [-1, 1]) ball(B, 'pearl', M, at(1.55, 2.24, z * 0.145), 0.035, 0.035, 0.03, col('#15110e'), 8, 6);
  for (let i = -2; i <= 2; i++) { const t = [1.36 + i * 0.05 - 0.06, 2.62 - Math.abs(i) * 0.05, i * 0.07]; bar(B, 'gold', M, [1.42, 2.33, 0], t, 0.012, 0.01, GOLD, 5); ball(B, 'gold', M, at(...t), 0.04, 0.05, 0.03, GOLD, 8, 6); }
  for (const z of [-0.2, 0.2]) bar(B, 'gold', M, [0.75, -0.02, z], [0.75, 0.6, z], 0.055, 0.06, GOLD, 8);
  const cov = ell(at(-0.14, 0.75, 0), 0.27, 0.42, 0.42); solid(B, 'pearl', M, cov, teal, 14, 8);
}

function hummingbird(M, B, lite, S) {
  const rnd = mulberry32(804), L = new Local(B.leaves, M);   // origin: the flower's centre; bird toward plan north-east
  const d = V(0.76, 0, -0.65), W = at(0, 1.25, 0, Math.atan2(d.x, d.z), 0.62).premultiply(M), nu = lite ? 6 : 10, nv = lite ? 8 : 14;   // flower axis (y) leans to the bird
  const back = [];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.0472 + 0.65, tone = i % 2 ? '#f2a3b6' : '#ea7f9b';
    const fn = (u, v, o) => { const w = 0.46 * Math.pow(Math.sin(Math.min(1, v * 0.93 + 0.07) * Math.PI), 0.6) * (0.55 + 0.45 * v), s = u * 2 - 1, r = 0.08 + v * 1.12, y = 0.62 * Math.pow(v, 0.7) - 0.36 * v ** 4 + 0.1 * s * s * v + (i % 2) * 0.03 + o, x = s * w; return [Math.cos(a) * r - Math.sin(a) * x, y, Math.sin(a) * r + Math.cos(a) * x, u, v]; };
    B.pearl.add(grid(nu, nv, (u, v) => fn(1 - u, v, 0.02)), W, col(tone)); B.pearl.add(grid(nu, nv, (u, v) => fn(u, v, -0.02)), W, col('#d9688a'));
    bar(B, 'gold', W, fn(0.5, 0.1, 0.04), fn(0.5, 0.8, 0.05), 0.018, 0.008, GOLD, 5); back.push(a);
  }
  for (let i = 0; i < 7; i++) { const a = i * 0.9, r = i ? 0.2 : 0; const t = [Math.cos(a) * r, 0.72, Math.sin(a) * r]; bar(B, 'gold', W, [0, 0.05, 0], t, 0.022, 0.016, GOLD, 5); ball(B, 'gold', W, at(...t), 0.05, 0.04, 0.05, col('#f0c04a'), 8, 6); }
  tube(B, 'grain', M, [[-0.35, -0.05, 0.3], [-0.28, 0.5, 0.22], [-0.12, 0.95, 0.1], [0, 1.27, 0]], 0.09, GREEN, lite);
  for (const [a, h] of [[2.4, 0.3], [-0.6, 0.5], [0.9, 0.2]]) { const g = grid(4, 8, (u, v) => { const s = u * 2 - 1, w = 0.2 * Math.sin(v * Math.PI), r = 0.05 + v * 0.9; return [Math.cos(a) * r - Math.sin(a) * s * w, h + 0.45 * Math.sin(v * 2.2), Math.sin(a) * r + Math.cos(a) * s * w, u, v]; }); B.grain.add(g, M, GREEN); B.grain.add(g.clone().scale(1, 1, 1).translate(-0.33, -0.012, 0.28), M, GREEN); }
  // the bird: beak into the flower, body rising to the tail, wings spread north and east
  const head = [1.37, 2.42, -1.21], tail = [2.28, 2.7, -1.97];
  bar(B, 'gold', M, [0.55, 1.95, -0.55], head, 0.018, 0.05, col('#3b2c22'), 8);
  const Y = Math.atan2(head[0] - tail[0], head[2] - tail[2]);
  ball(B, 'pearl', M, at(...head, Y), 0.23, 0.23, 0.27, col('#2f8f6c'), 18, 12);
  const body = ell(at(1.82, 2.5, -1.58, Y, 0.22), 0.3, 0.3, 0.62); solid(B, 'pearl', M, body, col('#3aa57c'), 22, 14);
  blooms(L, body, Math.round(150 * S), rnd, (p) => (p[1] > 2.5 ? C(['#5fc79a', '#8adfb6', '#3fae85']) : WHITE.concat(PINK)), { size: 0.13, leaf: 0.1, flat: true, v0: 0.05 });
  ball(B, 'pearl', M, at(1.55, 2.35, -1.33, Y, 0.3), 0.2, 0.16, 0.24, col('#c93a63'), 14, 10);
  for (const s of [-1, 1]) { const e = V(s * 0.19, 0.06, 0.12).applyMatrix4(at(...head, Y)); ball(B, 'pearl', M, at(e.x, e.y, e.z), 0.04, 0.045, 0.04, col('#120e0c'), 8, 6); }
  for (let i = -2; i <= 2; i++) { const a = Math.atan2(tail[0] - head[0], tail[2] - head[2]) + i * 0.2; ball(B, 'pearl', M, at(tail[0] + Math.sin(a) * 0.12, tail[1] + 0.05, tail[2] + Math.cos(a) * 0.12, a, -0.15), 0.1, 0.035, 0.42, i % 2 ? col('#2f8f6c') : col('#8adfb6'), 10, 6); }
  for (const [root, tip, back] of [[[1.62, 2.66, -1.72], [1.55, 3.05, -3.06], [1, 0, 0]], [[2.0, 2.66, -1.42], [3.53, 3.05, -1.28], [0, 0, -1]]])
    for (let i = 0; i < 8; i++) {                                        // feathers fanned from the shoulder, shorter toward the body
      const t = i / 7, k = 1 - 0.55 * t, q = [root[0] + (tip[0] - root[0]) * k + back[0] * t * 0.42, root[1] + (tip[1] - root[1]) * k - t * 0.06, root[2] + (tip[2] - root[2]) * k + back[2] * t * 0.42], m = [0, 1, 2].map((j) => (root[j] + q[j]) / 2);
      const l = Math.hypot(q[0] - root[0], q[1] - root[1], q[2] - root[2]); ball(B, 'pearl', M, at(...m, Math.atan2(q[0] - root[0], q[2] - root[2]), -Math.asin((q[1] - root[1]) / l)), 0.11, 0.022, l / 2 + 0.03, i % 2 ? col('#e9dcc4') : col('#6cc7a3'), 8, 6);
    }
  bar(B, 'grain', M, [1.95, -0.05, -1.7], [1.86, 2.35, -1.6], 0.05, 0.035, GREEN, 8);   // its support: assumed
  for (let i = 0; i < 5; i++) bush(B, M, L, 1.95 + Math.sin(i * 1.3) * 0.3, 0.12, -1.7 + Math.cos(i * 1.3) * 0.3, 0.26, MIX[i], Math.round(26 * S), rnd);
}

function tap(M, B, lite, S) {
  const rnd = mulberry32(805), L = new Local(B.leaves, M), nu = lite ? 30 : 54;   // origin: the tub's centre
  const rx = 1.42, rz = 1.2, H = 0.85, wall = (u, v) => { const a = u * 6.2832, k = 0.9 + 0.1 * v; return [Math.sin(a) * rx * k, v * H, Math.cos(a) * rz * k, u, v]; };
  B.pearl.add(grid(nu, 4, wall, true), M, PEARL);
  for (const [v, r] of [[0.03, 0.05], [0.45, 0.025], [1, 0.06]]) { const q = []; for (let i = 0; i < 24; i++) q.push(wall(i / 24, v).slice(0, 3)); tube(B, 'gold', M, q, r, GOLD, lite, true); }
  for (const a0 of [-0.12, 0.38]) B.art.add(grid(8, 4, (u, v) => { const p = wall(a0 + u * 0.2 + 0.02, 0.1 + v * 0.8); return [p[0] * 1.012, p[1], p[2] * 1.012, 0.003 + u * 0.494, 0.003 + v * 0.994]; }), M, col(0xffffff));
  const fill = ell(at(0, H - 0.08, 0), rx * 0.97, 0.38, rz * 0.97, 0); solid(B, 'grain', M, fill, GREEN, 24, 6);
  blooms(L, fill, Math.round(480 * S), rnd, (p) => MIX[Math.floor((Math.atan2(p[0], p[2]) + 3.2) / 6.4 * 11) % 6], { size: 0.18, leaf: 0.5 });
  // the spill over the rim and the bushes against it, where the drawing has them
  for (const [x, z, r, c] of [[-2.05, 0.35, 0.34, PINK], [-1.55, 0.65, 0.34, WHITE], [-0.65, -1.2, 0.42, RED], [0.75, -1.25, 0.44, PINK], [1.4, -0.65, 0.26, LILAC], [1.4, 0.65, 0.26, YELLOW], [0.55, 1.25, 0.26, PINK], [-0.05, 1.35, 0.2, ORANGE]]) bush(B, M, L, x, r * 0.7, z, r, c, Math.round(130 * r * S), rnd);
  // the tap, fixed to the tree's trunk (its symbol is drawn there), its mouth over the tub
  const y = 2.2;
  bar(B, 'gold', M, [0.02, y, -1.12], [0.02, y, -0.98], 0.32, 0.32, GOLD, 20); bar(B, 'gold', M, [0.02, y, -1.02], [0.02, y, -0.55], 0.17, 0.2, GOLD, 16);
  ball(B, 'gold', M, at(0.02, y, -0.33), 0.3, 0.3, 0.33, GOLD, 20, 12);
  tube(B, 'gold', M, [[0.02, y, -0.3], [0.02, y + 0.04, 0.2], [0.02, y - 0.06, 0.5], [0.02, y - 0.32, 0.62], [0.02, y - 0.5, 0.63]], 0.19, GOLD, lite);
  bar(B, 'gold', M, [0.02, y - 0.62, 0.63], [0.02, y - 0.46, 0.63], 0.25, 0.25, GOLD, 18);
  bar(B, 'gold', M, [0.02, y + 0.2, -0.33], [0.02, y + 0.62, -0.33], 0.09, 0.08, GOLD, 12);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const e = [0.02 + dx * 0.5, y + 0.65, -0.33 + dz * 0.5]; bar(B, 'gold', M, [0.02, y + 0.65, -0.33], e, 0.06, 0.045, GOLD, 10); ball(B, 'pearl', M, at(...e), 0.1, 0.1, 0.1, PEARL, 12, 8); }
  ball(B, 'pearl', M, at(0.02, y + 0.67, -0.33), 0.14, 0.1, 0.14, PEARL, 14, 8);
  const fall = (u, v) => { const a = u * 6.2832, r = 0.2 + 0.1 * (1 - v) ** 2; return [0.02 + Math.sin(a) * r, 1.05 + v * (y - 1.62), 0.63 + Math.cos(a) * r]; };   // flowers for water
  solid(B, 'grain', M, fall, GREEN, 12, 4); blooms(L, fall, Math.round(130 * S), rnd, () => WHITE.concat(BLUE, PINK), { size: 0.17, leaf: 0.1, flat: true, v1: 1 });
  // the small figure beside it: balls of flowers as drawn, two smooth ends to the south; what it portrays is not known
  for (const [x, yy, z, r, c] of [[2.3, 0.75, 0.52, 0.34, PINK], [3.05, 0.72, 0.6, 0.43, WHITE], [2.9, 0.42, 1.25, 0.42, PINK], [2.15, 0.4, 1.25, 0.42, WHITE], [1.75, 0.3, 1.33, 0.27, PINK]]) bush(B, M, L, x, yy, z, r, c, Math.round(95 * r / 0.4 * S), rnd);
  for (const x of [2.72, 3.12]) ball(B, 'pearl', M, at(x, 0.16, 1.68), 0.17, 0.15, 0.17, PEARL, 12, 8);
}

function rabbit(M, B, lite, S) {
  const rnd = mulberry32(806), L = new Local(B.leaves, M), coat = WHITE.concat(C(['#f7dfe2', '#f3ead8']));   // nose to the west (-x)
  const part = (m, a, b, c, n, cols = coat) => { const f = ell(m, a, b, c); solid(B, 'pearl', M, f, col('#f4e6e2'), 18, 12); blooms(L, f, Math.round(n * 1.35 * S), rnd, () => cols, { size: 0.135, leaf: 0.1, flat: true, v0: 0.08, v1: 0.97 }); };
  part(at(0.16, 0.56, 0), 0.72, 0.56, 0.56, 300); part(at(0.42, 0.5, 0), 0.52, 0.5, 0.6, 170);
  part(at(-0.62, 1.0, 0.02), 0.4, 0.33, 0.31, 170); part(at(-0.9, 0.93, 0.02), 0.18, 0.17, 0.19, 40);
  for (const s of [-1, 1]) {                                            // ears laid back along the head
    part(at(-0.27, 1.32, s * 0.38, 1.5708 - s * 0.45, -0.32), 0.13, 0.07, 0.38, 75);
    ball(B, 'pearl', M, at(-0.27, 1.37, s * 0.385, 1.5708 - s * 0.45, -0.32), 0.07, 0.035, 0.28, col('#efa3b0'), 10, 6);
    ball(B, 'pearl', M, at(-0.78, 1.1, 0.02 + s * 0.245), 0.055, 0.06, 0.035, col('#17120f'), 10, 8);
    part(at(-0.42, 0.18, s * 0.3), 0.26, 0.16, 0.15, 40);
  }
  ball(B, 'pearl', M, at(-1.07, 0.98, 0.02), 0.05, 0.04, 0.06, col('#dd7c8e'), 8, 6);
  for (const [x, z, r, c] of [[-0.4, -0.5, 0.24, PINK], [0, -0.62, 0.25, LILAC], [0.4, -0.58, 0.26, YELLOW], [0.74, -0.28, 0.28, PINK], [0.76, 0.18, 0.28, RED], [0.45, 0.56, 0.27, LILAC], [0.03, 0.6, 0.24, PINK], [-0.4, 0.5, 0.2, ORANGE]]) bush(B, M, L, x, r * 0.6, z, r, c, Math.round(110 * r * S), rnd);
}

function bag(M, B, lite, S) {
  const rnd = mulberry32(807), W = at(0, 0, 0, Math.atan2(-0.24, 0.97)).premultiply(M), L = new Local(B.leaves, W), nu = lite ? 32 : 56;   // +z: the front with the pockets
  const cloth = col('#e6d2ab'), strap = col('#8a5a35'), H = 1.55, sq = (c, p) => Math.sign(c) * Math.pow(Math.abs(c), p);
  const side = (u, v, o = 0) => { const a = u * 6.2832, k = 1.02 - 0.14 * v + 0.05 * Math.sin(v * 3.1), sag = 0.12 * Math.cos(2 * a) * v; return [sq(Math.sin(a), 0.7) * (1.33 * k + o), v * H + sag * -1, sq(Math.cos(a), 0.7) * (0.8 * k + o), u * 3, v]; };
  B.gold.add(grid(nu, 8, (u, v) => side(u, v), true), W, cloth); B.grain.add(grid(nu, 6, (u, v) => side(1 - u, 0.55 + v * 0.45, -0.04), true), W, col('#b99c70'));
  const rim = []; for (let i = 0; i < 28; i++) rim.push(side(i / 28, 1, -0.02).slice(0, 3)); tube(B, 'grain', W, rim, 0.055, strap, lite, true);
  // front pockets: a wide one on its left, a round one on its right
  for (const [x, w, h, c] of [[-0.55, 0.72, 0.78, '#dcc394'], [0.82, 0.5, 0.66, '#dcc394']]) {
    const f = ell(at(x, h * 0.5, 0.86), w, h * 0.56, 0.32); solid(B, 'gold', W, f, col(c), 24, 12); const q = []; for (let i = 0; i <= 12; i++) { const a = -1.35 + i / 12 * 2.7; q.push([x + Math.sin(a) * w * 0.86, h * 0.86, 0.86 + Math.cos(a) * 0.27]); } tube(B, 'grain', W, q, 0.035, strap, lite);
    blooms(L, ell(at(x, h * 0.9, 0.9), w * 0.62, 0.16, 0.16), Math.round(60 * w * S), rnd, () => (x < 0 ? PINK : LILAC), { size: 0.14, leaf: 0.7, flat: true, v0: 0.35 });
  }
  // two straps over the opening, buckled front and back
  for (const x of [-0.52, 0.5]) {
    const f = side(0, 1), arc = []; for (let i = 0; i <= 10; i++) { const a = Math.PI * i / 10; arc.push([x, H - 0.35 + Math.sin(a) * 0.95, Math.cos(a) * 0.86]); }
    const cv = new THREE.CatmullRomCurve3(arc.map((p) => V(...p))), n = lite ? 16 : 30, wv = 0.11;
    for (const o of [1, -1]) B.grain.add(grid(1, n, (u, v) => { const p = cv.getPoint(o > 0 ? v : 1 - v), t = cv.getTangent(o > 0 ? v : 1 - v); return [p.x + (u - 0.5) * 2 * wv * -1, p.y + t.z * -0.015 * o, p.z + t.y * 0.015 * o, u, v * 3]; }), W, strap);
    for (const s of [1, -1]) B.gold.add(new THREE.BoxGeometry(0.3, 0.16, 0.05).translate(x, H - 0.3, s * (f[2] + 0.06)), W, GOLD);
  }
  // flowers out of the opening, round the tree that stands in it
  const top = ell(at(0, H - 0.22, 0), 1.1, 0.42, 0.64, 0); solid(B, 'grain', W, top, GREEN, 22, 5); blooms(L, top, Math.round(330 * S), rnd, (p) => [PINK, WHITE, CORAL, LILAC][Math.floor((p[0] + 1.2) / 0.6) % 4], { size: 0.17, leaf: 0.8 });
}

function bed(M, B, lite, S) {
  const rnd = mulberry32(808), W = at(0, 0, 0, Math.atan2(0.57, -0.82)).premultiply(M), L = new Local(B.leaves, W);   // +z: the headboard
  const box = (k, x, y, z, w, h, d, c, X = W) => B[k].add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), X, c);
  box('pearl', 0, 0.42, 0, 1.5, 0.36, 3.5, PEARL); for (const s of [-1, 1]) box('gold', s * 0.76, 0.6, 0, 0.05, 0.05, 3.5, GOLD);
  for (const [z, h] of [[1.8, 1.75], [-1.8, 1.0]]) {                     // head and foot: a panel with an arched top between two posts
    const sh = new THREE.Shape(); sh.moveTo(-0.74, 0.2); sh.lineTo(0.74, 0.2); sh.lineTo(0.74, h - 0.35); sh.quadraticCurveTo(0.4, h - 0.3, 0.3, h - 0.08); sh.quadraticCurveTo(0, h + 0.08, -0.3, h - 0.08); sh.quadraticCurveTo(-0.4, h - 0.3, -0.74, h - 0.35); sh.closePath();
    B.pearl.add(new THREE.ExtrudeGeometry(sh, { depth: 0.09, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, z - 0.045), W, PEARL);
    const o = sh.getPoints(8).slice(2).map((p) => [p.x, p.y, z]); tube(B, 'gold', W, o, 0.05, GOLD, lite);
    for (const x of [-0.78, 0.78]) { bar(B, 'gold', W, [x, -0.05, z], [x, h - 0.25, z], 0.06, 0.055, GOLD, 12); ball(B, 'gold', W, at(x, h - 0.18, z), 0.09, 0.09, 0.09, GOLD, 12, 8); }
    const face = Math.sign(z); B.art.add(grid(1, 1, (u, v) => [face * (u - 0.5) * 1.0, 0.45 + v * (h - 1.0 + 0.35), z + face * 0.052, 0.003 + u * 0.494, 0.003 + v * 0.994]), W, col(0xffffff));
  }
  // the mattress of flowers, in bands like a quilt, and two white pillows
  const quilt = (u, v) => { const x = (u - 0.5) * 1.5, z = 1.72 - v * 3.44, e = Math.max(0, Math.abs(u - 0.5) * 2 - 0.75) / 0.25; return [x, 0.74 - 0.13 * e * e + 0.03 * Math.sin(z * 5), z]; };
  B.grain.add(grid(8, 16, (u, v) => [...quilt(u, v), u, v]), W, GREEN);
  const n = Math.round(1150 * S), bands = [WHITE, PINK, LILAC, YELLOW, PINK, RED, WHITE, LILAC];
  blooms(L, quilt, n, rnd, (p) => (p[2] > 1.05 ? null : bands[Math.floor((1.05 - p[2]) / 0.36) % 8]), { size: 0.165, leaf: 0.4, flat: true });
  for (const x of [-0.37, 0.37]) { const f = ell(at(x, 0.86, 1.4, 0, 0.35), 0.35, 0.13, 0.26); solid(B, 'pearl', W, f, col('#fbf5ea'), 18, 10); blooms(L, f, Math.round(60 * S), rnd, () => WHITE, { size: 0.12, leaf: 0.05, flat: true, v0: 0.3 }); }
  for (const [x, z, r, c] of [[-0.4, 2.2, 0.32, PINK], [0.1, 2.35, 0.36, WHITE], [0.6, 2.2, 0.36, LILAC], [-0.7, -2.25, 0.34, YELLOW], [-0.25, -2.5, 0.34, PINK], [0.3, -2.25, 0.34, WHITE]]) bush(B, W, L, x, r * 0.65, z, r, c, Math.round(130 * r * S), rnd);
  // the bedside table with a round lamp foot on it (drawn: a circle), ringed with bushes
  const T = at(-3.03, 0, 2.34, Math.atan2(0.57, -0.82)).premultiply(M), Q = new Local(B.leaves, T);
  box('pearl', 0, 0.42, 0, 0.55, 0.62, 0.85, PEARL, T); box('gold', 0, 0.75, 0, 0.62, 0.05, 0.92, GOLD, T);
  for (const z of [-0.36, 0.36]) for (const x of [-0.22, 0.22]) box('gold', x, 0.05, z, 0.06, 0.16, 0.06, GOLD, T);
  ball(B, 'gold', T, at(0, 0.85, 0), 0.1, 0.09, 0.1, GOLD, 12, 8); bar(B, 'gold', T, [0, 0.9, 0], [0, 1.12, 0], 0.02, 0.02, GOLD, 8); B.pearl.add(new THREE.CylinderGeometry(0.1, 0.2, 0.24, 20, 1).translate(0, 1.2, 0), T, col('#f6e6c8'));
  for (const [x, z, r, c] of [[-0.42, -0.42, 0.2, PINK], [0.42, -0.45, 0.22, WHITE], [0.45, 0.4, 0.2, PINK], [-0.42, 0.42, 0.22, LILAC], [0, 0.62, 0.18, YELLOW]]) bush(B, T, Q, x, r * 0.7, z, r, c, Math.round(140 * r * S), rnd);
}

function trellis(M, B, lite, S) {
  const rnd = mulberry32(809), L = new Local(B.leaves, M), H = 2.3, corner = [0, 0], ends = [[3.02, -0.4], [0.15, 3.05]], mid = [2, 2];   // origin: the corner post
  const post = (x, z) => { bar(B, 'gold', M, [x, -0.1, z], [x, H + 0.15, z], 0.07, 0.065, GOLD, 12); ball(B, 'gold', M, at(x, H + 0.24, z), 0.12, 0.12, 0.12, GOLD, 12, 8); };
  post(...corner);
  for (const e of ends) {
    post(...e); const l = Math.hypot(...e), d = [e[0] / l, e[1] / l]; let k = [-d[1], d[0]]; if (k[0] * mid[0] + k[1] * mid[1] < 0) k = [-k[0], -k[1]];
    const P = (s, y, o = 0) => [d[0] * s + k[0] * o, y, d[1] * s + k[1] * o], slat = new MeshBatch(), a = 0.16, b = l - 0.16, h = H - 0.25;
    const line = (p, q, r) => slat.bar(V(...p), V(...q), r, r, PEARL, 4);
    line(P(a, 0.25), P(b, 0.25), 0.045); line(P(a, H), P(b, H), 0.045); line(P(a, 0.25), P(a, H), 0.045); line(P(b, 0.25), P(b, H), 0.045);
    for (let s = -h; s < b - a; s += lite ? 0.42 : 0.3) for (const f of [1, -1]) {   // the diagonal lattice, cut to the frame
      const lo = Math.max(0, -s), hi = Math.min(h, b - a - s); if (hi - lo < 0.05) continue; const X = (t) => (f > 0 ? a + s + t : b - s - t); line(P(X(lo), 0.25 + lo, f * 0.012), P(X(hi), 0.25 + hi, f * 0.012), 0.016);
    }
    B.pearl.add(slat.build(), M, null);
    // climbers on the inner side, thicker at the foot and in the middle
    for (let i = 0, n = Math.round(560 * S); i < n; i++) {
      const s = a + 0.35 + rnd() * (b - a - 0.7), x = (s - a) / (b - a), y = 0.05 + Math.pow(rnd(), 1.25) * (1.3 + 1.0 * Math.sin(x * 9 + e[0]) ** 2), o = 0.06 + rnd() * 0.24 * (1.1 - y / H), c = x < 0.34 ? PINK : x < 0.67 ? WHITE.concat(PINK) : MAGENTA;
      if (rnd() < 0.6) L.disc(P(s, y, o), norm([k[0] + (rnd() - 0.5) * 0.7, 0.2, k[1] + (rnd() - 0.5) * 0.7]), 0.32, rnd() * 6.283, CELL.blob, mulc(LEAFY, 0.75 + rnd() * 0.7), 0.3);
      L.disc(P(s + rnd() * 0.1, y, o + 0.06), norm([k[0] + (rnd() - 0.5) * 0.7, 0.25, k[1] + (rnd() - 0.5) * 0.7]), 0.13 + rnd() * 0.06, rnd() * 6.283, CELL.rose, mulc(pick(c, rnd), 0.88 + rnd() * 0.24), 0.3);
    }
  }
}

// keep: circles of the bed left as turf [x, y, r], plan metres.
export const INSTALLATIONS = [
  { kind: 'palette', build: palette, planter: 'P31', p: [92.05, 33.56], keep: [[91.4, 34.6, 0.9], [92, 33.4, 1], [92.8, 32.4, 0.9], [93.8, 31.1, 0.7]], pick: [2.3, 1.7] },
  { kind: 'turtle', build: turtle, planter: 'P15', p: [-51.97, 22.95], keep: [[-52.6, 24.2, 1.9], [-51.95, 22.8, 2.1], [-51.2, 21.3, 1.8]], pick: [1, 1.9] },
  { kind: 'peacock', build: peacock, planter: 'P20', p: [8.1, 46.56], keep: [[8.3, 46.56, 1.7], [8.1, 48, 1], [8.1, 45.1, 1]], pick: [1.6, 1.6] },
  { kind: 'hummingbird', build: hummingbird, planter: 'P24', p: [32.52, 57.9], keep: [[32.55, 57.98, 1.4], [34.4, 59.6, 1.2]], pick: [1.6, 1.5] },
  { kind: 'tap', build: tap, planter: 'P21', p: [-18.92, 56.95], keep: [[-18.9, 56.9, 2], [-16.3, 56, 1.5], [-21, 56.6, 0.6]], pick: [1.2, 1.8] },
  { kind: 'rabbit', build: rabbit, planter: 'P20', p: [-44, 44.55], keep: [[-44, 44.55, 1.5]], pick: [0.7, 1.1] },
  { kind: 'bag', build: bag, planter: 'P20', p: [-21.7, 39.05], keep: [[-21.6, 38.8, 1.9]], pick: [1, 1.4] },
  { kind: 'bed', build: bed, planter: 'P38', p: [92.23, 82.08], keep: [[92.9, 83.2, 1.3], [92.2, 82, 1.2], [91.5, 80.8, 1.3], [89.2, 79.74, 0.9]], pick: [0.9, 1.5] },
  { kind: 'trellis', build: trellis, planter: 'P30', p: [72.75, 34.4], keep: [[72.9, 33.6, 0.9], [73, 32.2, 0.9], [73.7, 34.4, 0.9], [75, 34.5, 0.9]], pick: [1.2, 1.2] },
];
