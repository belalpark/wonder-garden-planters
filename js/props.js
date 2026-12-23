// Things that stand in or beside the planters: basket posts, benches, poles,
// kiosks. Positions come from the drawing; the forms follow the site photos and are illustrative.
import * as THREE from 'three';
import { SOIL_TOP, ORIGIN, wx, wz, lin, mulc } from './const.js?v=560248f2fa';
import { CELL } from './tex.js?v=560248f2fa';
import { mulberry32 } from './geo.js?v=560248f2fa';
import { MeshBatch } from './batch.js?v=560248f2fa';
import STANDS from '../data/stands.js?v=560248f2fa';
import { tuft, blooms, GREEN } from './flora.js?v=560248f2fa';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const BLACK = new THREE.Color(0x141517);
const C = (l) => l.map(lin);

// ---- basket stands: data/stands.js (plan from the drawing's blocks Steel01-Steel8, side views from the site
// photos; sizes are estimates). A stand's local frame is the block's (x, y in plan, z up from the soil top);
// in three.js before the stand's turn that is (x, z, -y), so a turn about Y by the block's rotation places it.
const L3 = (p) => V(p[0], p[2], -p[1]);
const BOWL_COL = { grey: new THREE.Color(0x767a7d), terra: new THREE.Color(0xa9542f), white: new THREE.Color(0xdddcd6) };
const SOIL = new THREE.Color(0x2e2119);
const PETUNIA = { magenta: C(['#c0157a', '#d42c8c']), purple: C(['#55238f', '#6a33a8']), pink: C(['#e06aa4', '#eb88b9']), white: C(['#efede6', '#f6f4ee']) };
// Photos of 20 Dec: most bowls grey, some terracotta, a few white; sweet potato vine (lime, a few purple) in
// most of them, petunias in the rest. The curved posts carry the pair their photo shows.
const MIX_COL = ['grey', 'grey', 'grey', 'grey', 'terra', 'terra', 'white'];
const MIX_PLANT = ['lime', 'lime', 'lime', 'lime', 'plum', 'magenta', 'purple', 'pink', 'white'];

const lathe = (prof, segs) => new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(p[0], p[1])), segs);
const _geo = new Map();
const cached = (key, make) => { if (!_geo.has(key)) _geo.set(key, make()); return _geo.get(key); };
// a hanging basin: rolled rim, a gently rounded side, a ringed base (origin at the rim's centre)
function bowlGeom(d, h, lite) {
  const R = d / 2;
  return cached(`bowl${d}|${h}|${lite}`, () => lite
    ? lathe([[0.001, -h], [R * 0.64, -h], [R * 1.03, 0]], 5)
    : lathe([[0.001, -h + 0.02], [R * 0.62, -h + 0.02], [R * 0.64, -h], [R * 0.79, -h * 0.8], [R * 0.92, -h * 0.3], [R * 0.985, -0.03], [R * 1.035, -0.02],
      [R * 1.02, 0.004], [R * 0.95, -0.035]], 12));
}
const soilGeom = (d) => cached(`soil${d}`, () => new THREE.CircleGeometry(d / 2 * 0.95, 12).rotateX(-Math.PI / 2).translate(0, -0.035, 0));
const trayGeom = (d, h) => cached(`tray${d}|${h}`, () => lathe([[0.001, -h - 0.03], [d * 0.36, -h - 0.03], [d * 0.375, -h - 0.012], [d * 0.37, -h + 0.004], [d * 0.3, -h + 0.004]], 12));

// The metal of one kind of stand, built once in its local frame (lite: the form seen from afar).
const _kit = new Map();
function standKit(kind, lite) {
  const key = kind + (lite ? '|lite' : '');
  if (_kit.has(key)) return _kit.get(key);
  const S = STANDS[kind] || STANDS.straight2, mb = new MeshBatch(), I = new THREE.Matrix4(), at = (p) => new THREE.Matrix4().makeTranslation(p.x, p.y, p.z);
  for (const t of S.tubes) {
    const pts = t.pts.map(L3);
    if (pts.length === 2) { mb.bar(pts[0], pts[1], t.r, t.r, BLACK, lite ? 4 : 10); continue; }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), lite ? Math.max(5, Math.round(pts.length / 6)) : Math.max(16, Math.round(pts.length * 0.6)),
      t.r, lite ? (t.r > 0.02 ? 4 : 3) : (t.r > 0.02 ? 8 : 5), false);
    mb.add(g, I, BLACK); g.dispose();
    if (t.cap === 'end' && !lite) { const s = new THREE.SphereGeometry(t.r * 1.02, 8, 6); mb.add(s, at(pts[pts.length - 1]), BLACK); s.dispose(); }
  }
  for (const r of S.rods) {
    if (lite && r.chain) continue;
    const [a, b] = r.pts.map(L3), w = lite ? Math.max(r.r, 0.008) : r.r;
    mb.bar(a, b, w, w, BLACK, lite ? 3 : r.chain ? 4 : 6);
  }
  if (!lite) {
    for (const g of S.rings) {
      const c = L3(g.c), tg = new THREE.TorusGeometry(g.r, g.w, 3, 8);
      mb.add(tg, at(c).multiply(new THREE.Matrix4().makeRotationY(Math.atan2(g.c[1], g.c[0]))), BLACK); tg.dispose();
    }
    for (const c of S.caps) { const g = lathe([[0.001, 0], [c.r, 0], [c.r, c.h * 0.7], [c.r * 0.75, c.h], [0.001, c.h * 1.12]], 10); mb.add(g, at(L3(c.c)), BLACK); g.dispose(); }
    for (const c of S.collars) mb.bar(V(0, c.z - c.h / 2, 0), V(0, c.z + c.h / 2, 0), c.r, c.r, BLACK, 10);
    for (const b of S.bowls) if (b.hang) {
      const h = L3(b.hang), c = L3(b.c);
      for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.3; mb.bar(V(c.x + Math.cos(a) * b.d * 0.495, c.y, c.z + Math.sin(a) * b.d * 0.495), h, 0.003, 0.003, BLACK, 3); }
    }
  }
  const kit = { metal: mb.build(), bowls: S.bowls };
  _kit.set(key, kit);
  return kit;
}

const standMatrix = (s) => new THREE.Matrix4().makeRotationY(s.rot).setPosition(wx(s.p[0]), SOIL_TOP, wz(s.p[1]));
// colour and planting of each bowl: a draw of its own, so near and far forms agree
function bowlChoices(s, idx) {
  const pick = mulberry32(7919 * (idx + 3));
  return (STANDS[s.k] || STANDS.straight2).bowls.map((b) => ({
    col: b.col === 'mix' ? MIX_COL[Math.floor(pick() * MIX_COL.length)] : b.col,
    plant: b.plant === 'mix' ? MIX_PLANT[Math.floor(pick() * MIX_PLANT.length)] : b.plant,
  }));
}

function plantBowl(q, c, d, plant, rnd) {
  const R = d / 2, top = [c.x, c.y - 0.03, c.z];
  if (plant === 'lime' || plant === 'plum') {
    // sweet potato vine: a loose mound of leaves and strands hanging well below the bowl
    const purple = plant === 'plum', lo = purple ? GREEN.purpleDeep : GREEN.limeDeep, hi = purple ? GREEN.purple : GREEN.lime;
    tuft(q, top, 7, R * 1.2, R * 0.75, CELL.vine, mulc(lo, 0.75), hi, rnd, 0.95);
    // a few strands, not a curtain: each card carries three, turned off the rim's tangent
    const n = 2 + Math.floor(rnd() * 3), a0 = rnd() * 6.283;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * 6.283 + (rnd() - 0.5) * 0.9, ox = Math.cos(a), oz = Math.sin(a), h = 0.25 + rnd() * 0.55, tw = (rnd() - 0.5) * 1.2;
      const sx = -oz * Math.cos(tw) + ox * Math.sin(tw), sz = ox * Math.cos(tw) + oz * Math.sin(tw);
      q.card([c.x + ox * R * 0.97, c.y - h + 0.05, c.z + oz * R * 0.97], [0, 1, 0], [sx, 0, sz], 0.2 + rnd() * 0.08, h, CELL.trail, mulc(hi, 1.05), lo, 0.3, [ox, 0, oz]);
    }
  } else {
    // petunias: leaves under a dense, uneven dome of flowers
    tuft(q, top, 5, R * 1.3, R * 0.6, CELL.blob, mulc(GREEN.mid, 0.6), GREEN.mid, rnd, 0.9);
    blooms(q, [c.x, c.y - 0.01, c.z], R * 0.92, R * 0.5, Math.round(46 * (d / 0.6) ** 2), 0.1, CELL.petunia, PETUNIA[plant] || PETUNIA.magenta, rnd, 0.12);
  }
}

// s: {k, n, p, rot}. B: {metal, clay, leaves}
export function addSupport(s, idx, B) {
  const rnd = mulberry32(104729 * (idx + 11)), kit = standKit(s.k, false), M = standMatrix(s), ch = bowlChoices(s, idx);
  B.metal.add(kit.metal, M, null);
  kit.bowls.forEach((b, i) => {
    const c = L3(b.c).applyMatrix4(M), m = new THREE.Matrix4().makeTranslation(c.x, c.y, c.z), col = BOWL_COL[ch[i].col];
    B.clay.add(bowlGeom(b.d, b.h, false), m, col.clone().multiplyScalar(0.92 + rnd() * 0.16));
    B.clay.add(soilGeom(b.d), m, SOIL);
    if (b.tray) B.clay.add(trayGeom(b.d, b.h), m, col);
    plantBowl(B.leaves, c, b.d, ch[i].plant, rnd);
  });
}

// The same stand from afar. B: {metal, clay}
const PUFF = new THREE.IcosahedronGeometry(1, 0);
const SKIRT = new THREE.CylinderGeometry(1, 0.8, 1, 6, 1, true).translate(0, -0.5, 0);
const LITE = { magenta: '#c8467f', purple: '#6a3fa0', pink: '#e48ab5', white: '#ece7ea', lime: '#a8c43a', plum: '#4a3350' };
for (const k in LITE) LITE[k] = new THREE.Color(LITE[k]);
export function addSupportLite(s, idx, B) {
  const kit = standKit(s.k, true), M = standMatrix(s), ch = bowlChoices(s, idx), m = new THREE.Matrix4(), q = new THREE.Quaternion();
  B.metal.add(kit.metal, M, null);
  kit.bowls.forEach((b, i) => {
    const c = L3(b.c).applyMatrix4(M), R = b.d / 2, plant = ch[i].plant, vine = plant === 'lime' || plant === 'plum';
    B.clay.add(bowlGeom(b.d, b.h, true), m.makeTranslation(c.x, c.y, c.z), BOWL_COL[ch[i].col]);
    B.clay.add(PUFF, m.compose(c.clone().add(V(0, 0.04, 0)), q, V(R * 0.95, R * (vine ? 0.4 : 0.5), R * 0.95)), LITE[plant]);
    if (vine) B.clay.add(SKIRT, m.compose(c, q, V(R * 1.02, 0.45, R * 1.02)), LITE[plant]);
  });
}

const SLAT = new THREE.BoxGeometry(1.7, 0.028, 0.075);
let _bench = null;
// A park bench 1.7 m long: slats following a curved seat and back, two cast iron ends with arm rests. The drawing gives
// the place and size; the site photos show brown benches only from far away, so the form is a usual one.
function benchParts() {
  if (_bench) return _bench;
  const mb = new MeshBatch(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), I = new THREE.Matrix4(), wood = new THREE.Color(0x8f5c38), slat = new THREE.BoxGeometry(1.7, 0.03, 0.068);
  const at = [[-0.215, 0.425, 0.3], [-0.14, 0.447, 0.12], [-0.06, 0.45, -0.03], [0.02, 0.442, -0.1], [0.1, 0.432, -0.1], [0.2, 0.52, -1.18], [0.228, 0.605, -1.28], [0.252, 0.69, -1.33], [0.27, 0.775, -1.36], [0.282, 0.86, -1.45]];
  at.forEach(([z, y, r], i) => { m.compose(V(0, y, z), q.setFromEuler(e.set(r, 0, 0)), V(1, 1, 1)); mb.add(slat, m, wood.clone().multiplyScalar(0.9 + (i * 7 % 5) * 0.045)); });
  const path = (pts, r, n, seg) => mb.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, n), I, BLACK);
  for (const x of [-0.74, 0.74]) {
    path([V(x, 0.02, -0.25), V(x, 0.2, -0.17), V(x, 0.39, -0.22), V(x, 0.42, -0.05), V(x, 0.4, 0.13), V(x, 0.6, 0.255), V(x, 0.92, 0.32)], 0.022, 5, 12);
    path([V(x, 0.02, 0.3), V(x, 0.2, 0.17), V(x, 0.4, 0.12)], 0.022, 5, 5);
    path([V(x, 0.42, -0.2), V(x, 0.58, -0.25), V(x, 0.655, -0.2), V(x, 0.65, 0), V(x, 0.62, 0.25)], 0.02, 5, 9);
    for (const z of [-0.25, 0.3]) { m.makeTranslation(x, 0.015, z); mb.add(new THREE.BoxGeometry(0.07, 0.03, 0.09), m, BLACK); }
  }
  return (_bench = mb.build());
}
export function addBench(b, B) {
  B.add(benchParts(), new THREE.Matrix4().makeRotationY(b.rot).setPosition(wx(b.p[0]), 0, wz(b.p[1])), null);
}

// The drawing's AVL blocks: 'AVL POLE 4M' (p4), 'AVL TOWER 10m' (t10) and 'AVL TOWER 12m' (t12), in planters or on
// the ground. A pole: a 4 m lamp post as in the site photo of 20 Dec 2026 (upload 7825a418): a dark green post,
// thicker below a ring at about 0.9 m, two old-style lanterns on scrolled arms and a box loudspeaker between them.
// The 4 m is the drawing's; the other sizes are read off the photo against it. Which way each one turns is not
// drawn. A tower: a dark mast of the drawing's height with lights and a loudspeaker at the head, as the masts in
// the site photos; the head is illustrative.
const POST = new THREE.Color(0x1c2620), IRON = new THREE.Color(0x15191a), GLASS = new THREE.Color(0xf3e3bd);
let _lamp = null;
function lampPost() {
  if (_lamp) return _lamp;
  const mb = new MeshBatch(), I = new THREE.Matrix4(), at = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
  const post = lathe([[0.1, 0], [0.1, 0.05], [0.066, 0.09], [0.064, 0.84], [0.084, 0.85], [0.084, 0.885], [0.052, 0.9], [0.048, 3.36], [0.085, 3.37], [0.085, 3.46], [0.001, 3.46]], 10);
  mb.add(post, I, POST);
  mb.add(new THREE.BoxGeometry(0.4, 0.56, 0.3), at(0, 3.72, 0.1), IRON);
  mb.bar(V(0, 3.4, -0.05), V(0, 3.98, -0.05), 0.04, 0.03, POST, 6);
  for (const s of [-1, 1]) {
    const x = s * 0.4;
    const arm = [[0, 3.62], [0.1, 3.86], [0.24, 3.99], [0.37, 3.97], [0.4, 3.88]].map((p) => V(p[0] * s, p[1], -0.05));
    mb.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arm), 10, 0.014, 5), I, IRON);
    // the lantern hangs from the arm: finial, roof, six-sided glass narrowing downward, base and drop
    const prof = [[[0.001, 3.92], [0.018, 3.9], [0.02, 3.87], [0.05, 3.85], [0.14, 3.775], [0.14, 3.755]], [[0.12, 3.755], [0.075, 3.5]], [[0.075, 3.5], [0.09, 3.49], [0.05, 3.45], [0.02, 3.42], [0.025, 3.4], [0.001, 3.37]]];
    prof.forEach((p, i) => mb.add(lathe(p.slice().reverse(), 6), at(x, 0, -0.05), i === 1 ? GLASS : IRON));
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; mb.bar(V(x + Math.sin(a) * 0.077, 3.5, -0.05 + Math.cos(a) * 0.077), V(x + Math.sin(a) * 0.122, 3.76, -0.05 + Math.cos(a) * 0.122), 0.007, 0.007, IRON, 3); }
  }
  return (_lamp = mb.build());
}
export function addPole(p, B, y0 = SOIL_TOP) {
  if (p.k === 't10' || p.k === 't12') return addMast(p, B, y0);
  B.add(lampPost(), new THREE.Matrix4().makeTranslation(wx(p.p[0]), y0 - 0.03, wz(p.p[1])), null);
}

const MAST = new THREE.Color(0x2c3833), HEAD = new THREE.Color(0x16191b);
const MAST_FOOT = new THREE.CylinderGeometry(0.32, 0.32, 0.35, 8), LAMP = new THREE.CylinderGeometry(0.12, 0.16, 0.32, 10), SPEAKER = new THREE.BoxGeometry(0.34, 0.6, 0.32);
const YOKE = new THREE.BoxGeometry(0.26, 0.12, 0.24), FLOOD = new THREE.BoxGeometry(0.22, 0.16, 0.1), RED_LIGHT = new THREE.Color(0xc8231c);
function addMast(p, B, y0) {
  const H = p.k === 't12' ? 12 : 10, b = V(wx(p.p[0]), y0 - 0.03, wz(p.p[1])), t = b.clone().add(V(0, H, 0));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  m.compose(b.clone().add(V(0, 0.175, 0)), q, V(1, 1, 1)); B.add(MAST_FOOT, m, MAST);
  B.bar(b, t, 0.13, 0.08, MAST, 10);
  // two crossarms with moving-head lights standing on them, red floods below the upper one, and a loudspeaker, as on
  // the mast behind the big basket (upload 56ee17b8); how many each mast carries is an estimate
  for (const [y, arm, n] of [[-0.55, 0.8, 4], [-1.75, 0.55, 2]]) {
    B.bar(t.clone().add(V(-arm, y, 0)), t.clone().add(V(arm, y, 0)), 0.035, 0.035, HEAD, 6);
    B.bar(t.clone().add(V(-arm, y - 0.22, 0)), t.clone().add(V(arm, y - 0.22, 0)), 0.025, 0.025, HEAD, 4);
    for (let i = 0; i < n; i++) {
      const x = -arm + (i + 0.5) * 2 * arm / n;
      q.setFromEuler(new THREE.Euler((i % 2 ? 0.25 : -0.15), 0, (i % 3 - 1) * 0.2));
      m.compose(t.clone().add(V(x, y + 0.36, 0)), q, V(1, 1.5, 1)); B.add(LAMP, m, HEAD);
      m.compose(t.clone().add(V(x, y + 0.08, 0)), q.identity(), V(1, 1, 1)); B.add(YOKE, m, HEAD);
    }
  }
  for (const x of [-0.6, 0.6]) { q.setFromEuler(new THREE.Euler(0.6, 0, 0)); m.compose(t.clone().add(V(x, -0.92, 0.08)), q, V(1, 1, 1)); B.add(FLOOD, m, RED_LIGHT); }
  m.compose(t.clone().add(V(0, -2.5, 0.2)), q.identity(), V(1, 1, 1)); B.add(SPEAKER, m, HEAD);
}

// plain massing for a kiosk footprint
export function kioskGeom(fp, h = 2.7) {
  const s = new THREE.Shape();
  fp.forEach((p, i) => { const x = p[0] - ORIGIN[0], y = p[1] - ORIGIN[1]; if (i) s.lineTo(x, y); else s.moveTo(x, y); });
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelOffset: -0.03, bevelSegments: 1 });
  g.rotateX(-Math.PI / 2);
  return g;
}
