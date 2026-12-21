// Things that stand in or beside the planters: basket posts, the big wicker basket, benches, poles,
// kiosks. Positions come from the drawing; the forms follow the site photos and are illustrative.
import * as THREE from 'three';
import { SOIL_TOP, ORIGIN, wx, wz, lin, mulc } from './const.js';
import { CELL } from './tex.js';
import { mulberry32 } from './geo.js';
import { QuadBatch } from './batch.js';
import { tuft, blooms, GREEN } from './flora.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const BLACK = new THREE.Color(0x141517);
const C = (l) => l.map(lin);
const BASKET_FLOWERS = [C(['#d81b7a', '#f0468a']), C(['#f7f4ee']), C(['#7a3fb8', '#9a5fd4']), C(['#ff6f5e']), C(['#f5c21b'])];
const BOWL = new THREE.LatheGeometry([[0.002, -0.17], [0.09, -0.17], [0.155, -0.105], [0.188, -0.025], [0.198, 0], [0.184, 0], [0.172, -0.02]].map((p) => new THREE.Vector2(p[0], p[1])), 14);
const SOILDISC = new THREE.CircleGeometry(0.172, 14).rotateX(-Math.PI / 2).translate(0, -0.02, 0);
const BALL = new THREE.SphereGeometry(1, 10, 8);

function basket(hang, B, rnd) {
  const drop = 0.4, rim = hang.clone().add(V(0, -drop, 0));
  const grey = rnd() < 0.28;
  const col = new THREE.Color(grey ? 0x8c8e8b : 0xbf5f38).multiplyScalar(0.9 + rnd() * 0.2);
  const m = new THREE.Matrix4().makeTranslation(rim.x, rim.y, rim.z);
  B.clay.add(BOWL, m, col); B.clay.add(SOILDISC, m, new THREE.Color(0x2e2119));
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; B.metal.bar(V(rim.x + Math.cos(a) * 0.19, rim.y, rim.z + Math.sin(a) * 0.19), hang, 0.0035, 0.0035, BLACK, 4); }
  const q = B.leaves, c = [rim.x, rim.y - 0.02, rim.z];
  tuft(q, c, 5, 0.34, 0.24, CELL.blob, mulc(GREEN.mid, 0.6), GREEN.mid, rnd, 0.9);
  blooms(q, c, 0.16, 0.2, 7, 0.085, CELL.petunia, BASKET_FLOWERS[Math.floor(rnd() * BASKET_FLOWERS.length)], rnd, 0.25);
  const purple = rnd() < 0.2, lo = purple ? GREEN.purpleDeep : GREEN.limeDeep, hi = purple ? GREEN.purple : GREEN.lime, n = 3 + Math.floor(rnd() * 2), a0 = rnd() * 6.283;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * 6.283, ox = Math.cos(a), oz = Math.sin(a), h = 0.3 + rnd() * 0.32;
    q.card([rim.x + ox * 0.2, rim.y - h + 0.03, rim.z + oz * 0.2], [0, 1, 0], [-oz, 0, ox], 0.3, h, CELL.trail, mulc(hi, 1.05), lo, 0.3, [ox, 0, oz]);
  }
}

// s: {k, n, p, rot}. B: {metal, clay, leaves}
export function addSupport(s, idx, B) {
  const rnd = mulberry32(104729 * (idx + 11));
  const base = V(wx(s.p[0]), SOIL_TOP - 0.03, wz(s.p[1])), H = 2.1, top = base.clone().add(V(0, H, 0));
  B.metal.bar(base, top, 0.03, 0.03, BLACK, 10);
  B.metal.bar(base, base.clone().add(V(0, 0.06, 0)), 0.085, 0.05, BLACK, 10);
  B.metal.add(BALL, new THREE.Matrix4().compose(top.clone().add(V(0, 0.04, 0)), new THREE.Quaternion(), V(0.05, 0.05, 0.05)), BLACK);
  const arms = Math.max(1, s.n | 0), L = arms > 4 ? 0.72 : 0.56;
  for (let i = 0; i < arms; i++) {
    const a = s.rot + (i / arms) * 6.283, d = V(Math.cos(a), 0, -Math.sin(a));
    const p0 = base.clone().add(V(0, H - 0.34, 0)), p1 = p0.clone().addScaledVector(d, L * 0.5).add(V(0, 0.2, 0)), p2 = p0.clone().addScaledVector(d, L).add(V(0, 0.1, 0));
    B.metal.bar(p0, p1, 0.013, 0.013, BLACK, 6); B.metal.bar(p1, p2, 0.013, 0.012, BLACK, 6);
    B.metal.bar(base.clone().add(V(0, H - 0.62, 0)), p0.clone().addScaledVector(d, L * 0.34).add(V(0, 0.13, 0)), 0.009, 0.009, BLACK, 5);
    const hook = p2.clone().add(V(0, -0.06, 0));
    B.metal.bar(p2, hook, 0.008, 0.008, BLACK, 5);
    basket(hook, B, rnd);
  }
}

// The big wicker flower basket. Returns a Group; local origin at the centre of its base.
export function bigBasket(M) {
  const g = new THREE.Group(), rnd = mulberry32(4242), zk = 0.78;
  const scaleUV = (geom, su, sv) => { const u = geom.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * su, u.getY(i) * sv); return geom; };
  const prof = [[0.05, 0], [0.7, 0], [0.86, 0.3], [0.98, 0.65], [1.05, 1.0], [1.0, 1.02]].map((p) => new THREE.Vector2(p[0], p[1]));
  const body = new THREE.Mesh(scaleUV(new THREE.LatheGeometry(prof, 44), 9, 3), M.wicker);
  body.scale.z = zk;
  const rim = new THREE.Mesh(scaleUV(new THREE.TorusGeometry(1.03, 0.075, 10, 56), 18, 1.5).rotateX(Math.PI / 2), M.wicker);
  rim.position.y = 1.0; rim.scale.z = zk;
  const foot = new THREE.Mesh(scaleUV(new THREE.TorusGeometry(0.71, 0.06, 8, 44), 14, 1.5).rotateX(Math.PI / 2), M.wicker);
  foot.position.y = 0.05; foot.scale.z = zk;
  const pts = [];
  for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24; pts.push(V(-Math.cos(a) * 1.03, 1.0 + Math.sin(a) * 1.55, 0)); }
  const curve = new THREE.CatmullRomCurve3(pts);
  const handle = new THREE.Mesh(scaleUV(new THREE.TubeGeometry(curve, 48, 0.065, 9), 16, 1.5), M.wicker);
  for (const m of [body, rim, foot, handle]) { m.castShadow = m.receiveShadow = true; g.add(m); }
  // painted panel on the front
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.56), M.panel);
  panel.position.set(0, 0.56, 0.955 * zk + 0.012); panel.rotation.x = -0.27; panel.castShadow = false; g.add(panel);
  // flowers: a heaped dome, a wrapped handle, vines over the rim
  const q = new QuadBatch();
  const mix = [C(['#e02a3e', '#c9142c']), C(['#f06a9a', '#f58fb3']), C(['#f7f4ee']), C(['#f5a52a', '#f5c21b']), C(['#7a3fb8'])];
  for (let i = 0; i < 46; i++) {
    const a = rnd() * 6.283, rr = Math.sqrt(rnd()) * 0.9, x = Math.cos(a) * rr, z = Math.sin(a) * rr * zk, y = 0.98 + (1 - rr * rr) * 0.42;
    tuft(q, [x, y - 0.08, z], 3, 0.42, 0.34, CELL.leaf, mulc(GREEN.dark, 0.6), GREEN.mid, rnd, 0.7);
    const cols = mix[Math.floor(rnd() * mix.length)];
    blooms(q, [x, y, z], 0.14, 0.2, 5, 0.14, rnd() < 0.6 ? CELL.rose : CELL.petunia, cols, rnd, 0.4);
  }
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * 6.283, ox = Math.cos(a), oz = Math.sin(a), h = 0.3 + rnd() * 0.4, purple = i % 5 === 0;
    q.card([ox * 1.09, 1.03 - h, oz * 1.09 * zk], [0, 1, 0], [-oz, 0, ox], 0.42, h, CELL.trail, purple ? GREEN.purple : mulc(GREEN.lime, 1.05), purple ? GREEN.purpleDeep : GREEN.limeDeep, 0.3, [ox, 0, oz]);
  }
  for (let i = 2; i < 47; i++) {
    const p = curve.getPoint(i / 48), t = curve.getTangent(i / 48), cols = mix[i % 3];
    for (let k = 0; k < 3; k++) {
      const a = rnd() * 6.283, nx = Math.cos(a) * t.y, ny = -Math.cos(a) * t.x, nz = Math.sin(a), l = Math.hypot(nx, ny, nz) || 1, n = [nx / l, ny / l, nz / l];
      const pos = [p.x + n[0] * 0.09, p.y + n[1] * 0.09, p.z + n[2] * 0.09];
      if (k === 0) q.disc(pos, n, 0.3, rnd() * 6.283, CELL.blob, mulc(GREEN.mid, 0.8 + rnd() * 0.3), 0.2);
      else q.disc(pos, n, 0.15 + rnd() * 0.05, rnd() * 6.283, rnd() < 0.5 ? CELL.rose : CELL.petunia, mulc(cols[Math.floor(rnd() * cols.length)], 0.9 + rnd() * 0.2), 0.2);
    }
  }
  const fl = new THREE.Mesh(q.build(), M.floraFree); fl.castShadow = fl.receiveShadow = true; g.add(fl);
  return g;
}

const SLAT = new THREE.BoxGeometry(1.7, 0.028, 0.075);
export function addBench(b, B) {
  const wood = new THREE.Color(0x9a6a42), m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), b.rot), c = V(wx(b.p[0]), 0, wz(b.p[1]));
  const put = (geom, x, y, z, rx, col) => { const e = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)); m.compose(V(x, y, z).applyQuaternion(q).add(c), q.clone().multiply(e), V(1, 1, 1)); B.add(geom, m, col); };
  for (let i = 0; i < 5; i++) put(SLAT, 0, 0.45, -0.18 + i * 0.09, 0, wood.clone().multiplyScalar(0.92 + (i % 2) * 0.1));
  for (let i = 0; i < 3; i++) put(SLAT, 0, 0.62 + i * 0.1, 0.25 + i * 0.03, 1.27, wood.clone().multiplyScalar(0.95));
  const leg = new THREE.BoxGeometry(0.05, 0.45, 0.42), back = new THREE.BoxGeometry(0.05, 0.5, 0.04);
  for (const x of [-0.75, 0.75]) { put(leg, x, 0.215, 0, 0, BLACK); put(back, x, 0.66, 0.27, -0.3, BLACK); }
}

// The drawing's AVL blocks: 'AVL POLE 4M' (p4), 'AVL TOWER 10m' (t10) and 'AVL TOWER 12m' (t12), in planters or on
// the ground. A pole: a 4 m lamp post with two lamps. A tower: a dark mast of the drawing's height with lights and
// a loudspeaker at the head, as the masts in the site photos; the head is illustrative.
export function addPole(p, B, y0 = SOIL_TOP) {
  if (p.k === 't10' || p.k === 't12') return addMast(p, B, y0);
  const b = V(wx(p.p[0]), y0 - 0.03, wz(p.p[1])), t = b.clone().add(V(0, 4, 0));
  B.bar(b, t, 0.05, 0.04, BLACK, 10);
  B.bar(t.clone().add(V(-0.35, -0.08, 0)), t.clone().add(V(0.35, -0.08, 0)), 0.02, 0.02, BLACK, 6);
  const lamp = new THREE.BoxGeometry(0.16, 0.1, 0.2), m = new THREE.Matrix4();
  for (const x of [-0.35, 0.35]) { m.compose(t.clone().add(V(x, -0.15, 0.05)), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0, 0)), V(1, 1, 1)); B.add(lamp, m, BLACK); }
}

const MAST = new THREE.Color(0x2c3833), HEAD = new THREE.Color(0x16191b);
const MAST_FOOT = new THREE.CylinderGeometry(0.32, 0.32, 0.35, 8), LAMP = new THREE.CylinderGeometry(0.12, 0.16, 0.32, 10), SPEAKER = new THREE.BoxGeometry(0.34, 0.6, 0.32);
function addMast(p, B, y0) {
  const H = p.k === 't12' ? 12 : 10, b = V(wx(p.p[0]), y0 - 0.03, wz(p.p[1])), t = b.clone().add(V(0, H, 0));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  m.compose(b.clone().add(V(0, 0.175, 0)), q, V(1, 1, 1)); B.add(MAST_FOOT, m, MAST);
  B.bar(b, t, 0.13, 0.08, MAST, 10);
  const arm = 0.75;
  B.bar(t.clone().add(V(-arm, -0.25, 0)), t.clone().add(V(arm, -0.25, 0)), 0.04, 0.04, MAST, 6);
  q.setFromEuler(new THREE.Euler(0.7, 0, 0));
  for (const x of [-arm, -arm / 3, arm / 3, arm]) { m.compose(t.clone().add(V(x, -0.45, 0.06)), q, V(1, 1, 1)); B.add(LAMP, m, HEAD); }
  m.compose(t.clone().add(V(0, -1.2, 0.2)), q.identity(), V(1, 1, 1)); B.add(SPEAKER, m, HEAD);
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
