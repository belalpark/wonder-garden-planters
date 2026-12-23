// The garden in use: people, and the clock that runs the rides.
//
// The people are invented, nobody in particular (people.js): men in thobes and shemaghs, women in abayas, people
// in everyday clothes and children. They walk between the planters in ones, twos and families, queue at the
// kiosks and game booths, watch the rides from their fences, stand and talk, and sit on the benches of the
// drawing. Only where they can be comes from the drawing (the zone, and everything that stands in it); how many
// there are, their clothes, their paths and their speeds are illustrative.
//
// Where people can walk: a grid of 0.5 m cells over the zone, blocked inside the planters, ride fences, kiosks,
// booths, the VIP and Sela areas, the lawns, benches and poles, with each free cell's distance to the nearest
// block. Walkers go from node to node of a loose net laid over it (nodes at least 1.3 m from anything, links
// at least 0.85 m), so nobody crosses a planter wall or a fence.
import * as THREE from 'three';
import G from '../data/garden.js?v=560248f2fa';
import S from '../data/site.js?v=560248f2fa';
import { wx, wz } from './const.js?v=560248f2fa';
import { mulberry32, pointInPoly } from './geo.js?v=560248f2fa';
import { loadPeople, groundDepth, STAND, TALK, SIT } from './people.js?v=560248f2fa';

const RES = 0.5, SEAT = 0.45;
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

// ---------------- who is there ----------------
const SKIN = [0xeac6a6, 0xddb08d, 0xcb9b75, 0xb58560, 0x946649, 0xe3ba98, 0xd2a27d].map(lin);
const THOBE = [0xf3f1eb, 0xf3f1eb, 0xf3f1eb, 0xeae5d8, 0xb9bab6, 0x8d8f90, 0xc7b38f, 0x6d5747, 0x34404f].map(lin);
const GHUTRA = [0xf6f5f1, 0xf6f5f1, 0xefece4].map(lin);
const ABAYA = [0x18181b, 0x18181b, 0x18181b, 0x1d1e24, 0x262833, 0x33292a].map(lin);
const SHIRT = [0x23304a, 0xf1f0ec, 0x1f1f22, 0x7d8287, 0x5d6b44, 0x7a2c34, 0x8fb4d4, 0xc9b79a, 0x34566e].map(lin);
const TROUSERS = [0x3c4f6e, 0x34465f, 0x2a2c31, 0xb3a07f, 0x6f7377, 0x1f2023].map(lin);
const KIDS = [0xb5413a, 0xd9a92e, 0xd59aae, 0x7fa9c9, 0x5f8f63, 0xc9793a, 0x75639b, 0x2f8f8c, 0xefebe2, 0x3a4a68].map(lin);
const HIJAB = [0x18181b, 0x5a3f52, 0x2c3e57, 0x8c6b5a, 0xc9a9a0, 0x4e5b48, 0x18181b].map(lin);
const HAIR = [0x1d140e, 0x2e2118, 0x120f0d, 0x3e2b1d].map(lin);
const COAT = [0xcdbda3, 0x8f8f8d, 0x2f3b52, 0xa98a63, 0x5f6b5a, 0xb9a9a0].map(lin);
const WHITE = [1, 1, 1];

// who: which of the eight people; h: height, metres
function dress(kind, rnd) {
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const skin = pick(SKIN);
  switch (kind) {
    case 'thobe': { const c = pick(THOBE), red = rnd() < 0.62; return { who: red ? 'thobe' : 'ghutra', c1: c, c2: c, c3: red ? WHITE : pick(GHUTRA), skin, h: 1.68 + rnd() * 0.17 }; }
    case 'abaya': { const c = pick(ABAYA), veil = rnd() < 0.4; return { who: veil ? 'niqab' : 'abaya', c1: c, c2: c, c3: veil || rnd() < 0.8 ? ABAYA[0] : pick(HIJAB), skin, h: 1.55 + rnd() * 0.15 }; }
    case 'man': return { who: 'polo', c1: pick(SHIRT), c2: pick(TROUSERS), c3: pick(HAIR), skin, h: 1.66 + rnd() * 0.18 };
    case 'woman': return { who: 'coat', c1: pick(COAT), c2: pick(TROUSERS), c3: pick(HIJAB), skin, h: 1.55 + rnd() * 0.14 };
    case 'girl': return { who: 'girl', c1: pick(KIDS), c2: pick(TROUSERS), c3: pick(HAIR), skin, h: 1.0 + rnd() * 0.42 };
    default: return { who: 'boy', c1: pick(KIDS), c2: pick(TROUSERS), c3: pick(HAIR), skin, h: 1.0 + rnd() * 0.45 };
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
export async function buildLife(fair, opts = {}) {
  const cast = await loadPeople(), byName = Object.fromEntries(cast.who.map((w, i) => [w.name, i]));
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

  const people = [];   // { d: dress, x, z, hd, ph, am, pose, seat }
  const add = (d, x, z, hd, extra = {}) => { const p = { d, x, z, hd, ph: rnd() * TAU, am: 0, pose: STAND, ...extra }; people.push(p); return p; };

  // walkers: ones, twos and families; a unit's members keep their places beside or behind the first
  const units = [], nWalk = small ? [40, 24, 18] : [90, 60, 45];
  // each unit roams about a home point; a third of them about the four planters the page opens on
  const nearHome = [];
  for (let i = 0; i < NN; i++) if (Math.hypot(net.x[i], net.z[i]) < 45) nearHome.push(i);
  const FAM = [[0.56, 0], [-0.5, -0.15], [0.25, -0.8], [-0.3, -0.85]];
  const unit = (members) => {
    const n0 = nearHome.length && rnd() < 0.34 ? nearHome[Math.floor(rnd() * nearHome.length)] : Math.floor(rnd() * NN);
    const u = { node: n0, prev: -1, x: net.x[n0], z: net.z[n0], hd: rnd() * TAU, v: 0.78 + rnd() * 0.36, spd: 0, pause: rnd() * 3, members: [], ox: 0, oz: 0, hx: net.x[n0], hz: net.z[n0], R: 22 + rnd() * 45 };
    if (members.length > 1) u.v = Math.min(u.v, 0.92);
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
    for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n, x = cx + Math.sin(a) * 0.52, z = cz + Math.cos(a) * 0.52; add(dress(ADULT(rnd), rnd), x, z, a + Math.PI, { pose: rnd() < 0.45 ? TALK : STAND }); }
  }
  // people sitting on the benches (local -z is the front of a bench; its seat is 1.6 m long)
  const inside = (x, y) => fair.blocks.some((r) => pointInPoly(x, y, r)) || G.planters.some((pl) => pointInPoly(x, y, pl.outer));
  for (const b of G.benches) {
    if (rnd() > (small ? 0.4 : 0.6) || inside(b.p[0], b.p[1])) continue;
    const c = Math.cos(b.rot), s = Math.sin(b.rot), bx = wx(b.p[0]), bz = wz(b.p[1]);
    const n = rnd() < 0.45 ? 2 : 1, xs = n === 2 ? [-0.4, 0.4] : [(rnd() - 0.5) * 0.9];
    for (const lx of xs) {
      const d = dress(rnd() < 0.15 ? 'boy' : ADULT(rnd), rnd);
      add(d, bx + lx * c + 0.06 * s, bz - lx * s + 0.06 * c, b.rot + Math.PI, { seat: true, pose: SIT });
    }
  }

  // ---------------- the meshes ----------------
  // One instanced mesh for each person and version (near, middle, far). view() fills them before a picture is
  // drawn: who is in sight, and in which version, by how tall they stand on the screen.
  for (const p of people) { p.who = byName[p.d.who]; p.k = p.d.h / cast.who[p.who].h; p.stride = cast.who[p.who].step * p.k; p.wide = 0.95 + rnd() * 0.12; }
  const group = new THREE.Group(); group.name = 'people';
  const KEYS = [['iC1', 'c1'], ['iC2', 'c2'], ['iC3', 'c3'], ['iSkin', 'skin']];
  const count = cast.who.map((_, w) => people.reduce((a, p) => a + (p.who === w), 0));
  const meshes = cast.who.map((w, i) => w.geos.map((g, l) => {
    const n = Math.max(1, count[i]), at = {};
    for (const [name] of [...KEYS, ['iWalk']]) { at[name] = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, at[name]); }
    const m = new THREE.InstancedMesh(g, cast.mats[l ? 1 : 0], n); m.count = 0; m.visible = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true;
    group.add(m);
    return { m, at };
  }));
  const shades = cast.who.map((w, i) => {   // their shadows: the far version's points, each with its own list
    const g = new THREE.BufferGeometry(), n = Math.max(1, count[i]); g.setIndex(w.geos[2].index);
    for (const name of ['position', 'normal', 'aAt']) g.setAttribute(name, w.geos[2].getAttribute(name));
    const walk = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iWalk', walk);
    const m = new THREE.InstancedMesh(g, cast.shade, n); m.count = 0; m.visible = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 2; group.add(m);
    return { m, at: { iWalk: walk } };
  });
  const onGround = people.filter((p) => !p.seat);
  const blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTexture(), color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), Math.max(1, onGround.length));
  blobs.count = onGround.length; blobs.frustumCulled = false; blobs.instanceMatrix.setUsage(THREE.DynamicDrawUsage); blobs.renderOrder = 1;
  group.add(blobs);
  onGround.forEach((p, i) => { p.b = i; });

  const place = (p) => {
    if (p.b == null) return;
    const B = blobs.instanceMatrix.array, q = p.b * 16, r = 0.56 * p.d.h / 1.75, c2 = Math.cos(p.hd), s2 = Math.sin(p.hd);
    B[q] = c2 * r; B[q + 1] = 0; B[q + 2] = -s2 * r; B[q + 3] = 0; B[q + 4] = 0; B[q + 5] = 1; B[q + 6] = 0; B[q + 7] = 0;
    B[q + 8] = s2 * r * 0.8; B[q + 9] = 0; B[q + 10] = c2 * r * 0.8; B[q + 11] = 0; B[q + 12] = p.x; B[q + 13] = 0.012; B[q + 14] = p.z; B[q + 15] = 1;
  };
  const flush = () => { blobs.instanceMatrix.needsUpdate = true; };
  const stamp = ({ m, at }, p) => {
    const i = m.count++, o = i * 16, M = m.instanceMatrix.array, k = p.k, c = Math.cos(p.hd) * k, s = Math.sin(p.hd) * k, w = at.iWalk.array;
    M[o] = c * p.wide; M[o + 1] = 0; M[o + 2] = -s * p.wide; M[o + 3] = 0; M[o + 4] = 0; M[o + 5] = k; M[o + 6] = 0; M[o + 7] = 0;
    M[o + 8] = s; M[o + 9] = 0; M[o + 10] = c; M[o + 11] = 0; M[o + 12] = p.x; M[o + 13] = p.seat ? Math.max(0, SEAT - cast.who[p.who].seat * k) : 0; M[o + 14] = p.z; M[o + 15] = 1;
    w[i * 3] = p.ph; w[i * 3 + 1] = p.am; w[i * 3 + 2] = p.pose;
    return i;
  };
  const put = (p, l) => {
    const { at } = meshes[p.who][l], i = stamp(meshes[p.who][l], p);
    for (const [name, key] of KEYS) at[name].array.set(p.d[key], i * 3);
  };
  // near version from NEAR pixels of height on, for the closest few; the far one below FAR pixels; shadows from SHADE on
  const NEAR = 120, FAR = 42, SHADE = small ? 40 : 24, MAXNEAR = small ? 8 : 28, vp = new THREE.Matrix4(), fr = new THREE.Frustum(), ball = new THREE.Sphere(new THREE.Vector3(), 1.6), close = [];
  const all = [...meshes.flat(), ...shades];
  const view = (cam, width, height) => {
    cam.updateMatrixWorld(); groundDepth(cam, width, height, cast.shade.userData.plane.value); fr.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const e = cam.matrixWorld.elements, px = height * cam.projectionMatrix.elements[5] / 2;
    for (const { m } of all) m.count = 0;
    close.length = 0;
    for (const p of people) {
      ball.center.set(p.x, 0.9, p.z); if (!fr.intersectsSphere(ball)) continue;
      p.px = px * p.d.h / Math.max(0.5, Math.hypot(e[12] - p.x, e[13] - 0.9, e[14] - p.z));
      if (p.px > SHADE) stamp(shades[p.who], p);
      if (p.px > NEAR) close.push(p); else put(p, p.px > FAR ? 1 : 2);
    }
    if (close.length > MAXNEAR) close.sort((a, b) => b.px - a.px);
    close.forEach((p, i) => put(p, i < MAXNEAR ? 0 : 1));
    for (const { m, at } of all) {
      m.visible = m.count > 0; if (!m.count) continue;
      m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true;
      for (const name in at) { at[name].clearUpdateRanges(); at[name].addUpdateRange(0, m.count * 3); at[name].needsUpdate = true; }
    }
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
      p.ph += moved / (p.stride * Math.max(p.am, 0.5)) * Math.PI;   // a smaller swing covers less ground
      p.am += (Math.min(1, v / 0.65, (0.25 + 0.45 * v) / p.stride) - p.am) * Math.min(1, dt * 5);
      place(p);
    }
  };
  for (const p of people) place(p);
  for (const u of units) stepUnit(u, 0);
  flush();

  // t: the scene's clock, seconds; step(dt) moves everyone and the rides on by dt seconds
  const life = { group, t: 0, moving: false, shadowDirty: false, list: people, units, view, people: people.length, walking: units.reduce((a, u) => a + u.members.length, 0), nodes: NN, grid };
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
