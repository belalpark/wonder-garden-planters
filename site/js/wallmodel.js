// The planter wall modelled in Blender (tools/wall/build_wall.py): separate split-face blocks in running bond,
// open V joints on curves, and wedge-cut cap slabs that project over the face. The colour and normals come from
// that model (tools/wall/bake_web.py). Two sets of sizes:
//   SITE_WALL     the garden: 4 courses of 15 cm and a 14.2 cm cap, about 74 cm, ESTIMATED from site photos
//   SECTION_WALL  the cut and irrigation views: 5 courses and a cap, 110 cm, the site engineer's stated height,
//                 which their dimension lines and texts give
import * as THREE from 'three';
import W from '../data/wall.js';
import { WALL_H, COURSE, COURSES, CAP, BLOCK_L, wx, wz, offsetRing } from './const.js';
import { splitRuns, polyLengths, pointAt, mulberry32, hashStr } from './geo.js';

export const SITE_WALL = W;
export const SECTION_WALL = Object.assign({}, W, { W: BLOCK_L, WB: BLOCK_L * W.WB / W.W, H: COURSE, courses: COURSES, capH: CAP - 0.001, capOut: 0.018 });
// how much lower the beds, posts and trees stand in the garden than in the 110 cm section
export const DROP = WALL_H - (W.courses * W.H + W.capH);

// One wall material per view or use; they all show the same two pictures. Until these load (and if they never
// do) the blocks are plain concrete colour.
const px = (r, g, b, cs) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.colorSpace = cs; t.needsUpdate = true; return t; };
const plainC = px(170, 154, 130, THREE.SRGBColorSpace), plainN = px(128, 128, 255, THREE.NoColorSpace), made = [];
let pics = null;
export function wallMaterial(clip = null) {
  const m = new THREE.MeshStandardMaterial({ map: pics ? pics[0] : plainC, normalMap: pics ? pics[1] : plainN, vertexColors: true, roughness: 0.95, metalness: 0, normalScale: new THREE.Vector2(1.35, 1.35), clippingPlanes: clip });
  m.color.setScalar(1.12);      // the baked picture already holds some shade in the hollows
  made.push(m);
  return m;
}
export function loadWall(onLoad) {
  const L = new THREE.TextureLoader();
  return Promise.all([L.loadAsync('img/wall/wall_c.webp'), L.loadAsync('img/wall/wall_n.webp')]).then((t) => {
    t[0].colorSpace = THREE.SRGBColorSpace; t[0].anisotropy = t[1].anisotropy = 8; pics = t;
    for (const m of made) { m.map = t[0]; m.normalMap = t[1]; }
    if (onLoad) onLoad();
  }).catch(() => {});
}

const AW = 1536, AH = 1024, PAD = 3;
const cellUV = (x, y, w, h, PAD = 3) => (u, v) => [(x + PAD + u * (w - 2 * PAD)) / AW, 1 - (y + h - PAD - v * (h - 2 * PAD)) / AH];
const faceUV = (i) => cellUV((i % 2) * 512, (i >> 1) * 256, 512, 256, i < 4 ? 3 : 11);   // 0-3 blocks, 4-7 caps, without their bright worn ends
const plainUV = (rnd) => { const a = rnd() * 0.25, b = rnd() * 0.05, c = Math.floor(rnd() * 2); const f = cellUV(1024, c * 512, 512, 512); return (x, y) => f(Math.min(1, a + x / 0.4 * 0.7), Math.min(1, b + y / 0.4 * 0.9)); };

class Out {
  constructor(W) { this.W = W; this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.k = 0; }
  v(P, N, U, t) { this.p.push(wx(P[0]), P[2], wz(P[1])); this.n.push(N[0], N[2], -N[1]); this.u.push(U[0], U[1]); this.c.push(t[0], t[1], t[2]); return this.k++; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  // corners counter-clockwise as seen from outside, plan coordinates with height third
  flat(P, U, t) {
    const e = [0, 1, 2].map((k) => P[1][k] - P[0][k]), f = [0, 1, 2].map((k) => P[3][k] - P[0][k]);
    const N = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...N) || 1;
    const q = P.map((p, i) => this.v(p, N.map((x) => x / l), U[i], t)); this.quad(...q);
  }
  // split face from a to b (plan), z0..z0+h; u0..u1 is the part of the baked picture used
  face(a, b, z0, h, cell, u0, u1, bevel, step, t, under = false) {
    const W = this.W;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), T = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], N = [T[1], -T[0], 0], uv = faceUV(cell), R = W.relief[cell];
    const cu = bevel && step ? W.chamf / (W.W - 0.004) : 0, us = [];
    if (cu && u0 < cu) us.push(u0);
    const n = step ? W.nx / step : 1;
    for (let i = 0; i <= n; i++) { const u = cu + (1 - 2 * cu) * i / n; if (u >= u0 - 1e-6 && u <= u1 + 1e-6) us.push(u); }
    if (cu && u1 > 1 - cu) us.push(u1);
    const m = step ? W.nz / step : 1, o = this.k;
    for (const u of us) for (let j = 0; j <= m; j++) {
      const s = (u - u0) / (u1 - u0) * len, g = (u - cu) / (1 - 2 * cu), v = j / m;
      let out = cu ? Math.min(0, Math.min(u - cu, 1 - cu - u)) * (W.W - 0.004) : 0;
      if (out > -1e-6) out = step ? R[Math.round(v * W.nz)][Math.max(0, Math.min(W.nx, Math.round(g * W.nx)))] : 0.004;
      // shade the open sky does not reach: inside the V joints, below the cap, along the bed joints
      let ao = cu && (u < 1e-6 || u > 1 - 1e-6) ? 0.32 : 1;
      if (step) ao *= (under ? 1 - 0.5 * Math.max(0, v - 0.4) / 0.6 : 1) * (j === 0 ? 0.72 : j === m && !under ? 0.86 : 1);
      this.v([a[0] + T[0] * s + N[0] * out, a[1] + T[1] * s + N[1] * out, z0 + v * h], N, uv(u, v), t.map((x) => x * ao));
    }
    for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < m; j++) { const q = o + i * (m + 1) + j; this.quad(q, q + m + 1, q + m + 2, q + 1); }
  }
  build() {
    const g = new THREE.BufferGeometry();
    for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
    g.setIndex(this.k > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere();
    return g;
  }
}

// step: how coarse the relief grid is (1 full, 2 half, 3 a third); 0: only what is seen from afar, flat fronts
// and cap tops. W: the set of sizes.
export function wallModelGeometry(pl, step = 2, W = SITE_WALL) {
  const O = new Out(W), rnd = mulberry32(hashStr(pl.id) ^ 0x3a11), h = W.H - W.gap;
  const tone = () => { const t = (step ? 0.93 : 0.88) + rnd() * 0.12, w = (rnd() - 0.5) * 0.03; return [t * (1 + w), t, t * (1 - w)]; };
  const along = (a, b, d) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0] + (b[0] - a[0]) * d / l, a[1] + (b[1] - a[1]) * d / l]; };
  // one block with its front from a to b; part: 0 whole, -1 left half, 1 right half
  const block = (a, b, k, part) => {
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.05) return;
    { const e = step ? 0.002 : 0.005; a = along(a, b, e); b = along(b, a, e); }
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), T = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], N = [T[1], -T[0]], j = (rnd() - 0.5) * 0.004;
    a = [a[0] + N[0] * j, a[1] + N[1] * j]; b = [b[0] + N[0] * j, b[1] + N[1] * j];
    const z = k * W.H, t = tone(), c = Math.floor(rnd() * 4), U = plainUV(rnd), taper = (W.W - W.WB) / 2, z1 = z + h;
    O.face(a, b, z, h, c, part === 1 ? 0.5 : 0, part === -1 ? 0.5 : 1, true, step, t, k === W.courses - 1);
    if (!step) return;
    const la = part === 1 ? 0 : W.chamf, lb = part === -1 ? 0 : W.chamf, D = W.D - 0.02;
    const p = (q, s, d, y) => [q[0] + T[0] * s - N[0] * d, q[1] + T[1] * s - N[1] * d, y];
    const A0 = [a, 0, la], A1 = [a, taper, D], B0 = [b, 0, lb], B1 = [b, -taper, D], at = (q, y) => p(q[0], q[1], q[2], y);
    O.flat([at(A1, z), at(A0, z), at(A0, z1), at(A1, z1)], [U(0, 0), U(D, 0), U(D, h), U(0, h)], t);
    O.flat([at(B0, z), at(B1, z), at(B1, z1), at(B0, z1)], [U(0, 0), U(D, 0), U(D, h), U(0, h)], t);
    if (step < 3) O.flat([at(A0, z1), at(B0, z1), at(B1, z1), at(A1, z1)], [U(0, 0), U(l, 0), U(l, D), U(0, D)], t);
  };
  const cap = (f0, f1, b1, b0) => {
    const z = W.courses * W.H + (rnd() - 0.5) * 0.002, z1 = z + W.capH, t = tone(), U = plainUV(rnd);
    const L = Math.hypot(f1[0] - f0[0], f1[1] - f0[1]), D = W.D + W.capOut;
    [f0, f1] = [along(f0, f1, 0.0022), along(f1, f0, 0.0022)]; [b0, b1] = [along(b0, b1, 0.0022), along(b1, b0, 0.0022)];
    O.face(f0, f1, z, W.capH, 4 + Math.floor(rnd() * 4), 0, 1, false, step, t);
    const q = (P, y) => [P[0], P[1], y], c = W.capH;
    O.flat([q(f0, z1), q(f1, z1), q(b1, z1), q(b0, z1)], [U(0, 0), U(L, 0), U(L, D * 0.95), U(0, D * 0.95)], t);
    if (!step) return;
    O.flat([q(b0, z), q(f0, z), q(f0, z1), q(b0, z1)], [U(0, 0), U(D, 0), U(D, c), U(0, c)], t);
    O.flat([q(f1, z), q(b1, z), q(b1, z1), q(f1, z1)], [U(0, 0), U(D, 0), U(D, c), U(0, c)], t);
    O.flat([q(b1, z), q(b0, z), q(b0, z1), q(b1, z1)], [U(0, 0), U(L, 0), U(L, c), U(0, c)], t);
    O.flat([q(f1, z), q(f0, z), q(b0, z), q(b1, z)], [U(0, 0), U(L, 0), U(L, D * 0.95), U(0, D * 0.95)], t);
  };
  for (const run of splitRuns(pl.outer, 24)) {
    const pts = run.pts, L = polyLengths(pts), len = L[L.length - 1];
    if (len < 0.05) continue;
    const n = Math.max(1, Math.round(len / W.W)), bl = len / n;
    const at = (s) => pointAt(pts, L, run.closed ? ((s % len) + len) % len : s);
    for (let k = 0; k < W.courses; k++) {
      if (k % 2 === 0 || run.closed) { const o = k % 2 ? bl / 2 : 0; for (let i = 0; i < n; i++) block(at(i * bl + o), at((i + 1) * bl + o - (run.closed ? 1e-4 : 0)), k, 0); }
      else {
        block(at(0), at(bl / 2), k, 1);
        for (let i = 0; i < n - 1; i++) block(at(bl / 2 + i * bl), at(bl / 2 + (i + 1) * bl), k, 0);
        block(at(len - bl / 2), at(len), k, -1);
      }
    }
    // cap slabs: joints square to the curve, mitred where two runs meet at a corner
    const joint = (s) => {
      const p = at(s), d = 0.12, a = at(run.closed ? s - d : Math.max(0, s - d)), b = at(run.closed ? s + d : Math.min(len, s + d));
      let ang = Math.atan2(b[1] - a[1], b[0] - a[0]), k = 1;
      if (!run.closed && s < 1e-6) { ang -= run.a0 / 2; k = 1 / Math.max(0.35, Math.cos(run.a0 / 2)); }
      if (!run.closed && s > len - 1e-6) { ang += run.a1 / 2; k = 1 / Math.max(0.35, Math.cos(run.a1 / 2)); }
      const N = [Math.sin(ang) * k, -Math.cos(ang) * k];
      return [[p[0] + N[0] * W.capOut, p[1] + N[1] * W.capOut], [p[0] - N[0] * (W.D + 0.012), p[1] - N[1] * (W.D + 0.012)]];
    };
    const J = []; for (let i = 0; i <= n; i++) J.push(joint(i === n ? (run.closed ? 0 : len) : i * bl));
    for (let i = 0; i < n; i++) cap(J[i][0], J[i + 1][0], J[i + 1][1], J[i][1]);
  }
  // dark fill behind the blocks, so an open joint does not show through the planter
  const back = offsetRing(pl.outer, step ? -(W.D - 0.03) : -0.03), dark = [0.12, 0.11, 0.1], U = plainUV(rnd), top = W.courses * W.H - 0.004;
  for (let i = 0; i < back.length; i++) { const a = back[i], b = back[(i + 1) % back.length]; O.flat([[a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], top], [a[0], a[1], top]], [U(0, 0), U(.3, 0), U(.3, .3), U(0, .3)], dark); }
  return O.build();
}
