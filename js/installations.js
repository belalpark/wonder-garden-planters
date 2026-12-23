// The art installations known only from the as-built drawing, where their layer (Sela_Arch_Schematic) holds a
// detailed line drawing of each from above. Outlines, places and directions follow those lines (about +-0.1 m).
// The drawing gives no heights, colours or names. Those follow the set of reference images that belal had generated
// from the line drawings on 23 Dec 2026 (39 views): they are a design guess, not photos of what was built. Where an
// image and the drawing disagree in plan, the drawing is followed. Names are read from the outlines.
//   AI02 P03 watering can and wheelbarrow   AI13 P14 garden fork and trowel   G01 entrance gate
//   AI08 P31 painter's palette and brush (a site photo, 7825a418, shows the palette's left edge)
//   AI12 P15 turtle            AI15 P20 peacock           AI05 P24 hummingbird at a flower
//   AI04 P21 water tap over a tub of flowers, with a small flowered figure read as a lying puppy (not certain)
//   AI06 P20 rabbit in bushes  AI11 P20 open garden bag round the tree   AI09 P38 flower bed and bedside table
//   AI07 P30 two flowered trellises
//   AI01 beside P09: two blocks joined by a bar. What it portrays is not known; shown as the image guesses it.
// Every frame: origin at the plan point `p`, +x to plan east, +z to plan south, y up from the bed (or the paving).
import * as THREE from 'three';
import { mulberry32 } from './geo.js?v=560248f2fa';
import { MeshBatch } from './batch.js?v=560248f2fa';
import { V, col, grid, norm, pick, Local } from './sculpt_kit.js?v=560248f2fa';

const PEARL = col('#eadabb'), SHADE = col('#cfbd99'), GOLD = col('#e2ae4c'), DARK = col('#4a2a1d'), WOOD = col('#7a4526'), GREEN = col('#25401f'), SOIL = col('#1f2a17'), INK = col('#120e0c');
// The cells of img/art/posy.webp (tools/sculptures/bake_cards.py).
const [RED, PINK, WHITE, BLUE, PURPLE, CORAL, ROSES, BLUSH, CRIMSON, IVORY, MAGENTA, BUSH_A, VINE, TRAIL, LAVENDER, BUSH_B] = Array.from({ length: 16 }, (_, i) => i);
const BUSH = [BUSH_A, BUSH_B], leafy = (c) => c >= BUSH_A;
// What a flowered surface shows between the clusters: their own colour, in shade.
const UNDER = ['#80121a', '#a56074', '#aaa18e', '#59647f', '#6b3c72', '#aa514a', '#97605d', '#ad7675', '#751a24', '#877d5a', '#8b2e40'].map(col);
// Places in img/art/paint.webp: x, y, w, h of 1024.
const PAINT = { roses: [0, 0, 512, 424], lilacs: [512, 0, 512, 400], spray: [0, 440, 174, 500], garland: [176, 432, 512, 156], head: [176, 592, 384, 154], foot: [176, 750, 384, 140], leaf: [566, 592, 74, 114],
  sprig: [646, 592, 144, 174], posy: [692, 404, 200, 198], stem: [900, 404, 110, 212], chest: [566, 770, 145, 238] };
const paintUV = (n, u, v) => { const [x, y, w, h] = PAINT[n]; return [(x + 1 + u * (w - 2)) / 1024, 1 - (y + h - 1 - v * (h - 2)) / 1024]; };

/* ---------- parts ---------- */
const at = (x, y, z, yaw = 0, pitch = 0, roll = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), V(1, 1, 1));
// A surface point function of an ellipsoid, for u round it and v from e0 to pole.
function ell(m, rx, ry, rz, e0 = -Math.PI / 2, mod) {
  const q = V();
  return (u, v) => { const a = u * 6.2832, e = e0 + v * (Math.PI / 2 - e0), k = mod ? mod(a, e) : 1; q.set(Math.sin(a) * Math.cos(e) * rx * k, Math.sin(e) * ry, Math.cos(a) * Math.cos(e) * rz * k).applyMatrix4(m); return [q.x, q.y, q.z]; };
}
const solid = (B, k, M, fn, c, nu = 24, nv = 12) => B[k].add(grid(nu, nv, (u, v) => [...fn(u, v), u, v], true), M, c);
const ball = (B, k, M, m, rx, ry, rz, c, nu, nv) => solid(B, k, M, ell(m, rx, ry, rz), c, nu, nv);
const box = (B, k, M, x, y, z, w, h, d, c) => B[k].add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), M, c);
function tube(B, k, M, pts, r, c, lite, closed = false, per = 6) {
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), closed), Math.ceil(pts.length * (lite ? per / 2 : per)), r, lite ? 6 : 10, closed); B[k].add(g, M, c); g.dispose();
}
const bar = (B, k, M, a, b, r0, r1, c, n = 10) => { const P = new MeshBatch(); P.bar(V(...a), V(...b), r0, r1, c, n, [1, 2]); B[k].add(P.build(), M, null); };
// A round limb along a line of points with a radius at each: a surface function. ref: a direction its curve stays square to.
function limb(pts, rads, ref = [0, 0, 1], flat = 1) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), r = new THREE.CatmullRomCurve3(rads.map((q, i) => V(q, i, 0))), z = V(...ref), n = 24, F = [];
  for (let i = 0; i <= n; i++) { const p = c.getPoint(i / n), T = c.getTangent(i / n), N = V().crossVectors(z, T).normalize(); F.push([p, N, V().crossVectors(T, N).normalize(), r.getPoint(i / n).x]); }
  return (u, v) => {
    const s = Math.min(1, Math.max(0, v)) * n, i = Math.min(n - 1, Math.floor(s)), k = s - i, a = u * 6.2832, A = F[i], D = F[i + 1], rr = A[3] + (D[3] - A[3]) * k, x = Math.cos(a) * rr, y = Math.sin(a) * rr * flat;
    const g = (q) => { const f = (j) => A[j][q] + (D[j][q] - A[j][q]) * k; return f(0) + f(1) * x + f(2) * y; }; return [g('x'), g('y'), g('z')];
  };
}
// The outward normal of a surface function.
function out(fn, u, v) {
  const E = 0.004, s = v > 1 - 2 * E ? -1 : 1, p = fn(u, v), a = fn(u + E, v), b = fn(u, v + E * s), d = [a[0] - p[0], a[1] - p[1], a[2] - p[2]], e = [(b[0] - p[0]) * s, (b[1] - p[1]) * s, (b[2] - p[2]) * s];
  return norm([d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]]);
}
// A painted motif lying on part of a surface. The motif reads left to right for rising u.
function deco(B, M, fn, name, u0, u1, v0, v1, off = 0.012, nu = 8, nv = 8) {
  B.paint.add(grid(nu, nv, (a, b) => { const u = u0 + a * (u1 - u0), v = v0 + b * (v1 - v0), p = fn(u, v), n = out(fn, (u % 1 + 1) % 1, v); return [p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off, ...paintUV(name, a, b)]; }), M, col(0xffffff));
}
// The same on a flat face: centre c, unit vectors to its right and its up.
const decal = (B, M, name, c, r, up, w, h) => deco(B, M, (u, v) => [0, 1, 2].map((i) => c[i] + r[i] * (u - 0.5) * w + up[i] * (v - 0.5) * h), name, 0, 1, 0, 1, 0, 1, 1);
// Where on a limb (its u) a direction points, at height v.
function facing(fn, d, v) { let b = 0, m = -9; for (let i = 0; i < 48; i++) { const n = out(fn, i / 48, v), k = n[0] * d[0] + n[1] * d[1] + n[2] * d[2]; if (k > m) { m = k; b = i / 48; } } return b; }
const shade = (rnd, k = 1) => { const q = (0.86 + rnd() * 0.24) * k; return [q, q, q]; };
// Flower clusters laid evenly over a surface. cells: a list, or a function of the place giving a cell or null.
// o: size (m), v0, v1, u0, u1, more (how many layers deep), lift.
function cover(L, fn, cells, rnd, o = {}) {
  const size = (o.size || 0.3) * (L.lite ? 1.18 : 1), nu = 16, nv = 10, u0 = o.u0 || 0, u1 = o.u1 ?? 1, v0 = o.v0 || 0, v1 = o.v1 ?? 0.995, cum = []; let sum = 0;
  const P = (i, j) => fn(u0 + (u1 - u0) * i / nu, v0 + (v1 - v0) * j / nv);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1), e = V(c[0] - a[0], c[1] - a[1], c[2] - a[2]), f = V(d[0] - b[0], d[1] - b[1], d[2] - b[2]); sum += e.cross(f).length() / 2; cum.push(sum); }
  const n = Math.max(3, Math.round(sum * L.s * L.s * (o.more || 3.2) * (L.lite ? 0.8 : 1) / (size * size * 0.62)));
  for (let q = 0, k = 0; q < n; q++) {
    const t = (q + rnd()) / n * sum; while (cum[k] < t && k < cum.length - 1) k++;
    const u = u0 + (u1 - u0) * (k % nu + rnd()) / nu, v = Math.min(0.995, v0 + (v1 - v0) * (Math.floor(k / nu) + rnd()) / nv), p = fn(u, v), c = typeof cells === 'function' ? cells(p, u, v) : pick(cells, rnd);
    if (c === null || c === undefined) continue;
    const m = out(fn, u, v), h = (o.lift ?? 0.02) + rnd() * size * 0.12, w = o.wild ?? 0.45;
    L.disc([p[0] + m[0] * h, p[1] + m[1] * h, p[2] + m[2] * h], norm([m[0] + (rnd() - 0.5) * w, m[1] + (rnd() - 0.5) * w, m[2] + (rnd() - 0.5) * w]), size * (0.8 + rnd() * 0.4), leafy(c) ? Math.PI + (rnd() - 0.5) * 0.5 : rnd() * 6.283, c, shade(rnd, o.k), 0.2);
  }
}
// A solid part covered in flowers.
function flowered(B, M, L, fn, cells, rnd, o = {}) { const c = typeof cells === 'function' ? o.under : cells[0]; solid(B, 'cloth', M, fn, leafy(c) ? SOIL : UNDER[c], o.nu || 18, o.nv || 10); cover(L, fn, cells, rnd, o); }
// A leafy bush in flower.
function bush(B, M, L, x, z, r, rnd, cells = BUSH, h = r * 0.9, y = 0) {
  const f = ell(at(x, y + h * 0.35, z), r * 0.86, h * 0.7, r * 0.86); solid(B, 'cloth', M, f, SOIL, 10, 6); cover(L, f, cells, rnd, { size: Math.max(0.26, r * 1.05), more: 3, v0: 0.2, lift: 0 });
}
// A hanging strand of small flowers from p, h long, facing n.
function strand(L, p, h, n, rnd, w = 0.42) {
  const s = norm([n[2], 0, -n[0]]);
  for (const k of L.lite ? [0] : [-0.5, 0.45]) { const q = [s[0] * Math.cos(k) + n[0] * Math.sin(k), 0, s[2] * Math.cos(k) + n[2] * Math.sin(k)], o = 0.03 + Math.abs(k) * 0.05; L.card([p[0] + n[0] * o, p[1] - h, p[2] + n[2] * o], [0, 1, 0], q, h * w, h, TRAIL, shade(rnd), shade(rnd), 0.1, n); }
}
// Lavender standing out of a bed.
const lavender = (L, p, h, rnd) => { for (let i = 0; i < 3; i++) { const a = i * 1.05 + rnd(); L.card(p, norm([(rnd() - 0.5) * 0.2, 1, (rnd() - 0.5) * 0.2]), [Math.cos(a), 0, Math.sin(a)], h * 1.2, h, LAVENDER, shade(rnd), shade(rnd), 0.4, [Math.sin(a) * 0.4, 0.6, Math.cos(a) * 0.4]); } };
// A flat rounded feather, both faces coloured, on a slightly larger gold one that shows as its edge.
function feather(B, M, root, tip, w, n, c, lite, bow = 0) {
  const d = [0, 1, 2].map((i) => tip[i] - root[i]), l = Math.hypot(...d), t = d.map((q) => q / l), s = norm([t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]]), nv = lite ? 4 : 7;
  const half = (v) => w * Math.min(1, 0.35 + v * 1.6) * (v > 0.6 ? Math.sqrt(Math.max(0, 1 - ((v - 0.6) / 0.4) ** 2)) : 1);
  const leaf = (k, col3, side, o, e) => B[k].add(grid(lite ? 1 : 2, nv, (u, v) => { const q = (u * 2 - 1) * side * Math.max(0, half(v) - e), y = v * (l - e), z = o * side + bow * Math.sin(v * 3.1) - q * q * 0.6 / w * 0.3; return [0, 1, 2].map((i) => root[i] + t[i] * y + s[i] * q + n[i] * z).concat([u, v]); }), M, col3);
  for (const side of [1, -1]) { leaf('brass', GOLD, side, 0.004, 0); leaf('pearl', c, side, 0.012, Math.min(0.016, w * 0.2)); }
}
// Colours a grid by place.
function tinted(g, fn) { const P = g.attributes.uv, c = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { const q = fn(P.getX(i), P.getY(i)); c.set([q.r, q.g, q.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
const post = (B, M, x, z, h, r, lite, y0 = -0.1) => { bar(B, 'brass', M, [x, y0, z], [x, h, z], r, r, GOLD, lite ? 8 : 14); bar(B, 'brass', M, [x, h - 0.03, z], [x, h + 0.02, z], r * 1.35, r * 1.35, GOLD, 12); ball(B, 'brass', M, at(x, h + r * 1.55, z), r * 1.65, r * 1.65, r * 1.65, GOLD, lite ? 10 : 16, lite ? 7 : 10); };
const cards = (B, W, lite) => { const L = new Local(B.posy, W); L.lite = lite; return L; };

/* ---------- the installations ---------- */
function palette(M, B, lite) {
  const rnd = mulberry32(801), W = at(0, 0, 0, Math.atan2(-0.85, 0.528)).premultiply(M), L = cards(B, W, lite), k = 0.00385;   // +z: the painted side
  // outline and circles read off the front image, which has the drawing's 4.3 m width
  const X = (x) => (x - 663) * k, Y = (y) => (946 - y) * k;
  const rim = [[663, 44], [760, 50], [870, 75], [960, 110], [1040, 158], [1110, 215], [1165, 280], [1203, 345], [1219, 410], [1220, 455], [1207, 505], [1175, 553], [1135, 590], [1085, 623], [1048, 662], [1020, 705], [985, 757], [940, 798], [880, 832], [800, 860], [700, 878], [600, 883], [510, 877], [420, 855], [330, 812], [250, 755], [185, 685], [140, 605], [113, 520], [106, 435], [118, 350], [150, 270], [205, 195], [285, 130], [380, 85], [480, 58], [570, 46]].map(([x, y]) => V(X(x), Y(y), 0)).reverse();
  const curve = new THREE.CatmullRomCurve3(rim, true), N = lite ? 60 : 120, edge = (e) => Array.from({ length: N }, (_, i) => { const p = curve.getPoint(i / N), t = curve.getTangent(i / N); return [p.x - t.y * e, p.y + t.x * e]; });
  const slab = (e, d, key, c, z) => B[key].add(new THREE.ExtrudeGeometry(new THREE.Shape(edge(e).map((p) => new THREE.Vector2(...p))), { depth: d, bevelEnabled: false }).translate(0, 0, z), W, c);
  slab(0.01, 0.2, 'brass', GOLD, -0.12); slab(0.16, 0.025, 'pearl', col('#f3ebe0'), 0.075);
  tube(B, 'brass', W, edge(0.085).filter((_, i) => i % 2 === 0).map((p) => [p[0], p[1], 0.07]), 0.085, GOLD, lite, true, 2);
  for (const [x, y, r, c] of [[423, 288, 132, RED], [706, 258, 126, PINK], [967, 287, 117, WHITE], [365, 605, 137, BLUE], [648, 603, 130, PURPLE], [907, 575, 121, CORAL]]) {
    const q = r * k, f = ell(at(X(x), Y(y), 0.08, 0, Math.PI / 2), q - 0.02, 0.2, q - 0.02, 0);
    B.brass.add(new THREE.TorusGeometry(q, 0.035, 8, lite ? 24 : 40).translate(X(x), Y(y), 0.11), W, GOLD); flowered(B, W, L, f, [c], rnd, { size: 0.4, nv: 5, wild: 0.4, v0: 0.05, more: 3.6 });
  }
  for (const [x, y, n, h] of [[243, 367, 'leaf', 112], [1096, 449, 'sprig', 176]]) decal(B, W, n, [X(x), Y(y), 0.104], [1, 0, 0], [0, 1, 0], h * k * PAINT[n][2] / PAINT[n][3] * 1.0, h * k);
  for (const [a, b] of [[[262, 690], [172, 975]], [[900, 790], [960, 975]]]) bar(B, 'grain', W, [X(b[0]), Y(b[1]), -0.02], [X(a[0]), Y(a[1]), -0.17], 0.06, 0.07, WOOD);
  bar(B, 'grain', W, [X(575), -0.1, -0.75], [X(575), Y(760), -0.16], 0.06, 0.07, WOOD);
  // the brush beside its right end, the ball of flowers where the drawing has it
  const tip = [2.84, 2.52, -0.24], butt = [2.02, -0.1, -0.08], on = (t) => butt.map((q, i) => q + (tip[i] - q) * t);
  bar(B, 'grain', W, on(0), on(0.7), 0.035, 0.115, WOOD, 14); bar(B, 'brass', W, on(0.69), on(0.89), 0.12, 0.2, GOLD, 16);
  for (const t of [0.7, 0.735]) bar(B, 'brass', W, on(t), on(t + 0.025), 0.15, 0.15, GOLD, 16);
  flowered(B, W, L, ell(at(tip[0] + 0.12, tip[1] + 0.25, tip[2]), 0.39, 0.39, 0.39), [ROSES], rnd, { size: 0.36 });
}

function turtle(M, B, lite) {
  const rnd = mulberry32(802), yaw = Math.atan2(-0.55, -0.835), W = at(0, 0, 0, yaw).scale(V(0.87, 0.9, 0.87)).premultiply(M), L = cards(B, W, lite), nu = lite ? 28 : 44;   // +z: the head
  const y0 = 0.78, dome = ell(at(0, y0, 0), 1.44, 1.26, 2.07, 0); solid(B, 'cloth', W, dome, UNDER[CRIMSON], nu, 14);
  // the scalloped rim: 24 dished scutes edged in gold
  const lobes = (a) => 1 + 0.045 * Math.abs(Math.sin(a * 12)), rim = (a, k, y) => [Math.sin(a) * 1.68 * k * lobes(a), y0 + y, Math.cos(a) * 2.32 * k * lobes(a)];
  B.pearl.add(grid(lite ? 72 : 144, 4, (u, v) => { const a = u * 6.2832, q = 0.84 + 0.16 * (1 - v); return [...rim(a, q, 0.1 * v * v - 0.1 * (1 - v)), u, v]; }, true), W, PEARL);
  B.pearl.add(grid(lite ? 72 : 144, 2, (u, v) => { const a = u * 6.2832; return [...rim(a, 0.72 + 0.28 * v, -0.2 + 0.1 * v), u, v]; }, true), W, SHADE);
  const line = []; for (let i = 0; i < 192; i++) line.push(rim(i / 192 * 6.2832, 1, -0.1)); tube(B, 'brass', W, line, 0.045, GOLD, lite, true, 1.5);
  for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832; bar(B, 'brass', W, rim(a, 1, -0.09), rim(a, 0.85, 0.1), 0.026, 0.02, GOLD, 5); }
  ball(B, 'pearl', W, at(0, 0.72, 0), 1.36, 0.36, 1.95, PEARL, 28, 10);
  // the plates of the shell: cells round these seeds, in the dome's own map (0 at its top, 1 at its foot)
  const pt = (x, z, o = 0) => { const r = Math.min(1, Math.hypot(x, z)), a = Math.atan2(x, z), e = (1 - r) * Math.PI / 2, k = 1 + o; return [Math.sin(a) * Math.cos(e) * 1.44 * k, y0 + Math.sin(e) * 1.26 * k, Math.cos(a) * Math.cos(e) * 2.07 * k]; };
  const seeds = [[0, 0.62, WHITE], [0, 0.2, PURPLE], [0, -0.22, BLUSH], [0, -0.64, CRIMSON]];
  for (const s of [-1, 1]) seeds.push([s * 0.47, 0.42, CRIMSON], [s * 0.5, -0.02, BLUSH], [s * 0.47, -0.45, WHITE], [s * 0.42, 0.82, BLUSH], [s * 0.86, 0.3, WHITE], [s * 0.9, -0.12, PURPLE], [s * 0.8, -0.52, BLUSH], [s * 0.35, -0.93, PURPLE], [s * 0.78, 0.66, PURPLE]);
  seeds.forEach((s, i) => {
    let P = Array.from({ length: 48 }, (_, j) => [Math.sin(j / 48 * 6.2832) * 0.97, Math.cos(j / 48 * 6.2832) * 0.97, -1]);   // third: the neighbour across the side that starts here
    seeds.forEach((q, j) => {
      if (j === i) return; const n = [q[0] - s[0], q[1] - s[1]], m = (q[0] ** 2 + q[1] ** 2 - s[0] ** 2 - s[1] ** 2) / 2, f = (p) => p[0] * n[0] + p[1] * n[1] - m, R = [];
      P.forEach((a, h) => { const b = P[(h + 1) % P.length], fa = f(a), fb = f(b), x = () => { const t = fa / (fa - fb); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }; if (fa <= 0) R.push(a); if (fa <= 0 && fb > 0) R.push([...x(), j]); else if (fa > 0 && fb <= 0) R.push([...x(), a[2]]); }); P = R;
    });
    P.forEach((a, h) => { const b = P[(h + 1) % P.length]; if (a[2] < i && a[2] >= 0) return; const n = a[2] < 0 ? 1 : 3; for (let q = 0; q < n; q++) { const g = (t) => pt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0.012); bar(B, 'brass', W, g(q / n), g((q + 1) / n), 0.04, 0.04, GOLD, 6); } });
    // clusters inside the plate, clear of the seams
    let A = 0; P.forEach((a, h) => { const b = P[(h + 1) % P.length]; A += (a[0] * b[1] - b[0] * a[1]) / 2; });
    const size = lite ? 0.3 : 0.25, n = Math.round(Math.abs(A) * 21 / (size * size)); let c = 0;
    for (let g = 0; g < n * 20 && c < n; g++) {
      const x = s[0] + (rnd() - 0.5) * 1.1, z = s[1] + (rnd() - 0.5) * 1.1; let d = 9;
      P.forEach((a, h) => { const b = P[(h + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; d = Math.min(d, Math.abs((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) / l); }); if (seeds.some((q) => q !== s && Math.hypot(x - q[0], z - q[1]) < Math.hypot(x - s[0], z - s[1])) || Math.hypot(x, z) > 0.97 || d < 0.042) continue;
      const p = pt(x, z, 0.022 + 0.03 * Math.min(1, d / 0.15) + rnd() * 0.012), m = norm([p[0] / 1.44 ** 2, (p[1] - y0) / 1.26 ** 2, p[2] / 2.07 ** 2]);
      L.disc(p, norm([m[0] + (rnd() - 0.5) * 0.35, m[1] + (rnd() - 0.5) * 0.35, m[2] + (rnd() - 0.5) * 0.35]), size * (0.85 + rnd() * 0.3), rnd() * 6.283, s[2], shade(rnd, 1.05), 0.15); c++;
    }
  });
  // neck and head, raised and turned a little to one side
  const neck = limb([[0.02, 0.78, 1.5], [0.14, 0.95, 2.05], [0.26, 1.28, 2.45], [0.33, 1.62, 2.72]], [0.52, 0.42, 0.33, 0.29], [1, 0, 0]); solid(B, 'pearl', W, neck, PEARL, 26, 14);
  const hm = at(0.36, 1.72, 2.88, 0.2, 0.08); ball(B, 'pearl', W, hm, 0.36, 0.33, 0.46, PEARL, 26, 16);
  const on = (x, y, z) => { const q = V(x, y, z).applyMatrix4(hm); return [q.x, q.y, q.z]; };
  ball(B, 'pearl', W, at(...on(0, -0.06, 0.24), 0.2, 0.05), 0.29, 0.24, 0.28, PEARL, 22, 12);
  tube(B, 'cloth', W, [-1, -0.7, -0.35, 0, 0.35, 0.7, 1].map((t) => on(Math.sin(t * 1.3) * 0.303, -0.1 + 0.035 * t * t, 0.225 + Math.cos(t * 1.3) * 0.29)), 0.011, col('#6b5437'), lite);
  for (const s of [-1, 1]) {
    ball(B, 'pearl', W, at(...on(s * 0.285, 0.1, 0.13)), 0.085, 0.095, 0.1, PEARL, 12, 8); ball(B, 'pearl', W, at(...on(s * 0.315, 0.105, 0.15)), 0.068, 0.076, 0.076, INK, 14, 10); ball(B, 'pearl', W, at(...on(s * 0.07, 0.03, 0.5)), 0.018, 0.016, 0.02, INK, 6, 4);
    const a = facing(neck, norm([s, 0.1, 0.45]), 0.5); deco(B, W, neck, 'spray', a - 0.1, a + 0.1, 0.08, 0.98);
  }
  deco(B, W, neck, 'stem', facing(neck, [0, -0.3, 1], 0.6) - 0.07, facing(neck, [0, -0.3, 1], 0.6) + 0.07, 0.3, 0.95);
  for (const [x, z, y] of [[1.3, 1.65, 0.7], [-1.3, 1.65, -0.7], [1.25, -1.6, 2.4], [-1.25, -1.6, -2.4]]) {
    const f = limb([[x * 0.62, 0.95, z * 0.8], [x * 0.88, 0.72, z * 0.93], [x, 0.36, z], [x * 1.02, 0.02, z * 1.01]], [0.36, 0.41, 0.35, 0.37], norm([z, 0, -x])); solid(B, 'pearl', W, f, PEARL, 22, 12);
    const m = at(x * 1.02, 0.12, z * 1.01, y); ball(B, 'pearl', W, m, 0.36, 0.2, 0.44, PEARL, 18, 8);
    for (let i = -1; i <= 1; i++) { const p = V(i * 0.2, -0.02, 0.38 - 0.05 * i * i).applyMatrix4(m); ball(B, 'brass', W, at(p.x, p.y, p.z, y), 0.09, 0.105, 0.11, GOLD, 10, 8); }
    for (const d of [norm([x, 0, z * 0.2]), norm([x * 0.25, 0, z])]) { const a = facing(f, d, 0.62), r = a + 0.13, l = a - 0.13, up = f(a, 0.9)[1] > f(a, 0.4)[1]; deco(B, W, f, 'posy', up ? l : r, up ? r : l, up ? 0.3 : 0.92, up ? 0.92 : 0.3, 0.012); }
  }
  bar(B, 'pearl', W, [0, 0.72, -2.05], [0, 0.86, -2.62], 0.16, 0.015, PEARL, 12);
}

function peacock(M, B, lite) {
  const rnd = mulberry32(803), L = cards(B, M, lite), cy = 0.75, a0 = -0.28, a1 = Math.PI + 0.28;   // faces east (+x)
  // The open tail: flat layers one before the other, as wide as the drawing has them, each a bank of flowers of one
  // colour with a scalloped gold edge. The coral band has no layer of its own in the drawing: it lies on the white one.
  const fans = [[0.015, 2.4, 2.3, 11, PURPLE, 1], [0.07, 2.2, 1.84, 11, PINK, 1], [0.125, 1.8, 1.44, 9, WHITE, 1], [0.165, 1.3, 1.06, 9, CORAL, 0], [0.19, 0.82, 0.76, 7, MAGENTA, 1]];
  const at2 = (f, a, k = 1) => { const n = f[3], w = 0.92 + 0.08 * Math.pow(Math.abs(Math.sin((a - a0) / (a1 - a0) * n * Math.PI)), 0.7); return [Math.cos(a) * f[1] * w * k, cy + Math.sin(a) * f[2] * w * k]; };
  fans.forEach((f, li) => {
    const N = f[3] * (lite ? 6 : 10), line = []; for (let i = 0; i <= N; i++) line.push(at2(f, a0 + (a1 - a0) * i / N));
    if (f[5]) { const sh = new THREE.Shape(); sh.moveTo(line[0][0], 0.02); line.forEach((p) => sh.lineTo(...p)); sh.lineTo(line[N][0], 0.02); sh.closePath(); B.cloth.add(new THREE.ExtrudeGeometry(sh, { depth: 0.045, bevelEnabled: false }).rotateY(Math.PI / 2).translate(f[0] - 0.03, 0, 0), M, UNDER[f[4]]); }
    tube(B, 'brass', M, line.map((p) => [f[0] + 0.03, p[1], -p[0]]), 0.034, GOLD, lite, false, 2);
    const g = fans[li + 1], size = 0.32 * (lite ? 1.18 : 1); let area = 1.75 * f[1] * f[2] - (g ? 1.75 * g[1] * g[2] : 0), n = Math.round(area * 3.4 * (lite ? 0.8 : 1) / (size * size * 0.62));
    for (let i = 0; i < n; i++) {
      const a = a0 + (a1 - a0) * (i + rnd()) / n, lo = g ? (g[1] * g[2] / Math.hypot(g[2] * Math.cos(a), g[1] * Math.sin(a))) / (f[1] * f[2] / Math.hypot(f[2] * Math.cos(a), f[1] * Math.sin(a))) * 0.96 : 0, r = Math.sqrt(lo * lo + (0.88 - lo * lo) * rnd()), p = at2(f, a, r);
      L.disc([f[0] + 0.04 + rnd() * 0.04, Math.max(0.14, p[1]), -p[0]], norm([1, (rnd() - 0.5) * 0.5 + 0.1, (rnd() - 0.5) * 0.5]), size * (0.8 + rnd() * 0.35), rnd() * 6.283, f[4], shade(rnd), 0.1);
    }
    const wo = f[1] * 0.93, wi = g ? g[1] * 0.9 : 0, m = Math.round((wo - wi) * 2 * 0.75 * 3.4 * (lite ? 0.8 : 1) / (size * size * 0.62));   // and straight down to the ground
    for (let i = 0; i < m; i++) L.disc([f[0] + 0.04 + rnd() * 0.04, 0.12 + 0.72 * rnd(), (i % 2 ? 1 : -1) * (wi + (wo - wi) * rnd())], norm([1, (rnd() - 0.5) * 0.5 + 0.1, (rnd() - 0.5) * 0.5]), size * (0.8 + rnd() * 0.35), rnd() * 6.283, f[4], shade(rnd), 0.1);
  });
  for (let i = 0; i < 9; i++) {                                          // the gold eyes of the feathers
    const a = 0.02 + (Math.PI - 0.04) * i / 8, p = at2(fans[0], a, 0.86), q = [fans[1][1] * Math.cos(a) * 0.97, cy + fans[1][2] * Math.sin(a) * 0.97], t = Math.atan2(p[0] - q[0], p[1] - q[1]), m = at(0.14, p[1], -p[0], 0, t);
    bar(B, 'brass', M, [0.12, q[1], -q[0]], [0.13, p[1], -p[0]], 0.02, 0.02, GOLD, 6);
    ball(B, 'brass', M, m, 0.03, 0.2, 0.125, GOLD, 14, 10); ball(B, 'brass', M, at(0.155, p[1], -p[0], 0, t), 0.03, 0.14, 0.085, col('#f0c56a'), 12, 8); ball(B, 'pearl', M, at(0.17, p[1], -p[0], 0, t), 0.028, 0.08, 0.045, col('#0d4a3c'), 10, 8);
  }
  for (let i = 0; i < 9; i++) cover(L, ell(at(0.12, 0.12, -2 + i * 0.5), 0.12, 0.14, 0.3), [ROSES, VINE, PINK], rnd, { size: 0.26 });   // flowers along its foot
  // the bird, cream with gold-edged wings folded at its sides
  const body = ell(at(0.72, 1.08, 0, 0, 0, 0.42), 0.74, 0.47, 0.46); solid(B, 'pearl', M, body, PEARL, 30, 18);
  const neck = limb([[0.98, 1.2, 0], [1.24, 1.5, 0], [1.31, 1.88, 0], [1.42, 2.24, 0]], [0.38, 0.23, 0.135, 0.12], [0, 0, 1]); solid(B, 'pearl', M, neck, PEARL, 22, 16);
  ball(B, 'pearl', M, at(1.47, 2.28, 0), 0.2, 0.165, 0.15, PEARL, 18, 12); bar(B, 'brass', M, [1.6, 2.28, 0], [1.85, 2.2, 0], 0.07, 0.012, GOLD, 10);
  for (const z of [-1, 1]) {
    ball(B, 'brass', M, at(1.545, 2.32, z * 0.118), 0.045, 0.036, 0.03, GOLD, 10, 6); ball(B, 'pearl', M, at(1.555, 2.32, z * 0.13), 0.032, 0.028, 0.03, INK, 8, 6);
    const n = norm([0.1, 0.25, z]); for (const [k, l, w, o] of [[7, 1.12, 0.1, 0], [6, 0.78, 0.1, 0.035], [5, 0.48, 0.1, 0.07]]) for (let i = 0; i < k; i++) { const t = i / (k - 1), r = [1.08 - 0.42 * t, 1.36 + 0.06 * t, z * (0.4 + 0.05 * Math.sin(t * 3) + o)], a = 0.95 - 0.62 * t; feather(B, M, r, [r[0] - Math.cos(a) * l, r[1] - Math.sin(a) * l, r[2] + z * 0.12], w, n, PEARL, lite, 0.05); }
    bar(B, 'brass', M, [0.72, 0.02, z * 0.2], [0.74, 0.72, z * 0.2], 0.05, 0.06, GOLD, 10); for (const b of [-0.5, 0, 0.5, 3.14]) bar(B, 'brass', M, [0.72, 0.05, z * 0.2], [0.72 + Math.cos(b) * (b > 3 ? 0.13 : 0.24), 0.015, z * 0.2 + Math.sin(b) * 0.22], 0.035, 0.018, GOLD, 6);
    ball(B, 'pearl', M, at(0.74, 0.76, z * 0.2), 0.13, 0.22, 0.12, PEARL, 12, 8);
    const s = facing(neck, norm([0.5, 0, z]), 0.6); deco(B, M, neck, 'stem', s - 0.11, s + 0.11, 0.2, 0.9);
  }
  const q = facing(neck, [1, 0, 0], 0.15); deco(B, M, (u, v) => { const y = 0.86 + v * 0.62, z = -(u - 0.5) * 0.4; let x = 1.6; for (let i = 0; i < 24; i++) { x -= 0.03; const a = V(x, y, z).applyMatrix4(IB); if ((a.x / 0.74) ** 2 + (a.y / 0.47) ** 2 + (a.z / 0.46) ** 2 < 1.03) break; } return [x + 0.03, y, z]; }, 'chest', 0, 1, 0, 1, 0.012, 6, 8);
  for (let i = -2; i <= 2; i++) { const t = [1.38 + i * 0.06 - 0.04, 2.62 - Math.abs(i) * 0.04, i * 0.075]; bar(B, 'brass', M, [1.45, 2.42, 0], t, 0.01, 0.01, GOLD, 5); ball(B, 'pearl', M, at(...t), 0.045, 0.045, 0.045, col('#f3dfae'), 10, 7); }
  for (const z of [-0.2, 0, 0.2]) ball(B, 'pearl', M, at(-0.14, 0.78, z), 0.26, 0.4, 0.2, PEARL, 14, 8);   // the short tail behind, drawn
}
const IB = at(0.72, 1.08, 0, 0, 0, 0.42).invert();

function hummingbird(M, B, lite) {
  const rnd = mulberry32(804), L = cards(B, M, lite);   // origin: the flower's centre; bird toward plan north-east
  const d = V(0.76, 0, -0.65), W = at(0, 1.2, 0, Math.atan2(d.x, d.z), 0.72).premultiply(M), nu = lite ? 6 : 10, nv = lite ? 9 : 16, c0 = col('#d9566c'), c1 = col('#f0a3a8'), c2 = col('#f3e6d6');   // flower axis (y) leans to the bird
  for (let i = 0; i < 6; i++) {                                         // a lily: six petals that open wide and curl back at the tip
    const a = i * 1.0472 + 0.65, up = i % 2, L0 = 1.28;
    const fn = (u, v, o = 0) => { const w = 0.43 * Math.pow(Math.sin(Math.min(1, 0.05 + v * 0.95) * Math.PI), 0.62) * (0.45 + 0.55 * Math.min(1, v * 1.6)), s = u * 2 - 1, b = v * v * v, r = 0.07 + L0 * (v - 0.22 * b), y = 0.72 * Math.sin(Math.min(1, v * 1.25) * 1.5) - 0.75 * b + 0.13 * s * s * Math.sin(v * 3.1) + up * 0.05 - (1 - Math.abs(s)) * 0.02 + o, x = s * w; return [Math.cos(a) * r - Math.sin(a) * x, y, Math.sin(a) * r + Math.cos(a) * x, u, v]; };
    const tint = (u, v) => { const s = Math.abs(u * 2 - 1), k = Math.min(1, s * 1.15 + Math.max(0, v - 0.45) * 1.2), q = c0.clone().lerp(c1, Math.min(1, k * 1.9)); return k > 0.5 ? q.lerp(c2, (k - 0.5) * 2) : q; };
    B.satin.add(tinted(grid(nu, nv, (u, v) => { const p = fn(1 - u, v, 0.012); return p; }), tint), W, null); B.satin.add(tinted(grid(nu, nv, (u, v) => fn(u, v, -0.012)), tint), W, null);
    const e = []; for (let j = 0; j <= 12; j++) e.push(fn(0, 0.05 + j / 12 * 0.95).slice(0, 3)); for (let j = 11; j >= 0; j--) e.push(fn(1, 0.05 + j / 12 * 0.95).slice(0, 3)); tube(B, 'brass', W, e, 0.02, GOLD, lite, false, 2);
  }
  for (let i = 0; i < 8; i++) { const a = i * 0.9, r = i ? 0.24 : 0, t = [Math.cos(a) * r, 0.86 + (i % 3) * 0.05, Math.sin(a) * r]; bar(B, 'brass', W, [0, 0.05, 0], t, 0.022, 0.016, GOLD, 5); ball(B, 'brass', W, at(...t), 0.055, 0.045, 0.055, col('#e8ab3c'), 8, 6); }
  solid(B, 'cloth', M, limb([[-0.36, -0.08, 0.31], [-0.3, 0.4, 0.25], [-0.14, 0.9, 0.12], [0, 1.24, 0]], [0.13, 0.1, 0.1, 0.17], [0.65, 0, 0.76]), col('#4c7a2c'), 14, 10);
  // the bird: gold beak into the flower, body rising to the tail, wings spread north and east
  const head = [1.37, 2.42, -1.21], tail = [2.28, 2.6, -1.97], Y = Math.atan2(head[0] - tail[0], head[2] - tail[2]), hm = at(...head, Y);
  bar(B, 'brass', M, [0.5, 1.9, -0.5], head, 0.016, 0.055, GOLD, 10);
  const teal = [col('#14705a'), col('#1c8a6c'), col('#0f5a48')]; ball(B, 'pearl', M, hm, 0.25, 0.245, 0.29, teal[2], 20, 14);
  const skull = ell(hm, 0.255, 0.25, 0.3), k = lite ? 30 : 64;
  for (let i = 0; i < k; i++) { const u = i * 0.618 % 1, v = 0.42 + 0.56 * i / k, p = skull(u, v), n = out(skull, u, v), f = V(-Math.sin(Y), 0.1, -Math.cos(Y)), g = f.dot(V(...n)); f.addScaledVector(V(...n), -g).normalize(); feather(B, M, p, [p[0] + f.x * 0.14 + n[0] * 0.03, p[1] + f.y * 0.14 + n[1] * 0.03, p[2] + f.z * 0.14 + n[2] * 0.03], 0.045, n, teal[i % 3], true); }
  const body = ell(at(1.8, 2.44, -1.56, Y, 0.16), 0.33, 0.33, 0.6); flowered(B, M, L, body, [IVORY, IVORY, WHITE], rnd, { size: 0.2, wild: 0.35, more: 3.4 });
  flowered(B, M, L, ell(at(1.52, 2.26, -1.32, Y, 0.35), 0.22, 0.17, 0.26), [CRIMSON, MAGENTA], rnd, { size: 0.17 });
  for (const s of [-1, 1]) { const e = V(s * 0.225, 0.04, 0.1).applyMatrix4(hm); ball(B, 'brass', M, at(e.x, e.y, e.z), 0.058, 0.062, 0.058, GOLD, 10, 8); const g = V(s * 0.243, 0.04, 0.108).applyMatrix4(hm); ball(B, 'pearl', M, at(g.x, g.y, g.z), 0.05, 0.054, 0.05, INK, 10, 8); }
  const back = norm([tail[0] - head[0], 0.1, tail[2] - head[2]]), side = norm([back[2], 0, -back[0]]);
  for (let i = -3; i <= 3; i++) { const s = [1.98, 2.48, -1.72], t = [0, 1, 2].map((j) => s[j] + back[j] * (0.86 - Math.abs(i) * 0.06) + side[j] * i * 0.1); feather(B, M, [s[0], s[1] - Math.abs(i) * 0.008, s[2]], t, 0.085, [0, 1, 0], i % 2 ? col('#ee9aa0') : teal[Math.abs(i) % 3], lite); }
  for (const [root, tip, chord] of [[[1.62, 2.6, -1.72], [1.52, 3.42, -2.98], [0.45, -0.72, -0.1]], [[2.0, 2.6, -1.42], [3.42, 3.42, -1.28], [0.1, -0.72, -0.45]]]) {
    const dir = [0, 1, 2].map((i) => tip[i] - root[i]), n0 = V(...dir).cross(V(...chord)).normalize(), n = [n0.x, n0.y, n0.z], rows = [[teal[0], 0.72, 0.105, 0], [col('#ec8f97'), 0.52, 0.1, 0.02], [col('#f1e7d2'), 0.32, 0.095, 0.04]], m = lite ? 8 : 11;
    for (const [c, l, w, o] of rows) for (let i = 0; i < m; i++) for (const sd of o ? [1, -1] : [1]) {
      const t = i / (m - 1), q = [0, 1, 2].map((j) => root[j] + dir[j] * (0.08 + 0.74 * t) + n[j] * o * sd), k2 = norm([0, 1, 2].map((j) => chord[j] * (1 - 0.72 * t) + dir[j] * (0.35 + 0.75 * t))), len = l * (0.78 + 0.35 * Math.sin(t * 2.6)) * 0.8;
      feather(B, M, q, [0, 1, 2].map((j) => q[j] + k2[j] * len), w, n, c, true);
    }
    const lead = limb([root, [0, 1, 2].map((i) => root[i] + dir[i] * 0.5 - chord[i] * 0.06), tip.map((p, i) => p - dir[i] * 0.1)], [0.085, 0.06, 0.025], n); solid(B, 'pearl', M, lead, col('#e9dfc6'), 10, 8); cover(L, lead, [IVORY], rnd, { size: 0.16 });
  }
  bar(B, 'cloth', M, [1.95, -0.05, -1.7], [1.84, 2.2, -1.6], 0.035, 0.035, col('#3d4a28'), 10); B.cloth.add(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 20).translate(1.95, 0.03, -1.7), M, col('#3d4a28'));   // its support: assumed
}

function tap(M, B, lite) {
  const rnd = mulberry32(805), L = cards(B, M, lite), nu = lite ? 30 : 54;   // origin: the tub's centre
  const rx = 1.42, rz = 1.2, H = 0.86, wall = (u, v) => { const a = u * 6.2832, k = 0.93 + 0.07 * v; return [Math.sin(a) * rx * k, v * H, Math.cos(a) * rz * k]; };
  B.pearl.add(grid(nu, 4, (u, v) => [...wall(u, v), u, v], true), M, PEARL);
  for (const [v, r] of [[0.06, 0.055], [0.15, 0.028], [0.9, 0.025], [0.98, 0.06]]) { const q = []; for (let i = 0; i < 24; i++) q.push(wall(i / 24, v)); tube(B, 'brass', M, q, r, GOLD, lite, true); }
  for (const a of [0, 0.25, 0.5, 0.75]) deco(B, M, wall, 'posy', a - 0.065, a + 0.065, 0.17, 0.88);
  const fill = ell(at(0, H - 0.08, 0), rx * 0.98, 0.36, rz * 0.98, 0); solid(B, 'cloth', M, fill, SOIL, 24, 6);
  cover(L, fill, [ROSES, PINK, WHITE, BLUSH, BUSH_B, VINE, ROSES], rnd, { size: 0.4, wild: 0.9, more: 2.8 }); lavender(L, [0.75, H + 0.08, 0.3], 0.4, rnd); lavender(L, [-0.6, H + 0.08, -0.5], 0.4, rnd);
  for (const [a, h] of [[-1.15, 0.85], [-0.95, 0.75], [-0.72, 0.8], [-0.5, 0.45], [0.65, 0.4], [1.3, 0.5], [2.4, 0.6], [-2.2, 0.7]]) { const p = wall(a / 6.2832 + 1, 1), n = norm([p[0], 0, p[2]]); strand(L, [p[0] + n[0] * 0.05, H + 0.1, p[2] + n[2] * 0.05], h, n, rnd); }
  // the bushes against it, where the drawing has them
  for (const [x, z, r] of [[-2.05, 0.35, 0.34], [-1.6, 0.68, 0.3], [-0.65, -1.3, 0.4], [0.75, -1.35, 0.4], [1.45, -0.65, 0.24], [1.45, 0.65, 0.24], [0.62, 1.28, 0.22]]) bush(B, M, L, x, z, r, rnd);
  // The tap: a pillar at the back of the tub, just clear of the tree's trunk that the drawing has there, and its mouth over the middle
  const x = 0.02, y = 2.35, z0 = -0.82, zm = 0.63, r = 0.17, ring = (a, b, q) => bar(B, 'brass', M, a, b, q, q, GOLD, 18);
  tube(B, 'brass', M, [[x, 0.4, z0], [x, 1.2, z0], [x, y - 0.42, z0], [x, y - 0.12, z0 + 0.1], [x, y, z0 + 0.4], [x, y, 0], [x, y, zm - 0.32], [x, y - 0.1, zm - 0.07], [x, y - 0.32, zm]], r, GOLD, lite);
  ring([x, y - 0.62, z0], [x, y - 0.5, z0], r + 0.045); ring([x, y, -0.36], [x, y, -0.31], r + 0.02); ring([x, y, 0.06], [x, y, 0.11], r + 0.02); ring([x, y - 0.46, zm], [x, y - 0.3, zm], r + 0.05); ring([x, y - 0.5, zm], [x, y - 0.44, zm], r + 0.07);
  bar(B, 'brass', M, [x, y + 0.12, -0.12], [x, y + 0.24, -0.12], 0.17, 0.13, GOLD, 18); bar(B, 'brass', M, [x, y + 0.2, -0.12], [x, y + 0.5, -0.12], 0.085, 0.07, GOLD, 14);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const e = [x + dx * 0.44, y + 0.55, -0.12 + dz * 0.44]; bar(B, 'brass', M, [x, y + 0.55, -0.12], e, 0.05, 0.045, GOLD, 10); ball(B, 'brass', M, at(...e), 0.09, 0.09, 0.09, GOLD, 14, 10); }
  ball(B, 'brass', M, at(x, y + 0.56, -0.12), 0.125, 0.115, 0.125, GOLD, 16, 10);
  const top = y - 0.48, fall = limb([[x, 0.95, zm - 0.02], [x, 1.35, zm], [x, top, zm]], [0.42, 0.24, 0.16], [0, 0, 1]);   // flowers for water
  solid(B, 'cloth', M, fall, UNDER[ROSES], 14, 6); cover(L, fall, (p, u) => [ROSES, WHITE, PINK, PURPLE, WHITE, ROSES, PINK][Math.floor((u + p[1] * 0.35) * 7) % 7], rnd, { size: 0.24, more: 3.2 });
  // the small figure beside it, on the drawn outline: balls of flowers with two smooth ends to the south. Read as a lying puppy; not certain
  const coat = (list) => (p) => (rnd() < 0.5 && Math.sin(p[0] * 5.1 + 1) + Math.sin(p[2] * 6 + p[1] * 4) > 0.75 ? BLUSH : pick(list, rnd)), fur = [WHITE, WHITE, IVORY], o = { size: 0.24, under: WHITE, wild: 0.35, more: 3.2, k: 1.08 };
  flowered(B, M, L, ell(at(2.42, 0.4, 0.92, -0.75), 0.42, 0.36, 0.62), coat(fur), rnd, o); flowered(B, M, L, ell(at(2.2, 0.42, 0.62), 0.42, 0.38, 0.4), coat(fur), rnd, o);
  flowered(B, M, L, ell(at(1.98, 0.22, 1.25, 1.2), 0.2, 0.19, 0.36), coat(fur), rnd, o); flowered(B, M, L, ell(at(2.95, 0.3, 0.62), 0.3, 0.27, 0.34), coat(fur), rnd, o); flowered(B, M, L, ell(at(1.98, 0.86, 0.45), 0.15, 0.15, 0.15), [BLUSH, IVORY], rnd, { size: 0.17 });
  flowered(B, M, L, ell(at(2.92, 0.66, 1.17), 0.36, 0.34, 0.33), fur, rnd, o); flowered(B, M, L, ell(at(2.92, 0.5, 1.45), 0.26, 0.19, 0.22), fur, rnd, { size: 0.19 });
  for (const s of [-1, 1]) {
    flowered(B, M, L, ell(at(2.92 + s * 0.38, 0.56, 1.16, 0, 0, s * 0.22), 0.12, 0.36, 0.2), [BLUSH], rnd, { size: 0.2 }); flowered(B, M, L, ell(at(2.92 + s * 0.2, 0.17, 1.5), 0.15, 0.14, 0.2), [BLUSH, IVORY], rnd, { size: 0.17 });
    ball(B, 'pearl', M, at(2.92 + s * 0.2, 0.15, 1.66), 0.16, 0.14, 0.16, PEARL, 16, 10); ball(B, 'pearl', M, at(2.92 + s * 0.15, 0.76, 1.49), 0.045, 0.05, 0.04, INK, 10, 8);
  }
  ball(B, 'pearl', M, at(2.92, 0.6, 1.7), 0.085, 0.065, 0.06, INK, 14, 8);
}

function rabbit(M, B, lite) {
  const rnd = mulberry32(806), L = cards(B, M, lite), coat = [WHITE, WHITE, IVORY], o = { size: 0.26, wild: 0.3, more: 3.2, k: 1.08 };   // nose to the west (-x)
  const part = (m, a, b, c) => { const f = ell(m, a, b, c); flowered(B, M, L, f, coat, rnd, o); return f; };
  part(at(0.12, 0.62, 0), 0.78, 0.66, 0.5); const hind = part(at(0.42, 0.55, 0), 0.5, 0.56, 0.58), head = part(at(-0.62, 0.78, 0), 0.4, 0.34, 0.31); part(at(-0.86, 0.7, 0), 0.22, 0.2, 0.21);
  for (const s of [-1, 1]) {
    // ears laid back over the shoulders, pink inside
    const m = at(-0.22, 1.2, s * 0.36, 1.5708 - s * 0.42, -0.12, -s * 0.7); flowered(B, M, L, ell(m, 0.19, 0.055, 0.5), coat, rnd, { size: 0.17, wild: 0.2, more: 3, k: 1.08 });
    const f = ell(m.clone().multiply(at(0, 0.035, 0)), 0.095, 0.045, 0.35, 0); solid(B, 'cloth', M, f, UNDER[BLUSH], 14, 4); cover(L, f, [BLUSH], rnd, { size: 0.13, wild: 0.2, lift: 0.035, more: 3.4 });
    ball(B, 'pearl', M, at(-0.76, 0.9, s * 0.325), 0.062, 0.066, 0.05, INK, 14, 10);
    part(at(-0.5, 0.2, s * 0.26), 0.3, 0.15, 0.16); part(at(0.62, 0.22, s * 0.44), 0.3, 0.2, 0.17);
    // painted sprays on haunch and cheek
    const u = facing(hind, norm([-0.1, 0.35, s]), 0.6); deco(B, M, hind, 'posy', u - 0.13, u + 0.13, 0.42, 0.78, 0.075); const w = facing(head, norm([0.1, -0.1, s]), 0.45); deco(B, M, head, 'stem', w - 0.09, w + 0.09, 0.25, 0.68, 0.07);
  }
  flowered(B, M, L, ell(at(-1.06, 0.74, 0), 0.085, 0.075, 0.1), [BLUSH], rnd, { size: 0.09, lift: 0.005, nu: 10, nv: 6 });
  for (const [x, z, r] of [[-0.95, 0.36, 0.2], [-0.95, -0.36, 0.2], [-0.62, -0.62, 0.22], [-0.2, -0.72, 0.24], [0.25, -0.74, 0.25], [0.7, -0.6, 0.27], [0.98, -0.25, 0.28], [1.0, 0.2, 0.28], [0.74, 0.58, 0.27], [0.28, 0.72, 0.25], [-0.18, 0.7, 0.24], [-0.6, 0.6, 0.2]]) bush(B, M, L, x * 0.9, z * 0.87, r * 0.86, rnd, BUSH, 0.34);
}

function bag(M, B, lite) {
  const rnd = mulberry32(807), W = at(0, 0, 0, Math.atan2(-0.24, 0.97)).premultiply(M), L = cards(B, W, lite), nu = lite ? 32 : 56;   // +z: the front with the pockets
  const cloth = col('#d9c7a2'), H = 1.45, sq = (c, p) => Math.sign(c) * Math.pow(Math.abs(c), p);
  const side = (u, v, o = 0) => { const a = u * 6.2832, k = 1.04 - 0.15 * v + 0.03 * Math.sin(v * 3.1); return [sq(Math.sin(a), 0.75) * (1.33 * k + o), v * (H + 0.16 * Math.cos(2 * a - Math.PI) * v), sq(Math.cos(a), 0.75) * (0.8 * k + o)]; };
  B.cloth.add(grid(nu, 8, (u, v) => [...side(u, v), u, v], true), W, cloth); B.cloth.add(grid(nu, 4, (u, v) => [...side(1 - u, 0.6 + v * 0.4, -0.04), u, v], true), W, col('#a8946c'));
  const ringAt = (v, r, o = 0) => { const q = []; for (let i = 0; i < 32; i++) q.push(side(i / 32, v, o)); tube(B, 'brass', W, q, r, GOLD, lite, true, 3); }; ringAt(1, 0.05); ringAt(0.03, 0.06, 0.02);
  // the front pockets as drawn: a long one with a waved edge on its left, a round one at its right end
  const pocket = (x0, x1, dep, top) => { const xc = (x0 + x1) / 2, w = (x1 - x0) / 2; return (u, v) => { const s = u * 2 - 1, y = v * top(s), k = 1.05 - 0.05 * v, b = Math.pow(1 - Math.abs(s) ** 3, 0.5); return [xc + s * w * k, y, 0.62 + 0.18 * (1 - v * 0.4) + dep * b * k]; }; };
  for (const [x0, x1, dep, top, k] of [[-1.28, 0.42, 0.37, (s) => 0.62 + 0.1 * Math.sin((s + 0.25) * 2.4) + 0.04 * s * s, 0], [0.47, 1.24, 0.37, (s) => 0.72 + 0.03 * s * s, 1]]) {
    const f = pocket(x0, x1, dep, top); B.cloth.add(grid(lite ? 16 : 30, 6, (u, v) => [...f(u, v), u, v]), W, cloth); B.cloth.add(grid(lite ? 16 : 30, 3, (u, v) => { const p = f(1 - u, 0.5 + v * 0.5); return [p[0] * 0.99, p[1], p[2] - 0.03, u, v]; }), W, col('#a8946c'));
    for (const [v, r] of [[1, 0.035], [0.04, 0.05]]) { const q = []; for (let i = 0; i <= 18; i++) q.push(f(i / 18, v)); tube(B, 'brass', W, q, r, GOLD, lite, false, 3); }
    if (!k) deco(B, W, f, 'garland', 0.1, 0.93, 0.12, 0.8, 0.012, 14, 4);
    else { const g = ell(at((x0 + x1) / 2, 0.7, 0.86), 0.28, 0.14, 0.18, 0); solid(B, 'cloth', W, g, SOIL, 12, 4); cover(L, g, [BUSH_B, VINE, PINK, WHITE], rnd, { size: 0.28, more: 3.4 }); lavender(L, [0.85, 0.72, 0.9], 0.34, rnd); strand(L, [1.12, 0.78, 1.2], 0.5, [0.4, 0, 0.9], rnd); }
  }
  // two straps over the opening, buckled on the front and the back
  for (const x of [-0.52, 0.5]) {
    const z = side(0, 0.9)[2] + 0.03, arc = [[x, 0.7, z + 0.04], [x, 1.05, z + 0.02]]; for (let i = 0; i <= 10; i++) { const a = Math.PI * i / 10; arc.push([x, H - 0.1 + Math.sin(a) * 0.62, Math.cos(a) * z]); } arc.push([x, 1.05, -z - 0.02], [x, 0.7, -z - 0.04]);
    const cv = new THREE.CatmullRomCurve3(arc.map((p) => V(...p))), n = lite ? 20 : 36, wv = 0.12;
    for (const o of [1, -1]) B.cloth.add(grid(1, n, (u, v) => { const t0 = o > 0 ? v : 1 - v, p = cv.getPoint(t0), t = cv.getTangent(t0); return [p.x + (u - 0.5) * 2 * wv * -1, p.y + t.z * -0.018 * o, p.z + t.y * 0.018 * o, u, v * 3]; }), W, cloth);
    for (const s of [1, -1]) { const g = new THREE.TorusGeometry(0.15, 0.026, 6, 4).rotateZ(Math.PI / 4).scale(1.28, 0.95, 1); B.brass.add(g.translate(x, 1.02, s * (z + 0.06)), W, GOLD); }
  }
  // flowers out of the opening, round the tree that stands in it, and over the edge
  const top = ell(at(0, H - 0.2, 0), 1.0, 0.32, 0.46, 0); solid(B, 'cloth', W, top, SOIL, 22, 5); cover(L, top, [BUSH_A, BUSH_B, VINE, PINK, WHITE, MAGENTA, BUSH_B], rnd, { size: 0.42, wild: 0.8, more: 3 });
  for (const [x, z] of [[-0.75, 0.15], [0.05, 0.3], [0.8, 0.1], [-0.2, -0.3]]) lavender(L, [x, H - 0.02, z], 0.42, rnd);
  for (const [u, h] of [[0.86, 0.75], [0.89, 0.5], [0.03, 0.42], [0.1, 0.7], [0.4, 0.6], [0.6, 0.6]]) { const p = side(u, 1, 0.05), n = norm([p[0] * 0.6, 0, p[2]]); strand(L, [p[0], p[1] + 0.08, p[2]], h, n, rnd); }
}

function bed(M, B, lite) {
  const rnd = mulberry32(808), W = at(0, 0, 0, Math.atan2(0.57, -0.82)).premultiply(M), L = cards(B, W, lite);   // +z: the headboard
  box(B, 'pearl', W, 0, 0.32, 0, 1.5, 0.42, 3.5, PEARL); for (const s of [-1, 1]) for (const y of [0.12, 0.54]) box(B, 'brass', W, s * 0.76, y, 0, 0.04, 0.045, 3.5, GOLD);
  for (const [z, h, n] of [[1.8, 1.72, 'head'], [-1.8, 0.88, 'foot']]) {   // head and foot: a panel with an arched top between two posts
    const e = h - (h > 1 ? 0.42 : 0.2), arch = (t) => { const k = Math.abs(t); return e + (h - e) * (k < 0.8 ? 0.5 + 0.5 * Math.cos(k / 0.8 * Math.PI) : 0); }, line = []; for (let i = 0; i <= 24; i++) { const t = i / 12 - 1; line.push([t * 0.74, arch(t)]); }
    const sh = new THREE.Shape(); sh.moveTo(-0.74, 0.1); sh.lineTo(0.74, 0.1); [...line].reverse().forEach((p) => sh.lineTo(...p)); sh.closePath(); B.pearl.add(new THREE.ExtrudeGeometry(sh, { depth: 0.09, bevelEnabled: false }).translate(0, 0, z - 0.045), W, PEARL);
    tube(B, 'brass', W, line.map((p) => [...p, z]), 0.055, GOLD, lite, false, 2);
    for (const s of [-1, 1]) { tube(B, 'brass', W, line.map((p) => [p[0] * 0.9, p[1] - 0.1, z + s * 0.046]), 0.01, GOLD, lite, false, 2); decal(B, W, n, [0, (e + 0.3) / 2 + (h > 1 ? 0.28 : 0.1), z + s * 0.052], [s, 0, 0], [0, 1, 0], 1.18, h > 1 ? 0.48 : 0.43); }
    for (const x of [-0.78, 0.78]) { bar(B, 'pearl', W, [x, -0.05, z], [x, e, z], 0.075, 0.075, PEARL, 14); for (const y of [0.06, e - 0.05, e + 0.02]) bar(B, 'brass', W, [x, y, z], [x, y + 0.045, z], 0.1, 0.1, GOLD, 14); ball(B, 'brass', W, at(x, e + 0.15, z), 0.1, 0.1, 0.1, GOLD, 16, 10); }
  }
  // the mattress: roses, lilac and white in drifts
  const quilt = (u, v) => { const x = (u - 0.5) * 1.46, e = Math.max(0, Math.abs(u - 0.5) * 2 - 0.75) / 0.25; return [x, 0.72 - 0.1 * e * e + 0.05 * Math.sin(v * 15 + u * 5), 1.72 - v * 3.44]; };
  B.cloth.add(grid(8, 16, (u, v) => [...quilt(u, v), u, v]), W, SOIL); const patch = [ROSES, BLUSH, PINK, WHITE, ROSES, MAGENTA, IVORY, BLUSH, PURPLE, ROSES, RED];
  cover(L, quilt, (p) => patch[Math.floor(Math.abs(Math.sin(Math.floor(p[0] * 3.4 + 9) * 12.9 + Math.floor(p[2] * 3 + 9) * 7.3) * 437) * 11) % 11], rnd, { size: 0.36, wild: 0.7, more: 3.2 });
  for (const [x, z] of [[-0.45, -1.1], [0.35, -0.2], [-0.3, 0.7], [0.45, 1.2]]) lavender(L, [x, 0.74, z], 0.3, rnd);
  // climbers over the headboard, and the bushes at both ends, where the drawing has them
  const vine = limb([[-0.95, 0.35, 1.94], [-0.92, 1.0, 1.95], [-0.8, 1.45, 1.95], [-0.4, 1.78, 1.94], [0.1, 1.9, 1.94], [0.55, 1.72, 1.95], [0.86, 1.4, 1.95], [0.95, 0.9, 1.95], [0.97, 0.35, 1.94]], [0.12, 0.13, 0.15, 0.17, 0.2, 0.18, 0.15, 0.13, 0.12], [0, 0, 1]);
  solid(B, 'cloth', W, vine, SOIL, 8, 20); cover(L, vine, [BUSH_A, BUSH_B, VINE, ROSES, VINE], rnd, { size: 0.36, wild: 1, more: 2.6 });
  for (const [x, z, r] of [[-0.5, 2.2, 0.34], [0.1, 2.36, 0.38], [0.62, 2.2, 0.36], [-0.72, -2.2, 0.32], [-0.22, -2.45, 0.34], [0.35, -2.2, 0.32], [0.95, -1.75, 0.24], [-0.98, -1.75, 0.22]]) bush(B, W, L, x, z, r, rnd, BUSH, 0.42);
  // the bedside table with a gold ball on it (drawn: a circle), ringed with bushes
  const T = at(-3.03, 0, 2.34, Math.atan2(0.57, -0.82)).premultiply(M), Q = cards(B, T, lite);
  box(B, 'pearl', T, 0, 0.4, 0, 0.55, 0.62, 0.85, PEARL); box(B, 'pearl', T, 0, 0.74, 0, 0.64, 0.06, 0.94, PEARL); box(B, 'brass', T, 0, 0.705, 0, 0.62, 0.03, 0.92, GOLD); box(B, 'brass', T, 0, 0.1, 0, 0.6, 0.05, 0.9, GOLD);
  for (const s of [-1, 1]) { decal(B, T, 'posy', [s * 0.278, 0.4, 0], [0, 0, -s], [0, 1, 0], 0.42, 0.42); decal(B, T, 'posy', [0, 0.4, s * 0.428], [s, 0, 0], [0, 1, 0], 0.4, 0.42); for (const z of [-0.4, 0.4]) box(B, 'brass', T, s * 0.272, 0.4, z, 0.02, 0.56, 0.02, GOLD); }
  ball(B, 'brass', T, at(0.05, 0.875, -0.16), 0.105, 0.105, 0.105, GOLD, 18, 12);
  for (const [x, z, r] of [[-0.45, -0.42, 0.22], [0.45, -0.45, 0.24], [0.48, 0.4, 0.22], [-0.45, 0.42, 0.24], [0, 0.65, 0.2]]) bush(B, T, Q, x, z, r, rnd, BUSH, 0.32);
}

function trellis(M, B, lite) {
  const rnd = mulberry32(809), L = cards(B, M, lite), H = 2.3, ends = [[3.02, -0.4, 'lilacs', [WHITE, PURPLE, WHITE, LAVENDER]], [0.15, 3.05, 'roses', [VINE, ROSES, PINK]]], mid = [2, 2];   // origin: the corner post
  post(B, M, 0, 0, H + 0.12, 0.07, lite);
  for (const e of ends) {
    post(B, M, e[0], e[1], H + 0.12, 0.07, lite); const l = Math.hypot(e[0], e[1]), d = [e[0] / l, e[1] / l]; let k = [-d[1], d[0]]; if (k[0] * mid[0] + k[1] * mid[1] < 0) k = [-k[0], -k[1]];
    const P = (s, y, o = 0) => [d[0] * s + k[0] * o, y, d[1] * s + k[1] * o], a = 0.1, b = l - 0.1, h = H - 0.25, X = new THREE.Matrix4().makeBasis(V(d[0], 0, d[1]), V(0, 1, 0), V(-d[1], 0, d[0])).premultiply(M), G = new MeshBatch();
    const slat = (s0, y0, s1, y1, w, t, o) => { const n = Math.hypot(s1 - s0, y1 - y0); G.add(new THREE.BoxGeometry(n, w, t), at((s0 + s1) / 2, (y0 + y1) / 2, o, 0, 0, Math.atan2(y1 - y0, s1 - s0)), PEARL); };
    slat(a, 0.25, b, 0.25, 0.08, 0.06, 0); slat(a, H, b, H, 0.08, 0.06, 0); slat(a + 0.03, 0.25, a + 0.03, H, 0.07, 0.06, 0); slat(b - 0.03, 0.25, b - 0.03, H, 0.07, 0.06, 0);
    for (let s = -h; s < b - a; s += 0.245) for (const f of [1, -1]) {   // the diagonal lattice, cut to the frame
      const lo = Math.max(0, -s), hi = Math.min(h, b - a - s); if (hi - lo < 0.05) continue; const q = (t) => (f > 0 ? a + s + t : b - s - t); slat(q(lo), 0.25 + lo, q(hi), 0.25 + hi, 0.042, 0.012, f * 0.007);
    }
    B.pearl.add(G.build(), X, null);
    // climbers on the inner side: the picture of them on a gently waved sheet, and a scatter of clusters standing off it
    const face = (u, v) => P(a + 0.05 + (b - a - 0.1) * u, 0.12 + (H - 0.12) * v, 0.07 + 0.05 * Math.sin(u * 17 + v * 9) * Math.sin(v * 13 + 1)), t = (k[0] * -d[1] + k[1] * d[0]) > 0 ? 1 : 0;
    deco(B, M, t ? face : (u, v) => face(1 - u, v), e[2], 0, 1, 0, 1, 0, lite ? 10 : 20, lite ? 8 : 16);
    for (let i = 0, n = lite ? 26 : 52; i < n; i++) { const u = 0.08 + 0.84 * rnd(), v = Math.pow(rnd(), 1.35) * 0.8 + 0.04, p = face(u, v), c = pick(e[3], rnd), z = 0.05 + rnd() * 0.1; L.disc([p[0] + k[0] * z, p[1], p[2] + k[1] * z], norm([k[0] + (rnd() - 0.5) * 0.9, 0.1, k[1] + (rnd() - 0.5) * 0.9]), leafy(c) ? 0.42 : 0.24, leafy(c) ? Math.PI + rnd() - 0.5 : rnd() * 6.283, c, shade(rnd), 0.2); }
    for (let s = 0.5; s < l - 0.3; s += 0.42) { const p = P(s, 0, 0.16); bush(B, M, L, p[0], p[2], 0.2, rnd, [VINE, BUSH_B], 0.3); }
  }
}

// Beside P09, on the paving: two blocks 1.1 x 0.7 m joined by a round bar, drawn with a curved piece by the northern one.
function posts(M, B, lite) {
  box(B, 'cloth', M, 0, 0.05, 0, 1.3, 0.1, 5.0, col('#23211f'));
  for (const s of [-1, 1]) {
    const z = s * 1.94; box(B, 'pearl', M, 0, 1.24, z, 1.06, 2.3, 0.68, PEARL); box(B, 'brass', M, 0, 0.16, z, 1.12, 0.13, 0.74, GOLD); box(B, 'pearl', M, 0, 2.47, z, 1.1, 0.07, 0.72, PEARL);
    for (const y of [2.33, 2.39]) box(B, 'brass', M, 0, y, z, 1.11, 0.035, 0.73, GOLD); ball(B, 'brass', M, at(0, 2.05, z + s * 0.36), 0.1, 0.1, 0.07, GOLD, 16, 10); bar(B, 'brass', M, [0, 2.05, z - s * 0.46], [0, 2.05, z - s * 0.33], 0.18, 0.2, GOLD, 20);
    for (const f of [-1, 1]) decal(B, M, 'spray', [f * 0.533, 1.28, z], [0, 0, -f], [0, 1, 0], 0.52, 1.5);
  }
  bar(B, 'brass', M, [0, 2.05, -1.6], [0, 2.05, 1.6], 0.12, 0.12, GOLD, 20);
  tube(B, 'brass', M, [[-0.1, 2.05, -1.5], [-0.35, 2.0, -1.48], [-0.42, 1.75, -1.46], [-0.42, 1.5, -1.45], [-0.42, 1.42, -1.36], [-0.42, 1.42, -1.16]], 0.03, GOLD, lite); ball(B, 'brass', M, at(-0.42, 1.42, -1.14), 0.05, 0.05, 0.05, GOLD, 10, 8);
}

function can(M, B, lite) {
  const rnd = mulberry32(717), seg = lite ? 24 : 40, H = 1.35, R = (y) => 0.63 - 0.11 * (y / H);
  // The drawing shows the can tipped to the east as if pouring, and a straight bar from it to a round plate: the arm that holds it up. How high it hangs is an assumption.
  const W = new THREE.Matrix4().makeRotationZ(-0.48).setPosition(-0.28, 0.95, 0.06).premultiply(M), L = cards(B, W, lite), body = (u, v) => { const a = u * 6.2832, r = R(v * H); return [Math.sin(a) * r, v * H, Math.cos(a) * r]; };
  B.pearl.add(grid(seg, 4, (u, v) => [...body(u, v), u, v], true), W, PEARL); B.pearl.add(grid(seg, 3, (u, v) => { const p = body(1 - u, 0.35 + v * 0.65); return [p[0] * 0.94, p[1], p[2] * 0.94, u, v]; }, true), W, SHADE);
  B.pearl.add(new THREE.CircleGeometry(0.63, 24).rotateX(Math.PI / 2).translate(0, 0.01, 0), W, PEARL); B.pearl.add(new THREE.CircleGeometry(0.56, 20).rotateX(-Math.PI / 2).translate(0, 0.47, 0), W, SHADE);
  const hoop = (y, r) => B.brass.add(new THREE.TorusGeometry(R(y) + 0.012, r, 8, seg).rotateX(Math.PI / 2).translate(0, y, 0), W, GOLD); hoop(0.05, 0.035); hoop(0.17, 0.022); hoop(1.0, 0.022); hoop(1.07, 0.03);
  B.pearl.add(new THREE.TorusGeometry(R(H), 0.04, 8, seg).rotateX(Math.PI / 2).translate(0, H, 0), W, PEARL);
  tube(B, 'brass', W, [[-0.3, H + 0.02, -0.1], [-0.5, H + 0.36, -0.1], [-0.86, H + 0.25, -0.08], [-1.02, H - 0.25, -0.05], [-0.92, 0.6, -0.02], [-0.6, 0.35, 0]], 0.07, GOLD, lite);
  solid(B, 'pearl', M, limb([[0.28, 1.12, 0.18], [0.66, 1.2, 0.31], [0.98, 1.22, 0.44]], [0.23, 0.15, 0.1], [0, 1, 0]), PEARL, 18, 8);   // spout
  const rose = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(0.86, -0.2, 0.36).normalize())).setPosition(1.13, 1.22, 0.5).premultiply(M);
  B.pearl.add(new THREE.CylinderGeometry(0.29, 0.1, 0.32, 24), rose, PEARL); B.brass.add(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 24).translate(0, 0.16, 0), rose, GOLD); B.brass.add(new THREE.TorusGeometry(0.115, 0.025, 6, 20).rotateX(Math.PI / 2).translate(0, -0.15, 0), rose, GOLD);
  for (let i = 0; i < (lite ? 0 : 36); i++) { const r = 0.045 * Math.sqrt(i + 0.6), a = i * 2.4; B.cloth.add(new THREE.CircleGeometry(0.012, 5).rotateX(-Math.PI / 2).translate(Math.sin(a) * r, 0.187, Math.cos(a) * r), rose, col('#5b3d14')); }
  bar(B, 'brass', M, [0.55, 1.75, 0.09], [2.08, 1.75, 0.09], 0.05, 0.05, GOLD, 12); bar(B, 'brass', M, [2.08, 0, 0.09], [2.08, 1.75, 0.09], 0.06, 0.06, GOLD, 14); ball(B, 'brass', M, at(2.08, 1.77, 0.09), 0.115, 0.115, 0.115, GOLD, 16, 10);
  for (const [r, y] of [[0.31, 0.03], [0.24, 0.09], [0.17, 0.15]]) B.brass.add(new THREE.CylinderGeometry(r, r, 0.065, 28).translate(2.08, y, 0.09), M, GOLD);
  for (const s of [0, 0.5]) deco(B, W, body, 'posy', s - 0.12, s + 0.12, 0.2, 0.72);
  // flowers over the back of the rim and down behind the handle
  const over = limb([[-0.42, H + 0.28, 0], [-0.62, H - 0.08, 0.06], [-0.72, 0.85, 0.06], [-0.8, 0.45, 0.04]], [0.16, 0.2, 0.16, 0.08], [0, 0, 1]); solid(B, 'cloth', W, over, SOIL, 10, 8); cover(L, over, [BUSH_A, BUSH_B, VINE, PINK, VINE], rnd, { size: 0.36, wild: 0.9 });
  for (let i = 0; i < 7; i++) { const a = -1.5708 + (i - 3) * 0.42, p = [Math.sin(a) * 0.55, H + 0.03, Math.cos(a) * 0.55]; cover(L, ell(at(...p), 0.17, 0.12, 0.17), [PINK, VINE, WHITE, BUSH_B], rnd, { size: 0.27, wild: 0.9 }); }
  const Q = cards(B, M, lite); for (const [x, y, z, h] of [[-0.95, 1.5, 0.12, 0.95], [-0.82, 1.6, 0.32, 0.8], [-1.0, 1.35, -0.12, 0.85], [-0.62, 1.75, 0.5, 0.6]]) strand(Q, [x, y, z], h, norm([-0.7, 0, z + 0.3]), rnd);
  // the barrow stands on the ground beside the wall, wheel toward the can
  const G = M.clone(); G.elements[13] = 0; const K = cards(B, G, lite), x0 = 2.6, x1 = 3.75, z = 1.1, tub = (u, v) => { const a = u * 6.2832, c = Math.sin(a), s = Math.cos(a), p = 0.32, q = (t) => Math.sign(t) * Math.pow(Math.abs(t), p), o = 0.13 * v; return [(x0 + x1) / 2 + q(c) * ((x1 - x0) / 2 - 0.08 + o) - (1 - v) * 0.02, 0.36 + v * 0.44, z + q(s) * (0.45 + o)]; };
  B.pearl.add(grid(48, 3, (u, v) => [...tub(u, v), u, v], true), G, PEARL); box(B, 'pearl', G, (x0 + x1) / 2, 0.37, z, x1 - x0 - 0.2, 0.03, 0.86, SHADE);
  for (const [v, r] of [[1, 0.035], [0, 0.025]]) { const q = []; for (let i = 0; i < 48; i++) q.push(tub(i / 48, v)); tube(B, 'brass', G, q, r, GOLD, lite, true, 2); }
  for (const s of [-1, 1]) {
    bar(B, 'brass', G, [x0 - 0.24, 0.3, z + s * 0.1], [x0 + 0.3, 0.36, z + s * 0.3], 0.028, 0.028, GOLD, 8); solid(B, 'pearl', G, limb([[x1 - 0.1, 0.6, z + s * 0.46], [x1 + 0.2, 0.72, z + s * 0.47], [x1 + 0.45, 0.76, z + s * 0.47]], [0.04, 0.042, 0.042], [0, 0, 1]), PEARL, 10, 6); bar(B, 'brass', G, [x1 + 0.4, 0.755, z + s * 0.47], [x1 + 0.47, 0.762, z + s * 0.47], 0.055, 0.055, GOLD, 12); ball(B, 'brass', G, at(x1 + 0.48, 0.763, z + s * 0.47), 0.055, 0.055, 0.055, GOLD, 12, 8);
    tube(B, 'brass', G, [[x1 - 0.45, 0.38, z + s * 0.36], [x1 - 0.3, 0.16, z + s * 0.38], [x1 - 0.16, 0.03, z + s * 0.4], [x1 - 0.06, 0.06, z + s * 0.4], [x1 - 0.06, 0.24, z + s * 0.4], [x1, 0.4, z + s * 0.4]], 0.028, GOLD, lite); decal(B, G, 'posy', [3.17, 0.57, z + s * 0.528], [s, 0, 0], [0, 0.96, 0.28 * s], 0.38, 0.38);
  }
  const wc = [x0 - 0.22, 0.31, z]; B.brass.add(new THREE.TorusGeometry(0.28, 0.03, 8, 28).translate(...wc), G, GOLD); B.pearl.add(new THREE.TorusGeometry(0.245, 0.028, 6, 28).translate(...wc), G, PEARL); bar(B, 'brass', G, [wc[0], wc[1], z - 0.13], [wc[0], wc[1], z + 0.13], 0.05, 0.05, GOLD, 12);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; bar(B, 'pearl', G, [wc[0] - Math.cos(a) * 0.24, wc[1] - Math.sin(a) * 0.24, z], [wc[0] + Math.cos(a) * 0.24, wc[1] + Math.sin(a) * 0.24, z], 0.016, 0.016, PEARL, 6); }
  const heap = ell(at((x0 + x1) / 2, 0.8, z), 0.56, 0.3, 0.46, 0); solid(B, 'cloth', G, heap, SOIL, 18, 5); cover(K, heap, [PINK, BUSH_B, WHITE, PINK, BUSH_A, IVORY], rnd, { size: 0.38, wild: 0.6, more: 4 }); lavender(K, [3.1, 1.02, z], 0.42, rnd); lavender(K, [3.35, 0.98, z - 0.15], 0.38, rnd);
  for (const u of [0.05, 0.12, 0.3, 0.42, 0.55, 0.7, 0.8, 0.93]) { const p = tub(u, 1), n = norm([p[0] - 3.17, 0, p[2] - z]); strand(K, [p[0] + n[0] * 0.03, 0.88, p[2] + n[2] * 0.03], 0.36 + rnd() * 0.22, n, rnd); }
}

// Fork 2.8 m lying on the turf, and a trowel driven into it.
function tools(M, B, lite) {
  const n = lite ? 10 : 18;
  const handle = (X, y0, y1, r0, r1) => { bar(B, 'grain', X, [0, y0, 0], [0, y1, 0], r0, r1, WOOD, n); for (const [a, b, r] of [[y0 - 0.12, y0 + 0.04, r0 * 1.12], [y0 + 0.05, y0 + 0.09, r0 * 1.17], [y1 - 0.05, y1 - 0.01, r1 * 1.06]]) bar(B, 'brass', X, [0, a, 0], [0, b, 0], r, r, GOLD, n); solid(B, 'brass', X, ell(at(0, y1 - 0.01, 0), r1 * 1.03, r1 * 0.95, r1 * 1.03, 0), GOLD, n, 6); };
  // a flat outline, cream on a gold plate that shows all round; faces +z and, with back, -z
  const plate = (X, outline, d, back) => { const S = (e) => new THREE.Shape(outline(e).map((p) => new THREE.Vector2(...p))); B.brass.add(new THREE.ExtrudeGeometry(S(0), { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2), X, GOLD); for (const s of back ? [1, -1] : [1]) B.pearl.add(new THREE.ExtrudeGeometry(S(0.026), { depth: 0.014, bevelEnabled: false }).translate(0, 0, s > 0 ? d / 2 : -d / 2 - 0.014), X, PEARL); };
  // fork: handle to the west, four tines to the east. In its frame +y runs from the tines to the butt
  const F = at(0.55, 0.13, -0.78, Math.PI / 2, -Math.PI / 2).premultiply(M), arc = (x, y, r, a0, a1) => Array.from({ length: 7 }, (_, i) => { const a = a0 + (a1 - a0) * i / 6; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
  const fork = (e) => { const p = [], h = 0.088 - e, g = 0.135 - 0.088 + e; for (let i = 0; i < 4; i++) { const c = -0.405 + i * 0.27; p.push(...arc(c, 0.088, h, Math.PI, 2 * Math.PI)); if (i < 3) p.push(...arc(c + 0.135, 0.8, g, Math.PI, 0)); } const w = 0.493 - e; p.push([w, 0.9], [w * 0.98, 1.05], [w * 0.86, 1.2], [w * 0.62, 1.33], [w * 0.36, 1.42], [0.12 - e, 1.52], [-0.12 + e, 1.52], [-w * 0.36, 1.42], [-w * 0.62, 1.33], [-w * 0.86, 1.2], [-w * 0.98, 1.05], [-w, 0.9]); return p; };
  plate(F, fork, 0.07); handle(F, 1.6, 2.62, 0.13, 0.17); decal(B, F, 'garland', [0, 1.09, 0.052], [1, 0, 0], [0, 1, 0], 0.84, 0.26);
  // trowel: driven into the turf at a slant, blade on edge, the butt of its thick handle up to the west
  const T = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(-0.72, 0.67, -0.12).normalize())).setPosition(1.72, -0.1, 0.92).premultiply(M);   // +y: from tip to butt
  const blade = (e) => { const q = [[0, 0], [0.09, 0.16], [0.2, 0.42], [0.29, 0.68], [0.345, 0.92], [0.355, 1.08], [0.32, 1.22], [0.24, 1.33], [0.15, 1.39], [0.11, 1.46]], c = (s, i) => [s * Math.max(0, q[i][0] - e), q[i][1] + (i ? 0 : e * 3)]; return q.map((_, i) => c(1, i)).concat(q.slice(1).map((_, i) => c(-1, q.length - 1 - i))); };
  plate(T, blade, 0.07, true); for (const s of [1, -1]) decal(B, T, 'stem', [0, 0.92, s * 0.053], [s, 0, 0], [0, 1, 0], 0.4, 0.77); handle(T, 1.56, 2.6, 0.2, 0.265);
}

// The entrance gate: two pillars in flowers and a plain board across, 9.3 m long, 5 m clear between the flowers.
function gate(M, B, lite) {
  const rnd = mulberry32(818), L = cards(B, M, lite), H = 4.3;
  box(B, 'pearl', M, 0, H - 0.42, 0, 8.4, 0.76, 0.24, PEARL); for (const y of [H - 0.82, H - 0.72, H - 0.1, H]) box(B, 'brass', M, 0, y, 0, 8.4, 0.06, y > H - 0.75 && y < H - 0.05 ? 0.27 : 0.32, GOLD);
  const lantern = (x, z, w, r) => {
    const X = at(x, 0, z, r).premultiply(M), h = w * 1.5; box(B, 'brass', X, 0, w * 0.05, 0, w, w * 0.1, w, GOLD); box(B, 'brass', X, 0, h, 0, w, w * 0.07, w, GOLD); box(B, 'satin', X, 0, h / 2 + w * 0.05, 0, w * 0.8, h - w * 0.12, w * 0.8, col('#93a08d'));
    for (const a of [-1, 1]) for (const b of [-1, 1]) box(B, 'brass', X, a * w * 0.43, h / 2, b * w * 0.43, w * 0.09, h, w * 0.09, GOLD); B.brass.add(new THREE.ConeGeometry(w * 0.75, w * 0.42, 4, 1).toNonIndexed().rotateY(Math.PI / 4).translate(0, h + w * 0.24, 0), X, GOLD); bar(B, 'brass', X, [0, h + w * 0.4, 0], [0, h + w * 0.52, 0], w * 0.09, w * 0.06, GOLD, 10); ball(B, 'brass', X, at(0, h + w * 0.58, 0), w * 0.08, w * 0.09, w * 0.08, GOLD, 10, 7);
  };
  for (const x of [-4.2, 4.15]) {
    box(B, 'pearl', M, x, H / 2, 0, 1.5, H, 0.9, PEARL); box(B, 'brass', M, x, H - 0.02, 0, 1.56, 0.09, 0.96, GOLD);
    for (const a of [-1, 1]) for (const b of [-1, 1]) { const X = x + a * 0.78, Z = b * 0.48; bar(B, 'pearl', M, [X, 0, Z], [X, H + 0.05, Z], 0.115, 0.115, PEARL, lite ? 10 : 18); for (const y of [1.25, 1.33, H - 0.42, H - 0.33, H + 0.02]) bar(B, 'brass', M, [X, y, Z], [X, y + 0.065, Z], 0.155, 0.155, GOLD, lite ? 10 : 18); ball(B, 'brass', M, at(X, H + 0.22, Z), 0.15, 0.15, 0.15, GOLD, 16, 12); }
    for (const s of [1, -1]) decal(B, M, 'spray', [x, 2.6, s * 0.462], [s, 0, 0], [0, 1, 0], 0.82, 2.35);
    // climbers up both sides, the bank round the foot (3.6 by 2.5 m in the drawing) and the crown on top
    for (const s of [-1, 1]) { const f = (u, v) => { const a = u * Math.PI - Math.PI / 2, k = 1 - 0.45 * v + 0.12 * Math.sin(v * 9); return [x + s * (0.84 + Math.cos(a) * 0.52 * k), 0.2 + v * (H - 0.1), -s * Math.sin(a) * 0.62 * (1 - 0.2 * v)]; }; B.cloth.add(grid(10, 8, (u, v) => [...f(u, v), u, v]), M, SOIL); cover(L, f, [VINE, VINE, BUSH_A, BUSH_B], rnd, { size: 0.62, wild: 0.7, more: 3.4 }); }
    const crown = ell(at(x, H + 0.02, 0), 0.95, 0.62, 0.55, 0); solid(B, 'cloth', M, crown, SOIL, 14, 5); cover(L, crown, [BUSH_A, BUSH_B, VINE, PINK], rnd, { size: 0.66, wild: 0.8, more: 4 }); lavender(L, [x + 0.35, H + 0.45, 0.1], 0.6, rnd); lavender(L, [x - 0.45, H + 0.4, -0.1], 0.6, rnd);
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.2832, k = 0.42 + rnd() * 0.12; bush(B, M, L, x + Math.sin(a) * 1.32, Math.cos(a) * 0.82, k, rnd, [BUSH_A, BUSH_B, BUSH_B, PINK, MAGENTA], 0.75 + rnd() * 0.3); }
    // the three square lanterns drawn before each pillar
    for (const [dx, dz, w, r] of x < 0 ? [[0.55, 1.5, 0.6, 0.78], [1.17, 1.96, 0.45, 0.78], [0.35, 2.45, 0.36, 0]] : [[-1, 1.5, 0.6, 0.78], [-0.4, 1.96, 0.45, 0.78], [-1.17, 2.45, 0.36, 0]]) lantern(x + dx, dz, w * 0.85, r);
  }
}

// keep: circles of the bed left as turf [x, y, r], plan metres. ground: stands on the paving.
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
  { kind: 'can', build: can, planter: 'P03', p: [-103.5, -83.5], keep: [[-103.5, -83.5, 1.5]], pick: [0.9, 1.3] },
  { kind: 'tools', build: tools, planter: 'P14', p: [-67.7, 45.1], keep: [[-67.7, 45.1, 2.5]], pick: [0.3, 1.6] },
  { kind: 'posts', build: posts, ground: true, p: [-103.05, -12.67], keep: [] },
  { kind: 'gate', build: gate, ground: true, p: [-102.15, -97.1], keep: [] },
];
