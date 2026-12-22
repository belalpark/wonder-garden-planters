// The rest of the as-built drawing in 3D: every planter beyond the four, with its trees, basket posts and
// poles. From afar a planter is drawn cheaply: a wall textured with the blocks, the cap, and the bed painted
// with the colours of its planting, all planters together in a few merged meshes. When the camera comes
// close, the planter is built in full exactly as the four are, and its far form is hidden.
// Positions, outlines, trees and posts come from the drawing; the planting is illustrative, as in the four.
import * as THREE from 'three';
import G from '../data/garden.js';
import { COURSE, COURSES, SOIL_TOP, ORIGIN, wx, wz, offsetRing, lin, mulc } from './const.js';
import { planterField, bbox, mulberry32, hashStr, makeNoise, polyArea, pointInPoly } from './geo.js';
import { MeshBatch, QuadBatch } from './batch.js';
import { makeDesign, paletteFor, MID_BLOOM, GREEN } from './flora.js';
import { addTree } from './tree.js';
import { addPole, addSupportLite } from './props.js';
import { planterMeshes, hullGeom, contactGeom } from './planter.js';
import { wallModelGeometry, loadWallMaterial, dropOf } from './wallmodel.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const OTHERS = G.planters.map((p, idx) => ({ p, idx })).filter((o) => !G.featured.includes(o.p.id));
const featuredIdx = new Set(G.planters.map((p, i) => (G.featured.includes(p.id) ? i : -1)).filter((i) => i >= 0));

// The drawing has some tree symbols twice on one spot; one tree is drawn there (as in the four).
export function uniqueTrees(pl) {
  const out = [];
  for (const ti of pl.trees) {
    const t = G.trees[ti], dup = out.findIndex((o) => Math.hypot(G.trees[o].p[0] - t.p[0], G.trees[o].p[1] - t.p[1]) < 0.4);
    if (dup >= 0) { if (t.cr > G.trees[out[dup]].cr) out[dup] = ti; } else out.push(ti);
  }
  return out;
}

// ---- hiding one planter's far form inside merged meshes: a per-vertex planter number and a shared table ----
const HIDE = { value: new Float32Array(48) };
function hideable(mat, key) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    prev.call(mat, s, r);
    s.uniforms.uHide = HIDE;
    s.vertexShader = 'attribute float aPl;\nuniform float uHide[48];\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed *= 1.0 - uHide[ int( aPl + 0.5 ) ];');
  };
  mat.customProgramCacheKey = () => 'wg-far-' + key;
  return mat;
}
// running bond: every second course is shifted by half a block
function bonded(mat) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    prev.call(mat, s, r);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvec2 wgBond( vec2 u ) { return vec2( u.x + 0.25 * mod( floor( u.y * 2.0 ), 2.0 ), u.y ); }')
      .replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment.replace('vMapUv', 'wgBond( vMapUv )'))
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replaceAll('vNormalMapUv', 'wgBond( vNormalMapUv )'));
  };
  return mat;
}

// Merged geometry with a planter number on every vertex.
class Acc {
  constructor(color = false) { this.p = []; this.n = []; this.u = []; this.c = color ? [] : null; this.k = []; this.i = []; this.v = 0; }
  add(g, pl, col = null) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, b = this.v;
    for (let j = 0; j < P.count; j++) {
      this.p.push(P.getX(j), P.getY(j), P.getZ(j));
      this.n.push(N.getX(j), N.getY(j), N.getZ(j));
      this.u.push(U ? U.getX(j) : 0, U ? U.getY(j) : 0);
      if (this.c) { if (C) this.c.push(C.getX(j), C.getY(j), C.getZ(j)); else this.c.push(col.r, col.g, col.b); }
      this.k.push(pl);
    }
    if (g.index) { const a = g.index.array; for (let j = 0; j < a.length; j++) this.i.push(a[j] + b); } else for (let j = 0; j < P.count; j++) this.i.push(b + j);
    this.v += P.count;
  }
  empty() { return this.v === 0; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    if (this.c) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aPl', new THREE.Float32BufferAttribute(this.k, 1));
    g.setIndex(this.v > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

// The outer face of the block wall as one strip; the texture repeats two blocks across and two courses up.
function wallGeom(pl) {
  const ring = pl.outer, n = ring.length, ccw = polyArea(ring) > 0, H = COURSE * COURSES;
  const pos = [], nor = [], uv = [], idx = [];
  let s = 0;
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    if (l < 1e-4) continue;
    let nx = dy / l, ny = -dx / l; if (!ccw) { nx = -nx; ny = -ny; }
    const o = pos.length / 3;
    pos.push(wx(a[0]), 0, wz(a[1]), wx(b[0]), 0, wz(b[1]), wx(b[0]), H, wz(b[1]), wx(a[0]), H, wz(a[1]));
    for (let k = 0; k < 4; k++) nor.push(nx, 0, -ny);
    const u0 = s / 0.8, u1 = (s + l) / 0.8, v1 = H / 0.4;
    uv.push(u0, 0, u1, 0, u1, v1, u0, v1);
    idx.push(...(ccw ? [o, o + 1, o + 2, o, o + 2, o + 3] : [o, o + 2, o + 1, o, o + 3, o + 2]));
    s += l;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const shapeOf = (ring, Cls = THREE.Shape) => { const s = new Cls(); ring.forEach((p, i) => { const x = p[0] - ORIGIN[0], y = p[1] - ORIGIN[1]; if (i) s.lineTo(x, y); else s.moveTo(x, y); }); s.closePath(); return s; };

// the cap, as in planter.js but with a single bevel step
function capGeom(pl) {
  const s = shapeOf(offsetRing(pl.outer, 0.018));
  for (const r of pl.inners) s.holes.push(shapeOf(offsetRing(r, -0.012).reverse(), THREE.Path));
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelOffset: -0.01, bevelSegments: 1, steps: 1 });
  g.rotateX(-Math.PI / 2); g.translate(0, COURSE * COURSES + 0.01, 0);
  return g;
}

// ---- the painted bed: what the planting looks like from afar, from the same zoning as the full planting ----
const RES = 10, AW = 1024;   // pixels per metre; atlas width
const L2S = new Uint8Array(4096);
for (let i = 0; i < 4096; i++) { const v = i / 4095; L2S[i] = Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); }
const s8 = (v) => L2S[Math.max(0, Math.min(4095, Math.round(v * 4095)))];
const LAWN = lin('#567d30'), MULCH = lin('#4a3324'), WHITE = lin('#f4f2ec');

function paintBed(D, rect, pl, design, field) {
  const pal = paletteFor(pl.id), rnd = mulberry32(hashStr(pl.id) ^ 0x5eed), vine = makeNoise(hashStr(pl.id) ^ 0x1234), lawnN = makeNoise(hashStr(pl.id) ^ 0x77aa);
  const pick = (list, g) => list[Math.min(list.length - 1, Math.floor(g * list.length * 0.999))];
  for (let j = 0; j < rect.h; j++) for (let i = 0; i < rect.w; i++) {
    const x = rect.x0 + (i + 0.5) / RES, y = rect.y0 + (j + 0.5) / RES;
    let fol, cols = null, k = 0;
    const d = -field.sample(x, y), z = d < 0.05 ? { kind: 'edge' } : design.at(x, y);
    if (!z) fol = MULCH;
    else if (z.kind === 'edge') { const v = vine(x * 0.32, y * 0.32); fol = v < 0.4 ? MULCH : v > 0.74 ? GREEN.purple : GREEN.lime; cols = [WHITE]; k = v < 0.4 ? 0.45 : 0.16; }
    else if (z.kind === 'low') { fol = GREEN.mid; cols = pick(pal.low, z.g); k = 0.6; }
    else if (z.kind === 'mid') { const m = pick(pal.mid, z.g); fol = GREEN.olive; cols = MID_BLOOM[m]; k = m.startsWith('salvia') ? 0.36 : 0.5; }
    else if (z.kind === 'tall') { fol = GREEN.dark; cols = pick(pal.rose, z.g); k = 0.42; }
    else if (z.kind === 'ring') { fol = GREEN.mid; cols = pal.ring[z.tree % pal.ring.length]; k = 0.6; }
    else fol = mulc(LAWN, 0.9 + lawnN(x * 0.6, y * 0.6) * 0.22);
    const c = cols && rnd() < k ? mulc(cols[Math.floor(rnd() * cols.length)], 0.8 + rnd() * 0.3) : mulc(fol, (cols ? 0.62 : 0.86) + rnd() * (cols ? 0.4 : 0.2));
    const o = ((rect.ay + j) * AW + rect.ax + i) * 4;
    D[o] = s8(c[0]); D[o + 1] = s8(c[1]); D[o + 2] = s8(c[2]); D[o + 3] = 255;
  }
}

function bedGeom(pl, rect, AH) {
  const g = new THREE.ShapeGeometry(pl.inners.map((r) => shapeOf(offsetRing(r, 0.02))));
  const P = g.attributes.position, U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) {
    const px = P.getX(i) + ORIGIN[0], py = P.getY(i) + ORIGIN[1];
    U.setXY(i, (rect.ax + (px - rect.x0) * RES) / AW, 1 - (rect.ay + (py - rect.y0) * RES) / AH);
  }
  g.rotateX(-Math.PI / 2); g.translate(0, SOIL_TOP - 0.004, 0);
  return g;
}

const pause = () => new Promise((r) => setTimeout(r, 0));

// Builds the far forms, the trees and poles of the other planters, and returns the near-view manager.
// H: { M, makeKit, kitMaterials, buildSupports, small }
export async function buildWhole(H) {
  const { M } = H, T = M.T;
  // the modelled wall needs its pictures; without them the planter keeps the drawn wall and its height
  const wallMat = await loadWallMaterial().catch(() => null);
  const modelled = (id) => (wallMat && dropOf(id) > 0), drop = (id) => (modelled(id) ? dropOf(id) : 0), far = {};
  const group = new THREE.Group(); group.name = 'whole';
  // atlas layout for the painted beds
  const rects = OTHERS.map(({ p }) => {
    const b = bbox(p.inners.flat()), x0 = b[0] - 0.3, y0 = b[1] - 0.3;
    return { id: p.id, x0, y0, w: Math.ceil((b[2] - b[0] + 0.6) * RES), h: Math.ceil((b[3] - b[1] + 0.6) * RES) };
  });
  let x = 0, y = 0, sh = 0;
  for (const r of rects.slice().sort((a, b) => b.h - a.h)) { if (x + r.w > AW) { x = 0; y += sh; sh = 0; } r.ax = x; r.ay = y; x += r.w + 1; sh = Math.max(sh, r.h + 1); }
  const AH = Math.ceil((y + sh) / 4) * 4;
  const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(AW, AH);

  const wall = new Acc(), cap = new Acc(), bed = new Acc(), contact = new Acc(), metal = new Acc(true), clay = new Acc(true);
  const pick = [], hullMat = new THREE.MeshBasicMaterial();
  const items = [];
  let n = 0;
  for (const { p: pl, idx } of OTHERS) {
    const rect = rects.find((r) => r.id === pl.id);
    const trees = uniqueTrees(pl);
    const supports = G.supports.map((s, i) => ({ s, i })).filter((o) => o.s.pl === idx);
    const keepOut = trees.map((ti) => ({ p: G.trees[ti].p, r: 0.3 })).concat(supports.map((o) => ({ p: o.s.p, r: 0.15 })));
    const field = planterField(pl.outer, pl.inners, 1, 8);
    const design = makeDesign(pl, field, trees.map((ti) => G.trees[ti]), keepOut);
    paintBed(img.data, rect, pl, design, field);
    const dy = -drop(pl.id), low = (g) => (dy ? g.translate(0, dy, 0) : g);
    if (modelled(pl.id)) {
      const m = far[pl.id] = new THREE.Mesh(wallModelGeometry(pl, 0), wallMat); m.castShadow = m.receiveShadow = true; group.add(m);
    } else { wall.add(wallGeom(pl), idx); cap.add(capGeom(pl), idx); }
    bed.add(low(bedGeom(pl, rect, AH)), idx); contact.add(contactGeom(pl), idx);
    const B = { metal: new MeshBatch(), clay: new MeshBatch() };
    for (const o of supports) addSupportLite(o.s, o.i, B);
    if (!B.metal.empty()) metal.add(low(B.metal.build()), idx);
    if (!B.clay.empty()) clay.add(low(B.clay.build()), idx);
    const hull = new THREE.Mesh(hullGeom(pl, COURSE * COURSES + 0.6 + dy), hullMat); hull.userData.id = pl.id; pick.push(hull);
    const bb = bbox(pl.outer), cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2;
    items.push({ id: pl.id, idx, c: V(wx(cx), 1, wz(cy)), r: Math.hypot(bb[2] - bb[0], bb[3] - bb[1]) / 2, near: null, d: Infinity });
    if (++n % 6 === 0) await pause();
  }
  ctx.putImageData(img, 0, 0);
  const atlas = new THREE.CanvasTexture(cv); atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 4;

  const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ metalness: 0 }, o));
  T.block.map.wrapS = T.block.map.wrapT = T.block.normalMap.wrapS = T.block.normalMap.wrapT = THREE.RepeatWrapping;
  T.block.map.needsUpdate = T.block.normalMap.needsUpdate = true;
  const mats = {
    wall: hideable(bonded(std({ map: T.block.map, normalMap: T.block.normalMap, normalScale: new THREE.Vector2(1.15, 1.15), roughness: 0.95 })), 'wall'),
    cap: hideable(std({ map: T.cap.map, normalMap: T.cap.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.82, color: 0xf2efe8 }), 'cap'),
    bed: hideable(std({ map: atlas, roughness: 0.95 }), 'bed'),
    contact: hideable(new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: H.contactRamp, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'contact'),
    metal: hideable(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 }), 'metal'),
    clay: hideable(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 }), 'clay'),
  };
  const mesh = (acc, mat, cast, recv = true) => { if (acc.empty()) return null; const m = new THREE.Mesh(acc.build(), mat); m.castShadow = cast; m.receiveShadow = recv; m.frustumCulled = false; group.add(m); return m; };
  mesh(wall, mats.wall, true); mesh(cap, mats.cap, true); mesh(bed, mats.bed, false); mesh(metal, mats.metal, true); mesh(clay, mats.clay, true);
  const ct = mesh(contact, mats.contact, false, false); if (ct) ct.renderOrder = 2;
  await pause();

  // trees of the other planters
  const batch = () => ({ wood: new MeshBatch(), birch: new MeshBatch(), metal: new MeshBatch(), leaves: new QuadBatch() });
  const TB = batch(), sets = [[TB, 0]];
  for (const { p: pl } of OTHERS) {
    const dy = -drop(pl.id), B = dy ? batch() : TB; if (dy) sets.push([B, dy]);
    for (const ti of uniqueTrees(pl)) {
      const t = addTree(G.trees[ti], ti, B, { lite: true });     // seen from afar: the red trees' lighter form
      const s = new THREE.Mesh(new THREE.SphereGeometry(t.r * 0.9, 8, 6), hullMat); s.position.copy(t.c); s.position.y += dy; s.updateMatrixWorld(); s.userData.id = pl.id; pick.push(s);
    }
  }
  const shadowed = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; group.add(o); return o; };
  for (const [B, dy] of sets) for (const [k, m] of [['wood', M.bark], ['birch', M.birch], ['metal', M.metal], ['leaves', M.floraFree]]) if (!B[k].empty()) shadowed(B[k].build(), m).position.y = dy;
  // lighting poles: in the other planters on the soil, outside the planters on the ground
  const PB = new MeshBatch();
  for (const p of G.poles) {
    const inside = G.planters.findIndex((pl) => pointInPoly(p.p[0], p.p[1], pl.outer));
    if (featuredIdx.has(inside)) continue;
    addPole(p, PB, inside >= 0 ? SOIL_TOP - drop(G.planters[inside].id) : 0);
  }
  if (!PB.empty()) shadowed(PB.build(), M.metal);
  await pause();

  // ---- near forms ----
  const NEAR = H.small ? 30 : 42, FAR = NEAR + 12, KEEP = H.small ? 6 : 14;
  const setFar = (it, on) => { HIDE.value[it.idx] = on ? 0 : 1; if (far[it.id]) far[it.id].visible = on; };
  function buildNear(it) {
    const kit = H.makeKit(it.id), grp = new THREE.Group();
    const extra = H.kitMaterials(kit, M), pm = planterMeshes(kit.geo, M, extra);
    grp.add(pm.grp);
    if (modelled(it.id)) {
      for (const o of [pm.blocks, pm.cap, pm.joints]) pm.grp.remove(o);
      const m = new THREE.Mesh(wallModelGeometry(kit.pl, H.small ? 2 : 1), wallMat); m.castShadow = m.receiveShadow = true; m.position.y = drop(it.id); grp.add(m);
      pm.contact.position.y = drop(it.id); grp.position.y = -drop(it.id);      // everything but the wall stands lower
    }
    const add = (g, m) => { if (!g) return; const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; grp.add(o); };
    add(kit.flora, M.floraFree); add(kit.solids, M.matte);
    const su = H.buildSupports(kit.supports, []);
    add(su.metal, M.metal); add(su.clay, M.matte); add(su.leaves, M.floraFree);
    return {
      grp, used: 0,
      dispose() { grp.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); kit.mulchMask.dispose(); extra.mulch.dispose(); extra.contact.dispose(); },
    };
  }
  // Called with the camera position; builds at most one planter when allowed. Returns
  // { changed, pending }: changed when what is drawn changed, pending when a build is waiting.
  function update(cam, canBuild, now = performance.now()) {
    let want = null, wantD = Infinity, changed = false, count = 0;
    for (const it of items) {
      it.d = Math.max(0, cam.distanceTo(it.c) - it.r);
      if (it.near) {
        count++;
        const show = it.d < FAR;
        if (show !== it.near.grp.visible) { it.near.grp.visible = show; setFar(it, !show); changed = true; }
        if (show) it.near.used = now;
      } else if (it.d < NEAR && it.d < wantD) { want = it; wantD = it.d; }
    }
    if (want && canBuild) {
      want.near = buildNear(want); want.near.used = now; group.add(want.near.grp); setFar(want, false);
      return { changed: true, pending: true };   // look again on the next frame: another planter may be waiting
    }
    if (count > KEEP) {
      const idle = items.filter((it) => it.near && !it.near.grp.visible).sort((a, b) => a.near.used - b.near.used);
      for (const it of idle) { if (count <= KEEP) break; group.remove(it.near.grp); it.near.dispose(); it.near = null; count--; }
    }
    return { changed, pending: !!want };
  }
  return { group, pick, items, update, atlas, near: () => items.filter((it) => it.near && it.near.grp.visible).map((it) => it.id) };
}
