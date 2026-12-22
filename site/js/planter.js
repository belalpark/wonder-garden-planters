// One planter: wall, bed, foot shade. The bed is built once in world coordinates and shown in both views with
// different materials; the wall is built per view (wallmodel.js).
import * as THREE from 'three';
import { COURSE, COURSES, SOIL_TOP, ORIGIN, wx, wz, offsetRing } from './const.js';
import { wallModelGeometry, SITE_WALL, DROP } from './wallmodel.js';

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

// second UV set: position inside the planter's distance-field raster, for per-planter masks
function addFieldUV(g, field) {
  const p = g.attributes.position, uv1 = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i) + ORIGIN[0], py = p.getY(i) + ORIGIN[1];
    uv1[i * 2] = (px - field.x0) / field.size[0]; uv1[i * 2 + 1] = 1 - (py - field.y0) / field.size[1];
  }
  g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
}

// the outline of the cap in the section views: the water running over it is drawn on this
function capGeom(pl, field) {
  const s = shapeOf(offsetRing(pl.outer, 0.018));
  for (const r of pl.inners) s.holes.push(pathOf(offsetRing(r, -0.012).reverse()));
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelOffset: -0.01, bevelSegments: 2, steps: 1 });
  addFieldUV(g, field);
  g.rotateX(-Math.PI / 2);
  g.translate(0, COURSE * COURSES + 0.01, 0);
  return g;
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
  return { pl, cap: capGeom(pl, field), contact: contactGeom(pl), bed: bedGeom(pl, field) };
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

// Meshes for one view. M: material library of that view. geo: buildPlanterGeometry result. In the garden (size
// SITE_WALL) the group stands lower than the section by DROP; its wall and foot shade are lifted back to the ground.
export function planterMeshes(geo, M, extra, step = 2, size = SITE_WALL) {
  const grp = new THREE.Group(), up = size === SITE_WALL ? DROP : 0;
  const wall = new THREE.Mesh(wallModelGeometry(geo.pl, step, size), M.wall); wall.castShadow = wall.receiveShadow = true; wall.position.y = up;
  const bed = new THREE.Mesh(geo.bed, M.lawn); bed.receiveShadow = true;
  const mulch = new THREE.Mesh(geo.bed, extra.mulch); mulch.receiveShadow = true; mulch.renderOrder = 1;
  const contact = new THREE.Mesh(geo.contact, extra.contact); contact.renderOrder = 2; contact.position.y = up;
  grp.add(wall, bed, mulch, contact);
  return { grp, wall, bed, mulch, contact };
}
