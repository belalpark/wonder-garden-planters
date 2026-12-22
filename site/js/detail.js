// The detail view: a rectangular sample cut out of the selected planter, with the layers on its cut
// faces, and the water of one watering.
//
// What is drawn from where:
//   wall line, thickness, planter shape, trees, basket posts ... the as-built drawing
//   70 cm gravel + 40 cm soil, 400 micron PE sheet up to under the cap, 6 inch drain at the bottom under
//   the sheet leaving through the first course, asphalt base ......... the site engineer's statements
//   where the drain sits along the wall, the worker, the shape of the wet patch ... illustrative
import * as THREE from 'three';
import { COURSE, COURSES, WALL_H, GRAVEL, SOIL_TOP, ORIGIN, toW, wx, wz, offsetRing } from './const.js';
import { lineCrossings, polyLengths, makeNoise, mulberry32, hashStr } from './geo.js';
import { makeMaterials } from './mat.js';
import { planterMeshes } from './planter.js';
import { SECTION_WALL } from './wallmodel.js';
import { buildTrees, buildSupports, kitMaterials, skyFor, DATA } from './garden.js';
import { MeshBatch } from './batch.js';

// Sample rectangles in plan: o = front-left corner, d = direction of the front edge, depth to the left of d.
export const SAMPLE = {
  P01: { o: [-113.6, -99.3], d: [1, 0], w: 7.4, depth: 4.1 },
  P02: { o: [-98.6, -99.9], d: [1, 0], w: 9.0, depth: 3.9 },
  P03: { o: [-106.6, -76.4], d: [1, 0], w: 9.1, depth: 4.4 },
  P06: { o: [-85.9, -67.3], d: [0, 1], w: 8.1, depth: 5.8 },
};
const BASE = 0.3;            // thickness of ground shown under the sample
const LINER = 0.014;         // drawn thickness of the sheet (real: 0.4 mm)
const PIPE_R = 0.076;        // 6 inch pipe
const SPRAY_R = 0.56;        // radius the shower head wets at once, about one square metre

class Faces {
  constructor() { this.pos = []; this.uv = []; this.nor = []; this.idx = []; this.n = 0; }
  quad(a, b, c, d, n, uv) {
    for (const p of [a, b, c, d]) { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); }
    this.uv.push(...uv);
    const o = this.n * 4; this.idx.push(o, o + 1, o + 2, o, o + 2, o + 3); this.n++;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    return g;
  }
}

function inside(o, d, rings, a, b) {
  const out = [];
  for (const ring of rings) { const t = lineCrossings(o, d, ring); for (let i = 0; i + 1 < t.length; i += 2) { const x0 = Math.max(a, t[i]), x1 = Math.min(b, t[i + 1]); if (x1 - x0 > 0.004) out.push([x0, x1]); } }
  return out.sort((p, q) => p[0] - q[0]);
}
function minus(A, B) {
  const out = [];
  for (const a of A) { let x = a[0]; for (const b of B) { if (b[1] <= x || b[0] >= a[1]) continue; if (b[0] > x + 0.004) out.push([x, b[0]]); x = Math.max(x, b[1]); } if (a[1] > x + 0.004) out.push([x, a[1]]); }
  return out;
}

const TA = new THREE.Vector3(), TB = new THREE.Vector3(), TW = new THREE.Vector3(), TE = new THREE.Vector3(), EYE0 = new THREE.Vector3();

export function makeDetail(kits, T) {
  const scene = new THREE.Scene();   // no background: the sheet shows through the canvas
  const planes = [new THREE.Plane(), new THREE.Plane(), new THREE.Plane(), new THREE.Plane()];
  const frontOnly = [planes[0]];
  const M = makeMaterials(T, planes);
  for (const m of Object.values(M)) skyFor(m);     // baked sky light, as in the garden view
  const flat = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.9, metalness: 0, side: THREE.DoubleSide }, o));
  const S = {
    soil: flat(0xffffff, { map: T.soilSec }), gravel: flat(0xffffff, { map: T.gravelSec }), wall: flat(0xffffff, { map: T.wallSec }),
    asphalt: flat(0x2a2b2d), base: flat(0x8f8676, { map: T.gravelSec }), liner: new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
    pipeBore: flat(0x2e3134), pipeWall: flat(0xb9bdc0, { roughness: 0.5 }), wet: flat(0x2b1a10, { transparent: true, opacity: 0.78, depthWrite: false }),
    dim: new THREE.MeshBasicMaterial({ color: 0x1b1e1f, side: THREE.DoubleSide }),
  };
  T.wallSec.wrapS = THREE.RepeatWrapping;

  const hemi = new THREE.HemisphereLight(0xe6eef6, 0xb9b2a6, 0.75);
  const sun = new THREE.DirectionalLight(0xfff2de, 3.1);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.025; sun.shadow.radius = 2.5;
  sun.shadow.autoUpdate = false;
  scene.add(hemi, sun, sun.target);

  let cur = null;      // everything belonging to the planter on show
  const byId = {};

  function build(kit) {
    const sm = SAMPLE[kit.id], pl = kit.pl, o = sm.o, d = sm.d, n = [-d[1], d[0]];
    const D = new THREE.Vector3(d[0], 0, -d[1]), N = new THREE.Vector3(n[0], 0, -n[1]);
    const P = (x, z, y) => toW([o[0] + d[0] * x + n[0] * z, o[1] + d[1] * x + n[1] * z], y);
    const grp = new THREE.Group();
    const inBlock = (p, m = 0) => { const x = (p[0] - o[0]) * d[0] + (p[1] - o[1]) * d[1], z = (p[0] - o[0]) * n[0] + (p[1] - o[1]) * n[1]; return x > m && x < sm.w - m && z > m && z < sm.depth - m; };

    // the planter itself, cut by the four planes
    const extra = kitMaterials(kit, M);
    for (const m of Object.values(extra)) skyFor(m);
    const pm = planterMeshes(kit.geo, M, extra, 2, SECTION_WALL); grp.add(pm.grp);
    const fl = new THREE.Mesh(kit.flora, M.flora); fl.castShadow = fl.receiveShadow = true; grp.add(fl);
    if (kit.solids) { const m = new THREE.Mesh(kit.solids, M.matteClip); m.castShadow = m.receiveShadow = true; grp.add(m); }
    const add = (geom, mat) => { if (!geom) return; const m = new THREE.Mesh(geom, mat); m.castShadow = m.receiveShadow = true; grp.add(m); };
    const tr = buildTrees(kit.trees.filter((ti) => inBlock(DATA.trees[ti].p, 0.35)));
    add(tr.wood, M.bark); add(tr.birch, M.birch); add(tr.metal, M.metal); add(tr.leaves, M.floraFree);
    const su = buildSupports(kit.supports.filter((s) => inBlock(s.s.p, 0.3)), kit.poles.filter((p) => p.k === 'p4' && inBlock(p.p, 0.3)));
    add(su.metal, M.metal); add(su.clay, M.matte); add(su.leaves, M.floraFree);

    // ground of the sample
    const gg = new THREE.PlaneGeometry(sm.w, sm.depth, 1, 1); gg.rotateX(-Math.PI / 2);
    { const p = gg.attributes.position, uv = gg.attributes.uv, col = new Float32Array(p.count * 3).fill(0.98);
      const c = P(sm.w / 2, sm.depth / 2, 0), ang = Math.atan2(d[1], d[0]);
      gg.rotateY(ang); gg.translate(c.x, 0, c.z);
      for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 3.3, p.getZ(i) / 3.3);
      gg.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    const ground = new THREE.Mesh(gg, M.asphalt); ground.receiveShadow = true; grp.add(ground);

    // cut faces
    const F = { soil: new Faces(), gravel: new Faces(), wall: new Faces(), asphalt: new Faces(), base: new Faces(), liner: new Faces(), wet: new Faces() };
    const anchors = {};
    const sides = [
      { o: [0, 0], along: 'x', len: sm.w, out: N.clone().negate(), front: true },
      { o: [0, sm.depth], along: 'x', len: sm.w, out: N.clone() },
      { o: [0, 0], along: 'z', len: sm.depth, out: D.clone().negate() },
      { o: [sm.w, 0], along: 'z', len: sm.depth, out: D.clone() },
    ];
    let pipe = null;
    for (const s of sides) {
      const lo = s.along === 'x' ? [o[0] + n[0] * s.o[1], o[1] + n[1] * s.o[1]] : [o[0] + d[0] * s.o[0], o[1] + d[1] * s.o[0]];
      const ld = s.along === 'x' ? d : n;
      const e = s.out.clone().multiplyScalar(0.0015);
      const Q = (t, y, k = 1) => toW([lo[0] + ld[0] * t, lo[1] + ld[1] * t], y).addScaledVector(e, k);
      const rect = (f, t0, t1, y0, y1, uv, k = 1) => f.quad(Q(t0, y0, k), Q(t1, y0, k), Q(t1, y1, k), Q(t0, y1, k), s.out, uv);
      const soil = inside(lo, ld, pl.inners, 0, s.len), all = inside(lo, ld, [pl.outer], 0, s.len), walls = minus(all, soil);
      rect(F.asphalt, 0, s.len, -0.06, 0, [0, 0, 1, 0, 1, 1, 0, 1]);
      rect(F.base, 0, s.len, -BASE, -0.06, [0, -BASE / 0.5, s.len / 0.5, -BASE / 0.5, s.len / 0.5, -0.12, 0, -0.12]);
      for (const [a, b] of walls) rect(F.wall, a, b, 0, WALL_H, [0, 0, (b - a) / 0.38, 0, (b - a) / 0.38, 1, 0, 1]);
      for (const [a, b] of soil) {
        rect(F.gravel, a, b, 0, GRAVEL, [a / 0.46, 0, b / 0.46, 0, b / 0.46, GRAVEL / 0.46, a / 0.46, GRAVEL / 0.46]);
        rect(F.soil, a, b, GRAVEL, SOIL_TOP, [a / 0.7, 0, b / 0.7, 0, b / 0.7, (SOIL_TOP - GRAVEL) / 0.7, a / 0.7, (SOIL_TOP - GRAVEL) / 0.7]);
        rect(F.wet, a, b, SOIL_TOP - 1, SOIL_TOP, [0, 0, 1, 0, 1, 1, 0, 1], 2);
        const wallL = a > 0.01, wallR = b < s.len - 0.01;
        // the drain: on the front face, through the right-hand wall when there is one
        let pa = null;
        if (s.front && wallR && !pipe) { const w = walls.find((q) => Math.abs(q[0] - b) < 0.02); if (w) { pa = [Math.max(a + 0.3, b - 1.7), Math.min(s.len - 0.05, w[1] + 0.16)]; pipe = { a: pa[0], b: pa[1], lo, ld, wall: w }; } }
        const top = PIPE_R * 2 + 0.03;
        if (pa) { rect(F.liner, a, pa[0], 0, LINER, [0, 0, 1, 0, 1, 1, 0, 1], 3); rect(F.liner, pa[0] - LINER, pa[0], 0, top + LINER, [0, 0, 1, 0, 1, 1, 0, 1], 3); rect(F.liner, pa[0], b, top, top + LINER, [0, 0, 1, 0, 1, 1, 0, 1], 3); }
        else rect(F.liner, a, b, 0, LINER, [0, 0, 1, 0, 1, 1, 0, 1], 3);
        if (wallL) rect(F.liner, a, a + LINER, 0, COURSE * COURSES, [0, 0, 1, 0, 1, 1, 0, 1], 3);
        if (wallR) rect(F.liner, b - LINER, b, pa ? top : 0, COURSE * COURSES, [0, 0, 1, 0, 1, 1, 0, 1], 3);
        if (s.front && !anchors.soil) {
          const m = (a + b) / 2, w = walls.find((q) => Math.abs(q[0] - b) < 0.02) || walls.find((q) => Math.abs(q[1] - a) < 0.02);
          // numbers spread along the face so they stay apart when the view turns: the sheet on the left wall's
          // inner face (or on the floor of the bed when the cut has no left wall), the asphalt under the bed
          const L = b - a;
          anchors.soil = Q(a + 0.3 * L, (GRAVEL + SOIL_TOP) / 2); anchors.gravel = Q(a + 0.56 * L, GRAVEL * 0.5);
          anchors.liner = wallL ? Q(a + LINER / 2, 0.42) : Q(a + 0.42 * L, 0.012);
          anchors.asphalt = Q(a + (wallL ? 0.15 : 0.12) * L, -0.05);
          anchors.wet = Q(m, SOIL_TOP - 0.01);
          if (w) { anchors.wall = Q((w[0] + w[1]) / 2, 0.6); anchors.cap = Q((w[0] + w[1]) / 2, WALL_H); }
          const dl = wallL ? walls.find((q) => Math.abs(q[1] - a) < 0.02) : null;
          anchors.dimX = dl ? dl[0] - 0.42 : (w ? w[1] + 0.42 : a + 0.3);
          anchors.dimQ = Q;
        }
      }
    }
    for (const k of Object.keys(F)) { if (!F[k].n) continue; const m = new THREE.Mesh(F[k].build(), k === 'wet' ? S.wet : S[k]); if (k === 'wet') { m.visible = false; grp.userData.wetBand = m; } m.receiveShadow = k !== 'liner' && k !== 'wet'; grp.add(m); }

    // the drain pipe, cut lengthwise by the front face
    if (pipe) {
      const len = pipe.b - pipe.a, y = PIPE_R + 0.016;
      const cg = new THREE.CylinderGeometry(PIPE_R, PIPE_R, len, 20, 1, true); cg.rotateZ(Math.PI / 2);
      const pm2 = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: 0xb9bdc0, roughness: 0.5, metalness: 0, side: THREE.DoubleSide, clippingPlanes: frontOnly }));
      pm2.position.copy(toW([pipe.lo[0] + pipe.ld[0] * (pipe.a + len / 2), pipe.lo[1] + pipe.ld[1] * (pipe.a + len / 2)], y));
      pm2.rotation.y = Math.atan2(d[1], d[0]); pm2.castShadow = true; grp.add(pm2);
      const f = new Faces(), f2 = new Faces(), e = N.clone().multiplyScalar(-0.004);
      const Q = (t, yy) => toW([pipe.lo[0] + pipe.ld[0] * t, pipe.lo[1] + pipe.ld[1] * t], yy).add(e);
      const uv = [0, 0, 1, 0, 1, 1, 0, 1], out = N.clone().negate();
      f.quad(Q(pipe.a, y - PIPE_R), Q(pipe.b, y - PIPE_R), Q(pipe.b, y + PIPE_R), Q(pipe.a, y + PIPE_R), out, uv);
      const wl = 0.012;
      f2.quad(Q(pipe.a, y + PIPE_R - wl), Q(pipe.b, y + PIPE_R - wl), Q(pipe.b, y + PIPE_R), Q(pipe.a, y + PIPE_R), out, uv);
      f2.quad(Q(pipe.a, y - PIPE_R), Q(pipe.b, y - PIPE_R), Q(pipe.b, y - PIPE_R + wl), Q(pipe.a, y - PIPE_R + wl), out, uv);
      const bore = new THREE.Mesh(f.build(), S.pipeBore), wallm = new THREE.Mesh(f2.build(), S.pipeWall); wallm.renderOrder = 1;
      bore.material.polygonOffset = true; bore.material.polygonOffsetFactor = -1; bore.material.polygonOffsetUnits = -1;
      S.pipeWall.polygonOffset = true; S.pipeWall.polygonOffsetFactor = -2; S.pipeWall.polygonOffsetUnits = -2;
      grp.add(bore, wallm);
      anchors.pipe = Q(pipe.a + 0.5, y);
    }

    // dimension chain on the front face
    if (anchors.dimQ) {
      const f = new Faces(), Q = anchors.dimQ, x = anchors.dimX, out = N.clone().negate(), uv = [0, 0, 1, 0, 1, 1, 0, 1], t = 0.012;
      const v = (xx, y0, y1) => f.quad(Q(xx - t / 2, y0, 3), Q(xx + t / 2, y0, 3), Q(xx + t / 2, y1, 3), Q(xx - t / 2, y1, 3), out, uv);
      const h = (xx, y) => f.quad(Q(xx - 0.09, y - t / 2, 3), Q(xx + 0.09, y - t / 2, 3), Q(xx + 0.09, y + t / 2, 3), Q(xx - 0.09, y + t / 2, 3), out, uv);
      v(x, 0, WALL_H); h(x, 0); h(x, GRAVEL); h(x, WALL_H);
      grp.add(new THREE.Mesh(f.build(), S.dim));
      anchors.dGravel = Q(x, GRAVEL / 2, 3); anchors.dSoil = Q(x, (GRAVEL + WALL_H) / 2, 3); anchors.dTotal = Q(x, WALL_H + 0.16, 3);
    }

    // ---- water ----
    const fld = kit.field, cw = fld.w, ch = fld.h;
    const mkCanvas = () => { const c = document.createElement('canvas'); c.width = cw; c.height = ch; const t = new THREE.CanvasTexture(c); t.channel = 1; t.colorSpace = THREE.NoColorSpace; return { c, g: c.getContext('2d'), t }; };
    const wetC = mkCanvas(), spillC = mkCanvas(), pudC = mkCanvas();
    // hose head: one metre inside the right-hand wall of the front face when there is one, mid depth
    let hx = sm.w / 2, wallOut = null, wallIn = null;
    { const lo = [o[0] + n[0] * sm.depth * 0.42, o[1] + n[1] * sm.depth * 0.42], soil = inside(lo, d, pl.inners, 0, sm.w), all = inside(lo, d, [pl.outer], 0, sm.w);
      if (soil.length) { const sI = soil[soil.length - 1], aI = all[all.length - 1]; if (aI[1] < sm.w - 0.3) { wallIn = sI[1]; wallOut = aI[1]; hx = Math.max(sI[0] + 0.4, sI[1] - 1.05); } else { wallIn = sI[0]; wallOut = aI[0]; hx = Math.min(sI[1] - 0.4, sI[0] + 1.05); } } }
    const hz = sm.depth * 0.42, hp = [o[0] + d[0] * hx + n[0] * hz, o[1] + d[1] * hx + n[1] * hz];
    const head = toW(hp, SOIL_TOP + 0.95);
    const cpx = (hp[0] - fld.x0) * fld.res, cpy = (hp[1] - fld.y0) * fld.res;
    const wetMat = new THREE.MeshStandardMaterial({ color: 0x20140c, roughness: 0.22, metalness: 0, transparent: true, opacity: 0.6, alphaMap: wetC.t, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, clippingPlanes: planes });
    const filmMat = new THREE.MeshStandardMaterial({ color: 0x4d86b0, emissive: 0x123a5c, emissiveIntensity: 0.35, roughness: 0.04, metalness: 0.35, transparent: true, opacity: 0, alphaMap: wetC.t, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, clippingPlanes: planes, envMapIntensity: 1.6 });
    const wetBed = new THREE.Mesh(kit.geo.bed, wetMat), film = new THREE.Mesh(kit.geo.bed, filmMat); wetBed.renderOrder = 3; film.renderOrder = 4;
    const capFilmMat = new THREE.MeshStandardMaterial({ color: 0x4aa6ee, emissive: 0x2f7fc8, emissiveIntensity: 0.65, roughness: 0.04, metalness: 0, transparent: true, opacity: 0, alphaMap: spillC.t, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, clippingPlanes: planes, envMapIntensity: 1.6 });
    const capFilm = new THREE.Mesh(kit.geo.cap, capFilmMat); capFilm.renderOrder = 4;
    // curtain down the outer face
    const ring = offsetRing(pl.outer, 0.04), rl = polyLengths(ring.concat([ring[0]])), cp = [], cuv = [], cuv1 = [], ci = [];
    for (let i = 0; i <= ring.length; i++) {
      const q = ring[i % ring.length], u = rl[i] / 0.9, u1 = (q[0] - fld.x0) / fld.size[0], v1 = 1 - (q[1] - fld.y0) / fld.size[1];
      cp.push(wx(q[0]), WALL_H + 0.004, wz(q[1]), wx(q[0]), 0.004, wz(q[1])); cuv.push(u, WALL_H / 0.9, u, 0); cuv1.push(u1, v1, u1, v1);
      if (i < ring.length) { const a = i * 2; ci.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const cgm = new THREE.BufferGeometry();
    cgm.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cgm.setAttribute('uv', new THREE.Float32BufferAttribute(cuv, 2)); cgm.setAttribute('uv1', new THREE.Float32BufferAttribute(cuv1, 2)); cgm.setIndex(ci); cgm.computeVertexNormals();
    // unlit, so the falling water reads the same on a sunny face and on a shaded one: a translucent sheet of
    // water down the face, and bright running streaks over it
    const sheetMat = new THREE.MeshBasicMaterial({ color: 0x3d98e6, alphaMap: spillC.t, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: planes });
    const curtainMat = new THREE.MeshBasicMaterial({ color: 0xd6f0ff, map: T.streaks, alphaMap: spillC.t, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: planes });
    const stainMat = new THREE.MeshBasicMaterial({ color: 0x1a130c, alphaMap: spillC.t, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: planes });
    const stain = new THREE.Mesh(cgm, stainMat), sheetW = new THREE.Mesh(cgm, sheetMat), curtain = new THREE.Mesh(cgm, curtainMat); stain.renderOrder = 4; sheetW.renderOrder = 5; curtain.renderOrder = 6;
    // puddle on the asphalt
    const pg = new THREE.PlaneGeometry(fld.size[0], fld.size[1]); pg.rotateX(-Math.PI / 2); pg.translate(wx(fld.x0 + fld.size[0] / 2), 0.005, wz(fld.y0 + fld.size[1] / 2));
    pg.setAttribute('uv1', pg.attributes.uv.clone());
    { const u = pg.attributes.uv1; for (let i = 0; i < u.count; i++) { const X = pg.attributes.position.getX(i), Z = pg.attributes.position.getZ(i); u.setXY(i, (X + ORIGIN[0] - fld.x0) / fld.size[0], 1 - ((-Z + ORIGIN[1]) - fld.y0) / fld.size[1]); } }
    const pudMat = new THREE.MeshStandardMaterial({ color: 0x2c74b8, emissive: 0x0f3d6b, emissiveIntensity: 0.55, roughness: 0.03, metalness: 0.15, transparent: true, opacity: 0.9, alphaMap: pudC.t, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, clippingPlanes: planes, envMapIntensity: 1.5 });
    const puddle = new THREE.Mesh(pg, pudMat); puddle.renderOrder = 7; puddle.visible = false;
    // everything that is water sits in one group, so a view without water can hide it in one step
    const wgrp = new THREE.Group(); wgrp.add(wetBed, film, capFilm, stain, sheetW, curtain, puddle); grp.add(wgrp);
    // per-pixel helpers for the puddle
    const dHp = new Float32Array(cw * ch), nz = new Float32Array(cw * ch), noise = makeNoise(77);
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) { dHp[j * cw + i] = Math.hypot(i - cpx, j - cpy) / fld.res; nz[j * cw + i] = noise(i * 0.09, j * 0.09) * 0.7 + noise(i * 0.31, j * 0.31) * 0.3; }
    const pudImg = pudC.g.createImageData(cw, ch); for (let i = 3; i < pudImg.data.length; i += 4) pudImg.data[i] = 255;

    // spray: thin streaks falling from the shower head inside a faint veil. The streaks are quads turned to
    // the eye; a point cloud is no use here, at this viewing distance a droplet is smaller than one pixel.
    const NP = 200, sp = new Float32Array(NP * 12), seeds = [], si = [], rs = mulberry32(hashStr(kit.id) + 5);
    for (let i = 0; i < NP; i++) { const a = rs() * 6.283, r = Math.sqrt(rs()); seeds.push([Math.cos(a) * r, Math.sin(a) * r, rs()]); const q = i * 4; si.push(q, q + 1, q + 2, q, q + 2, q + 3); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setIndex(si);
    const drops = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0x4f9fd8, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    drops.frustumCulled = false; drops.renderOrder = 9;
    const sprayH = head.y - SOIL_TOP - 0.02;
    const veil = new THREE.Mesh(new THREE.CylinderGeometry(0.05, SPRAY_R, sprayH, 28, 1, true), new THREE.MeshBasicMaterial({ color: 0x7fbcea, map: T.streaks, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }));
    veil.position.set(head.x, head.y - 0.03 - sprayH / 2, head.z); veil.renderOrder = 8;
    const spray = new THREE.Group(); spray.add(veil, drops); spray.visible = false; wgrp.add(spray);

    // the worker with hose and shower head: a plain scale figure standing outside the wall
    const fig = new MeshBatch(), grey = new THREE.Color(0xc9ced1), dark = new THREE.Color(0x3d4347), hoseC = new THREE.Color(0x2e7d4f);
    const sideSign = wallOut !== null && wallOut > hx ? 1 : -1;
    const fx = wallOut !== null ? wallOut + sideSign * 0.6 : hx + 1.4, fz = Math.min(sm.depth - 0.5, hz + sm.depth * 0.3);
    const fp = P(fx, fz, 0), toHead = new THREE.Vector3(head.x - fp.x, 0, head.z - fp.z).normalize(), sideV = new THREE.Vector3(-toHead.z, 0, toHead.x);
    const V = (a, b, c) => fp.clone().addScaledVector(toHead, a).addScaledVector(sideV, c).add(new THREE.Vector3(0, b, 0));
    fig.bar(V(0, 0, -0.1), V(0.02, 0.86, -0.09), 0.06, 0.075, dark, 8); fig.bar(V(0, 0, 0.1), V(0.02, 0.86, 0.09), 0.06, 0.075, dark, 8);
    fig.bar(V(0.02, 0.84, 0), V(0.06, 1.42, 0), 0.15, 0.17, grey, 10);
    fig.add(new THREE.SphereGeometry(0.105, 12, 10), new THREE.Matrix4().makeTranslation(...V(0.08, 1.6, 0).toArray()), grey);
    const hand = V(0.42, 1.18, 0.02);
    fig.bar(V(0.06, 1.4, -0.2), V(0.26, 1.2, -0.14), 0.045, 0.04, grey, 6); fig.bar(V(0.26, 1.2, -0.14), hand, 0.04, 0.035, grey, 6);
    fig.bar(V(0.06, 1.4, 0.2), V(0.24, 1.16, 0.12), 0.045, 0.04, grey, 6); fig.bar(V(0.24, 1.16, 0.12), V(0.3, 1.1, 0.03), 0.04, 0.035, grey, 6);
    const wandEnd = head.clone().add(new THREE.Vector3(0, 0.05, 0)).addScaledVector(toHead, -0.06);
    fig.bar(V(0.2, 1.04, 0.03), wandEnd, 0.011, 0.011, new THREE.Color(0x8d9499), 6);
    fig.bar(wandEnd, head, 0.02, 0.06, new THREE.Color(0x8d9499), 10);
    const figM = new THREE.Mesh(fig.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 })); figM.receiveShadow = true;
    const hc = new THREE.CatmullRomCurve3([V(0.2, 1.04, 0.03), V(0.02, 0.7, 0.2), V(-0.2, 0.12, 0.3), V(-0.5, 0.03, 0.25), V(-0.9, 0.03, -0.3), V(-0.6, 0.03, -0.9), fp.clone().addScaledVector(N, -fz + 0.02).add(new THREE.Vector3(0, 0.03, 0)).addScaledVector(D, 0.25 * sideSign)]);
    const hose = new THREE.Mesh(new THREE.TubeGeometry(hc, 40, 0.016, 6), new THREE.MeshStandardMaterial({ color: hoseC, roughness: 0.6, metalness: 0, clippingPlanes: planes }));
    // the figure only appears in the watering view, so it keeps out of the shared shadow map and carries its own soft shadow
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: T.dot, color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false }));
    blob.position.copy(fp).add(new THREE.Vector3(0, 0.006, 0)); blob.renderOrder = 2;
    const worker = new THREE.Group(); worker.add(figM, hose, blob); grp.add(worker);

    // soft shadow under the sample so it sits on the sheet
    { const sh = new THREE.Mesh(new THREE.PlaneGeometry(sm.w + 5, sm.depth + 5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: T.dot, color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
      const c = P(sm.w / 2, sm.depth / 2, -BASE - 0.02); sh.position.copy(c); sh.rotation.y = Math.atan2(d[1], d[0]); sh.renderOrder = -1; grp.add(sh); }
    anchors.spill = toW([hp[0] + d[0] * (wallOut !== null ? (wallOut - hx) : 1), hp[1] + d[1] * (wallOut !== null ? (wallOut - hx) : 1)], WALL_H + 0.02);
    anchors.head = head.clone();
    const centre = P(sm.w / 2, sm.depth / 2, 0.55);
    return { kit, sm, grp, wgrp, D, N, P, anchors, centre, head, hp, cpx, cpy, wetC, spillC, pudC, pudImg, dHp, nz, wetMat, filmMat, capFilmMat, sheetMat, curtainMat, stainMat, puddle, pudMat, spray, drops, sprayH, sp, seeds, worker, side: sideSign, wetBand: grp.userData.wetBand, wetBandOn: false, far: Math.hypot(sm.w, sm.depth) };
  }

  function show(id) {
    if (cur) scene.remove(cur.grp);
    if (!byId[id]) byId[id] = build(kits.find((k) => k.id === id));
    cur = byId[id]; scene.add(cur.grp);
    const { sm, D, N } = cur, O = toW(sm.o, 0);
    planes[0].setFromNormalAndCoplanarPoint(N, O);
    planes[1].setFromNormalAndCoplanarPoint(N.clone().negate(), O.clone().addScaledVector(N, sm.depth));
    planes[2].setFromNormalAndCoplanarPoint(D, O);
    planes[3].setFromNormalAndCoplanarPoint(D.clone().negate(), O.clone().addScaledVector(D, sm.w));
    // light from the front, above, on the side of the wall the water comes over, so that face is lit
    const L = N.clone().multiplyScalar(-0.6).addScaledVector(D, 0.45 * cur.side).add(new THREE.Vector3(0, 0.7, 0)).normalize();
    sun.target.position.copy(cur.centre); sun.position.copy(cur.centre).addScaledVector(L, 40);
    const c = sun.shadow.camera, e = cur.far * 0.72; c.left = -e; c.right = e; c.top = e; c.bottom = -e; c.near = 5; c.far = 90; c.updateProjectionMatrix();
    sun.shadow.needsUpdate = true;
    water({ on: false, wetFrac: 0, heldK: 0, spillK: 0, over: 0, wetDepth: 0, time: 0 });
    return cur;
  }

  // Draw the state of the water. v: {on, wetFrac 0..1, heldK 0..1, spillK 0..1, over (litres), wetDepth (cm), time (s)}
  function water(v) {
    if (!cur) return;
    const c = cur, res = c.kit.field.res, R = c.far * 1.05;
    const blob = (cv, r, soft) => {
      const g = cv.g; g.fillStyle = '#000'; g.fillRect(0, 0, cv.c.width, cv.c.height);
      if (r > 0.01) { const gr = g.createRadialGradient(c.cpx, c.cpy, Math.max(0, r * res * (1 - soft)), c.cpx, c.cpy, r * res); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, cv.c.width, cv.c.height); }
      cv.t.needsUpdate = true;
    };
    const wetR = Math.sqrt(Math.min(1, v.wetFrac * 2.4)) * R;
    blob(c.wetC, wetR, 0.25);
    c.filmMat.opacity = 0.55 * v.heldK;
    // the stretch of rim the water goes over grows with what has spilled so far, but stays short: AITCO asked
    // (20-12-2026) for the water to come over the edge a little, not as a waterfall along the whole side
    const spillR = v.over > 0.5 ? 1.45 + Math.min(1, v.over / 220) * 0.6 : 0;
    blob(c.spillC, spillR, 0.28);
    c.capFilmMat.opacity = 0.85 * Math.max(v.spillK, v.over > 0.5 ? 0.3 : 0);
    c.sheetMat.opacity = v.spillK > 0.01 ? 0.16 + 0.24 * v.spillK : 0;
    c.curtainMat.opacity = v.spillK > 0.01 ? 0.45 + 0.3 * v.spillK : 0;
    c.stainMat.opacity = v.over > 0.5 ? Math.min(0.34, 0.12 + v.over / 500) : 0;
    T.streaks.offset.y = (v.time * 1.6) % 1;
    // puddle
    const reach = v.over > 0.5 ? Math.min(1.1, 0.25 + 0.75 * Math.sqrt(v.over / 220)) : 0;
    c.puddle.visible = reach > 0;
    if (reach > 0) {
      const F = c.kit.field.F, d = c.pudImg.data, n = F.length;
      for (let i = 0; i < n; i++) {
        const f = F[i]; let a = 0;
        if (f > 0.015) { const rr = reach * (0.55 + c.nz[i] * 0.9); if (f < rr) { const k = c.dHp[i] - spillR - (c.nz[i] - 0.5) * 1.2; a = Math.min(1, (rr - f) / 0.22) * (k < 0 ? 1 : k < 0.7 ? 1 - k / 0.7 : 0); } }
        d[i * 4 + 1] = a * 255;
      }
      c.pudC.g.putImageData(c.pudImg, 0, 0); c.pudC.t.needsUpdate = true;
    }
    // wet front on the cut faces
    if (c.wetBand) { const dep = Math.max(0, v.wetDepth / 100); c.wetBandOn = dep > 0.002; c.wetBand.visible = c.wetBandOn && c.wgrp.visible; c.wetBand.scale.y = Math.max(0.003, dep); c.wetBand.position.y = SOIL_TOP * (1 - c.wetBand.scale.y); }
    // spray
    c.spray.visible = v.on;
    if (v.on) {
      const p = c.sp, H = c.sprayH, eye = v.eye || EYE0.copy(c.centre).addScaledVector(c.N, -12);
      for (let i = 0; i < c.seeds.length; i++) {
        const s = c.seeds[i], k = (s[2] + v.time * 1.5) % 1;
        for (let j = 0; j < 2; j++) { const kk = Math.min(1, k + j * 0.1), f = kk * (0.4 + 0.6 * kk), r = 0.04 + (SPRAY_R - 0.06) * kk; (j ? TB : TA).set(c.head.x + s[0] * r, c.head.y - 0.03 - f * H, c.head.z + s[1] * r); }
        TW.subVectors(TB, TA).cross(TE.subVectors(eye, TA)).setLength(0.009);
        const o = i * 12;
        p[o] = TA.x - TW.x; p[o + 1] = TA.y - TW.y; p[o + 2] = TA.z - TW.z; p[o + 3] = TA.x + TW.x; p[o + 4] = TA.y + TW.y; p[o + 5] = TA.z + TW.z;
        p[o + 6] = TB.x + TW.x; p[o + 7] = TB.y + TW.y; p[o + 8] = TB.z + TW.z; p[o + 9] = TB.x - TW.x; p[o + 10] = TB.y - TW.y; p[o + 11] = TB.z - TW.z;
      }
      c.drops.geometry.attributes.position.needsUpdate = true;
    }
  }

  // The same scene is drawn by two views: the cut without water, and the irrigation scene with it.
  function waterVisible(on) {
    if (!cur) return;
    cur.wgrp.visible = on;
    if (cur.wetBand) cur.wetBand.visible = on && cur.wetBandOn;
  }

  return { scene, sun, show, water, waterVisible, get current() { return cur; } };
}
