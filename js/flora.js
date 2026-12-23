// Planting. Every plant is a handful of textured cards written straight into a QuadBatch in world
// coordinates. Species and colours follow the site photos (sweet potato vine, turf, petunias); where each patch
// lies is generated.
import { SOIL_TOP, wx, wz, lin, mulc } from './const.js?v=560248f2fa';
import { CELL } from './tex.js?v=560248f2fa';
import { mulberry32, hashStr, makeNoise, bbox } from './geo.js?v=560248f2fa';

const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

export const GREEN = { dark: lin('#27502a'), mid: lin('#3f7a35'), light: lin('#6fa544'), lime: lin('#c8cc40'), limeDeep: lin('#93a032'), purple: lin('#50383f'), purpleDeep: lin('#2c1e23'), olive: lin('#5d7a34') };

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

export function petunia(q, c, cols, rnd, k = 1) {
  tuft(q, c, 4, 0.34 * k, 0.2 * k, CELL.blob, mulc(GREEN.mid, 0.6), GREEN.mid, rnd, 1.0);
  blooms(q, [c[0], c[1] + 0.02, c[2]], 0.15 * k, 0.2 * k, 8, 0.088 * k, CELL.petunia, cols, rnd, 0.25);
}

// Sweet potato vine: a loose mound of big leaves, w metres across and h high.
export function vineMound(q, c, w, h, purple, rnd) {
  const lo = mulc(purple ? GREEN.purpleDeep : GREEN.limeDeep, 0.62), hi = purple ? GREEN.purple : GREEN.lime, n = Math.round(9 + w * h * 48);
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + rnd() * 0.7, r = Math.sqrt((i + 0.5) / n), ox = Math.cos(a), oz = Math.sin(a), t = 0.35 + r * 1.05 + (rnd() - 0.5) * 0.5, s = 0.24 + rnd() * 0.1;
    const y = h * 0.72 * Math.sqrt(1 - r * r * 0.96) - 0.04, k = 0.78 + 0.34 * rnd();
    q.card([c[0] + ox * r * w * 0.42, c[1] + y, c[2] + oz * r * w * 0.42], [ox * Math.sin(t), Math.cos(t), oz * Math.sin(t)], [-oz, 0, ox], s * 1.05, s, CELL.vine, lo, mulc(hi, k), 0.6, [ox, 0, oz]);
  }
}

// The two plantings of the site photos of 20 Dec 2026. 'vine': a knee-high band of sweet potato vine along the
// wall, lime and dark purple in turns, with turf behind (uploads 03eac24d, ba9068be, e3af0538). 'bloom': a turf
// margin along the wall, then low beds of white petunias with a little magenta (8a9cfd9b, 41a74eb0, 7825a418). The
// as-built flower layout plan (WG-ASBUILT-00 sheet 4) names the same: natural grass, white petunia, white vinca.
// Placed by the photos: P12 (vine, by the baskets), P31 (bloom; the maple, the lamp post and the two curved posts of
// 7825a418 fit its west end only, and 8a9cfd9b is its east end: the white-trunk yellow tree, a turf strip along the
// wall and a bed of white petunias) and P26 (bloom; its east end is the planter behind, in 8a9cfd9b). Which scheme
// the other planters have is not known; it is dealt out by number.
const SCHEME = { P01: 'vine', P02: 'bloom', P03: 'vine', P06: 'bloom', P12: 'vine', P26: 'bloom', P31: 'bloom', P39: 'vine' };
export const schemeFor = (id) => SCHEME[id] || (hashStr(id + 'pal') % 2 ? 'vine' : 'bloom');
export const BLOOM = { white: ['#f7f4ee', '#fffdf6', '#efe9e2'].map(lin), magenta: ['#d81b7a', '#e2409a', '#c21568'].map(lin) };
// White beds, as in the photos and the drawing. Magenta only close round the trunk of a red maple (the top of the
// mound at P31's maple in 7825a418; the bed round the ginkgo at its other end in 8a9cfd9b is all white) and, rarely, in a bed.
export const bloomAt = (z) => (z.cap || z.g > 0.9 ? BLOOM.magenta : BLOOM.white);
// the heap of flowers round a maple's trunk in 7825a418: about 2.6 m across and knee high (read off the photo, estimated)
const MOUND = { r: 1.3, h: 0.45 };

// Zoning of one planter. Returns at(x, y) -> null | {kind, d, g} and lawnK(x, y) for the turf's mask. keepOut:
// spots without planting; those with `lawn` are turf (the ground around an art installation).
export function makeDesign(pl, field, trees, keepOut) {
  const noise = makeNoise(hashStr(pl.id) ^ 0x9e37), scheme = schemeFor(pl.id);
  let dmax = 0; for (let i = 0; i < field.F.length; i++) if (-field.F[i] > dmax) dmax = -field.F[i];
  const band = Math.min(1.15, dmax * 0.62), margin = Math.min(0.75, dmax * 0.3), deep = Math.max(1.6, Math.min(3.4, dmax * 0.75));
  const at = (x, y) => {
    const d = -field.sample(x, y);
    if (d < 0.05) return null;
    let lawn = false;
    for (const k of keepOut) if (Math.hypot(x - k.p[0], y - k.p[1]) < k.r) { if (k.lawn) lawn = true; else return null; }
    const g = noise(x * 0.21 + 13.7, y * 0.21 + 5.1);
    if (lawn) return { kind: 'lawn', d, g };
    const wob = noise(x * 0.45, y * 0.45) - 0.5;
    if (scheme === 'vine') {
      if (d < band + wob * 0.7) return { kind: 'vine', d, g, purple: noise(x * 0.85 + 40, y * 0.85 + 9) > 0.58 };
      if (g > 0.68 && wob > 0.02) return { kind: 'vine', d, g, purple: wob > 0.14 };       // a few groups inside
    } else {
      // metres to the nearest trunk; round a red maple the flowers are heaped into a mound with a magenta cap
      let tree = Infinity, cap = false, lift = 0;
      for (const t of trees) {
        const r = Math.hypot(x - t.p[0], y - t.p[1]); if (r < tree) tree = r;
        if (t.type === 'maple' && r < MOUND.r) { const k = 1 - (r / MOUND.r) ** 2; lift = Math.max(lift, MOUND.h * k * k); if (r < 0.62 + wob * 0.3) cap = true; }
      }
      if (d > margin + wob * 0.6 && d < deep + wob * 1.6) return { kind: 'bloom', d, g, cap, lift };
      if ((tree < 1.1 || lift > 0) && d > margin) return { kind: 'bloom', d, g, cap, lift };
    }
    return { kind: 'lawn', d, g };
  };
  const lawnK = (x, y) => { const z = at(x, y); return z && z.kind === 'lawn' ? 1 : 0; };
  return { at, lawnK };
}

// Fill the planter. q: QuadBatch.
export function plantPlanter(pl, design, q) {
  const rnd = mulberry32(hashStr(pl.id) ^ 0xabcdef), bb = bbox(pl.outer);
  const W = (x, y) => [wx(x), SOIL_TOP, wz(y)];
  const scatter = (step, fn) => {
    for (let y = bb[1]; y < bb[3]; y += step) for (let x = bb[0]; x < bb[2]; x += step) {
      const px = x + (rnd() - 0.5) * step * 0.85, py = y + (rnd() - 0.5) * step * 0.85, z = design.at(px, py);
      if (z) fn(px, py, z);
    }
  };
  scatter(0.42, (x, y, z) => { if (z.kind === 'vine' && z.d > 0.1) vineMound(q, W(x, y), 0.62 + rnd() * 0.22, (z.d < 0.35 ? 0.3 : 0.42) + rnd() * 0.16, z.purple, rnd); });
  scatter(0.22, (x, y, z) => { if (z.kind === 'bloom') { const c = W(x, y); c[1] += z.lift || 0; petunia(q, c, bloomAt(z), rnd, 1.05); } });
}
