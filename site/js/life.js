// The garden in use: people, and the clock that runs the rides.
//
// The people are generic figures, nobody in particular: men in thobes and shemaghs, women in abayas, people in
// everyday clothes and children. They walk between the planters in ones, twos and families, queue at the
// kiosks and game booths, watch the rides from their fences, stand and talk, and sit on the benches of the
// drawing. Only where they can be comes from the drawing (the zone, and everything that stands in it); how many
// there are, their clothes, their paths and their speeds are illustrative.
//
// Where people can walk: a grid of 0.5 m cells over the zone, blocked inside the planters, ride fences, kiosks,
// booths, the VIP and Sela areas, the lawns, benches and poles, with each free cell's distance to the nearest
// block. Walkers go from node to node of a loose net laid over it (nodes at least 1.3 m from anything, links
// at least 0.85 m), so nobody crosses a planter wall or a fence.
import * as THREE from 'three';
import G from '../data/garden.js';
import S from '../data/site.js';
import { wx, wz } from './const.js';
import { mulberry32, pointInPoly } from './geo.js';

const RES = 0.5;
const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const TAU = Math.PI * 2;

// ---------------- where people can be ----------------
function walkGrid(blocks, zone) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of zone) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  x0 -= 2; z0 -= 2; x1 += 2; z1 += 2;
  const W = Math.ceil((x1 - x0) / RES), H = Math.ceil((z1 - z0) / RES), free = new Uint8Array(W * H);
  // even-odd scanline fill of a ring (world x, z) with value v
  const fill = (ring, v) => {
    let r0 = Infinity, r1 = -Infinity;
    for (const p of ring) { r0 = Math.min(r0, p[1]); r1 = Math.max(r1, p[1]); }
    const j0 = Math.max(0, Math.floor((r0 - z0) / RES)), j1 = Math.min(H - 1, Math.ceil((r1 - z0) / RES)), xs = [];
    for (let j = j0; j <= j1; j++) {
      const zc = z0 + (j + 0.5) * RES; xs.length = 0;
      for (let i = 0, n = ring.length; i < n; i++) {
        const a = ring[i], b = ring[(i + 1) % n];
        if ((a[1] <= zc) !== (b[1] <= zc)) xs.push(a[0] + (zc - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil((xs[k] - x0) / RES - 0.5)), i1 = Math.min(W - 1, Math.floor((xs[k + 1] - x0) / RES - 0.5));
        for (let i = i0; i <= i1; i++) free[j * W + i] = v;
      }
    }
  };
  fill(zone, 1);
  for (const b of blocks) fill(b, 0);
  // distance to the nearest blocked cell, metres (two-pass chamfer)
  const D = new Float32Array(W * H), a = RES, d = RES * Math.SQRT2;
  for (let k = 0; k < W * H; k++) D[k] = free[k] ? 1e6 : 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i; if (!D[k]) continue;
    let v = D[k];
    if (i > 0) v = Math.min(v, D[k - 1] + a);
    if (j > 0) { v = Math.min(v, D[k - W] + a); if (i > 0) v = Math.min(v, D[k - W - 1] + d); if (i < W - 1) v = Math.min(v, D[k - W + 1] + d); }
    D[k] = v;
  }
  for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) {
    const k = j * W + i; if (!D[k]) continue;
    let v = D[k];
    if (i < W - 1) v = Math.min(v, D[k + 1] + a);
    if (j < H - 1) { v = Math.min(v, D[k + W] + a); if (i < W - 1) v = Math.min(v, D[k + W + 1] + d); if (i > 0) v = Math.min(v, D[k + W - 1] + d); }
    D[k] = v;
  }
  const at = (x, z) => { const i = Math.floor((x - x0) / RES), j = Math.floor((z - z0) / RES); return i < 0 || j < 0 || i >= W || j >= H ? 0 : D[j * W + i]; };
  return { at, x0, z0, x1, z1 };
}

// a loose net of walking nodes: a jittered grid, kept where there is room, linked where the way is clear
function walkNet(grid, rnd, sp) {
  const nx = [], nz = [];
  for (let z = grid.z0 + sp / 2; z < grid.z1; z += sp) for (let x = grid.x0 + sp / 2; x < grid.x1; x += sp) {
    const px = x + (rnd() - 0.5) * sp * 0.6, pz = z + (rnd() - 0.5) * sp * 0.6;
    if (grid.at(px, pz) >= 1.3) { nx.push(px); nz.push(pz); }
  }
  const n = nx.length, adj = Array.from({ length: n }, () => []), R = sp * 1.75, cell = new Map();
  const key = (x, z) => Math.floor(x / R) + ',' + Math.floor(z / R);
  for (let i = 0; i < n; i++) { const k = key(nx[i], nz[i]); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(i); }
  const clear = (i, j) => {
    const L = Math.hypot(nx[j] - nx[i], nz[j] - nz[i]), m = Math.ceil(L / 0.35);
    for (let k = 1; k < m; k++) if (grid.at(nx[i] + (nx[j] - nx[i]) * k / m, nz[i] + (nz[j] - nz[i]) * k / m) < 0.85) return false;
    return true;
  };
  for (let i = 0; i < n; i++) {
    const cx = Math.floor(nx[i] / R), cz = Math.floor(nz[i] / R);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const j of cell.get((cx + dx) + ',' + (cz + dz)) || []) {
      if (j <= i || Math.hypot(nx[j] - nx[i], nz[j] - nz[i]) > R || !clear(i, j)) continue;
      adj[i].push(j); adj[j].push(i);
    }
  }
  // keep the largest connected part
  const comp = new Int32Array(n).fill(-1); let best = -1, bestN = 0;
  for (let i = 0, c = 0; i < n; i++) {
    if (comp[i] >= 0) continue;
    const st = [i]; comp[i] = c; let cnt = 0;
    while (st.length) { const k = st.pop(); cnt++; for (const j of adj[k]) if (comp[j] < 0) { comp[j] = c; st.push(j); } }
    if (cnt > bestN) { bestN = cnt; best = c; }
    c++;
  }
  const keep = [];
  for (let i = 0; i < n; i++) if (comp[i] === best) keep.push(i);
  const idx = new Map(keep.map((k, i) => [k, i]));
  return { x: keep.map((k) => nx[k]), z: keep.map((k) => nz[k]), adj: keep.map((k) => adj[k].filter((j) => idx.has(j)).map((j) => idx.get(j))) };
}

// ---------------- the figures ----------------
// One figure 1.75 m tall facing +z, as parts: 0 clothes, 1 trousers, 2 skin, 3 head cover or hair, 4 shoes and
// cords. aSwing: 1 a leg and 2 an arm (sign: side), 3 a robe's hem; they swing as the figure walks.
class Fig {
  constructor() { this.pos = []; this.nor = []; this.part = []; this.swing = []; this.idx = []; }
  add(g, x, y, z, part, swing = 0, sc = [1, 1, 1], rot = [0, 0, 0]) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...sc));
    const nm = new THREE.Matrix3().getNormalMatrix(m), v = new THREE.Vector3(), p = g.attributes.position, n = g.attributes.normal, base = this.pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m); this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); this.nor.push(v.x, v.y, v.z);
      this.part.push(part); this.swing.push(swing);
    }
    for (const k of g.index.array) this.idx.push(base + k);
    g.dispose();
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.part, 1));
    g.setAttribute('aSwing', new THREE.Float32BufferAttribute(this.swing, 1));
    g.setIndex(this.idx);
    return g;
  }
}
const Cy = (r0, r1, h, n = 7, open = false, hs = 1) => new THREE.CylinderGeometry(r0, r1, h, n, hs, open);
const Sp = (r, w = 7, h = 5, t0 = 0, tl = Math.PI) => new THREE.SphereGeometry(r, w, h, 0, TAU, t0, tl);
const Bx = (x, y, z) => new THREE.BoxGeometry(x, y, z);
function head(F, y, cover) {
  F.add(Sp(0.103, 8, 6), 0, y, 0.008, 2, 0, [0.92, 1.1, 1]);
  if (cover) {   // shemagh or hijab: a hood with the face showing, the cloth falling on the shoulders
    F.add(Sp(0.118, 8, 6), 0, y + 0.02, -0.034, 3, 0, [1, 1.04, 1]);
    F.add(Cy(0.12, 0.205, 0.3, 8, true), 0, y - 0.13, -0.055, 3, 0, [1, 1, 0.55]);
  } else F.add(Sp(0.112, 8, 5), 0, y + 0.03, -0.03, 3, 0, [1, 0.95, 1]);
}
function robeFigure() {   // thobe or abaya, or a girl's long dress
  const F = new Fig();
  for (const s of [-1, 1]) F.add(Bx(0.085, 0.06, 0.22), s * 0.085, 0.03, 0.05, 4, s);
  F.add(Cy(0.165, 0.235, 1.36, 10, false, 3), 0, 0.75, 0, 0, 3, [1, 1, 0.74]);
  F.add(Sp(0.2, 10, 3, 0, Math.PI / 2), 0, 1.42, 0, 0, 0, [1, 0.42, 0.74]);
  for (const s of [-1, 1]) {
    F.add(Cy(0.05, 0.062, 0.6, 6, true), s * 0.215, 1.12, 0, 0, s * 2, [1, 1, 1], [0, 0, -s * 0.05]);
    F.add(Sp(0.045, 6, 4), s * 0.226, 0.8, 0.01, 2, s * 2);
  }
  F.add(Cy(0.055, 0.06, 0.12, 7, true), 0, 1.5, 0, 3);
  head(F, 1.625, true);
  F.add(new THREE.TorusGeometry(0.106, 0.014, 4, 12), 0, 1.71, -0.032, 4, 0, [1, 1, 1], [Math.PI / 2, 0, 0]);   // igal
  return F.build();
}
function casualFigure() {
  const F = new Fig();
  for (const s of [-1, 1]) {
    F.add(Bx(0.09, 0.07, 0.24), s * 0.095, 0.035, 0.045, 4, s);
    F.add(Cy(0.068, 0.082, 0.84, 6, true), s * 0.095, 0.48, 0, 1, s);
  }
  F.add(Cy(0.175, 0.16, 0.16, 8), 0, 0.91, 0, 1, 0, [1, 1, 0.68]);
  F.add(Cy(0.205, 0.168, 0.52, 8), 0, 1.22, 0, 0, 0, [1, 1, 0.66]);
  F.add(Sp(0.205, 8, 3, 0, Math.PI / 2), 0, 1.47, 0, 0, 0, [1, 0.36, 0.66]);
  for (const s of [-1, 1]) {
    F.add(Cy(0.05, 0.056, 0.3, 6, true), s * 0.228, 1.32, 0, 0, s * 2);
    F.add(Cy(0.04, 0.046, 0.3, 6, true), s * 0.232, 1.02, 0.01, 2, s * 2);
    F.add(Sp(0.045, 6, 4), s * 0.235, 0.84, 0.015, 2, s * 2);
  }
  F.add(Cy(0.05, 0.055, 0.1, 6, true), 0, 1.53, 0, 2);
  head(F, 1.645, false);
  return F.build();
}
function seatedFigure() {   // on a bench seat at 0.45 m, facing +z
  const F = new Fig();
  for (const s of [-1, 1]) {
    F.add(Bx(0.09, 0.07, 0.22), s * 0.1, 0.035, 0.5, 4);
    F.add(Cy(0.06, 0.07, 0.42, 6, true), s * 0.1, 0.26, 0.45, 1);
    F.add(Cy(0.075, 0.085, 0.46, 6, true), s * 0.1, 0.52, 0.22, 1, 0, [1, 1, 1], [Math.PI / 2, 0, 0]);
  }
  F.add(Cy(0.17, 0.16, 0.14, 8), 0, 0.53, 0, 1, 0, [1, 1, 0.7]);
  F.add(Cy(0.2, 0.17, 0.52, 8), 0, 0.85, -0.03, 0, 0, [1, 1, 0.66], [-0.08, 0, 0]);
  F.add(Sp(0.2, 8, 3, 0, Math.PI / 2), 0, 1.1, -0.05, 0, 0, [1, 0.38, 0.66]);
  for (const s of [-1, 1]) {
    F.add(Cy(0.05, 0.056, 0.32, 6, true), s * 0.232, 0.93, -0.03, 0, 0, [1, 1, 1], [0.12, 0, 0]);
    F.add(Cy(0.04, 0.046, 0.3, 6, true), s * 0.21, 0.7, 0.1, 2, 0, [1, 1, 1], [1.1, 0, 0]);
    F.add(Sp(0.045, 6, 4), s * 0.19, 0.62, 0.24, 2);
  }
  F.add(Cy(0.05, 0.055, 0.1, 6, true), 0, 1.17, -0.05, 2);
  head(F, 1.285, true);
  return F.build();
}

// people in the scene: per instance the clothes (1), trousers (2), head cover or hair (3) and skin colours, and
// the walk: phase of the step and how far the limbs swing (0 standing)
function peopleMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aPart; attribute float aSwing; attribute vec3 iC1; attribute vec3 iC2; attribute vec3 iC3; attribute vec3 iSkin; attribute vec2 iWalk;`)
      .replace('#include <color_vertex>', `vColor = aPart < 0.5 ? iC1 : aPart < 1.5 ? iC2 : aPart < 2.5 ? iSkin : aPart < 3.5 ? iC3 : vec3( 0.03 );`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float sd = sign( aSwing ), aw = abs( aSwing ), ph = iWalk.x, am = iWalk.y;
          if ( aw > 0.5 && aw < 1.5 ) { float a = sd * am * 0.42 * sin( ph ), py = transformed.y - 0.9, pz = transformed.z;
            transformed.y = 0.9 + py * cos( a ) - pz * sin( a ); transformed.z = py * sin( a ) + pz * cos( a ); }
          else if ( aw > 1.5 && aw < 2.5 ) { float a = - sd * am * 0.36 * sin( ph ), py = transformed.y - 1.42, pz = transformed.z;
            transformed.y = 1.42 + py * cos( a ) - pz * sin( a ); transformed.z = py * sin( a ) + pz * cos( a ); }
          else if ( aw > 2.5 ) { transformed.z += clamp( ( 0.55 - transformed.y ) / 0.5, 0.0, 1.0 ) * am * 0.06 * sin( ph * 2.0 ); }
          transformed.y += am * 0.016 * ( abs( cos( ph ) ) - 0.5 ); }`);
  };
  mat.customProgramCacheKey = () => 'people';
  return mat;
}

// ---------------- who is there ----------------
const SKIN = [0xe2b996, 0xcf9f7a, 0xb88560, 0x9a6a49, 0x7d5138, 0xd8ab88, 0xc08d69].map(lin);
const THOBE = [0xf3f1eb, 0xf3f1eb, 0xf3f1eb, 0xeae5d8, 0xb9bab6, 0x8d8f90, 0xc7b38f, 0x6d5747, 0x34404f].map(lin);
const SHEMAGH = [0xc43c40, 0xc43c40, 0xb8343a, 0xf4f3ef, 0xf1efe8].map(lin);
const ABAYA = [0x18181b, 0x18181b, 0x18181b, 0x1d1e24, 0x262833, 0x33292a].map(lin);
const SHIRT = [0x23304a, 0xf1f0ec, 0x1f1f22, 0x7d8287, 0x5d6b44, 0x7a2c34, 0x8fb4d4, 0xc9b79a, 0x34566e].map(lin);
const TROUSERS = [0x3c4f6e, 0x34465f, 0x2a2c31, 0xb3a07f, 0x6f7377, 0x1f2023].map(lin);
const KIDS = [0xd9433b, 0xf2c230, 0xec7fae, 0x6cb2e3, 0x5cb85c, 0xf08c34, 0x8a5cc4, 0x2fb5a8, 0xf4f0e6].map(lin);
const HIJAB = [0x18181b, 0x5a3f52, 0x2c3e57, 0x8c6b5a, 0xc9a9a0, 0x4e5b48, 0x18181b].map(lin);
const HAIR = [0x1d140e, 0x2e2118, 0x120f0d, 0x3e2b1d].map(lin);
const NIQAB = lin(0x18181b);

function dress(kind, rnd) {
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const skin = pick(SKIN);
  switch (kind) {
    case 'thobe': { const c = pick(THOBE); return { mesh: 0, c1: c, c2: c, c3: pick(SHEMAGH), skin, h: 1.68 + rnd() * 0.17 }; }
    case 'abaya': { const c = pick(ABAYA); return { mesh: 0, c1: c, c2: c, c3: rnd() < 0.85 ? ABAYA[0] : pick(HIJAB), skin: rnd() < 0.4 ? NIQAB : skin, h: 1.55 + rnd() * 0.15 }; }
    case 'man': return { mesh: 1, c1: pick(SHIRT), c2: pick(TROUSERS), c3: pick(HAIR), skin, h: 1.66 + rnd() * 0.18 };
    case 'woman': return { mesh: 1, c1: pick(SHIRT), c2: pick(TROUSERS), c3: rnd() < 0.7 ? pick(HIJAB) : pick(HAIR), skin, h: 1.55 + rnd() * 0.14 };
    case 'girl': { const c = pick(KIDS); return rnd() < 0.45 ? { mesh: 0, c1: c, c2: c, c3: pick(HAIR), skin, h: 1.0 + rnd() * 0.42 } : { mesh: 1, c1: c, c2: pick(rnd() < 0.5 ? KIDS : TROUSERS), c3: pick(HAIR), skin, h: 1.0 + rnd() * 0.42 }; }
    default: return { mesh: 1, c1: pick(KIDS), c2: pick(TROUSERS), c3: pick(HAIR), skin, h: 1.0 + rnd() * 0.45 };   // boy
  }
}
const ADULT = (rnd) => { const r = rnd(); return r < 0.3 ? 'thobe' : r < 0.47 ? 'man' : r < 0.86 ? 'abaya' : 'woman'; };

// a soft round shadow on the ground under each person standing or walking
function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(0.55, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------- building it ----------------
// fair: what buildFair returned (its blocks, and kiosks and booths with their fronts). small: phones.
export function buildLife(fair, opts = {}) {
  const small = !!opts.small, rnd = mulberry32(20261222);
  const W = (p) => [wx(p[0]), wz(p[1])];
  const blocks = [];
  for (const pl of G.planters) blocks.push(pl.outer.map(W));
  for (const b of fair.blocks) blocks.push(b.map(W));
  for (const e of S.enclosures) blocks.push(e.pts.map(W));
  for (const r of S.softscape) blocks.push(r.map(W));
  const rect = (cx, cz, a, hw, hd) => { const c = Math.cos(a), s = Math.sin(a); return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([u, v]) => [cx + u * c + v * s, cz - u * s + v * c]); };
  for (const b of G.benches) blocks.push(rect(wx(b.p[0]), wz(b.p[1]), b.rot, 0.95, 0.5));
  for (const p of G.poles) blocks.push(rect(wx(p.p[0]), wz(p.p[1]), 0, 0.4, 0.4));
  const grid = walkGrid(blocks, S.zone.map(W));
  const net = walkNet(grid, rnd, small ? 4.6 : 4);
  const NN = net.x.length;

  const people = [];   // { d: dress, x, z, hd, ph, am, seat }
  const add = (d, x, z, hd, extra = {}) => { const p = { d, x, z, hd, ph: rnd() * TAU, am: 0, ...extra }; people.push(p); return p; };

  // walkers: ones, twos and families; a unit's members keep their places beside or behind the first
  const units = [], nWalk = small ? [40, 24, 18] : [90, 60, 45];
  // each unit roams about a home point; a third of them about the four planters the page opens on
  const nearHome = [];
  for (let i = 0; i < NN; i++) if (Math.hypot(net.x[i], net.z[i]) < 45) nearHome.push(i);
  const FAM = [[0.56, 0], [-0.5, -0.15], [0.25, -0.8], [-0.3, -0.85]];
  const unit = (members) => {
    const n0 = nearHome.length && rnd() < 0.34 ? nearHome[Math.floor(rnd() * nearHome.length)] : Math.floor(rnd() * NN);
    const u = { node: n0, prev: -1, x: net.x[n0], z: net.z[n0], hd: rnd() * TAU, v: 1.0 + rnd() * 0.38, spd: 0, pause: rnd() * 3, members: [], ox: 0, oz: 0, hx: net.x[n0], hz: net.z[n0], R: 22 + rnd() * 45 };
    if (members.length > 1) u.v = Math.min(u.v, 1.15);
    members.forEach((d, i) => { const p = add(d, u.x, u.z, u.hd); p.lat = i ? FAM[i - 1][0] : 0; p.back = i ? FAM[i - 1][1] : 0; u.members.push(p); });
    nextNode(u); units.push(u);
  };
  const nextNode = (u) => {
    const a = net.adj[u.node];
    if (!a.length) return;
    let tot = 0; const w = a.map((j) => {
      if (j === u.prev && a.length > 1) return 0;
      const dx = net.x[j] - net.x[u.node], dz = net.z[j] - net.z[u.node], c = (Math.sin(u.hd) * dx + Math.cos(u.hd) * dz) / (Math.hypot(dx, dz) || 1);
      const far = Math.hypot(net.x[j] - u.hx, net.z[j] - u.hz) - u.R;
      const k = Math.exp(2.2 * c - (far > 0 ? far / 8 : 0)); tot += k; return k;
    });
    let r = rnd() * tot, j = a[a.length - 1];
    for (let i = 0; i < a.length; i++) { r -= w[i]; if (r <= 0) { j = a[i]; break; } }
    u.prev = u.node; u.node = j;
    // aim somewhere near the point, not at it, so people spread over the width of the walk instead of filing
    // along its centre line: up to 1.6 m away (1 m for a group) where there is room, less in a narrow place
    const free = 0.5 * (grid.at(net.x[j], net.z[j]) - 0.6), R = Math.max(0, Math.min(u.members.length > 1 ? 1.0 : 1.6, free));
    const aa = rnd() * TAU, rr = R * Math.sqrt(rnd());
    u.ox = Math.sin(aa) * rr; u.oz = Math.cos(aa) * rr;
  };
  for (let i = 0; i < nWalk[0]; i++) unit([dress(ADULT(rnd), rnd)]);
  for (let i = 0; i < nWalk[1]; i++) { const r = rnd(); unit(r < 0.45 ? [dress('thobe', rnd), dress('abaya', rnd)] : r < 0.75 ? [dress('abaya', rnd), dress('abaya', rnd)] : [dress('man', rnd), dress(rnd() < 0.5 ? 'man' : 'woman', rnd)]); }
  for (let i = 0; i < nWalk[2]; i++) {
    const m = [dress(rnd() < 0.6 ? 'thobe' : 'man', rnd), dress(rnd() < 0.85 ? 'abaya' : 'woman', rnd)];
    const kids = 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < kids; k++) m.push(dress(rnd() < 0.5 ? 'boy' : 'girl', rnd));
    unit(m);
  }

  // people standing: at the kiosks' windows and the booths' counters, at the ride fences, and in small groups
  const room = (x, z, r = 0.35) => grid.at(x, z) >= r;
  const share = small ? 0.5 : 1;
  for (const it of fair.items) {
    if (!it.front || rnd() > share) continue;
    const [fx, fz] = W(it.front), ox = it.out[0], oz = -it.out[1], face = Math.atan2(-ox, -oz);
    const n = it.kind === 'game' ? 1 + Math.floor(rnd() * 3) : Math.floor(rnd() * 4);
    for (let k = 0; k < n; k++) {
      const queue = it.kind !== 'game', lat = queue ? (rnd() - 0.5) * 0.25 : (k - (n - 1) / 2) * 0.7, dist = queue ? 0.6 + k * 0.72 : 0.55;
      const x = fx + ox * dist + oz * lat, z = fz + oz * dist - ox * lat;
      if (room(x, z, 0.28)) add(dress(rnd() < 0.18 ? (rnd() < 0.5 ? 'boy' : 'girl') : ADULT(rnd), rnd), x, z, face + (rnd() - 0.5) * 0.3);
    }
  }
  for (const ring of fair.rideFences) {   // a few people at a time along each ride's fence, looking in
    if (rnd() > share) continue;
    const pts = ring.map(W), L = [];
    let cx = 0, cz = 0, tot = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; cx += a[0]; cz += a[1]; tot += Math.hypot(b[0] - a[0], b[1] - a[1]); L.push(tot); }
    cx /= pts.length; cz /= pts.length;
    for (let g = 0, groups = 1 + Math.floor(rnd() * (tot > 60 ? 3 : 2)); g < groups; g++) {
      const r = rnd() * tot, i = L.findIndex((l) => l >= r), a = pts[i], b = pts[(i + 1) % pts.length];
      const tx = b[0] - a[0], tz = b[1] - a[1], tl = Math.hypot(tx, tz) || 1, ux = tx / tl, uz = tz / tl, f = 1 - (L[i] - r) / tl;
      let nx = -uz, nz = ux; if (nx * (a[0] - cx) + nz * (a[1] - cz) < 0) { nx = -nx; nz = -nz; }
      const n = 2 + Math.floor(rnd() * 3);
      for (let k = 0; k < n; k++) {
        const x = a[0] + tx * f + ux * (k - n / 2) * 0.62 + nx * 0.55, z = a[1] + tz * f + uz * (k - n / 2) * 0.62 + nz * 0.55;
        if (room(x, z, 0.3)) add(dress(rnd() < 0.3 ? (rnd() < 0.5 ? 'boy' : 'girl') : ADULT(rnd), rnd), x, z, Math.atan2(-nx, -nz) + (rnd() - 0.5) * 0.4);
      }
    }
  }
  for (let g = 0, ng = small ? 5 : 12; g < ng; g++) {
    const k = Math.floor(rnd() * NN), cx = net.x[k], cz = net.z[k];
    if (grid.at(cx, cz) < 1.8) continue;
    const n = 2 + Math.floor(rnd() * 3), a0 = rnd() * TAU;
    for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n, x = cx + Math.sin(a) * 0.52, z = cz + Math.cos(a) * 0.52; add(dress(ADULT(rnd), rnd), x, z, a + Math.PI); }
  }
  // people sitting on the benches (local -z is the front of a bench; its seat is 1.6 m long)
  const inside = (x, y) => fair.blocks.some((r) => pointInPoly(x, y, r)) || G.planters.some((pl) => pointInPoly(x, y, pl.outer));
  for (const b of G.benches) {
    if (rnd() > (small ? 0.4 : 0.6) || inside(b.p[0], b.p[1])) continue;
    const c = Math.cos(b.rot), s = Math.sin(b.rot), bx = wx(b.p[0]), bz = wz(b.p[1]);
    const n = rnd() < 0.45 ? 2 : 1, xs = n === 2 ? [-0.4, 0.4] : [(rnd() - 0.5) * 0.9];
    for (const lx of xs) {
      const d = dress(rnd() < 0.15 ? 'boy' : ADULT(rnd), rnd); d.mesh = 2;
      add(d, bx + lx * c + 0.06 * s, bz - lx * s + 0.06 * c, b.rot + Math.PI, { seat: true });
    }
  }

  // ---------------- the meshes ----------------
  const mat = peopleMaterial(), geos = [robeFigure(), casualFigure(), seatedFigure()];
  const sets = [[], [], []];
  for (const p of people) { p.mesh = p.d.mesh; p.i = sets[p.mesh].length; sets[p.mesh].push(p); }
  const group = new THREE.Group(); group.name = 'people';
  const meshes = sets.map((set, k) => {
    const g = geos[k], n = Math.max(1, set.length);
    const attr = (name, size, f) => { const a = new Float32Array(n * size); set.forEach((p, i) => f(p, a, i * size)); const b = new THREE.InstancedBufferAttribute(a, size); g.setAttribute(name, b); return b; };
    const put3 = (key) => (p, a, o) => { const c = p.d[key]; a[o] = c[0]; a[o + 1] = c[1]; a[o + 2] = c[2]; };
    attr('iC1', 3, put3('c1')); attr('iC2', 3, put3('c2')); attr('iC3', 3, put3('c3')); attr('iSkin', 3, put3('skin'));
    const walk = attr('iWalk', 2, (p, a, o) => { a[o] = p.ph; a[o + 1] = 0; });
    walk.setUsage(THREE.DynamicDrawUsage);
    const m = new THREE.InstancedMesh(g, mat, n); m.count = set.length;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true;
    group.add(m);
    return { m, walk };
  });
  const onGround = people.filter((p) => !p.seat);
  const blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTexture(), color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), Math.max(1, onGround.length));
  blobs.count = onGround.length; blobs.frustumCulled = false; blobs.instanceMatrix.setUsage(THREE.DynamicDrawUsage); blobs.renderOrder = 1;
  group.add(blobs);
  onGround.forEach((p, i) => { p.b = i; });

  const place = (p) => {
    const M = meshes[p.mesh].m.instanceMatrix.array, o = p.i * 16, k = p.d.h / 1.75, c = Math.cos(p.hd) * k, s = Math.sin(p.hd) * k;
    M[o] = c; M[o + 1] = 0; M[o + 2] = -s; M[o + 3] = 0; M[o + 4] = 0; M[o + 5] = k; M[o + 6] = 0; M[o + 7] = 0;
    M[o + 8] = s; M[o + 9] = 0; M[o + 10] = c; M[o + 11] = 0; M[o + 12] = p.x; M[o + 13] = p.seat ? 0.47 - 0.53 * k : 0; M[o + 14] = p.z; M[o + 15] = 1;
    const wa = meshes[p.mesh].walk.array; wa[p.i * 2] = p.ph; wa[p.i * 2 + 1] = p.am;
    if (p.b != null) {
      const B = blobs.instanceMatrix.array, q = p.b * 16, r = 0.62 * k, c2 = Math.cos(p.hd), s2 = Math.sin(p.hd);
      B[q] = c2 * r; B[q + 1] = 0; B[q + 2] = -s2 * r; B[q + 3] = 0; B[q + 4] = 0; B[q + 5] = 1; B[q + 6] = 0; B[q + 7] = 0;
      B[q + 8] = s2 * r * 0.8; B[q + 9] = 0; B[q + 10] = c2 * r * 0.8; B[q + 11] = 0; B[q + 12] = p.x; B[q + 13] = 0.012; B[q + 14] = p.z; B[q + 15] = 1;
    }
  };
  const flush = () => {
    for (const { m, walk } of meshes) { m.instanceMatrix.needsUpdate = true; walk.needsUpdate = true; }
    blobs.instanceMatrix.needsUpdate = true;
  };

  // ---------------- moving ----------------
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const stepUnit = (u, dt) => {
    if (u.pause > 0) { u.pause -= dt; u.spd = Math.max(0, u.spd - dt * 2.2); }
    else {
      const tx = net.x[u.node] + u.ox, tz = net.z[u.node] + u.oz, dx = tx - u.x, dz = tz - u.z, d = Math.hypot(dx, dz);
      if (d < 1.1) { nextNode(u); if (rnd() < 0.05) u.pause = 2 + rnd() * 5; }
      const e = wrap(Math.atan2(dx, dz) - u.hd);
      u.hd += Math.sign(e) * Math.min(Math.abs(e), 2.4 * dt);
      const want = u.v * (0.4 + 0.6 * Math.max(0, Math.cos(e)));
      u.spd += (want - u.spd) * Math.min(1, dt * 2.5);
    }
    u.x += Math.sin(u.hd) * u.spd * dt; u.z += Math.cos(u.hd) * u.spd * dt;
    const fx = Math.sin(u.hd), fz = Math.cos(u.hd), rx = -fz, rz = fx;
    for (const p of u.members) {
      let tx = u.x + rx * p.lat + fx * p.back, tz = u.z + rz * p.lat + fz * p.back;
      if (grid.at(tx, tz) < 0.3) { tx = u.x + fx * p.back * 0.3; tz = u.z + fz * p.back * 0.3; }
      if (!dt) { p.x = tx; p.z = tz; p.hd = u.hd; place(p); continue; }
      const ox = p.x, oz = p.z, k = p.lat || p.back ? Math.min(1, dt * 4) : 1;
      p.x += (tx - p.x) * k; p.z += (tz - p.z) * k;
      const moved = Math.hypot(p.x - ox, p.z - oz), v = dt > 0 ? moved / dt : 0;
      p.hd = moved > 0.002 ? Math.atan2(p.x - ox, p.z - oz) : u.hd;
      p.ph += moved / (0.72 * p.d.h / 1.75) * Math.PI;
      p.am += (Math.min(1, v / 0.9) - p.am) * Math.min(1, dt * 5);
      place(p);
    }
  };
  for (const p of people) place(p);
  for (const u of units) stepUnit(u, 0);
  flush();

  // t: the scene's clock, seconds; step(dt) moves everyone and the rides on by dt seconds
  const life = { group, t: 0, moving: false, shadowDirty: false, list: people, units, people: people.length, walking: units.reduce((a, u) => a + u.members.length, 0), nodes: NN, grid };
  life.step = (dt) => {
    dt = Math.min(0.25, Math.max(0, dt));
    if (dt > 0 && !life.moving) { life.moving = true; if (fair.moving && fair.moving(true)) life.shadowDirty = true; }
    life.t += dt;
    for (const u of units) stepUnit(u, dt);
    flush();
    if (fair.animate) fair.animate(life.t, dt);
  };
  return life;
}
