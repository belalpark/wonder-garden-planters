// The art installations of the as-built drawing that a site photo shows: the two flower baskets (AI14, in P12) and
// the pair of flowered boots (AI10, in P39). The drawing gives where each stands, which way it turns and its
// plan sizes (measured on the sheet, +-0.3 m); it gives no heights.
// Baskets, from the photo of 20 Dec 2026 (upload 56ee17b8), scaled by the drawing's 3.6 m rim: body about 2.3 m
// high, 2.6 m across at the foot, top of the handle about 4.5 m; the small one 1.3 m across and about 1.75 m high.
// Boots, from the night photo (upload 4de3027a), which shows only their lower part: the height, 4.2 m, and
// everything above the shin are estimates. That photo shows them on turf behind a low kerb; the drawing puts
// them in P39's bed, which is followed here.
// Known from the drawing's top view alone, with no photo: the watering can and wheelbarrow (AI02, P03), the garden
// fork and trowel (AI13, P14) and the entrance gate (G01). Their outlines and places are the drawing's; their
// heights, colours and flowers are assumptions, taken after the baskets and the boots.
// The other installations cannot be made out from above, so they are not shown.
import * as THREE from 'three';
import { SOIL_TOP, wx, wz, lin, mulc } from './const.js';
import { CELL } from './tex.js';
import { mulberry32, makeNoise } from './geo.js';
import { MeshBatch, QuadBatch } from './batch.js';
import { DROP } from './wallmodel.js';
import { GREEN, tuft, vineMound } from './flora.js';

// p: plan centre (m). face: plan direction of the front. r: bed kept clear of planting. pick: sphere for picking [height, radius].
export const SCULPTURES = [
  { kind: 'basket', planter: 'P12', p: [-99.47, 14.79], face: [-0.88, -0.476], k: 1, r: 3.1, pick: [2.3, 2.2] },
  // moved 0.3 m into the bed from where the drawing was read, so that its rim clears the wall
  { kind: 'basket', planter: 'P12', p: [-99.43, 12.13], face: [-0.88, -0.476], k: 0.361, r: 1.7, pick: [0.8, 0.9], small: true },
  { kind: 'boots', planter: 'P39', p: [74.0, 80.4], face: [0.44, 0.9], r: 2.1, pick: [2.1, 1.9] },
  { kind: 'can', planter: 'P03', p: [-103.5, -83.5], face: [0, -1], r: 1.5, pick: [0.9, 1.3] },
  { kind: 'tools', planter: 'P14', p: [-67.7, 45.1], face: [0, -1], r: 2.3, pick: [0.3, 1.6] },
  { kind: 'gate', p: [-102.15, -97.1], face: [0, -1] },
];
// The two boots, relative to the pair's centre: top (centre of the opening) and toe, plan metres.
const BOOTS = [{ top: [-0.51, -0.4], toe: [-0.82, 1.44] }, { top: [0.17, -1.13], toe: [1.27, -0.21] }];

// The turf around each one in a planter, left free by flora.js's planting.
export const sculptureKeepOut = (id) => SCULPTURES.filter((s) => s.planter === id).map((s) => ({ p: s.p, r: s.r, lawn: true }));

// What of them stands on the paving, as plan outlines, for the people to walk round.
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const ON_GROUND = [rect(-101.6, -85.1, -98.8, -83.8), rect(-108.2, -100, -104.5, -95.8), rect(-99.9, -100, -96.2, -95.8)];

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const col = (h) => new THREE.Color(h);
const C = (l) => l.map(lin);
const PINK = C(['#f08fb4', '#e8709f', '#f6a9c4', '#e25f94']), WHITE = C(['#fbf6f2', '#f4e9ee', '#ffffff']);
const MIX = [PINK, WHITE, C(['#e8433f', '#d8303a']), C(['#f39a4a', '#f6b35c']), C(['#a48ad6', '#8b74c8']), C(['#f0736a', '#f58f80'])];
const CORAL = C(['#ee5a5c', '#f27a70']), MAGENTA = C(['#c22a63', '#d84a80']);
const LEAFY = lin('#2f5a30');

/* ---------- textures ---------- */
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function texture(cv, repeat) {
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// Long thin reeds laid level, tied at faint uprights: one tile is 16 reeds high and two bays wide.
function reedTexture() {
  const W = 512, H = 256, cv = canvas(W, H), g = cv.getContext('2d'), im = g.createImageData(W, H), rnd = mulberry32(77), n = 16;
  const reeds = Array.from({ length: n }, () => ({ k: 0.9 + rnd() * 0.16, w: rnd(), ph: rnd() * 6.28, cut: rnd() }));
  const grain = makeNoise(31);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, wob = 0.22 * Math.sin(u * 12.566 + reeds[Math.floor(y / H * n)].ph), yy = ((y / H * n + wob * 0.6) % n + n) % n, row = Math.floor(yy), R = reeds[row], v = yy - row;
    const bay = (u * 2) % 1, tie = Math.exp(-((Math.min(bay, 1 - bay) / 0.02) ** 2)), cut = Math.exp(-((((u - R.cut + 1.5) % 1 - 0.5) / 0.004) ** 2));
    const d = Math.min(1, Math.abs(v - 0.5) * 2), i = (y * W + x) * 4;
    let l = (0.52 + 0.54 * Math.pow(1 - d * d, 0.45)) * R.k * (1 - 0.2 * tie) * (1 - 0.35 * cut);
    l *= 0.93 + 0.14 * grain(x * 0.015 + row * 7, v * 4 + row);
    im.data[i] = 246 * l; im.data[i + 1] = (208 - 16 * R.w) * l; im.data[i + 2] = (162 - 26 * R.w) * l; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return texture(cv, true);
}
// Carved wood grain running along v.
function grainTexture() {
  const S = 256, cv = canvas(S, S), g = cv.getContext('2d'), rnd = mulberry32(78);
  g.fillStyle = '#d3a980'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 150; i++) {
    const x = rnd() * S, w = 1 + rnd() * 4, dark = rnd() < 0.55, amp = 2 + rnd() * 5, ph = rnd() * 6.28;
    g.strokeStyle = dark ? `rgba(132,88,58,${0.15 + rnd() * 0.3})` : `rgba(240,206,168,${0.2 + rnd() * 0.3})`; g.lineWidth = w;
    for (const o of [-S, 0, S]) { g.beginPath(); for (let y = 0; y <= S; y += 16) g.lineTo(x + o + Math.sin(y / S * 6.283 + ph) * amp, y); g.stroke(); }
  }
  return texture(cv, true);
}
// Painted flowers. Left half: the baskets' cream panel. Right half: the spray that climbs the boots, on clear ground.
function artTexture() {
  const S = 1024, cv = canvas(S, S), g = cv.getContext('2d'), rnd = mulberry32(79);
  const petal = (r) => { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-r * 0.75, -r * 0.35, -r * 0.6, -r * 1.05, -r * 0.08, -r * 0.94); g.lineTo(0, -r * 0.86); g.lineTo(r * 0.08, -r * 0.94); g.bezierCurveTo(r * 0.6, -r * 1.05, r * 0.75, -r * 0.35, 0, 0); g.closePath(); };
  const flower = (x, y, r, a, c0, c1) => {
    g.save(); g.translate(x, y); g.rotate(a);
    for (let i = 0; i < 5; i++) {
      g.save(); g.rotate(i * 1.2566);
      const gr = g.createRadialGradient(0, 0, r * 0.08, 0, 0, r); gr.addColorStop(0, '#c9333f'); gr.addColorStop(0.35, c0); gr.addColorStop(1, c1);
      petal(r); g.fillStyle = gr; g.fill(); g.strokeStyle = 'rgba(190,60,70,0.65)'; g.lineWidth = r * 0.03; g.stroke(); g.restore();
    }
    g.fillStyle = '#f2c65a'; g.beginPath(); g.arc(0, 0, r * 0.13, 0, 6.3); g.fill();
    for (let i = 0; i < 9; i++) { const b = i * 0.698; g.beginPath(); g.arc(Math.cos(b) * r * 0.26, Math.sin(b) * r * 0.26, r * 0.035, 0, 6.3); g.fill(); }
    g.restore();
  };
  const bud = (x, y, r, a) => {
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = '#e86a70'; g.beginPath(); g.ellipse(0, -r * 0.7, r * 0.5, r * 0.85, 0, 0, 6.3); g.fill();
    g.fillStyle = '#f49b98'; g.beginPath(); g.ellipse(-r * 0.14, -r * 0.8, r * 0.2, r * 0.6, 0.15, 0, 6.3); g.fill();
    g.fillStyle = '#33583a'; g.beginPath(); g.ellipse(0, 0, r * 0.36, r * 0.3, 0, 0, 6.3); g.fill(); g.restore();
  };
  const leaf = (x, y, L, a, c = '#2f5b40') => {
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c;
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-L * 0.36, -L * 0.3, -L * 0.24, -L * 0.8, 0, -L); g.bezierCurveTo(L * 0.24, -L * 0.8, L * 0.36, -L * 0.3, 0, 0); g.fill();
    g.strokeStyle = 'rgba(150,180,130,0.55)'; g.lineWidth = Math.max(1.5, L * 0.025); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -L * 0.9); g.stroke(); g.restore();
  };
  const stem = (pts, w, c = '#41683f') => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(pts[0], pts[1]); g.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); g.stroke(); };
  // the panel, drawn 512 x 1024 and mapped on a shape 1.5 m wide and 1.2 m high: x is stretched by 2.5
  g.save(); g.beginPath(); g.rect(0, 0, 512, S); g.clip();
  const bg = g.createLinearGradient(0, 0, 0, S); bg.addColorStop(0, '#ecdcae'); bg.addColorStop(1, '#e0cc98');
  g.fillStyle = bg; g.fillRect(0, 0, 512, S);
  g.save(); g.scale(0.4, 1); g.translate(640, 0);                     // now 1280 wide, centred
  const bx = 640;
  g.strokeStyle = '#c69a52'; g.lineWidth = 34; g.strokeRect(-bx + 17, 17, 1246, S - 34);
  g.strokeStyle = '#f7ebc6'; g.lineWidth = 8; g.strokeRect(-bx + 42, 42, 1196, S - 84);
  stem([0, 860, -30, 560, 20, 230], 11); stem([-5, 800, -190, 640, -215, 420], 10); stem([5, 780, 160, 620, 190, 400], 10); stem([-10, 690, -110, 480, -130, 250], 9);
  for (const [x, y, L, a] of [[0, 830, 190, -1.25], [0, 820, 200, 1.2], [-60, 720, 160, -1.35], [70, 700, 170, 1.25], [-175, 580, 130, -1.2], [-205, 520, 110, 0.6], [150, 520, 130, 1.4], [15, 470, 120, -0.7], [18, 400, 110, 0.8], [-105, 420, 100, -0.9], [-128, 340, 90, 0.7]]) leaf(x, y, L, a);
  flower(0, 640, 118, 0.2, '#ee7a7c', '#f6a7a4'); flower(205, 370, 142, -0.15, '#e8686f', '#f39a98');
  bud(-218, 420, 78, -0.25); bud(-132, 250, 60, -0.1); bud(22, 225, 66, 0.1);
  g.restore(); g.restore();
  // the boots' spray: 512 x 1024, tiles along its height
  const at = (y) => 768 + 70 * Math.sin(y / S * 6.283);
  g.strokeStyle = '#3f5f45'; g.lineWidth = 9; g.beginPath(); for (let y = -20; y <= S + 20; y += 16) g.lineTo(at(y), y); g.stroke();
  for (let i = 0; i < 20; i++) {
    const y = (i + 0.5) / 20 * S, sd = i % 2 ? 1 : -1, L = 100 + rnd() * 45;
    if (y > 60) leaf(at(y), y, L, sd * (0.75 + rnd() * 0.5), rnd() < 0.5 ? '#2c4c3b' : '#3d6147');
  }
  for (const [y, dx, r, a] of [[190, 40, 92, 0.3], [440, -75, 104, -0.4], [700, 55, 88, 0.9], [900, -55, 72, 0.1]]) flower(at(y) + dx, y, r, a, '#ea6a6c', '#f59c94');
  for (const [y, dx, a] of [[310, 120, 0.8], [570, -120, -0.8], [800, 125, 0.7]]) { stem([at(y + 60), y + 60, at(y) + dx * 0.5, y + 30, at(y) + dx, y], 6); bud(at(y) + dx, y, 44, a); }
  // carry the colour out under the clear pixels, so that smaller mip levels do not go dark at the edges
  const im = g.getImageData(512, 0, 512, S), d = im.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = 214; d[i + 1] = 196; d[i + 2] = 178; d[i + 3] = 1; }
  g.putImageData(im, 512, 0);
  const t = texture(cv, false); t.wrapT = THREE.RepeatWrapping;       // the spray tiles upward; the panel stays inside its half
  return t;
}

function materials(M) {
  const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, metalness: 0 }, o));
  const reed = reedTexture();
  return {
    reed: std({ map: reed, bumpMap: reed, bumpScale: 1.6, roughness: 0.62 }),
    grain: std({ map: grainTexture(), roughness: 0.7 }),
    gold: std({ roughness: 0.5, metalness: 0.3 }),
    pearl: std({ roughness: 0.24, metalness: 0.12 }),
    art: std({ map: artTexture(), roughness: 0.45, alphaTest: 0.4, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    leaves: M.floraFree,
  };
}

/* ---------- geometry ---------- */
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
// A grid of points fn(i / nu, j / nv) -> [x, y, z, u, v], both ways smooth, faces out for u to the right and v up.
// closed: the last column is the first one, so their normals are made equal.
function grid(nu, nv, fn, closed = false) {
  const P = [], U = [], I = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn(i / nu, j / nv); P.push(p[0], p[1], p[2]); U.push(p[3], p[4]); }
  const w = nu + 1;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i; I.push(a, a + 1, a + w + 1, a, a + w + 1, a + w); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  g.computeVertexNormals();
  if (closed) {
    const N = g.attributes.normal, a = V(), b = V();
    for (let j = 0; j <= nv; j++) { a.fromBufferAttribute(N, j * w); b.fromBufferAttribute(N, j * w + nu); a.add(b).normalize(); N.setXYZ(j * w, a.x, a.y, a.z); N.setXYZ(j * w + nu, a.x, a.y, a.z); }
  }
  return g;
}
// Frames along a curve that lies near a plane whose normal is `z`.
const frame = (curve, t, z) => { const p = curve.getPoint(t), T = curve.getTangent(t), N = V().crossVectors(z, T).normalize(), Bn = V().crossVectors(T, N).normalize(); return { p, T, N, B: Bn }; };

// Writes cards given in a sculpture's own frame into a world batch.
class Local {
  constructor(q, m) { this.q = q; this.m = m; this.r = new THREE.Matrix3().setFromMatrix4(m); this.s = Math.hypot(m.elements[0], m.elements[1], m.elements[2]); this.r.multiplyScalar(1 / this.s); this.v = V(); }
  P(p) { this.v.set(p[0], p[1], p[2]).applyMatrix4(this.m); return [this.v.x, this.v.y, this.v.z]; }
  D(d) { this.v.set(d[0], d[1], d[2]).applyMatrix3(this.r); return [this.v.x, this.v.y, this.v.z]; }
  disc(p, n, size, ...rest) { this.q.disc(this.P(p), this.D(n), size, ...rest); }
  card(b, d, s, w, h, cell, c0, c1, up, out) { this.q.card(this.P(b), this.D(d), this.D(s), w, h, cell, c0, c1, up, out ? this.D(out) : null); }
}
const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];

// A hanging garland down a line of points: leaves behind, blossoms in front. n: outward direction there.
function garland(L, pts, n, rnd, o) {
  let left = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    for (let s = left; s < len; s += o.step) {
      const t = s / len, j = () => (rnd() - 0.5) * o.width, out = rnd() * 0.06;
      const p = [a[0] + (b[0] - a[0]) * t + j() + n[0] * out, a[1] + (b[1] - a[1]) * t + j() * 0.6, a[2] + (b[2] - a[2]) * t + j() + n[2] * out];
      const d = norm([n[0] + (rnd() - 0.5) * 1.1, (n[1] || 0) + (rnd() - 0.4) * 0.8, n[2] + (rnd() - 0.5) * 1.1]);
      if (rnd() < o.leaf) L.disc(p, d, o.leafSize * (0.8 + rnd() * 0.5), rnd() * 6.283, CELL.blob, mulc(LEAFY, 0.75 + rnd() * 0.7), 0.25);
      if (rnd() < o.bloom) L.disc([p[0] + n[0] * 0.08, p[1], p[2] + n[2] * 0.08], d, o.size * (0.75 + rnd() * 0.5), rnd() * 6.283, o.cell(rnd), mulc(pick(o.cols, rnd), 0.86 + rnd() * 0.25), 0.3);
    }
    left = 0;
  }
}
const ROSES = { leaf: 0.75, leafSize: 0.2, bloom: 1, size: 0.11, cols: PINK, cell: () => CELL.rose };
const WISTERIA = { leaf: 0.12, leafSize: 0.14, bloom: 1, size: 0.12, cols: WHITE, cell: () => CELL.petunia };

// A flower basket in its own frame: foot at y 0, front toward +z, the handle spanning x. Sizes of the big one.
const RIM = 1.8, FOOT = 1.3, BODY = 2.27;
const bodyR = (y) => FOOT + (RIM - 0.07 - FOOT) * Math.pow(y / BODY, 0.82);
function addBasket(s, M, B, lite) {
  const rnd = mulberry32(s.small ? 515 : 414), k = s.k, white = col(0xffffff), gold = col('#e2b768'), S = lite ? 0.6 : 1;
  const seg = lite ? 36 : 64;
  // body and the soil in it
  B.reed.add(grid(seg, 5, (u, v) => { const a = u * 6.2832, y = v * (BODY - 0.1), r = bodyR(y); return [Math.sin(a) * r, y, Math.cos(a) * r, u * (s.small ? 4 : 7), v * (s.small ? 1 : 2.5)]; }, true), M, white);
  B.grain.add(new THREE.CircleGeometry(RIM - 0.1, 24).rotateX(-Math.PI / 2).translate(0, BODY - 0.12, 0), M, col('#3a2a1e'));
  // the gold band at the rim, rough as if plastered
  const lump = makeNoise(9);
  B.gold.add(grid(seg, 9, (u, v) => {
    const a = u * 6.2832, b = v * 6.2832, w = 1 + 0.1 * (lump(12 + Math.cos(a) * 9, 12 + Math.sin(a) * 9 + v * 6) - 0.5);
    const r = RIM - 0.09 - Math.cos(b) * -0.11 * w, y = BODY - 0.07 + Math.sin(b) * 0.15 * w;
    return [Math.sin(a) * r, y, Math.cos(a) * r, u, v];
  }, true), M, gold);
  // the painted panel, wider at its top, lying on the front with a raised gold frame
  const y0 = 0.58, y1 = 1.82, onBody = (x, y, off) => { const r = bodyR(y) + off, a = x / r; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  const half = (v) => 0.7 + 0.14 * v;
  B.art.add(grid(10, 4, (u, v) => { const p = onBody((u * 2 - 1) * half(v), y0 + v * (y1 - y0), 0.045); return [...p, 0.003 + u * 0.494, 0.003 + v * 0.994]; }), M, white);
  const edge = [];
  for (let i = 0; i <= 8; i++) edge.push([(i / 4 - 1) * half(0), y0]);
  for (let i = 1; i <= 4; i++) edge.push([half(i / 4), y0 + i / 4 * (y1 - y0)]);
  for (let i = 7; i >= 0; i--) edge.push([(i / 4 - 1) * half(1), y1]);
  for (let i = 3; i >= 0; i--) edge.push([-half(i / 4), y0 + i / 4 * (y1 - y0)]);
  const bars = new MeshBatch();
  for (let i = 1; i < edge.length; i++) bars.bar(V(...onBody(...edge[i - 1], 0.04)), V(...onBody(...edge[i], 0.04)), 0.028, 0.028, gold, 5);
  B.gold.add(bars.build(), M, null);

  // the handle: a fluted, slightly uneven trunk bent into an arch, bound with gold rope
  const A = 1.47, H = 1.97, Z = V(0, 0, 1), pts = [];
  for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24; pts.push(V(-Math.cos(a) * A, BODY - 0.25 + Math.pow(Math.sin(a), 0.9) * (H + 0.25), 0)); }
  const arch = new THREE.CatmullRomCurve3(pts);
  const thick = (t) => 0.27 + 0.02 * Math.sin(t * 23) + 0.015 * Math.cos(t * 9);
  const nr = lite ? 12 : 22, nl = lite ? 30 : 60, fr = [];
  for (let j = 0; j <= nl; j++) fr.push(frame(arch, j / nl, Z));
  B.grain.add(grid(nr, nl, (u, v) => {
    const f = fr[Math.round(v * nl)], a = u * 6.2832, r = thick(v) * (1 + (lite ? 0 : 0.045) * Math.cos(a * 7 + v * 9) + 0.03 * Math.cos(a * 3 - v * 14));
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    return [f.p.x + f.N.x * x + f.B.x * y, f.p.y + f.N.y * x + f.B.y * y, f.p.z + f.N.z * x + f.B.z * y, u * 2, v * 5];
  }, true), M, white);
  for (const t0 of [0.115, 0.225, 0.42, 0.6, 0.745, 0.875]) {
    const ring = [];
    for (let i = 0; i <= 16; i++) { const w = i / 16, t = t0 + (w - 0.5) * 0.075, f = frame(arch, t, Z), a = w * 6.9 + t0 * 20, r = thick(t) - 0.005; ring.push(f.p.clone().addScaledVector(f.N, Math.cos(a) * r).addScaledVector(f.B, Math.sin(a) * r)); }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring), lite ? 16 : 30, 0.072, lite ? 5 : 7); B.gold.add(g, M, gold); g.dispose();
  }

  // flowers. Card sizes are in world metres, so the small basket carries fewer heads of nearly the same size.
  const L = new Local(B.leaves, M), z = s.small ? 0.62 : 1;
  // a pink garland winding up the handle, five and a half turns
  const nG = Math.round((s.small ? 0 : 620) * S);
  for (let i = 0; i < nG; i++) {
    const t = 0.03 + 0.94 * (i + rnd()) / nG, f = frame(arch, t, Z), a = -0.6 - t * 34 + (rnd() - 0.5) * 0.35, r = thick(t) + 0.02 + rnd() * 0.07, c = Math.cos(a), d = Math.sin(a);
    const n = f.N.clone().multiplyScalar(c).addScaledVector(f.B, d), p = f.p.clone().addScaledVector(n, r).addScaledVector(f.T, (rnd() - 0.5) * 0.14);
    L.disc([p.x, p.y, p.z], norm([n.x + (rnd() - 0.5) * 0.9, n.y + (rnd() - 0.5) * 0.9, n.z + (rnd() - 0.5) * 0.9]), 0.09 + rnd() * 0.05, rnd() * 6.283, rnd() < 0.6 ? CELL.petunia : CELL.pompon, mulc(pick(PINK, rnd), 0.85 + rnd() * 0.3), 0.25);
  }
  // the heap in the basket: drifts of one kind each over dark leaves
  const nH = Math.round((s.small ? 26 : 130) * S), up = BODY - 0.06;
  for (let i = 0; i < nH; i++) {
    const a = i * 2.39996, r = Math.sqrt((i + 0.5) / nH) * (RIM - 0.12), x = Math.sin(a) * r, y = up + 0.06 + 0.32 * (1 - (r / RIM) ** 2) + rnd() * (s.small ? 0.2 : 0.26), zz = Math.cos(a) * r;
    const cols = pick(MIX, rnd), out = norm([x * 0.5, 1, zz * 0.5]);
    for (let j = 0; j < 3; j++) { const b = rnd() * 6.283; L.card([x, y - 0.12, zz], norm([Math.cos(b) * 0.7, 1, Math.sin(b) * 0.7]), [-Math.sin(b), 0, Math.cos(b)], 0.46 * z, 0.42 * z, j ? CELL.leaf : CELL.grass, mulc(LEAFY, 0.55), GREEN.mid, 0.5, out); }
    const big = rnd() < 0.3, m = big ? 4 : 8;
    for (let j = 0; j < m; j++) {
      const b = rnd() * 6.283, e = Math.sqrt(rnd()) * 0.24 / (s.small ? 0.5 : 1), px = Math.sin(b) * e, pz = Math.cos(b) * e;
      L.disc([x + px, y + (0.2 + rnd() * 0.1) * (s.small ? 1.6 : 1) - e * 0.3, zz + pz], norm([x * 0.4 + px * 2, 0.9, zz * 0.4 + pz * 2]), (big ? 0.19 : 0.12) * (0.85 + rnd() * 0.3), rnd() * 6.283, big ? CELL.pompon : rnd() < 0.5 ? CELL.rose : CELL.petunia, mulc(pick(cols, rnd), 0.88 + rnd() * 0.24), 0.35);
    }
  }
  // strands of white, lilac and red standing in the heap
  if (!s.small) for (const [x, zz, h, c] of [[-0.25, 1.1, 1.0, WHITE], [0.1, 1.05, 0.6, MIX[4]], [-1.2, 0.85, 0.5, WHITE], [0.75, 0.95, 0.5, MIX[2]], [-0.7, 1.05, 0.55, CORAL], [0.2, -1.1, 0.7, WHITE]])
    garland(L, [[x, up + 0.2, zz], [x + 0.03, up + 0.2 + h, zz]], [0, 0.2, 1], rnd, { step: 0.03 / S, width: 0.11, leaf: 0.1, leafSize: 0.12, bloom: 1, size: 0.09, cols: c, cell: () => CELL.petunia });

  // trailing over the rim: [angle from the front (rad, + right), length, style, strands]
  const drape = (ang, len, o, wide) => {
    const n = [Math.sin(ang), 0, Math.cos(ang)], r1 = RIM + 0.1, line = [[n[0] * (r1 - 0.1), BODY + 0.12, n[2] * (r1 - 0.1)], [n[0] * r1, BODY - 0.1, n[2] * r1]];
    for (let y = BODY - 0.35; y > BODY - len; y -= 0.25) { const r = Math.max(bodyR(Math.max(0, y)) + 0.1, r1 - 0.25 * (BODY - y)); const sw = Math.sin(y * 3 + ang * 7) * 0.05; line.push([Math.sin(ang + sw) * r, y, Math.cos(ang + sw) * r]); }
    garland(L, line, n, rnd, Object.assign({}, o, { step: o.step / S, width: wide }));
  };
  if (s.small) for (const [a, len] of [[0.95, 1.9], [1.15, 2.2], [1.35, 2.2], [1.6, 2.1], [1.9, 1.8], [-1.6, 0.8], [2.6, 1.2], [-2.5, 1.2]]) drape(a, len, Object.assign({ step: 0.1 }, ROSES), 0.42);
  else {
    const roses = Object.assign({ step: 0.034 }, ROSES), wist = Object.assign({ step: 0.035 }, WISTERIA), blush = Object.assign({}, wist, { cols: PINK.concat(WHITE) });
    for (const [a, len] of [[0.42, 0.95], [0.55, 1.1], [0.95, 1.5], [1.08, 1.8], [1.2, 2.0], [1.34, 2.15], [1.5, 2.2], [1.68, 2.1], [1.9, 1.7]]) drape(a, len, roses, 0.2);
    for (const [a, len] of [[0.72, 1.75], [0.8, 2.0], [1.02, 2.05], [1.27, 2.2]]) drape(a, len, a > 0.75 ? blush : wist, 0.09);
    for (const [a, len] of [[-1.12, 1.5], [-1.24, 2.0], [-1.4, 2.1], [-1.62, 1.7]]) drape(a, len, roses, 0.17);
    for (const [a, len] of [[-0.75, 0.45], [-0.4, 0.55], [-0.1, 0.5], [0.2, 0.4]]) drape(a, len, Object.assign({}, roses, { bloom: 0.8, cols: MIX[2].concat(PINK, WHITE) }), 0.14);
    for (let i = 0; i < 9; i++) drape(2.1 + i * 0.35, 0.7 + rnd() * 0.9, roses, 0.18);   // the back: not in any photo
    // white strands from the handle
    for (const [t, len] of [[0.86, 1.1], [0.9, 0.9], [0.8, 0.5]]) { const p = arch.getPoint(t); garland(L, [[p.x - 0.1, p.y - 0.1, p.z + 0.26], [p.x - 0.1, p.y - len, p.z + 0.28]], [0, 0, 1], rnd, Object.assign({}, wist, { width: 0.1, step: 0.035 / S })); }
  }

  // planting at the foot, as in the photo: sweet potato vine in lime and dark purple, coral flowers, pink roses
  const clump = (ang, dist, w, h, kind) => {
    const c = L.P([Math.sin(ang) * dist, 0.03, Math.cos(ang) * dist]), vine = kind === 'lime' || kind === 'plum';
    const n = Math.round(w * (vine ? 7 : 40) * S);
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996, r = Math.sqrt((i + 0.5) / n) * w * 0.45, p = [c[0] + Math.sin(a) * r, c[1] + h * (1 - (r / w * 2) ** 2) * 0.55, c[2] + Math.cos(a) * r];
      if (vine) { vineMound(B.leaves, [p[0], c[1], p[2]], 0.55, h * (1.1 - r / w), (kind === 'plum') !== (rnd() < 0.2), rnd); continue; }
      tuft(B.leaves, p, 2, 0.3, 0.26, CELL.blob, mulc(LEAFY, 0.6), LEAFY, rnd, 0.8);
      for (let j = 0; j < 4; j++) B.leaves.disc([p[0] + (rnd() - 0.5) * 0.3, p[1] + 0.12 + rnd() * 0.16, p[2] + (rnd() - 0.5) * 0.3], norm([(rnd() - 0.5) * 1.2, 1, (rnd() - 0.5) * 1.2]), kind === 'coral' ? 0.14 : 0.1, rnd() * 6.283, kind === 'coral' ? CELL.pompon : CELL.rose, mulc(pick(kind === 'coral' ? CORAL : PINK, rnd), 0.9 + rnd() * 0.2), 0.3);
    }
  };
  if (s.small) { clump(1.2, 1.9, 0.9, 0.6, 'pink'); clump(1.8, 2.0, 0.8, 0.5, 'pink'); clump(0.75, 2.6, 0.5, 0.3, 'plum'); }
  else for (const [a, r, w, h, kind] of [[-1.05, 1.75, 1.0, 0.95, 'coral'], [-0.72, 2.0, 1.1, 0.55, 'plum'], [-1.05, 2.35, 1.0, 0.45, 'lime'], [-1.45, 2.1, 0.9, 0.6, 'lime'], [0.05, 1.85, 0.75, 0.55, 'lime'], [0.18, 2.0, 0.7, 0.4, 'plum'], [0.72, 1.75, 0.8, 0.45, 'pink'], [0.98, 1.8, 0.9, 0.75, 'pink'], [1.2, 1.75, 0.8, 1.0, 'pink'], [0.85, 2.15, 0.6, 0.3, 'lime']]) clump(a, r, w, h, kind);
}

// One boot. Frame: +z toward the toe, y up, the opening's centre above z = 0; it leans so that its ankle stands
// `lean` in front of its opening. Rings [height, front, back, half width], from the ankle's axis.
const BOOT_H = 4.2;
const RINGS = [[0, 1.02, 0.5, 0.43], [0.05, 1.08, 0.54, 0.47], [0.2, 1.1, 0.55, 0.48], [0.215, 1.06, 0.51, 0.45], [0.36, 1.03, 0.5, 0.455], [0.55, 0.93, 0.48, 0.45], [0.75, 0.74, 0.45, 0.43], [0.95, 0.56, 0.42, 0.405],
  [1.2, 0.44, 0.39, 0.385], [1.5, 0.4, 0.385, 0.38], [2.0, 0.42, 0.41, 0.4], [2.7, 0.47, 0.46, 0.455], [3.4, 0.51, 0.51, 0.5], [4.0, 0.535, 0.535, 0.53], [BOOT_H, 0.55, 0.55, 0.545]];
const ringCurve = new THREE.CatmullRomCurve3(RINGS.map((r) => V(r[1], r[2], r[3])), false, 'centripetal');
function bootAt(y, a, lean, off = 0) {
  let i = 1; while (i < RINGS.length - 1 && RINGS[i][0] < y) i++;
  const t = Math.min(1, Math.max(0, (y - RINGS[i - 1][0]) / (RINGS[i][0] - RINGS[i - 1][0])));
  const q = ringCurve.getPoint((i - 1 + t) / (RINGS.length - 1)), c = Math.cos(a), s = Math.sin(a);
  const ax = lean * (1 - Math.min(1, Math.max(0, (y - 0.3) / (BOOT_H - 0.3))));
  const f = c > 0 ? q.x : q.y, sq = Math.sign(c) * Math.pow(Math.abs(c), 0.9);
  return [s * (q.z + off), y, ax + sq * (f + off)];
}
function addBoot(M, lean, seed, B, lite) {
  const rnd = mulberry32(seed), pearl = col('#f0dfc6'), sole = col('#e6d6ba'), gold = col('#dba94c'), S = lite ? 0.6 : 1, seg = lite ? 24 : 40;
  const skin = (y0, y1, n, off = 0) => grid(seg, n, (u, v) => { const p = bootAt(y0 + v * (y1 - y0), u * 6.2832, lean, off); return [...p, u, v]; }, true);
  B.pearl.add(skin(0, 0.2, 3), M, sole);
  B.pearl.add(skin(0.2, BOOT_H, lite ? 22 : 40), M, pearl);
  const ring = (y, r, off) => { const pts = []; for (let i = 0; i < 28; i++) pts.push(V(...bootAt(y, i / 28 * 6.2832, lean, off))); const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), lite ? 28 : 56, r, 5, true); B.gold.add(g, M, gold); g.dispose(); };
  ring(0.225, 0.028, 0.02); ring(BOOT_H, 0.045, 0);
  const inside = new THREE.CircleGeometry(0.53, 20).rotateX(-Math.PI / 2).translate(0, BOOT_H - 0.12, 0); B.grain.add(inside, M, col('#3a2a1e'));
  // painted sprays: up the outside of the shaft from the instep, on both sides
  for (const [a0, a1, y1] of [[0.5, 1.25, 3.7], [-0.75, -1.5, 3.4], [2.6, 2.9, 3.6]]) {
    const w = (y) => 0.27 / Math.max(0.4, y < 1 ? 0.62 : 0.45);
    B.art.add(grid(6, lite ? 18 : 34, (u, v) => { const y = 0.34 + v * (y1 - 0.34), a = a0 + (a1 - a0) * v + 0.16 * Math.sin(v * 7) + (u - 0.5) * w(y) * 2.1; const p = bootAt(y, a, lean, 0.008); return [...p, 0.502 + u * 0.496, v * 1.7]; }), M, col(0xffffff));
  }
  // vines of roses and white wisteria hanging from the top
  const L = new Local(B.leaves, M);
  const hang = (a, y0, y1, o, wide) => { const line = [], n = [Math.sin(a), 0, Math.cos(a)]; for (let y = y0; y > y1; y -= 0.25) line.push(bootAt(y, a + 0.12 * Math.sin(y * 2.3 + a), lean, 0.07)); if (line.length > 1) garland(L, line, n, rnd, Object.assign({}, o, { step: o.step / S, width: wide })); };
  const vine = Object.assign({}, ROSES, { step: 0.055, cols: MAGENTA, leafSize: 0.2, bloom: 0.55 }), wist = Object.assign({}, WISTERIA, { step: 0.045, cols: WHITE.concat(PINK.slice(0, 1)) });
  for (const [a, y] of [[1.75, 0.75], [1.95, 1.1], [-1.85, 0.9], [-2.05, 1.3], [3.1, 1.6], [2.5, 2.2], [-2.6, 2.0]]) hang(a, BOOT_H + 0.05, y, vine, 0.2);
  for (const [a, y] of [[0.1, 2.9], [-0.35, 2.4], [0.75, 2.6], [-1.15, 2.5], [1.5, 2.1]]) hang(a, BOOT_H + 0.05, y, wist, 0.12);
  for (let i = 0; i < 60 * S; i++) {   // flowers filling the opening: an estimate, the photo stops below it
    const a = i * 2.4, r = Math.sqrt((i + 0.5) / (60 * S)) * 0.46, p = [Math.sin(a) * r, BOOT_H + 0.22 * (1 - r * r * 2) + 0.05, Math.cos(a) * r], n = norm([p[0], 0.7, p[2]]);
    L.disc(p, n, 0.32, rnd() * 6.283, CELL.blob, mulc(LEAFY, 0.8 + rnd() * 0.6), 0.3);
    for (let j = 0; j < 3; j++) L.disc([p[0] + (rnd() - 0.5) * 0.25, p[1] + 0.06 + rnd() * 0.08, p[2] + (rnd() - 0.5) * 0.25], n, 0.14, rnd() * 6.283, rnd() < 0.5 ? CELL.rose : CELL.petunia, pick(rnd() < 0.6 ? MAGENTA : WHITE, rnd), 0.3);
  }
}

// The drawing's outline of each, in a frame with +x to plan east, +z to plan south.
function addCan(M, B, lite) {
  const rnd = mulberry32(717), pearl = col('#f0dfc6'), gold = col('#dba94c'), seg = lite ? 24 : 40, S = lite ? 0.6 : 1;
  const H = 1.35, R = (y) => 0.74 - 0.13 * (y / H) + 0.03 * Math.sin(y * 4);
  B.pearl.add(grid(seg, 8, (u, v) => { const a = u * 6.2832, r = R(v * H); return [Math.sin(a) * r, v * H, Math.cos(a) * r, u, v]; }, true), M, pearl);
  B.grain.add(new THREE.CircleGeometry(0.62, 20).rotateX(-Math.PI / 2).translate(0, H - 0.05, 0), M, col('#3a2a1e'));
  const hoop = (y, r) => B.gold.add(new THREE.TorusGeometry(R(y) + 0.01, r, 6, seg).rotateX(Math.PI / 2).translate(0, y, 0), M, gold);
  hoop(0.05, 0.05); hoop(0.95, 0.03); hoop(H, 0.05);
  const tube = (pts, r, mat, c) => B[mat].add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), lite ? 14 : 26, r, lite ? 6 : 10), M, c);
  tube([[0.55, 0.3, 0.05], [1.0, 0.55, 0.05], [1.5, 1.05, 0.05], [1.92, 1.5, 0.05]], 0.095, 'pearl', pearl);        // spout
  B.gold.add(new THREE.CylinderGeometry(0.33, 0.1, 0.24, 20).rotateZ(-0.85).translate(2.0, 1.58, 0.05), M, gold);   // its rose
  tube([[-0.45, H, 0], [-0.3, H + 0.5, 0], [0.12, H + 0.62, 0], [0.48, H + 0.36, 0], [0.55, H, 0]], 0.05, 'gold', gold);
  tube([[-0.6, 1.2, 0], [-0.98, 1.12, 0], [-1.0, 0.7, 0], [-0.68, 0.38, 0]], 0.05, 'gold', gold);
  for (const a0 of [-0.35, 2.8]) B.art.add(grid(6, 10, (u, v) => { const y = 0.12 + v * 1.12, a = a0 + 0.55 * v + (u - 0.5) * 0.85, r = R(y) + 0.008; return [Math.sin(a) * r, y, Math.cos(a) * r, 0.502 + u * 0.496, v * 0.9]; }), M, col(0xffffff));
  heap(new Local(B.leaves, M), 0, H, 0, 0.58, 0.58, 16 * S, rnd);
  // the barrow stands on the ground beside the wall, wheel toward the can
  const G = M.clone(), wood = col('#a87446'); G.elements[13] = 0;
  const x0 = 2.75, x1 = 3.95, z = 0.98;
  B.grain.add(grid(4, 1, (u, v) => { const k = Math.min(3, Math.floor(u * 4 + 1e-6)), o = 0.12 * v, c = [[x0 - o, z + 0.45 + o], [x1 + o, z + 0.45 + o], [x1 + o, z - 0.45 - o], [x0 - o, z - 0.45 - o]][k % 4]; const q = u >= 1 ? [x0 - o, z + 0.45 + o] : c; return [q[0], 0.4 + v * 0.42, q[1], u * 4, v]; }).toNonIndexed(), G, wood);
  B.grain.add(new THREE.BoxGeometry(x1 - x0, 0.05, 0.9).translate((x0 + x1) / 2, 0.42, z), G, wood);
  const P = new MeshBatch();
  for (const sd of [-1, 1]) { P.bar(V(x0 - 0.5, 0.3, z + sd * 0.12), V(x1 + 0.6, 0.62, z + sd * 0.44), 0.035, 0.035, gold, 6); P.bar(V(x1 - 0.1, 0.45, z + sd * 0.38), V(x1, 0, z + sd * 0.38), 0.035, 0.03, gold, 6); }
  P.add(new THREE.TorusGeometry(0.27, 0.05, 6, 20).translate(x0 - 0.42, 0.3, z), new THREE.Matrix4(), gold);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; P.bar(V(x0 - 0.42 - Math.cos(a) * 0.26, 0.3 - Math.sin(a) * 0.26, z), V(x0 - 0.42 + Math.cos(a) * 0.26, 0.3 + Math.sin(a) * 0.26, z), 0.015, 0.015, gold, 4); }
  B.gold.add(P.build(), G, null);
  heap(new Local(B.leaves, G), (x0 + x1) / 2, 0.74, z, 0.6, 0.48, 18 * S, rnd);
}
// Flowers heaped on an oval, drifts of one kind each over leaves.
function heap(L, x, y, z, rx, rz, n, rnd) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, r = Math.sqrt((i + 0.5) / n), p = [x + Math.sin(a) * r * rx, y + 0.2 * (1 - r * r), z + Math.cos(a) * r * rz], out = norm([Math.sin(a) * r, 0.9, Math.cos(a) * r]), cols = pick(MIX, rnd);
    for (let j = 0; j < 2; j++) L.disc([p[0], p[1] + 0.03, p[2]], out, 0.4, rnd() * 6.283, CELL.blob, mulc(LEAFY, 0.7 + rnd() * 0.6), 0.3);
    for (let j = 0; j < 7; j++) L.disc([p[0] + (rnd() - 0.5) * 0.3, p[1] + 0.08 + rnd() * 0.12, p[2] + (rnd() - 0.5) * 0.3], norm([out[0] + rnd() - 0.5, 1, out[2] + rnd() - 0.5]), 0.12 + rnd() * 0.04, rnd() * 6.283, rnd() < 0.5 ? CELL.rose : CELL.petunia, mulc(pick(cols, rnd), 0.88 + rnd() * 0.24), 0.3);
  }
}
// Fork 2.9 m and trowel 2.4 m, lying on the turf with their handles a little raised.
function addTools(M, B, lite) {
  const metal = col('#e9dcc4'), gold = col('#dba94c'), wood = col('#c08a58'), n = lite ? 8 : 14;
  const handle = (x0, x1, z0, z1, y0, y1) => {
    const a = V(x0, y0, z0), b = V(x1, y1, z1), P = new MeshBatch(), Q = new MeshBatch();
    P.bar(a, b, 0.17, 0.13, wood, n, [1, 2]); P.add(new THREE.SphereGeometry(0.17, n, 8), new THREE.Matrix4().makeTranslation(a.x, a.y, a.z), wood); B.grain.add(P.build(), M, null);
    const c = b.clone().lerp(a, 0.12); Q.bar(c, b.clone().lerp(a, -0.08), 0.16, 0.15, gold, n); const e = a.clone().lerp(b, 0.12); Q.bar(e, e.clone().lerp(b, 0.05), 0.185, 0.185, gold, n); B.gold.add(Q.build(), M, null);
  };
  // fork: handle to the west, four curved tines to the east
  handle(-2.15, -0.95, -0.74, -0.78, 0.55, 0.33);
  B.pearl.add(new THREE.SphereGeometry(1, 16, 10).scale(0.42, 0.09, 0.46).translate(-0.55, 0.26, -0.78), M, metal);
  for (let i = 0; i < 4; i++) { const z = -1.16 + i * 0.27; B.pearl.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-0.55, 0.25, -0.78 + (z + 0.78) * 0.7), V(-0.2, 0.27, z), V(0.2, 0.2, z), V(0.55, 0.05, z)]), 12, 0.085, 6), M, metal); }
  // trowel: a hollowed blade to the west, handle to the east
  B.pearl.add(grid(12, 12, (u, v) => {
    const t = v, w = 0.36 * Math.pow(Math.sin(Math.min(1, t * 1.35 + 0.02) * Math.PI / 2), 0.7) * (t > 0.75 ? 1 - (t - 0.75) * 1.6 : 1), k = 1 - u * 2;
    return [-0.52 + t * 1.3, 0.06 + 0.2 * k * k * (0.4 + w) + 0.18 * t, 0.55 + 0.1 * t - k * w, u, v];
  }), M, metal);
  B.pearl.add(grid(12, 12, (u, v) => {
    const t = v, w = 0.36 * Math.pow(Math.sin(Math.min(1, t * 1.35 + 0.02) * Math.PI / 2), 0.7) * (t > 0.75 ? 1 - (t - 0.75) * 1.6 : 1), k = u * 2 - 1;
    return [-0.52 + t * 1.3, 0.03 + 0.2 * k * k * (0.4 + w) + 0.18 * t, 0.55 + 0.1 * t - k * w, u, v];
  }), M, metal);
  handle(1.85, 0.78, 0.88, 0.68, 0.5, 0.26);
}
// The entrance gate: two pillars in flowers and a thin board across, 9.3 m long, 5 m clear between the flowers.
function addGate(M, B, lite) {
  const rnd = mulberry32(818), pearl = col('#f0dfc6'), gold = col('#dba94c'), S = lite ? 0.55 : 1, H = 5, L = new Local(B.leaves, M);
  const box = (k, sx, sy, sz, x, y, z, c) => B[k].add(new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z), M, c);
  box('pearl', 9.3, 0.95, 0.2, 0.05, H - 0.65, 0, pearl);
  for (const y of [H - 1.14, H - 0.16]) box('gold', 9.36, 0.07, 0.26, 0.05, y, 0, gold);
  for (const x of [-4.2, 4.15]) {
    box('pearl', 1.62, H, 1.0, x, H / 2, 0, pearl); box('gold', 1.78, 0.14, 1.16, x, H, 0, gold); box('gold', 1.7, 0.08, 1.08, x, 1.9, 0, gold);
    // the flower bank round the foot, 3.6 by 2.5 m in the drawing, thinning upward
    const n = Math.round(230 * S);
    for (let i = 0; i < n; i++) {
      const t = Math.pow(rnd(), 1.5), y = 0.1 + t * 3.1, a = rnd() * 6.283, k = Math.pow(1 - t, 0.8), rx = 0.85 + 0.9 * k, rz = 0.55 + 0.72 * k, p = [x + Math.sin(a) * rx, y, Math.cos(a) * rz], o = norm([Math.sin(a), 0.35, Math.cos(a)]), cols = pick(MIX.slice(0, 3).concat([PINK]), rnd);
      L.disc(p, o, 0.62, rnd() * 6.283, CELL.blob, mulc(LEAFY, 0.6 + rnd() * 0.7), 0.25);
      for (let j = 0; j < 4; j++) L.disc([p[0] + o[0] * 0.09 + (rnd() - 0.5) * 0.4, y + (rnd() - 0.5) * 0.4, p[2] + o[2] * 0.09 + (rnd() - 0.5) * 0.4], norm([o[0] + (rnd() - 0.5) * 0.7, 0.4, o[2] + (rnd() - 0.5) * 0.7]), 0.16 + rnd() * 0.1, rnd() * 6.283, rnd() < 0.6 ? CELL.rose : CELL.pompon, mulc(pick(cols, rnd), 0.88 + rnd() * 0.24), 0.3);
    }
    // the two square pots in front of each pillar
    for (const [dx, dz, r] of [[-0.05, 2.45, 0], [0.7, 2.0, 0.78]]) { B.pearl.add(new THREE.BoxGeometry(0.5, 0.5, 0.5).rotateY(r).translate(x + dx, 0.25, dz), M, pearl); heap(L, x + dx, 0.5, dz, 0.24, 0.24, 5, rnd); }
  }
}

// All of them in the garden: a handful of merged meshes. lite: fewer cards and facets, for phones.
export function buildSculptures(M, lite) {
  const mats = materials(M), B = { leaves: new QuadBatch() }, group = new THREE.Group(), pickList = [];
  for (const k of ['reed', 'grain', 'gold', 'pearl', 'art']) B[k] = new MeshBatch();
  const y = SOIL_TOP - DROP - 0.03;
  // a frame standing at plan point p with its +z along plan direction d
  const stand = (p, d, k = 1) => new THREE.Matrix4().compose(V(wx(p[0]), y, wz(p[1])), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.atan2(d[0], -d[1])), V(k, k, k));
  for (const s of SCULPTURES) {
    if (s.kind === 'basket') addBasket(s, stand(s.p, s.face, s.k), B, lite);
    else if (s.kind === 'can') addCan(stand(s.p, s.face), B, lite);
    else if (s.kind === 'tools') addTools(stand(s.p, s.face), B, lite);
    else if (s.kind === 'gate') { const m = stand(s.p, s.face); m.elements[13] = 0; addGate(m, B, lite); }
    else BOOTS.forEach((b, i) => {
      const d = [b.toe[0] - b.top[0], b.toe[1] - b.top[1]], l = Math.hypot(d[0], d[1]);
      addBoot(stand([s.p[0] + b.top[0], s.p[1] + b.top[1]], [d[0] / l, d[1] / l]), l - 1.08, 616 + i, B, lite);
    });
    if (!s.pick) continue;
    const m = new THREE.Mesh(new THREE.SphereGeometry(s.pick[1], 10, 8), new THREE.MeshBasicMaterial());
    m.position.set(wx(s.p[0]), y + s.pick[0], wz(s.p[1])); m.updateMatrixWorld(); m.userData.id = s.planter; pickList.push(m);
  }
  for (const k in B) if (!B[k].empty()) { const m = new THREE.Mesh(B[k].build(), mats[k]); m.name = 'sculpture-' + k; m.castShadow = k !== 'art'; m.receiveShadow = true; group.add(m); }
  return { group, pick: pickList, blocks: ON_GROUND };
}
