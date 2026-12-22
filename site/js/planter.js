// One planter: block wall, cap, bed. Geometry is built once in world coordinates and can be shown in
// both views with different materials.
import * as THREE from 'three';
import { COURSE, COURSES, WALL_T, BLOCK_L, SOIL_TOP, ORIGIN, wx, wz, offsetRing } from './const.js';
import { splitRuns, polyLengths, pointAt, mulberry32, hashStr } from './geo.js';
import { MeshBatch } from './batch.js';

const BLOCK_D = 0.2;

function shapeOf(ring) {
  const s = new THREE.Shape();
  ring.forEach((p, i) => { const x = p[0] - ORIGIN[0], y = p[1] - ORIGIN[1]; if (i) s.lineTo(x, y); else s.moveTo(x, y); });
  s.closePath();
  return s;
}
function pathOf(ring) {
  const s = new THREE.Path();
  ring.forEach((p, i) => { const x = p[0] - ORIGIN[0], y = p[1] - ORIGIN[1]; if (i) s.lineTo(x, y); else s.moveTo(x, y); });
  s.closePath();
  return s;
}

function wallBlocks(pl) {
  const rnd = mulberry32(hashStr(pl.id) ^ 0x51f3);
  const mats = [], cells = [], cols = [];
  const P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), M4 = new THREE.Matrix4();
  const put = (p0, p1, k) => {
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1], len = Math.hypot(dx, dy);
    if (len < 0.03) return;
    const tx = dx / len, ty = dy / len;
    const cx = (p0[0] + p1[0]) / 2 - ty * BLOCK_D / 2, cy = (p0[1] + p1[1]) / 2 + tx * BLOCK_D / 2;
    P.set(wx(cx), k * COURSE + COURSE / 2, wz(cy));
    Q.setFromAxisAngle(Y, Math.atan2(ty, tx));
    S.set(len / BLOCK_L, 1, 1);
    M4.compose(P, Q, S);
    for (let i = 0; i < 16; i++) mats.push(M4.elements[i]);
    const c = Math.floor(rnd() * 4), r = Math.min(1, len / BLOCK_L);
    let u0 = (c % 2) * 0.5 + (0.5 - 0.5 * r) * (rnd() < 0.5 ? 0 : 1), su = 0.5 * r;
    if (rnd() < 0.5) { u0 += su; su = -su; }
    let v0 = Math.floor(c / 2) * 0.5, sv = 0.5;
    if (rnd() < 0.5) { v0 += sv; sv = -sv; }
    cells.push(u0, v0, su, sv);
    const t = (0.9 + rnd() * 0.16) * (rnd() < 0.07 ? 0.86 : 1) * (k === 0 ? 0.93 : 1), w = (rnd() - 0.5) * 0.05;
    cols.push(t * (1 + w), t, t * (1 - w));
  };
  for (const run of splitRuns(pl.outer, 24)) {
    const pts = run.pts, L = polyLengths(pts), len = L[L.length - 1];
    if (len < 0.05) continue;
    const n = Math.max(1, Math.round(len / BLOCK_L)), bl = len / n;
    const at = (s) => pointAt(pts, L, run.closed ? ((s % len) + len) % len : s);
    for (let k = 0; k < COURSES; k++) {
      const odd = k % 2 === 1;
      if (run.closed) {
        const off = odd ? bl / 2 : 0;
        for (let i = 0; i < n; i++) { const a = at(i * bl + off), b = at(i * bl + off + bl * 0.9999); put(a, b, k); }
      } else {
        const e = 0.003;
        if (!odd) for (let i = 0; i < n; i++) put(at(Math.max(e, i * bl)), at(Math.min(len - e, (i + 1) * bl)), k);
        else {
          put(at(e), at(bl / 2), k);
          for (let i = 0; i < n - 1; i++) put(at(bl / 2 + i * bl), at(bl / 2 + (i + 1) * bl), k);
          put(at(len - bl / 2), at(len - e), k);
        }
      }
    }
  }
  const g = new THREE.BoxGeometry(BLOCK_L, COURSE, BLOCK_D);
  g.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(cells), 4));
  return { geom: g, count: mats.length / 16, matrix: new THREE.InstancedBufferAttribute(new Float32Array(mats), 16), color: new THREE.InstancedBufferAttribute(new Float32Array(cols), 3) };
}

// second UV set: position inside the planter's distance-field raster, for per-planter masks
function addFieldUV(g, field) {
  const p = g.attributes.position, uv1 = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i) + ORIGIN[0], py = p.getY(i) + ORIGIN[1];
    uv1[i * 2] = (px - field.x0) / field.size[0]; uv1[i * 2 + 1] = 1 - (py - field.y0) / field.size[1];
  }
  g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
}

function capGeom(pl, field) {
  const s = shapeOf(offsetRing(pl.outer, 0.018));
  for (const r of pl.inners) s.holes.push(pathOf(offsetRing(r, -0.012).reverse()));
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelOffset: -0.01, bevelSegments: 2, steps: 1 });
  addFieldUV(g, field);
  g.rotateX(-Math.PI / 2);
  g.translate(0, COURSE * COURSES + 0.01, 0);
  return g;
}

// thin dark joints across the cap, every 80 cm or so
function capJoints(pl) {
  const b = new MeshBatch(), col = new THREE.Color(0x5a554c), box = new THREE.BoxGeometry(0.007, 0.104, WALL_T + 0.044);
  const pts = pl.outer.concat([pl.outer[0]]), L = polyLengths(pts), len = L[L.length - 1];
  const n = Math.max(3, Math.round(len / 0.8)), m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  const rnd = mulberry32(hashStr(pl.id) ^ 0x77);
  for (let i = 0; i < n; i++) {
    const s = (i + 0.3 + rnd() * 0.4) * len / n;
    const a = pointAt(pts, L, s), c = pointAt(pts, L, Math.min(len, s + 0.05)), e = pointAt(pts, L, Math.max(0, s - 0.05));
    const dx = c[0] - e[0], dy = c[1] - e[1], l = Math.hypot(dx, dy) || 1, tx = dx / l, ty = dy / l;
    const px = a[0] - ty * (WALL_T / 2 - 0.003), py = a[1] + tx * (WALL_T / 2 - 0.003);
    q.setFromAxisAngle(Y, Math.atan2(ty, tx));
    m.compose(new THREE.Vector3(wx(px), COURSE * COURSES + 0.05, wz(py)), q, new THREE.Vector3(1, 1, 1));
    b.add(box, m, col);
  }
  return b.build();
}

// soft dark band on the ground at the foot of the wall
export function contactGeom(pl, width = 0.45) {
  const inner = offsetRing(pl.outer, -0.02), outer = offsetRing(pl.outer, width), n = inner.length;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < n; i++) { pos.push(wx(inner[i][0]), 0.006, wz(inner[i][1]), wx(outer[i][0]), 0.006, wz(outer[i][1])); uv.push(0, 0, 1, 0); }
  for (let i = 0; i < n; i++) { const a = i * 2, b = ((i + 1) % n) * 2; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function bedGeom(pl, field) {
  const shapes = pl.inners.map((r) => shapeOf(offsetRing(r, 0.02)));
  const g = new THREE.ShapeGeometry(shapes);
  addFieldUV(g, field);
  g.rotateX(-Math.PI / 2);
  g.translate(0, SOIL_TOP, 0);
  return g;
}

// The solid outline of the planter, used for picking and as a simple shadow caster.
export function hullGeom(pl, h = COURSE * COURSES + 0.1) {
  const g = new THREE.ExtrudeGeometry(shapeOf(pl.outer), { depth: h, bevelEnabled: false, steps: 1 });
  g.rotateX(-Math.PI / 2);
  return g;
}

export function buildPlanterGeometry(pl, field) {
  return { blocks: wallBlocks(pl), cap: capGeom(pl, field), joints: capJoints(pl), contact: contactGeom(pl), bed: bedGeom(pl, field) };
}

// A mask the size of the planter's distance field, drawn from fn(x, y) -> 0..1, lightly blurred.
export function maskTexture(field, fn) {
  const { w, h, res, x0, y0 } = field;
  const A = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) A[j * w + i] = fn(x0 + (i + 0.5) / res, y0 + (j + 0.5) / res);
  const B = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let s = 0, n = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const x = i + di, y = j + dj; if (x < 0 || y < 0 || x >= w || y >= h) continue; s += A[y * w + x]; n++; }
    B[j * w + i] = s / n;
  }
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'), img = g.createImageData(w, h);
  for (let i = 0; i < w * h; i++) { const v = Math.round(B[i] * 255); img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.channel = 1; t.colorSpace = THREE.NoColorSpace;
  return t;
}

// Meshes for one view. M: material library of that view. geo: buildPlanterGeometry result.
export function planterMeshes(geo, M, extra) {
  const grp = new THREE.Group();
  const bl = new THREE.InstancedMesh(geo.blocks.geom, M.block, geo.blocks.count);
  bl.instanceMatrix = geo.blocks.matrix; bl.instanceColor = geo.blocks.color;
  bl.castShadow = bl.receiveShadow = true; bl.frustumCulled = false;
  const cap = new THREE.Mesh(geo.cap, M.cap); cap.castShadow = cap.receiveShadow = true;
  const joints = new THREE.Mesh(geo.joints, M.matteClip); joints.receiveShadow = true;
  const bed = new THREE.Mesh(geo.bed, M.lawn); bed.receiveShadow = true;
  const mulch = new THREE.Mesh(geo.bed, extra.mulch); mulch.receiveShadow = true; mulch.renderOrder = 1;
  const contact = new THREE.Mesh(geo.contact, extra.contact); contact.renderOrder = 2;
  grp.add(bl, cap, joints, bed, mulch, contact);
  return { grp, blocks: bl, cap, joints, bed, mulch, contact };
}
