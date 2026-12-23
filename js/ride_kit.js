// Shared pieces for the rides (coasters.js, rides.js) and the kiosks and game booths (booths.js): plan frames, a small
// modelling helper that builds a part in its own frame, moving parts and their cycles, crowd barriers, decks, seats,
// striped canopies, control booths, entrance gates, and one drawn picture sheet for signs, barriers and scenery.
import * as THREE from 'three';
import { wx, wz, ORIGIN } from './const.js?v=560248f2fa';
import { MeshBatch } from './batch.js?v=560248f2fa';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const UP = V(0, 1, 0);
export const col = (h) => new THREE.Color(h);
export const W3 = (p, y = 0) => V(wx(p[0]), y, wz(p[1]));            // plan point to world
export const planOf = (p) => [p.x + ORIGIN[0], ORIGIN[1] - p.z];

export const RED = col(0xc3362c), YEL = col(0xf0b433), BLU = col(0x2b5da8), GRN = col(0x35915a), WHT = col(0xf1efe8), ORG = col(0xe2682d), PUR = col(0x63409a), TEAL = col(0x1c8f97), PINK = col(0xdd6a98), STEEL = col(0x969da2), DARK = col(0x2a3034), GOLD = col(0xc9993f), CREAM = col(0xf3ead6), RUBBER = col(0x17191b), PLATE = col(0x8b9398), BULB = col(0xfff0c0), GREEN_BOX = col(0x1c6a52), TRIM = col(0xa98249), WOODC = col(0x8a5a3a);
export const BRIGHT = [RED, YEL, BLU, GRN, ORG, PUR, TEAL, PINK];
export const shade = (c, k) => c.clone().multiplyScalar(k);

// ---------------- a part modelled in its own frame ----------------
const GB = new THREE.BoxGeometry(1, 1, 1);
const cylG = {}, tubeG = {}, ballG = {};
const cylOf = (n, k = 1) => (cylG[n + '|' + k] ||= new THREE.CylinderGeometry(k, 1, 1, n, 1).translate(0, 0.5, 0));
const tubeOf = (n) => (tubeG[n] ||= new THREE.CylinderGeometry(1, 1, 1, n, 1, true));
const ballOf = (n) => (ballG[n] ||= new THREE.SphereGeometry(1, n, Math.max(4, Math.round(n * 0.65))));
let _soft = null;
function softBox() {   // a box with bevelled edges, 1 x 1 x 1
  if (_soft) return _soft;
  const e = 0.12, s = new THREE.Shape([[-0.5 + e, -0.5], [0.5 - e, -0.5], [0.5, -0.5 + e], [0.5, 0.5 - e], [0.5 - e, 0.5], [-0.5 + e, 0.5], [-0.5, 0.5 - e], [-0.5, -0.5 + e]].map(([x, y]) => new THREE.Vector2(x * 0.88, y * 0.88)));
  _soft = new THREE.ExtrudeGeometry(s, { depth: 0.88, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 1 }).translate(0, 0, -0.44);
  return _soft;
}
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = V(0, 0, 0), _s = V(1, 1, 1), _m = new THREE.Matrix4(), _a = V(0, 0, 0), _b = V(0, 0, 0), _d = V(0, 0, 0);
export class Maker {
  constructor(B = new MeshBatch(), M = null) { this.B = B; this.M = M; }
  put(g, x, y, z, sx, sy, sz, c, ry = 0, rx = 0, rz = 0) {
    _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')); _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz)); if (this.M) _m.premultiply(this.M);
    this.B.add(g, _m, c); return this;
  }
  box(x, y, z, sx, sy, sz, c, ry, rx, rz) { return this.put(GB, x, y, z, sx, sy, sz, c, ry, rx, rz); }
  soft(x, y, z, sx, sy, sz, c, ry, rx, rz) { return this.put(softBox(), x, y, z, sx, sy, sz, c, ry, rx, rz); }
  cyl(x, y, z, r, h, c, n = 20, k = 1, rx = 0, rz = 0) { return this.put(cylOf(n, k), x, y, z, r, h, r, c, 0, rx, rz); }   // y: its foot; k: top radius / foot radius
  ball(x, y, z, rx, ry, rz, c, n = 12, rot = 0, tilt = 0) { return this.put(ballOf(n), x, y, z, rx, ry, rz, c, rot, 0, tilt); }
  bar(a, b, r, c, n = 6) {   // an open round bar between two points ([x, y, z] or Vector3)
    a.isVector3 ? _a.copy(a) : _a.fromArray(a); b.isVector3 ? _b.copy(b) : _b.fromArray(b);
    _d.copy(_b).sub(_a); const L = _d.length(); if (L < 1e-4) return this;
    _q.setFromUnitVectors(UP, _d.divideScalar(L)); _m.compose(_p.copy(_a).add(_b).multiplyScalar(0.5), _q, _s.set(r, L, r)); if (this.M) _m.premultiply(this.M);
    this.B.add(tubeOf(n), _m, c); return this;
  }
  path(pts, r, c, n = 5) { for (let i = 1; i < pts.length; i++) this.bar(pts[i - 1], pts[i], r, c, n); return this; }
  tube(pts, r, c, seg = 12, n = 6, closed = false) { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), closed), seg, r, n, closed); this.put(g, 0, 0, 0, 1, 1, 1, c); g.dispose(); return this; }
  lathe(x, y, z, prof, c, n = 16, sx = 1, sz = 1) { const g = new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(Math.max(r, 1e-3), h)), n); this.put(g, x, y, z, sx, 1, sz, c); g.dispose(); return this; }
  ring(x, y, z, r, t, c, n = 24, k = 6, rx = Math.PI / 2, rz = 0) { const g = new THREE.TorusGeometry(r, t, k, n); this.put(g, x, y, z, 1, 1, 1, c, 0, rx, rz); g.dispose(); return this; }
  // a flat outline (x, y), extruded w wide and centred on z
  slab(pts, w, x, y, z, c, ry = 0, rx = 0, rz = 0) { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))), { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); this.put(g, x, y, z, 1, 1, 1, c, ry, rx, rz); g.dispose(); return this; }
  // a finished part (with its own colours), placed
  part(g, x, y, z, ry = 0, rx = 0, rz = 0, s = 1) { return this.put(g, x, y, z, s, s, s, null, ry, rx, rz); }
  build() { return this.B.build(); }
}
export const make = (fn) => { const m = new Maker(); fn(m); return m.build(); };

// a local frame on the plan: origin o (plan), angle a (radians, plan x towards plan y); f(u, v, y) is world
export function frame(o, a) {
  const c = Math.cos(a), s = Math.sin(a);
  const f = (u, v, y = 0) => V(wx(o[0] + u * c - v * s), y, wz(o[1] + u * s + v * c));
  f.rot = a; f.o = o; f.plan = (u, v) => [o[0] + u * c - v * s, o[1] + u * s + v * c];
  f.M = new THREE.Matrix4().makeRotationY(a).setPosition(wx(o[0]), 0, wz(o[1]));
  return f;
}
// makers for a frame: x = u, z = -v, y up. P painted, S metal, A pictures
export const site = (K, o, a = 0) => { const f = frame(o, a); return { f, P: new Maker(K.paint, f.M), S: new Maker(K.steel, f.M), A: new Maker(K.art, f.M) }; };
export const circle = (c, r, n = 48) => Array.from({ length: n }, (_, i) => [c[0] + Math.cos(i / n * Math.PI * 2) * r, c[1] + Math.sin(i / n * Math.PI * 2) * r]);

// ---------------- moving parts ----------------
// A moving part: drawn in world coordinates into batches of its own, then turned or moved about its pivot by
// anim(W, t, dt) each frame of the scene (t in seconds). parent: a moving part it rides on. shadow: whether it
// casts a shadow (the shadow map is not redrawn as parts move, so only parts that look alike in every position do).
export function mover(K, pivot, o = {}) {
  const W = { paint: new MeshBatch(), steel: new MeshBatch(), pivot: pivot.clone(), parent: o.parent || null, anim: o.anim || null, shadow: !!o.shadow, state: { a: 0 }, group: null, rest: null };
  const M = new THREE.Matrix4().setPosition(pivot);
  W.P = new Maker(W.paint, M); W.S = new Maker(W.steel, M);   // makers with the pivot at 0, 0, 0
  K.mov.push(W);
  return W;
}
export const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
export const cycle = (t, P, off) => (((t + off) % P) + P) % P;
// a ride's running speed through its cycle: still while loading, up over `ramp`, running, down
export const running = (u, load, ramp, run) => (u < load ? 0 : u < load + ramp ? (u - load) / ramp : u < load + ramp + run ? 1 : u < load + 2 * ramp + run ? 1 - (u - load - ramp - run) / ramp : 0);

// ---------------- the picture sheet ----------------
// Signs carry the names written in the drawing; how they look is made up, in the green, gold and cream of the food
// stands in the site photo of 20 Dec 2026. Real shop and partner names are left out.
const SW = 2048, SH = 1024, CELL = {
  barrier: [0, 0, 512, 256], prizes: [512, 0, 512, 256], scene: [1024, 0, 1024, 256],
  menu: [1792, 256, 256, 128], plate: [0, 384, 256, 128], shelf: [256, 384, 512, 128], stripe: [768, 384, 256, 128],
};
const RIDE_SIGNS = ['Endeavor', 'Spin & Drop', 'Pirate Coaster', 'Turbine', 'Breakdance', 'Drop Tower', 'Figure 8', 'Dumbo', 'Double Loop', 'Energizer', 'Marco Polo', '2 Extreme', 'Coco Beach', 'Baby Aviator', 'TICKETS', 'SHOP'];
RIDE_SIGNS.forEach((n, i) => { CELL[n] = [(i % 4) * 512, 512 + Math.floor(i / 4) * 128, 512, 128]; });
const GAME_SIGNS = ['Hook a Duck', 'Spin the Wheel', 'SAT 03', 'Down the Clown', 'SAT 02', 'SAT 01', 'Pyramid Smash'];
GAME_SIGNS.forEach((n, i) => { CELL[n] = [i * 256, 256, 256, 128]; });

function seeded(s) { return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function drawSheet(small) {
  const k = small ? 0.5 : 1, cv = document.createElement('canvas'); cv.width = SW * k; cv.height = SH * k;
  const g = cv.getContext('2d'); g.scale(k, k);
  const rnd = seeded(7);
  const inCell = (n, fn) => { const [x, y, w, h] = CELL[n]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
  // a crowd barrier, 2.2 m long and 1.1 m high: frame, upright bars, feet
  inCell('barrier', (w, h) => {
    g.strokeStyle = '#c9ced1'; g.lineCap = 'round'; g.lineWidth = 11;
    g.strokeRect(12, 14, w - 24, h - 62);
    g.lineWidth = 7.5; for (let i = 1; i < 15; i++) { const x = 12 + (w - 24) * i / 15; g.beginPath(); g.moveTo(x, 14); g.lineTo(x, h - 48); g.stroke(); }
    g.lineWidth = 11; for (const x of [70, w - 70]) { g.beginPath(); g.moveTo(x, h - 48); g.lineTo(x, h - 4); g.stroke(); }
  });
  const flower = (x, y, r, c, mid) => { g.fillStyle = c; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + x; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.55, r * 0.4, a, 0, 7); g.fill(); } g.fillStyle = mid; g.beginPath(); g.arc(x, y, r * 0.24, 0, 7); g.fill(); };
  // rows of soft toys, seen at the back of a game booth
  const toy = (x, y, r, c) => {
    g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r * 0.72, r * 0.82, 0, 0, 7); g.fill();
    g.beginPath(); g.arc(x, y - r, r * 0.62, 0, 7); g.fill();
    for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * r * 0.5, y - r * 1.5, r * 0.26, 0, 7); g.fill(); g.beginPath(); g.ellipse(x + s * r * 0.66, y - r * 0.1, r * 0.24, r * 0.46, s * 0.5, 0, 7); g.fill(); g.beginPath(); g.ellipse(x + s * r * 0.42, y + r * 0.72, r * 0.32, r * 0.26, 0, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(255,246,230,.85)'; g.beginPath(); g.ellipse(x, y + r * 0.08, r * 0.42, r * 0.5, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(x, y - r * 0.86, r * 0.28, r * 0.2, 0, 0, 7); g.fill();
    g.fillStyle = '#1b1715'; for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * r * 0.22, y - r * 1.12, r * 0.07, 0, 7); g.fill(); } g.beginPath(); g.ellipse(x, y - r * 0.93, r * 0.1, r * 0.07, 0, 0, 7); g.fill();
  };
  const TOY = ['#c9803f', '#e78fb0', '#f3c744', '#6db3d9', '#8a68b8', '#d9483f', '#7fbf6a', '#f2ede2', '#7a5236'];
  const shelves = (w, h, rows, r) => {
    g.fillStyle = '#4a2f24'; g.fillRect(0, 0, w, h);
    for (let j = 0; j < rows; j++) { const y = h * (j + 1) / rows; g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, y - h / rows, w, 14); for (let x = r; x < w; x += r * 1.75) toy(x + (rnd() - 0.5) * 6, y - r * 1.02 - 6, r * (0.92 + rnd() * 0.16), TOY[Math.floor(rnd() * TOY.length)]); g.fillStyle = '#d9b36a'; g.fillRect(0, y - 8, w, 8); }
  };
  inCell('prizes', (w, h) => shelves(w, h, 3, 30));
  inCell('shelf', (w, h) => shelves(w, h, 1, 44));
  // painted scenery for a spinning ride: rays, stars, city lights
  inCell('scene', (w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#2a1552'); s.addColorStop(0.6, '#6b2f8f'); s.addColorStop(1, '#d9518a'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    for (let q = 0; q < 4; q++) { const cx = (q + 0.5) * w / 4; for (let i = 0; i < 24; i++) { g.fillStyle = i % 2 ? 'rgba(255,205,70,.30)' : 'rgba(40,200,220,.22)'; g.beginPath(); g.moveTo(cx, h * 0.55); g.arc(cx, h * 0.55, 150, i / 24 * 6.283, (i + 1) / 24 * 6.283); g.fill(); } g.fillStyle = '#ffd257'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 - 1.571, r = i % 2 ? 26 : 60; g.lineTo(cx + Math.cos(a) * r, h * 0.55 + Math.sin(a) * r); } g.fill(); }
    for (let i = 0; i < 90; i++) { g.fillStyle = ['#fff2c4', '#8df0ff', '#ff9bd0'][i % 3]; g.beginPath(); g.arc(rnd() * w, rnd() * h, 1.5 + rnd() * 3, 0, 7); g.fill(); }
  });
  inCell('menu', (w, h) => { g.fillStyle = '#15191b'; g.fillRect(0, 0, w, h); g.fillStyle = '#f1ead9'; g.fillRect(166, 8, 82, h - 16); g.fillStyle = '#a98249'; g.fillRect(166, 8, 82, 14); g.fillStyle = '#7d756a'; for (let i = 0; i < 8; i++) g.fillRect(174, 30 + i * 11, 40 + rnd() * 22, 4); g.fillStyle = 'rgba(120,170,160,.35)'; g.fillRect(6, 8, 150, h - 16); g.fillStyle = 'rgba(255,225,160,.55)'; for (let i = 0; i < 6; i++) g.fillRect(16 + i * 24, 26, 10, 10); g.fillStyle = 'rgba(20,20,20,.6)'; g.fillRect(6, 88, 150, 30); });
  inCell('plate', (w, h) => { g.fillStyle = '#8b9296'; g.fillRect(0, 0, w, h); g.strokeStyle = '#a4abaf'; g.lineWidth = 3; for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) { const f = ((x + y) / 16) % 2; g.beginPath(); g.moveTo(x + 3, y + (f ? 13 : 3)); g.lineTo(x + 13, y + (f ? 3 : 13)); g.stroke(); } });
  inCell('stripe', (w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f3efe6' : '#ffffff'; g.fillRect(i * w / 8, 0, w / 8, h); } });
  const board = (n, text, w, h, ground, edge) => inCell(n, () => {
    g.fillStyle = edge; g.fillRect(0, 0, w, h); g.fillStyle = '#6e4f22'; g.fillRect(7, 7, w - 14, h - 14); g.fillStyle = ground; g.fillRect(11, 11, w - 22, h - 22);
    flower(30, h - 28, 15, '#e06a8d', '#f6d36b'); flower(w - 30, h - 28, 15, '#e06a8d', '#f6d36b'); flower(48, h - 20, 9, '#f0a04b', '#fff'); flower(w - 48, h - 20, 9, '#f0a04b', '#fff');
    let s = h * 0.55; g.textAlign = 'center'; g.textBaseline = 'middle';
    do { g.font = `700 ${s}px Georgia, "Times New Roman", serif`; s -= 2; } while (g.measureText(text).width > w - 74 && s > 12);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillText(text, w / 2 + 2, h / 2 + 3); g.fillStyle = '#fbf1d8'; g.fillText(text, w / 2, h / 2);
    g.fillStyle = '#ffeebb'; const n1 = Math.round(w / 21); for (let i = 0; i <= n1; i++) for (const y of [5, h - 5]) { g.beginPath(); g.arc(5 + (w - 10) * i / n1, y, 2.6, 0, 7); g.fill(); }
  });
  RIDE_SIGNS.forEach((n) => board(n, n === 'TICKETS' ? 'TICKETS  تذاكر' : n, 512, 128, n === 'TICKETS' || n === 'SHOP' ? '#1c6a52' : ['#1d4f73', '#7a2a33', '#1c6a52', '#4e3283'][RIDE_SIGNS.indexOf(n) % 4], '#c79a4b'));
  GAME_SIGNS.forEach((n, i) => board(n, n, 256, 128, ['#a62f2f', '#22549a', '#563587', '#b9561f', '#2d7a4b', '#b04a76', '#197a80'][i], '#e2b95a'));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export function artMaterial(small) { return new THREE.MeshStandardMaterial({ map: drawSheet(small), vertexColors: true, roughness: 0.62, metalness: 0.05, alphaTest: 0.35, side: THREE.DoubleSide }); }
const cellG = {};
function cellOf(n, u0 = 0, u1 = 1) {
  const key = n + u0 + '|' + u1; if (cellG[key]) return cellG[key];
  const [x, y, w, h] = CELL[n], g = new THREE.PlaneGeometry(1, 1), uv = g.attributes.uv, e = 1.5;
  for (let i = 0; i < 4; i++) { const u = u0 + (u1 - u0) * uv.getX(i), v = uv.getY(i); uv.setXY(i, (x + e + u * (w - 2 * e)) / SW, 1 - (y + e + (1 - v) * (h - 2 * e)) / SH); }
  return (cellG[key] = g);
}
const PAPER = col(0xffffff);
// a picture, w x h, facing +z of its frame turned by ry
export const picture = (A, n, x, y, z, w, h, ry = 0, o = {}) => A.put(cellOf(n, o.u0, o.u1), x, y, z, w, h, 1, o.tint || PAPER, ry, o.rx || 0);

// ---------------- pieces of a fairground ----------------
// Crowd barriers along a plan line, as those round the rides in the site photo e3af0538 of 20 Dec 2026: galvanised
// panels 2.2 m long and 1.1 m high with upright bars. gaps: openings [plan point, half width].
export function barriers(K, pts, closed = true, gaps = []) {
  if (K.fences && closed) K.fences.push(pts);
  const S = new Maker(K.steel), A = new Maker(K.art), n = pts.length, m = closed ? n : n - 1, c = col(0xc3c9cc);
  let carry = [];
  const flush = () => {   // one run, cut into panels of about 2.2 m that bend at their joints
    let L = 0; const s = [0]; for (let i = 1; i < carry.length; i++) { L += Math.hypot(carry[i][0] - carry[i - 1][0], carry[i][1] - carry[i - 1][1]); s.push(L); }
    const k = Math.max(1, Math.round(L / 2.2)), at = (d) => { let i = 1; while (i < s.length - 1 && s[i] < d) i++; const t = (d - s[i - 1]) / Math.max(1e-6, s[i] - s[i - 1]), a = carry[i - 1], b = carry[i]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
    for (let j = 0; j < k; j++) {
      const a = at(L * j / k), b = at(L * (j + 1) / k), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, w = Math.hypot(b[0] - a[0], b[1] - a[1]), rot = Math.atan2(b[1] - a[1], b[0] - a[0]);
      if (w < 0.3 || gaps.some(([q, r]) => Math.hypot(q[0] - mx, q[1] - my) < r)) continue;
      picture(A, 'barrier', wx(mx), 0.56, wz(my), w, 1.12, rot);
      S.bar(W3(a, 1.06), W3(b, 1.06), 0.021, c, 4); S.box(wx(mx + (b[0] - a[0]) * 0.36), 0.02, wz(my + (b[1] - a[1]) * 0.36), 0.05, 0.03, 0.6, c, rot); S.box(wx(mx - (b[0] - a[0]) * 0.36), 0.02, wz(my - (b[1] - a[1]) * 0.36), 0.05, 0.03, 0.6, c, rot);
    }
  };
  for (let i = 0; i < m; i++) {   // straight runs; soft bends stay in one run
    const a = pts[i], b = pts[(i + 1) % n];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.02) continue;
    if (!carry.length) carry = [a];
    carry.push(b);
    const d = pts[(i + 2) % n], t = Math.abs(((Math.atan2(d[1] - b[1], d[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0])) * 180 / Math.PI + 540) % 360 - 180);
    if (t > 32 || i === m - 1) { flush(); carry = []; }
  }
}
// a raised round deck: plate top, a skirt of coloured panels, a lit edge
export function deck(K, c, r, h, a = BLU, b = WHT, top = PLATE) {
  const { P } = site(K, c), n = K.lo ? 24 : 40;
  P.cyl(0, 0, 0, r * 0.985, h - 0.05, DARK, n); P.cyl(0, h - 0.07, 0, r, 0.07, top, n);
  const k = Math.max(12, Math.round(r * 2 * Math.PI / 1.6));
  for (let i = 0; i < k; i++) { const t = (i + 0.5) / k * Math.PI * 2; P.box(Math.cos(t) * r * 0.985, (h - 0.08) / 2 + 0.01, Math.sin(t) * r * 0.985, 0.05, h - 0.12, 2 * Math.PI * r / k * 0.94, i % 2 ? a : b, -t); }
  P.ring(0, h - 0.03, 0, r, 0.035, GOLD, n, 4);
}
// steps climbing along +x from (x, z) to height h, w wide, with handrails
export function steps(P, S, x, z, w, h, ry = 0) {
  const n = Math.max(2, Math.round(h / 0.17)), run = 0.29, c = Math.cos(ry), s = Math.sin(ry), at = (u, v) => [x + u * c + v * s, z - u * s + v * c];
  for (let i = 0; i < n; i++) { const [a, b] = at((i + 0.5) * run, 0); P.box(a, h * (i + 1) / n - 0.03, b, run + 0.03, 0.05, w, PLATE, ry); }
  for (const e of [-1, 1]) {
    const [a, b] = at(0, e * w / 2), [d, f] = at(n * run, e * w / 2);
    S.bar([a, 0.02, b], [d, h, f], 0.05, STEEL, 4); S.bar([a, 1, b], [d, h + 1, f], 0.024, STEEL, 5); S.bar([a, 0, b], [a, 1, b], 0.024, STEEL, 5); S.bar([d, h, f], [d, h + 1, f], 0.024, STEEL, 5);
  }
  return n * run;
}
// a handrail along points [x, z] at floor height y
export function rail(S, pts, y, c = STEEL) {
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(L / 1.6));
    S.bar([a[0], y + 1.05, a[1]], [b[0], y + 1.05, b[1]], 0.024, c, 5); S.bar([a[0], y + 0.55, a[1]], [b[0], y + 0.55, b[1]], 0.016, c, 4);
    for (let j = i > 1 ? 1 : 0; j <= k; j++) { const x = a[0] + (b[0] - a[0]) * j / k, z = a[1] + (b[1] - a[1]) * j / k; S.bar([x, y, z], [x, y + 1.05, z], 0.022, c, 5); }
  }
}
// a striped tent roof with a scalloped hem: foot radius r at height y
const roofG = {};
export function canopy(P, x, y, z, r, h, cols, o = {}) {
  const n = cols.length, key = n + '|' + (o.bell ?? 0.25);
  const g = (roofG[key] ||= (() => {   // one wedge: a softly hollow roof and its hanging hem
    const pos = [], idx = [], k = 6, b = o.bell ?? 0.25, da = Math.PI * 2 / n, sub = Math.max(1, Math.round(24 / n));
    for (let j = 0; j <= k; j++) for (let i = 0; i <= sub; i++) { const t = j / k, a = i / sub * da, q = 1 - t; pos.push(Math.cos(a) * q, t - b * Math.sin(t * Math.PI) * 0.6, -Math.sin(a) * q); }
    for (let i = 0; i <= sub; i++) { const a = i / sub * da, s = i / sub; pos.push(Math.cos(a) * 1.005, -0.2 - 0.12 * Math.sin(s * Math.PI), -Math.sin(a) * 1.005); }
    const w = sub + 1, face = (a, c, d, e) => idx.push(a, c, d, a, d, e);
    for (let j = 0; j < k; j++) for (let i = 0; i < sub; i++) face(j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i);
    const h0 = (k + 1) * w; for (let i = 0; i < sub; i++) face(h0 + i, h0 + i + 1, i + 1, i);
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setIndex(idx); q.computeVertexNormals(); return q;
  })());
  cols.forEach((c, i) => P.put(g, x, y, z, r, h, r, c, i / n * Math.PI * 2));
  P.cyl(x, y - 0.03, z, r * 0.97, 0.03, shade(cols[0], 0.6), 24); P.ring(x, y, z, r * 1.01, 0.035, GOLD, 24, 4);
  P.cyl(x, y + h - 0.06, z, 0.09, 0.22, GOLD, 8); P.ball(x, y + h + 0.24, z, 0.13, 0.13, 0.13, GOLD, 10);
}
// a ring of small bulbs
export function bulbs(P, x, y, z, r, n, s = 0.05) { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; P.ball(x + Math.cos(a) * r, y, z + Math.sin(a) * r, s, s, s, BULB, 5); } }

// a bucket seat for one, facing +x, its seat at y = 0.42; harness: a padded shoulder bar
const seatG = {};
export function seatOf(c, harness = true, lo = false) {
  const key = c.getHexString() + harness + lo; if (seatG[key]) return seatG[key];
  return (seatG[key] = make((m) => {
    m.slab([[-0.26, 0.3], [0.2, 0.3], [0.26, 0.36], [0.26, 0.46], [0.2, 0.47], [-0.06, 0.41], [-0.12, 0.5], [-0.2, 1.12], [-0.28, 1.18], [-0.36, 1.12], [-0.33, 0.5]], 0.44, 0, 0, 0, c);
    for (const s of [-1, 1]) m.slab([[-0.33, 0.3], [0.2, 0.3], [0.24, 0.42], [0.1, 0.56], [-0.1, 0.62], [-0.22, 1.05], [-0.33, 1.1]], 0.05, 0, 0, s * 0.24, shade(c, 0.8));
    m.soft(-0.17, 0.78, 0, 0.09, 0.5, 0.32, DARK, 0, 0, 0.12);
    if (!harness) { if (!lo) m.bar([0.12, 0.62, -0.24], [0.12, 0.62, 0.24], 0.025, STEEL, 5); return; }
    for (const s of [-1, 1]) m.path(lo ? [[-0.24, 1.16, s * 0.12], [0.1, 0.66, s * 0.13]] : [[-0.26, 1.2, s * 0.12], [-0.02, 1.24, s * 0.13], [0.1, 1.0, s * 0.14], [0.13, 0.62, s * 0.13]], 0.045, RUBBER, lo ? 4 : 5);
    m.bar([0.13, 0.64, -0.13], [0.13, 0.64, 0.13], 0.03, YEL, 5);
  }));
}
// a control booth: glazed on three sides, with an overhanging roof
export function booth(K, o, a, w = 1.6, d = 1.6, c = BLU, y0 = 0) {
  const { P, S } = site(K, o, a), h = 2.35;
  if (y0) P.box(0, y0 / 2, 0, w, y0, d, DARK);
  P.box(0, y0 + 0.5, 0, w, 1, d, c); P.box(0, y0 + 1.02, 0, w + 0.06, 0.06, d + 0.06, CREAM);
  P.box(0, y0 + 1.55, 0, w - 0.08, 1.02, d - 0.08, col(0x2b3a40));
  for (const x of [-1, 1]) for (const z of [-1, 1]) P.box(x * (w / 2 - 0.04), y0 + 1.55, z * (d / 2 - 0.04), 0.1, 1.05, 0.1, CREAM);
  P.box(0, y0 + h - 0.22, 0, w, 0.24, d, c); P.box(0, y0 + h - 0.05, 0, w + 0.5, 0.1, d + 0.5, CREAM); P.box(0, y0 + h + 0.03, 0, w + 0.2, 0.08, d + 0.2, shade(c, 0.8));
  S.box(0, y0 + h + 0.25, 0, 0.22, 0.36, 0.3, RUBBER);
}
// an entrance gate with the ride's name; it stands at plan point p and is walked through along the plan angle a
export function gate(K, name, p, a, w = 3, c = BLU) {
  const { P, A } = site(K, p, a), h = 3.1;
  for (const s of [-1, 1]) {
    P.box(0, 0.12, s * w / 2, 0.44, 0.24, 0.44, DARK); P.cyl(0, 0.24, s * w / 2, 0.1, h - 0.24, c, 10); P.cyl(0, 0.24, s * w / 2, 0.15, 0.3, GOLD, 10, 0.75); P.cyl(0, h - 0.55, s * w / 2, 0.14, 0.08, GOLD, 10);
    P.ball(0, h + 0.1, s * w / 2, 0.16, 0.16, 0.16, GOLD, 10);
  }
  const H = 0.92, L = w + 0.5;
  P.box(0, h + 0.05, 0, 0.12, H, L, shade(GOLD, 0.8)); for (const s of [-1, 1]) picture(A, name, s * 0.068, h + 0.05, 0, L - 0.04, H - 0.04, s * Math.PI / 2);
  P.slab([[-L * 0.32, 0], [L * 0.32, 0], [L * 0.2, 0.22], [0, 0.34], [-L * 0.2, 0.22]], 0.1, 0, h + 0.05 + H / 2, 0, c, Math.PI / 2);
}
// a palm: curved ringed trunk and drooping fronds
export function palm(P, x, z, h, lo) {
  const lean = 0.12 * h, pts = Array.from({ length: 6 }, (_, i) => [x + lean * (i / 5) ** 2, h * i / 5, z]);
  for (let i = 1; i < 6; i++) { P.bar(pts[i - 1], pts[i], 0.13 - i * 0.012, i % 2 ? col(0x8a6a48) : col(0x7a5c3e), 7); if (!lo) P.ring(pts[i][0], pts[i][1], pts[i][2], 0.13 - i * 0.012, 0.02, col(0x6b4f35), 8, 4); }
  const [tx, , tz] = pts[5], G = [col(0x2f6a2c), col(0x3d7c33), col(0x275a27)], nf = lo ? 9 : 14;
  for (let i = 0; i < nf; i++) {   // a frond: two rows of leaflets hanging from an arching rib
    const a = i / nf * Math.PI * 2 + (i % 2) * 0.12, L = (0.4 - (i % 3) * 0.05) * h, c = Math.cos(a), s = Math.sin(a), pos = [], idx = [], lift = i % 2 ? 1.25 : 0.7, K1 = 7;
    const rib = (t) => [L * (t - 0.12 * t * t), h + 0.26 * h * (lift * t * 0.9 - t * t * (0.75 + lift * 0.45))];
    for (let k = 0; k < K1; k++) { const t0 = 0.06 + k / K1 * 0.94, t1 = t0 + 0.1, t2 = t0 + 0.17, w = 0.085 * h * Math.sin(Math.min(1, t0 * 0.85 + 0.16) * Math.PI) ** 0.6; const p = rib(t0), q = rib(Math.min(1, t1)), e = rib(Math.min(1.02, t2)); for (const g of [-1, 1]) { const n = pos.length / 3; pos.push(tx + c * p[0], p[1], tz + s * p[0], tx + c * q[0], q[1], tz + s * q[0], tx + c * e[0] - s * w * g, e[1] - w * 0.75, tz + s * e[0] + c * w * g); if (g > 0) idx.push(n, n + 1, n + 2); else idx.push(n, n + 2, n + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const N = g.attributes.normal; for (let q = 0; q < N.count; q++) N.setXYZ(q, c * 0.45, 0.85, s * 0.45);
    P.put(g, 0, 0, 0, 1, 1, 1, G[i % 3]);
    for (let q = 0; q < idx.length; q += 3) [idx[q], idx[q + 1]] = [idx[q + 1], idx[q]]; g.setIndex(idx); for (let q = 0; q < N.count; q++) N.setY(q, -0.5); P.put(g, 0, -0.012, 0, 1, 1, 1, G[(i + 1) % 3]); g.dispose();   // the underside
  }
}
