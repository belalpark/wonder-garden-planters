// Planting. Every plant is a handful of textured cards written straight into a QuadBatch in world
// coordinates. The planting design is illustrative: species and colours follow the site photos
// (sweet-potato vine over the caps, lawn, bedding flowers, roses), positions are generated.
import * as THREE from 'three';
import { SOIL_TOP, WALL_T, WALL_MODEL, wx, wz, lin, mulc, mixc } from './const.js';
import { CELL } from './tex.js';
import { mulberry32, hashStr, makeNoise, polyLengths, pointAt, bbox } from './geo.js';

const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

export const GREEN = { dark: lin('#27502a'), mid: lin('#3f7a35'), light: lin('#6fa544'), lime: lin('#c3d83c'), limeDeep: lin('#8fb02c'), purple: lin('#5a3c63'), purpleDeep: lin('#33223b'), olive: lin('#5d7a34') };

// n cards fanning out from a point on the ground
export function tuft(q, c, n, w, h, cell, c0, c1, rnd, lean = 0.5) {
  const a0 = rnd() * 6.283;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * 6.283 + (rnd() - 0.5) * 0.6;
    const ox = Math.cos(a), oz = Math.sin(a), t = lean * (0.6 + rnd() * 0.7), k = 0.8 + rnd() * 0.4;
    const dir = [ox * Math.sin(t), Math.cos(t), oz * Math.sin(t)];
    q.card([c[0] + ox * w * 0.06, c[1], c[2] + oz * w * 0.06], dir, [-oz, 0, ox], w * k, h * k, cell, c0, c1, 0.6, [ox, 0, oz]);
  }
}

// n flower heads on the upper part of a dome of radius r and height h
export function blooms(q, c, r, h, n, size, cell, cols, rnd, minElev = 0.3) {
  for (let i = 0; i < n; i++) {
    const a = rnd() * 6.283, e = minElev + rnd() * (1.5 - minElev);
    const nx = Math.cos(e) * Math.cos(a), ny = Math.sin(e), nz = Math.cos(e) * Math.sin(a);
    const col = cols[Math.floor(rnd() * cols.length)];
    q.disc([c[0] + nx * r, c[1] + ny * h, c[2] + nz * r], norm([nx, ny + 0.45, nz]), size * (0.8 + rnd() * 0.4), rnd() * 6.283, cell, mulc(col, 0.86 + rnd() * 0.28), 0.25);
  }
}

export function rose(q, c, cols, rnd, k = 1) {
  const h = (0.5 + rnd() * 0.2) * k;
  tuft(q, c, 6, 0.46 * k, h * 0.95, CELL.leaf, mulc(GREEN.dark, 0.55), GREEN.dark, rnd, 0.5);
  tuft(q, [c[0], c[1] + h * 0.25, c[2]], 4, 0.4 * k, h * 0.7, CELL.blob, mulc(GREEN.dark, 0.7), GREEN.mid, rnd, 0.75);
  blooms(q, [c[0], c[1] + h * 0.2, c[2]], 0.22 * k, h * 0.82, 6 + Math.floor(rnd() * 3), 0.135 * k, CELL.rose, cols, rnd, 0.35);
  for (let i = 0; i < 2; i++) {
    const a = rnd() * 6.283, col = cols[Math.floor(rnd() * cols.length)];
    q.card([c[0] + Math.cos(a) * 0.1 * k, c[1] + h * 0.86, c[2] + Math.sin(a) * 0.1 * k], [0, 1, 0], [Math.cos(a + 1.57), 0, Math.sin(a + 1.57)], 0.13 * k, 0.15 * k, CELL.roseSide, mulc(col, 0.75), col, 0.5);
  }
}

export function petunia(q, c, cols, rnd, k = 1) {
  tuft(q, c, 4, 0.34 * k, 0.2 * k, CELL.blob, mulc(GREEN.mid, 0.6), GREEN.mid, rnd, 1.0);
  blooms(q, [c[0], c[1] + 0.02, c[2]], 0.15 * k, 0.2 * k, 8, 0.088 * k, CELL.petunia, cols, rnd, 0.25);
}

export function marigold(q, c, cols, rnd) {
  tuft(q, c, 4, 0.28, 0.27, CELL.leaf, mulc(GREEN.dark, 0.6), GREEN.olive, rnd, 0.7);
  blooms(q, [c[0], c[1] + 0.06, c[2]], 0.12, 0.25, 6, 0.078, CELL.pompon, cols, rnd, 0.35);
}

export function daisy(q, c, rnd) {
  tuft(q, c, 4, 0.3, 0.3, CELL.grass, mulc(GREEN.mid, 0.6), GREEN.light, rnd, 0.6);
  blooms(q, [c[0], c[1] + 0.08, c[2]], 0.14, 0.3, 6, 0.085, CELL.daisy, [[1, 1, 1]], rnd, 0.4);
}

export function salvia(q, c, col, rnd) {
  tuft(q, c, 3, 0.26, 0.2, CELL.leaf, mulc(GREEN.dark, 0.6), GREEN.mid, rnd, 0.9);
  const a = rnd() * 3.14, h = 0.46 + rnd() * 0.16;
  for (let i = 0; i < 2; i++) { const b = a + i * 1.57; q.card(c, [0, 1, 0], [Math.cos(b), 0, Math.sin(b)], 0.3, h, CELL.spike, mixc(GREEN.mid, col, 0.25), col, 0.5); }
}

export function alyssum(q, c, rnd) {
  tuft(q, c, 3, 0.3, 0.14, CELL.blob, mulc(GREEN.mid, 0.6), GREEN.light, rnd, 1.1);
  blooms(q, [c[0], c[1] + 0.02, c[2]], 0.13, 0.13, 4, 0.13, CELL.tiny, [[1, 1, 1], [0.95, 0.93, 1]], rnd, 0.5);
}

// A clipped evergreen ball. mb: MeshBatch for the solid core.
const ICO = new THREE.IcosahedronGeometry(1, 2);
export function topiary(q, mb, c, r, rnd, stem = 0) {
  const cy = c[1] + stem + r * 0.86, core = new THREE.Color().setRGB(...mulc(GREEN.dark, 0.55));
  if (stem > 0) mb.bar(new THREE.Vector3(c[0], c[1], c[2]), new THREE.Vector3(c[0], cy, c[2]), 0.035, 0.03, new THREE.Color(0x5a4636), 6);
  mb.add(ICO, new THREE.Matrix4().compose(new THREE.Vector3(c[0], cy, c[2]), new THREE.Quaternion(), new THREE.Vector3(r * 0.93, r * 0.93, r * 0.93)), core);
  const n = Math.round(46 * r / 0.45);
  for (let i = 0; i < n; i++) {
    const u = rnd() * 2 - 1, a = rnd() * 6.283, s = Math.sqrt(1 - u * u), nx = s * Math.cos(a), ny = u, nz = s * Math.sin(a);
    if (ny < -0.75 && stem === 0) continue;
    const shade = 0.62 + 0.38 * (ny * 0.5 + 0.5);
    q.disc([c[0] + nx * r, cy + ny * r, c[2] + nz * r], [nx, ny, nz], r * (0.62 + rnd() * 0.3), rnd() * 6.283, CELL.blob, mulc(mixc(GREEN.dark, GREEN.mid, rnd()), shade), 0.18);
  }
}

// Sweet-potato vine along the inner edge of the wall, spilling over the cap and down the face.
export function edgeVines(q, pl, rnd, skip) {
  const noise = makeNoise(hashStr(pl.id) ^ 0x1234);
  for (const ring of pl.inners) {
    const pts = ring.concat([ring[0]]), L = polyLengths(pts), len = L[L.length - 1];
    for (let s = rnd() * 0.2; s < len; s += 0.2 + rnd() * 0.08) {
      const a = pointAt(pts, L, s), b = pointAt(pts, L, Math.min(len, s + 0.08)), e = pointAt(pts, L, Math.max(0, s - 0.08));
      const dx = b[0] - e[0], dy = b[1] - e[1], l = Math.hypot(dx, dy) || 1, tx = dx / l, ty = dy / l;
      const v = noise(a[0] * 0.32, a[1] * 0.32);
      if (v < 0.4) continue;
      if (skip && skip(a[0], a[1])) continue;
      const purple = v > 0.74;
      const lo = purple ? GREEN.purpleDeep : GREEN.limeDeep, hi = purple ? GREEN.purple : GREEN.lime;
      // world frame: tangent T, outward N
      const T = [tx, 0, -ty], N = [ty, 0, tx];
      const base = (off, y) => [wx(a[0] + ty * off), y, wz(a[1] - tx * off)];
      const dens = Math.min(1, (v - 0.4) / 0.12);
      if (rnd() < dens) q.card(base(-0.2, SOIL_TOP + 0.01), norm([N[0] * 0.92, 0.42, N[2] * 0.92]), T, 0.5 + rnd() * 0.16, 0.5 + rnd() * 0.2, CELL.vine, mulc(lo, 0.7), hi, 0.75);
      if (rnd() < 0.8) q.card(base(-0.1, SOIL_TOP + 0.01), norm([-N[0] * 0.8, 0.6, -N[2] * 0.8]), T, 0.5, 0.4 + rnd() * 0.15, CELL.vine, mulc(lo, 0.7), mulc(hi, 0.92), 0.75);
      if (rnd() < 0.7 * dens && !WALL_MODEL.includes(pl.id)) {      // the modelled wall is shown bare, as in the photos
        const h = 0.28 + rnd() * rnd() * 0.6;
        q.card(base(WALL_T + 0.045, 1.1 - h), [N[0] * -0.05, 1, N[2] * -0.05], T, 0.36 + rnd() * 0.12, h, CELL.trail, mulc(hi, 1.05), mulc(lo, 0.9), 0.25, N);
        q.card(base(WALL_T - 0.24, 1.1), norm([N[0] * 0.8, 0.6, N[2] * 0.8]), T, 0.42, 0.34, CELL.vine, lo, hi, 0.85);
      }
    }
  }
}

// Palettes (sRGB hex -> linear), chosen per planter so each one reads differently.
const C = (list) => list.map(lin);
export const PALETTES = {
  P01: { low: [C(['#d81b7a', '#e2409a']), C(['#f7f4ee', '#efe9f6'])], mid: ['marigoldO', 'salviaB', 'daisy'], rose: [C(['#c9142c', '#a80f28', '#e02a3e']), C(['#f6efe4', '#fbf6ee'])], ring: [C(['#f7f4ee']), C(['#f06a9a', '#f58fb3'])] },
  P02: { low: [C(['#7a3fb8', '#9257cf']), C(['#f7f4ee'])], mid: ['daisy', 'salviaR', 'marigoldY'], rose: [C(['#f0668e', '#f58fae', '#e84c7e']), C(['#f3a13a', '#f7b85c'])], ring: [C(['#f7f4ee'])] },
  P03: { low: [C(['#f7f4ee', '#fbf8f0']), C(['#ff5f9e', '#f0468a'])], mid: ['salviaB', 'marigoldY', 'marigoldO'], rose: [C(['#f6efe4', '#fff9ee']), C(['#f2b53a', '#f7c95a']), C(['#e8502f', '#f06a3c'])], ring: [C(['#7a3fb8', '#9a5fd4']), C(['#f7f4ee'])] },
  P06: { low: [C(['#ff6f5e', '#f58a6a']), C(['#f7f4ee'])], mid: ['marigoldO', 'daisy'], rose: [C(['#e5484d', '#f0625a']), C(['#f6efe4']), C(['#f06a9a'])], ring: [C(['#f7f4ee'])] },
};
// The planters beyond the four take one of the four planting schemes, chosen by their number.
const PAL_LIST = [PALETTES.P01, PALETTES.P02, PALETTES.P03, PALETTES.P06];
export const paletteFor = (id) => PALETTES[id] || PAL_LIST[hashStr(id + 'pal') % PAL_LIST.length];
// flower colour of each middle-band plant, for the painted far view of a planter
export const MID_BLOOM = { marigoldO: C(['#f08a1c', '#f5a52a']), marigoldY: C(['#f5c21b', '#f9d648']), salviaB: C(['#4a3fb0']), salviaR: C(['#d2202f']), daisy: C(['#f7f4ee']) };
const MID = {
  marigoldO: (q, c, rnd) => marigold(q, c, C(['#f08a1c', '#f5a52a', '#e87410']), rnd),
  marigoldY: (q, c, rnd) => marigold(q, c, C(['#f5c21b', '#f9d648']), rnd),
  salviaB: (q, c, rnd) => salvia(q, c, lin('#4a3fb0'), rnd),
  salviaR: (q, c, rnd) => salvia(q, c, lin('#d2202f'), rnd),
  daisy: (q, c, rnd) => daisy(q, c, rnd),
};

// Zoning of one planter. Returns at(x, y) -> null | {kind, d, g, tree} and lawnK(x, y) for the mask.
export function makeDesign(pl, field, trees, keepOut) {
  const noise = makeNoise(hashStr(pl.id) ^ 0x9e37);
  const dmax = (() => { let m = 0; for (let i = 0; i < field.F.length; i++) if (-field.F[i] > m) m = -field.F[i]; return m; })();
  const big = dmax > 2.2;
  // band limits, metres from the inner face of the wall
  const B = dmax < 1.3 ? { low: 0.5, mid: 0.5, tall: 9 } : dmax < 2.2 ? { low: 0.72, mid: 1.15, tall: 9 } : { low: 0.78, mid: 1.28, tall: 1.72 };
  const at = (x, y) => {
    const d = -field.sample(x, y);
    if (d < 0.05) return null;
    for (const k of keepOut) if (Math.hypot(x - k.p[0], y - k.p[1]) < k.r) return null;
    const g = noise(x * 0.21 + 13.7, y * 0.21 + 5.1);
    if (d < 0.3) return { kind: 'edge', d, g };
    const wob = (noise(x * 0.45, y * 0.45) - 0.5) * 0.34;
    if (d < B.low + wob * 0.5) return { kind: 'low', d, g };
    if (d < B.mid + wob * 0.7) return { kind: 'mid', d, g };
    if (d < B.tall + wob) return { kind: 'tall', d, g };
    for (let i = 0; i < trees.length; i++) { const r = Math.hypot(x - trees[i].p[0], y - trees[i].p[1]); if (r < 1.0) return r < 0.3 ? null : { kind: 'ring', d, g, tree: i }; }
    return { kind: 'lawn', d, g };
  };
  const lawnK = (x, y) => { const z = at(x, y); return z && z.kind === 'lawn' ? 1 : 0; };
  return { at, lawnK, big, dmax };
}

// Fill the planter. q: QuadBatch, mb: MeshBatch (matte solids).
export function plantPlanter(pl, design, q, mb, skip) {
  const rnd = mulberry32(hashStr(pl.id) ^ 0xabcdef), pal = paletteFor(pl.id), bb = bbox(pl.outer);
  const W = (x, y, dy = 0) => [wx(x), SOIL_TOP + dy, wz(y)];
  const pick = (list, g) => list[Math.min(list.length - 1, Math.floor(g * list.length * 0.999))];
  const scatter = (step, fn) => {
    for (let y = bb[1]; y < bb[3]; y += step) for (let x = bb[0]; x < bb[2]; x += step) {
      const px = x + (rnd() - 0.5) * step * 0.85, py = y + (rnd() - 0.5) * step * 0.85;
      if (skip && skip(px, py)) continue;
      const z = design.at(px, py); if (z) fn(px, py, z);
    }
  };
  edgeVines(q, pl, rnd, skip);
  scatter(0.3, (x, y, z) => { if (z.kind === 'edge' && rnd() < 0.55) alyssum(q, W(x, y), rnd); });
  // drifts change along the wall: stretch the noise so one colour runs for a few metres
  scatter(0.25, (x, y, z) => { if (z.kind === 'low') petunia(q, W(x, y), pick(pal.low, z.g), rnd); });
  scatter(0.29, (x, y, z) => { if (z.kind === 'mid') MID[pick(pal.mid, z.g)](q, W(x, y), rnd); });
  scatter(0.46, (x, y, z) => { if (z.kind === 'tall') rose(q, W(x, y), pick(pal.rose, z.g), rnd, 0.92 + rnd() * 0.2); });
  scatter(0.26, (x, y, z) => { if (z.kind === 'ring') petunia(q, W(x, y), pal.ring[z.tree % pal.ring.length], rnd, 1.05); });
  // clipped balls on the lawn, in loose groups
  if (design.big) {
    const got = [];
    scatter(0.9, (x, y, z) => {
      if (z.kind !== 'lawn' || z.d < 2.3) return;
      if (design.at(x + 0.7, y) ?.kind !== 'lawn' || design.at(x - 0.7, y) ?.kind !== 'lawn' || design.at(x, y + 0.7) ?.kind !== 'lawn' || design.at(x, y - 0.7) ?.kind !== 'lawn') return;
      if (got.some((p) => Math.hypot(p[0] - x, p[1] - y) < 1.9)) return;
      got.push([x, y]);
      const r = 0.36 + rnd() * 0.2;
      topiary(q, mb, W(x, y, -0.02), r, rnd);
      if (rnd() < 0.7) { const a = rnd() * 6.283; topiary(q, mb, W(x + Math.cos(a) * (r + 0.42), y + Math.sin(a) * (r + 0.42), -0.02), r * 0.66, rnd); }
    });
  }
}
