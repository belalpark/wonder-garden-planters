// Geometry accumulators: many small parts merged into one mesh so a planter is a handful of draw calls.
import * as THREE from 'three';

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();

// Merges arbitrary indexed geometries, each with a transform and a flat colour (color null: keep the
// geometry's own vertex colours, for a part built in a batch of its own and then placed as a whole).
export class MeshBatch {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.idx = []; this.count = 0; }
  add(geom, matrix, color, uvScale = null) {
    const p = geom.attributes.position, n = geom.attributes.normal, u = geom.attributes.uv, base = this.count;
    const vc = color ? null : geom.attributes.color;
    _nm.getNormalMatrix(matrix);
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i).applyMatrix4(matrix); this.pos.push(_v.x, _v.y, _v.z);
      _n.fromBufferAttribute(n, i).applyMatrix3(_nm).normalize(); this.nor.push(_n.x, _n.y, _n.z);
      if (u) this.uv.push(u.getX(i) * (uvScale ? uvScale[0] : 1), u.getY(i) * (uvScale ? uvScale[1] : 1)); else this.uv.push(0, 0);
      if (vc) this.col.push(vc.getX(i), vc.getY(i), vc.getZ(i)); else this.col.push(color.r, color.g, color.b);
    }
    if (geom.index) { const a = geom.index.array; for (let i = 0; i < a.length; i++) this.idx.push(a[i] + base); }
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
    this.count += p.count;
  }
  // A round bar from a to b (Vector3), radii ra at a and rb at b.
  bar(a, b, ra, rb, color, radial = 8, uvScale = null) {
    const len = a.distanceTo(b); if (len < 1e-5) return;
    const g = new THREE.CylinderGeometry(rb, ra, len, radial, 1, false);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    m.compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
    this.add(g, m, color, uvScale); g.dispose();
  }
  empty() { return this.count === 0; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

// Textured cards from a 4 x 4 atlas, with per-vertex colour and hand-set normals.
export class QuadBatch {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.n = 0; }
  // Four corners a,b,c,d (arrays) counter-clockwise as seen from the lit side; uv covers atlas cell `cell`.
  // nrm: normal used for all four vertices. c0/c1: colours at the a-b edge and the c-d edge.
  quad(a, b, c, d, nrm, cell, c0, c1 = c0) {
    const u0 = (cell % 4) / 4, v0 = 1 - (Math.floor(cell / 4) + 1) / 4, e = 0.004;
    this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    for (let i = 0; i < 4; i++) this.nor.push(nrm[0], nrm[1], nrm[2]);
    this.uv.push(u0 + e, v0 + e, u0 + 0.25 - e, v0 + e, u0 + 0.25 - e, v0 + 0.25 - e, u0 + e, v0 + 0.25 - e);
    this.col.push(c0[0], c0[1], c0[2], c0[0], c0[1], c0[2], c1[0], c1[1], c1[2], c1[0], c1[1], c1[2]);
    this.n++;
  }
  // A card standing on its bottom edge. base: centre of the bottom edge. dir: unit vector along the card's
  // height. side: unit vector along its width. up: weight of world-up blended into the normal.
  card(base, dir, side, w, h, cell, c0, c1, up = 0.5, out = null) {
    const hx = side[0] * w / 2, hy = side[1] * w / 2, hz = side[2] * w / 2;
    const a = [base[0] - hx, base[1] - hy, base[2] - hz], b = [base[0] + hx, base[1] + hy, base[2] + hz];
    const c = [b[0] + dir[0] * h, b[1] + dir[1] * h, b[2] + dir[2] * h], d = [a[0] + dir[0] * h, a[1] + dir[1] * h, a[2] + dir[2] * h];
    let nx = side[1] * dir[2] - side[2] * dir[1], ny = side[2] * dir[0] - side[0] * dir[2], nz = side[0] * dir[1] - side[1] * dir[0];
    if (out) { if (nx * out[0] + ny * out[1] + nz * out[2] < 0) { nx = -nx; ny = -ny; nz = -nz; } nx = nx * 0.35 + out[0] * 0.65; ny = ny * 0.35 + out[1] * 0.65; nz = nz * 0.35 + out[2] * 0.65; }
    else if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    ny += up; const l = Math.hypot(nx, ny, nz) || 1;
    this.quad(a, b, c, d, [nx / l, ny / l, nz / l], cell, c0, c1);
  }
  // A card centred on p, lying in the plane with normal nrm (unit), rotated by `spin` about it.
  disc(p, nrm, size, spin, cell, col, up = 0.35) {
    let tx = -nrm[2], ty = 0, tz = nrm[0]; let l = Math.hypot(tx, tz);
    if (l < 1e-4) { tx = 1; tz = 0; l = 1; } tx /= l; tz /= l;
    const bx = nrm[1] * tz - nrm[2] * ty, by = nrm[2] * tx - nrm[0] * tz, bz = nrm[0] * ty - nrm[1] * tx;
    const cs = Math.cos(spin) * size / 2, sn = Math.sin(spin) * size / 2;
    const ux = tx * cs + bx * sn, uy = ty * cs + by * sn, uz = tz * cs + bz * sn;
    const vx = -tx * sn + bx * cs, vy = -ty * sn + by * cs, vz = -tz * sn + bz * cs;
    const a = [p[0] - ux - vx, p[1] - uy - vy, p[2] - uz - vz], b = [p[0] + ux - vx, p[1] + uy - vy, p[2] + uz - vz];
    const c = [p[0] + ux + vx, p[1] + uy + vy, p[2] + uz + vz], d = [p[0] - ux + vx, p[1] - uy + vy, p[2] - uz + vz];
    let nx = nrm[0], ny = nrm[1] + up, nz = nrm[2]; l = Math.hypot(nx, ny, nz) || 1;
    this.quad(a, b, c, d, [nx / l, ny / l, nz / l], cell, col, col);
  }
  empty() { return this.n === 0; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    const idx = new Uint32Array(this.n * 6);
    for (let i = 0; i < this.n; i++) { const o = i * 4; idx.set([o, o + 1, o + 2, o, o + 2, o + 3], i * 6); }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
