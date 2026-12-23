// Small helpers shared by sculptures.js and installations.js: vectors, flower palettes, a point-grid surface, and flower
// cards placed in a sculpture's own frame.
import * as THREE from 'three';
import { lin } from './const.js?v=560248f2fa';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const col = (h) => new THREE.Color(h);
export const C = (l) => l.map(lin);
export const PINK = C(['#f08fb4', '#e8709f', '#f6a9c4', '#e25f94']), WHITE = C(['#fbf6f2', '#f4e9ee', '#ffffff']);
export const MIX = [PINK, WHITE, C(['#e8433f', '#d8303a']), C(['#f39a4a', '#f6b35c']), C(['#a48ad6', '#8b74c8']), C(['#f0736a', '#f58f80'])];
export const CORAL = C(['#ee5a5c', '#f27a70']), MAGENTA = C(['#c22a63', '#d84a80']);
export const LEAFY = lin('#2f5a30');

export const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
// A grid of points fn(i / nu, j / nv) -> [x, y, z, u, v], both ways smooth, faces out for u to the right and v up.
// closed: the last column is the first one, so their normals are made equal.
export function grid(nu, nv, fn, closed = false) {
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
// Writes cards given in a sculpture's own frame into a world batch.
export class Local {
  constructor(q, m) { this.q = q; this.m = m; this.r = new THREE.Matrix3().setFromMatrix4(m); this.s = Math.hypot(m.elements[0], m.elements[1], m.elements[2]); this.r.multiplyScalar(1 / this.s); this.v = V(); }
  P(p) { this.v.set(p[0], p[1], p[2]).applyMatrix4(this.m); return [this.v.x, this.v.y, this.v.z]; }
  D(d) { this.v.set(d[0], d[1], d[2]).applyMatrix3(this.r); return [this.v.x, this.v.y, this.v.z]; }
  disc(p, n, size, ...rest) { this.q.disc(this.P(p), this.D(n), size, ...rest); }
  card(b, d, s, w, h, cell, c0, c1, up, out) { this.q.card(this.P(b), this.D(d), this.D(s), w, h, cell, c0, c1, up, out ? this.D(out) : null); }
}
export const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];
