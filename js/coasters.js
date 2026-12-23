// The coasters of the plan: a track along the drawn line with a height profile, banked in its turns, on supports of
// its own kind, with its station and train. From the drawing: every line, area and the heights it writes. From the site
// photos: the Energizer's teal track on square orange frames, with a walkway beside its lift (56ee17b8, taken at the
// baskets of P12 toward it, and 981d6ce3 while it was being built), and a green track with white columns and a purple
// beam under its loop (e3af0538), taken to be the Double Loop, the only ride drawn with loops. Not from either: the
// height profiles, the trains and the scenery of the two small coasters.
import * as THREE from 'three';
import G from '../data/garden.js?v=560248f2fa';
import { offsetRing } from './const.js?v=560248f2fa';
import { polyArea } from './geo.js?v=560248f2fa';
import { BULB, V, UP, W3, col, Maker, make, site, frame, mover, barriers, gate, booth, steps, palm, shade, RED, YEL, BLU, WHT, PUR, STEEL, DARK, GOLD, CREAM, RUBBER, PLATE, GRN, ORG, TEAL } from './ride_kit.js?v=560248f2fa';

export const rideOf = (name) => G.rides.find((r) => r.name === name);

export function resample(pts, closed, ds) {
  const P = closed ? pts.concat([pts[0]]) : pts, out = [], S = [];
  let s = 0;
  out.push(P[0]); S.push(0);
  let carry = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-6) continue;
    let t = ds - carry;
    while (t < L) { out.push([a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L]); S.push(s + t); t += ds; }
    carry = L - (t - ds); s += L;
  }
  if (closed) { out.pop(); S.pop(); }
  return { pts: out, s: S, L: s };
}
// smooth interpolation through keys [[s, h], ...] (sorted, s in metres)
function keyed(keys, L, closed) {
  return (s) => {
    if (closed) s = ((s % L) + L) % L;
    let i = 0; while (i < keys.length - 1 && keys[i + 1][0] <= s) i++;
    const a = keys[i], b = keys[i + 1] || (closed ? [keys[0][0] + L, keys[0][1]] : a);
    const t = b[0] > a[0] ? Math.min(1, Math.max(0, (s - a[0]) / (b[0] - a[0]))) : 0;
    const k = t * t * (3 - 2 * t);
    return a[1] + (b[1] - a[1]) * k;
  };
}
// plan crossings between parts of one line that are far apart along it: the two passes are moved apart in height
// pin(i): samples that keep their height (the foot of a loop, the station); the other pass goes over them.
function separate(pts, h, gap = 2.8, iters = 6, pin = () => false) {
  const n = pts.length, cross = [];
  for (let i = 0; i < n; i++) for (let j = i + 8; j < n; j++) {
    if (n - j + i < 8) continue;
    const a = pts[i], b = pts[(i + 1) % n], c = pts[j], d = pts[(j + 1) % n];
    const d1 = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), d2 = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
    const d3 = (d[0] - c[0]) * (a[1] - c[1]) - (d[1] - c[1]) * (a[0] - c[0]), d4 = (d[0] - c[0]) * (b[1] - c[1]) - (d[1] - c[1]) * (b[0] - c[0]);
    if (d1 * d2 < 0 && d3 * d4 < 0) cross.push([i, j]);
  }
  for (let it = 0; it < iters; it++) {
    let moved = false;
    for (const [i, j] of cross) {
      const diff = h[i] - h[j];
      if (Math.abs(diff) >= gap) continue;
      const pi = pin(i), pj = pin(j); if (pi && pj) continue;
      if (pi || pj) { const q = pi ? j : i, up = h[pi ? i : j] + gap - h[q] + 0.05; for (let k = -24; k <= 24; k++) if (!pin((q + k + n) % n)) h[(q + k + n) % n] += up * Math.exp(-(k * k) / 90); moved = true; continue; }
      const hi = diff >= 0 ? i : j, lo = diff >= 0 ? j : i, need = (gap - Math.abs(diff)) / 2 + 0.05;
      for (let k = -12; k <= 12; k++) {
        const w = Math.exp(-(k * k) / 30);
        h[(hi + k + n) % n] += need * w;
        h[(lo + k + n) % n] = Math.max(0.6, h[(lo + k + n) % n] - need * w);
      }
      moved = true;
    }
    if (!moved) break;
  }
  return cross.length;
}

// Builds the track from plan points and heights; loops: [{ i, r, lat }] inserted at sample i.
// o.sup: 'frame' square portal frames, 'mast' single round columns, 'trestle' small timber-like bents
function coaster(K, plan, H, o) {
  const n0 = plan.length, Q = [], NN = [], inLoop = [], lo = !!K.lo;
  const S = new Maker(K.steel), P = new Maker(K.paint);
  const tan = (i) => { const a = plan[(i - 1 + n0) % n0], b = plan[(i + 1) % n0]; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
  const loops = (o.loops || []).slice().sort((a, b) => a.i - b.i);
  // the train and its platform stand on a level stretch, eased into the line at both ends
  let i0 = o.station;
  if (i0 != null) {
    const ds = o.ds || 0.6, step = Math.max(1, Math.round((o.pitch || 2) / ds)), a = i0 - Math.round(step * 1.5) - 1, b = i0 + ((o.cars || 5) + 1) * step + 1, h = H[i0], E = Math.round(9 / ds);
    for (let k = a - E; k <= b + E; k++) { const i = ((k % n0) + n0) % n0, d = Math.max(0, a - k, k - b) / E, w = 1 - d * d * (3 - 2 * d); H[i] += (h - H[i]) * Math.max(0, w); }
    i0 += 39 * loops.filter((l) => l.i < i0).length;   // each loop adds its own samples to the line
  }
  // lateral shift around loops so the line can pass beside itself
  const shift = new Array(n0).fill(0);
  for (const lp of loops) {
    const span = 14;
    for (let k = -span; k <= span; k++) {
      const i = (lp.i + k + n0) % n0, w = k <= 0 ? 1 - (-k / span) : 1 - k / span, sg = k <= 0 ? -1 : 1;
      shift[i] += sg * lp.lat / 2 * (w * w * (3 - 2 * w));
    }
  }
  for (let i = 0; i < n0; i++) {
    const t = tan(i), nx = t[1], ny = -t[0];   // right of the direction, in plan
    const p = [plan[i][0] + nx * shift[i], plan[i][1] + ny * shift[i]];
    Q.push(W3(p, H[i])); NN.push(null); inLoop.push(0);
    const lp = loops.find((l) => l.i === i);
    if (lp) {
      const T = V(t[0], 0, -t[1]), Nw = V(nx, 0, -ny), base = W3(plan[i], H[i]), m = 40; lp.T = T; lp.N = Nw; lp.base = base; lp.q = Q.length;
      for (let k = 1; k < m; k++) {
        const th = k / m * Math.PI * 2, lat = lp.lat * (k / m - 0.5);
        Q.push(base.clone().addScaledVector(T, lp.r * Math.sin(th)).addScaledVector(UP, lp.r * (1 - Math.cos(th))).addScaledVector(Nw, lat));
        NN.push(Nw.clone()); inLoop.push(k);
      }
    }
  }
  const n = Q.length, T = [], N = [], U = [], N0 = [];
  const top = Math.max(...Q.map((p) => p.y));
  const bend = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = Q[(i - 1 + n) % n], b = Q[(i + 1) % n], t = b.clone().sub(a).normalize();
    const nn = NN[i] ? NN[i].clone() : t.clone().cross(UP).normalize();
    T.push(t); N0.push(nn); N.push(nn.clone()); U.push(nn.clone().cross(t).normalize());
  }
  // banking: the track leans into a turn by its curvature and by the speed the drop from the top allows
  if (o.bank) {
    for (let i = 0; i < n; i++) {
      if (inLoop[i]) continue;
      const a = T[(i - 3 + n) % n], b = T[(i + 3) % n], kap = (b.x * N0[i].x + b.z * N0[i].z - a.x * N0[i].x - a.z * N0[i].z) / (6 * (o.ds || 0.6));
      const v2 = 2 * 9.81 * 0.6 * Math.max(0, top - Q[i].y) + 12;
      bend[i] = Math.atan(v2 * kap / 9.81) * 0.75;
    }
    const lim = o.bank * Math.PI / 180, W = 9, B = bend.slice();
    for (let i = 0; i < n; i++) {
      let s = 0, w = 0; for (let k = -W; k <= W; k++) { const q = W + 1 - Math.abs(k); s += B[(i + k + n) % n] * q; w += q; }
      let near = 1; for (let k = -10; k <= 10; k++) if (inLoop[(i + k + n) % n]) near = Math.min(near, Math.abs(k) / 10);
      if (o.station != null) { const d = Math.min(Math.abs(i - i0), n - Math.abs(i - i0)) * (o.ds || 0.6); near = Math.min(near, Math.max(0, (d - 14) / 8)); }
      const ph = inLoop[i] ? 0 : Math.max(-lim, Math.min(lim, s / w)) * near, c = Math.cos(ph), sn = Math.sin(ph), u = U[i].clone(), q = N[i].clone();
      U[i].copy(u).multiplyScalar(c).addScaledVector(q, sn); N[i].copy(q).multiplyScalar(c).addScaledVector(u, -sn);
    }
  }
  const at = (i, a, b) => Q[i].clone().addScaledVector(N[i], a).addScaledVector(U[i], b);
  const gauge = o.gauge || 0.9, rr = o.rail || 0.055, ring = [];
  for (let i = 0; i < n; i += lo ? 2 : 1) ring.push(i);
  ring.push(0);
  const tube = (off, r, k, c, sq = 0) => {   // c: a colour, or one by sample
    const pos = [], nor = [], idx = [], cl = [];
    if (lo) k = Math.max(4, k - 2);
    ring.forEach((j, i) => {
      const ctr = at(j, off[0], off[1]), cc = typeof c === 'function' ? c(j) : c;
      for (let q = 0; q < k; q++) {
        const ph = q / k * Math.PI * 2 + sq, d = U[j].clone().multiplyScalar(Math.cos(ph)).addScaledVector(N[j], Math.sin(ph));
        pos.push(ctr.x + d.x * r, ctr.y + d.y * r, ctr.z + d.z * r); nor.push(d.x, d.y, d.z); cl.push(cc.r, cc.g, cc.b);
      }
      if (i < ring.length - 1) for (let q = 0; q < k; q++) { const a = i * k + q, b = i * k + (q + 1) % k, c2 = a + k, d2 = b + k; idx.push(a, b, c2, b, d2, c2); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
    g.setIndex(idx); K.steel.add(g, new THREE.Matrix4(), null); g.dispose();
  };
  const sd = o.spineDrop || 0.42;
  tube([gauge / 2, 0], rr, 6, o.railCol); tube([-gauge / 2, 0], rr, 6, o.railCol);
  if (o.spine) tube([0, -sd], o.spine, 7, o.spineCol || o.railCol);
  // ties: a bracket from the spine out to both rails, or a plain sleeper
  const tieEvery = (o.tie || 2) * (lo ? 2 : 1), tieC = o.tieCol || o.railCol;
  for (let i = 0; i < n; i += tieEvery) {
    const a = at(i, gauge / 2, -0.02), b = at(i, -gauge / 2, -0.02);
    if (o.spine) { const s = at(i, 0, -sd + 0.06); S.bar(a, s, 0.042, tieC, 4); S.bar(b, s, 0.042, tieC, 4); if (!lo) S.bar(a, b, 0.026, tieC, 4); }
    else S.bar(at(i, gauge / 2 + 0.14, -0.07), at(i, -gauge / 2 - 0.14, -0.07), 0.055, tieC, 4);
  }
  // supports. A post may not stand where another pass of the track runs through it.
  const clear = (x, z, h, own) => { for (let j = 0; j < n; j++) { const d = Math.min(Math.abs(j - own), n - Math.abs(j - own)); if (d < 3) continue; const dx = Q[j].x - x, dz = Q[j].z - z; if (dx * dx + dz * dz < 1.2 && Q[j].y < h + 1.4) return false; } return true; };
  const every = Math.max(2, Math.round((o.support || 3.6) * (lo ? 1.4 : 1) / (o.ds || 0.6))), c = o.supCol, r = o.colR || 0.12;
  const foot = (p) => P.box(p.x, 0.07, p.z, 0.62, 0.14, 0.62, col(0x9b9a94));
  let k = 0;
  for (let i = Math.floor(every / 2); i < n; i += every, k++) {
    if (inLoop[i] || U[i].y < 0.45) continue;
    const tp = at(i, 0, o.spine ? -sd - o.spine : -0.14), nh = N0[i], y = tp.y;
    if (y < 0.5) continue;
    if (y < 1.5) { S.bar([tp.x, 0, tp.z], tp, r, c, 6); S.bar(tp.clone().addScaledVector(N[i], -gauge / 2), tp.clone().addScaledVector(N[i], gauge / 2), r * 0.7, c, 4); continue; }
    if (o.sup === 'frame') {
      // two square posts and beams across: one under the track, more below on the tall ones; braced
      const side = [], hi = y + (k % 3 === 0 && y < 14 ? 1.5 : 0.1);
      for (const s of [-1, 1]) for (const w of [1.35, 1.9, 2.5]) { const p = V(tp.x + nh.x * s * w, 0, tp.z + nh.z * s * w); if (clear(p.x, p.z, y, i)) { side.push([s, w, p]); break; } }
      if (!side.length) continue;
      for (const [s, w, p] of side) { S.bar(p, V(p.x, hi, p.z), r * 1.15, c, 4); foot(p); void s; void w; }
      const A = side[0][2], B = side[1] ? side[1][2] : V(tp.x, 0, tp.z), beam = (h, q = 1) => S.bar(V(A.x, h, A.z), V(B.x, h, B.z), r * q, c, 4);
      beam(y - 0.08, 1.2); S.bar([tp.x, y - 0.1, tp.z], at(i, 0, o.spine ? -sd : 0), r * 0.9, c, 4);
      if (hi > y + 1 && side[1]) beam(hi - 0.08);
      if (side[1]) {
        const lv = Math.max(1, Math.round(y / 5.2)), dy = (y - 0.3) / lv;
        for (let q = 1; q < lv; q++) beam(q * dy, 0.85);
        if (y > 3.2 && !lo) for (let q = 0; q < lv; q++) { const f = (q + k) % 2; S.bar(V((f ? A : B).x, 0.3 + q * dy, (f ? A : B).z), V((f ? B : A).x, (q + 1) * dy, (f ? B : A).z), r * 0.5, c, 4); }
      } else S.bar(V(A.x, Math.max(0.2, y - 2.4), A.z), tp, r * 0.7, c, 4);
      if (y > 7 && k % 2 === 0) { const t = T[i], l = Math.hypot(t.x, t.z) || 1, p = V(A.x + t.x / l * y * 0.24, 0, A.z + t.z / l * y * 0.24); if (clear(p.x, p.z, y * 0.6, i)) { S.bar(p, V(A.x, y * 0.92, A.z), r * 0.8, c, 4); foot(p); } }
    } else if (o.sup === 'trestle') {
      const w = 0.55 + y * 0.09, L = tp.clone().addScaledVector(nh, -w), R = tp.clone().addScaledVector(nh, w); L.y = R.y = 0;
      const a = tp.clone().addScaledVector(nh, -0.42), b = tp.clone().addScaledVector(nh, 0.42);
      S.bar(L, a, r, c, 5); S.bar(R, b, r, c, 5); S.bar(a.clone().addScaledVector(nh, -0.2), b.clone().addScaledVector(nh, 0.2), r, c, 4);
      if (y > 1.6) { S.bar(L.clone().lerp(a, 0.12), b.clone().lerp(R, 0.12), r * 0.6, c, 4); S.bar(R.clone().lerp(b, 0.12), a.clone().lerp(L, 0.12), r * 0.6, c, 4); }
    } else {
      // round columns, thicker with height, a bracket at the head; the tall ones lean on a second leg
      const R = r * (1 + y / 30);
      let p = null; for (const w of [0, 1.1, -1.1, 1.8, -1.8]) { const q = V(tp.x + nh.x * w, 0, tp.z + nh.z * w); if (clear(q.x, q.z, y - 2, i)) { p = q; break; } }
      if (!p) continue;
      S.bar(p, V(p.x, y - 0.25, p.z), R, c, 8); S.bar(V(p.x, y - 0.3, p.z), at(i, 0, o.spine ? -sd : 0), R * 0.8, c, 6); foot(p); S.cyl(p.x, 0.14, p.z, R * 1.9, 0.06, c, 8);
      if (y > 8) for (const s of k % 2 ? [-1, 1] : [1, -1]) { const q = V(p.x + nh.x * s * y * 0.23, 0, p.z + nh.z * s * y * 0.23); if (clear(q.x, q.z, y * 0.6, i)) { S.bar(q, V(p.x, y * 0.9, p.z), R * 0.75, c, 7); foot(q); if (y < 16) break; } }
    }
  }
  // the loops stand between white masts
  for (const lp of loops) for (const s of [-1, 1]) {
    const mid = lp.base.clone().addScaledVector(lp.N, s * (lp.lat / 2 + 1.7)); mid.y = 0;
    for (const e of [-1, 1]) {
      const f = mid.clone().addScaledVector(lp.T, e * lp.r * 0.72), h = lp.base.y + lp.r * 2 - 0.7; f.y = 0; foot(f);
      const head = mid.clone().addScaledVector(lp.T, e * 0.7).setY(h); S.bar(f, head, 0.17, c, 8);
      const q = lp.q + Math.round(e < 0 ? 28 : 11); S.bar(f.clone().lerp(head, 0.52), at(q, 0, -sd), 0.1, c, 6);
    }
    const a = mid.clone().setY(lp.base.y + lp.r * 2 - 0.7); S.bar(a.clone().addScaledVector(lp.T, -0.8), a.clone().addScaledVector(lp.T, 0.8), 0.13, c, 6); S.bar(a, at(lp.q + 19, 0, sd > 0 ? -sd : 0), 0.13, c, 6);
  }
  // a walkway with handrails beside the lift, from the foot of the climb to the top
  if (o.walk) {
    let j = 0; for (let i = 0; i < n; i++) if (Q[i].y > Q[j].y) j = i;
    let i0 = j; for (let q = 0; q < n && Q[(i0 - 1 + n) % n].y < Q[i0].y - 1e-3 && !inLoop[(i0 - 1 + n) % n]; q++) i0 = (i0 - 1 + n) % n;
    const m = (j - i0 + n) % n, st = lo ? 3 : 2, bas = new THREE.Matrix4(), W = gauge / 2 + 0.75, gr = col(0x4a5054), hr = o.walkCol || STEEL;
    let prev = null;
    for (let q = 0; q <= m; q += st) {
      const i = (i0 + q) % n, a = Q[i].clone().addScaledVector(N0[i], W * o.walk); a.y -= 0.28;
      const e = a.clone().addScaledVector(N0[i], 0.4 * o.walk);
      if (prev) {
        const d = a.clone().sub(prev.a), L = d.length(), x = d.normalize(), z = x.clone().cross(UP).normalize(), y = z.clone().cross(x);
        bas.makeBasis(x.multiplyScalar(L + 0.02), y.multiplyScalar(0.07), z.multiplyScalar(0.72)).setPosition(a.clone().add(prev.a).multiplyScalar(0.5));
        K.steel.add(new THREE.BoxGeometry(1, 1, 1), bas, gr);
        S.bar(prev.e.clone().setY(prev.e.y + 1.05), e.clone().setY(e.y + 1.05), 0.024, hr, 4); S.bar(prev.e.clone().setY(prev.e.y + 0.55), e.clone().setY(e.y + 0.55), 0.016, hr, 4);
      }
      S.bar(e, e.clone().setY(e.y + 1.05), 0.02, hr, 4); S.bar(a.clone().addScaledVector(N0[i], 0.3 * o.walk), at(i, 0, -0.35), 0.035, c, 4);
      prev = { a, e };
    }
  }
  // the station: platforms both sides of the train laid one car length at a time so they follow the track, yellow
  // edges, a roof on posts, and the ride's control desk
  if (o.station != null) {
    const cars = o.cars || 5, pitch = o.pitch || 2.0, step = Math.max(1, Math.round(pitch / (o.ds || 0.6)));
    const g0 = carOf(o.car || 'thrill', o.carCols[0], gauge, pitch, true, lo), g1 = carOf(o.car || 'thrill', o.carCols[1 % o.carCols.length], gauge, pitch, false, lo);
    K.trains.push({ Q, T, U, i0, cars, pitch, gauge, geo: (c2) => (c2 === 0 ? g0 : c2 % 2 ? g1 : carOf(o.car || 'thrill', o.carCols[0], gauge, pitch, false, lo)) });
    const segs = []; for (let q = -1; q <= cars; q++) segs.push(((i0 + q * step) % n + n) % n);
    const sides = o.oneSide ? [-1] : [-1, 1], in0 = gauge / 2 + 0.42;
    // a slab that follows the track from offset a to offset b, mitred at every sample; fascia: strips of alternating colour
    const from = i0 - Math.round(step * 1.5), len = (cars + 2) * step, at = Array.from({ length: Math.floor(len / 2) + 1 }, (_, k) => (((from + k * 2) % n) + n) % n);
    const ribbon = (a, b, lowY, topY, c, c2 = c) => {
      const pos = [], cl = [], quad = (p, q, r, u, cc) => { for (const v of [p, q, r, p, r, u]) { pos.push(v.x, v.y, v.z); cl.push(cc.r, cc.g, cc.b); } };
      const pt = (i, off0, y) => { const p = T[(i - 3 + n) % n], r = T[(i + 3) % n], k = (r.x * N0[i].x + r.z * N0[i].z - p.x * N0[i].x - p.z * N0[i].z) / (6 * (o.ds || 0.6)), off = k * off0 > 0.92 ? 0.92 / k : off0, v = Q[i].clone().addScaledVector(N0[i], off); v.y = y; return v; };   // never past the centre of a bend
      const flip = pt(at[0], b, 0).sub(pt(at[0], a, 0)).cross(T[at[0]]).y < 0, face = (p, q, r, u, cc) => (flip ? quad(u, r, q, p, cc) : quad(p, q, r, u, cc));
      for (let k = 0; k + 1 < at.length; k++) {
        const i = at[k], j = at[k + 1], cc = Math.floor(k * 2 / step) % 2 ? c2 : c, y0 = [lowY(i), lowY(j)], y1 = [topY(i), topY(j)];
        const A0 = pt(i, a, y0[0]), B0 = pt(i, b, y0[0]), A1 = pt(i, a, y1[0]), B1 = pt(i, b, y1[0]), C0 = pt(j, a, y0[1]), D0 = pt(j, b, y0[1]), C1 = pt(j, a, y1[1]), D1 = pt(j, b, y1[1]);
        face(A1, B1, D1, C1, cc); face(A0, C0, D0, B0, cc); face(B0, D0, D1, B1, cc); face(A0, A1, C1, C0, cc);
        if (k === 0) face(A0, B0, B1, A1, cc); if (k + 2 === at.length) face(C0, C1, D1, D0, cc);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.computeVertexNormals(); K.paint.add(g, new THREE.Matrix4(), null); g.dispose();
    };
    const hy = (i) => Math.max(0.3, Q[i].y + 0.16), zero = () => 0;
    for (const s of sides) {
      const w = s < 0 ? 2.0 : 1.4, e = [in0, in0 + 0.18, in0 + w, in0 + w - 0.04, in0 + w + 0.04].map((v) => v * s), R2 = (a, b, ...r) => ribbon(Math.min(a, b), Math.max(a, b), ...r);
      R2(e[0], e[2], zero, hy, PLATE); R2(e[0], e[1], hy, (i) => hy(i) + 0.02, YEL); R2(e[3], e[4], (i) => hy(i) * 0.12, (i) => hy(i) * 0.9, o.carCols[0], CREAM);
      segs.forEach((i, q) => { const f = Q[i].clone().addScaledVector(N0[i], e[3]); S.bar([f.x, hy(i), f.z], [f.x, hy(i) + 1.05, f.z], 0.026, STEEL, 6); if (q) { const j = segs[q - 1], f2 = Q[j].clone().addScaledVector(N0[j], e[3]); for (const y of [0.55, 1.05]) S.bar([f2.x, hy(j) + y, f2.z], [f.x, hy(i) + y, f.z], 0.024, STEEL, 5); } });
    }
    if (o.roof) {   // one level roof the length of the platform, a coloured edge and a row of bulbs on it
      const mid = sides.length > 1 ? -0.3 : -1.1, wd = gauge + (sides.length > 1 ? 4.5 : 3), y = Math.max(...segs.map((i) => Q[i].y)) + 3.3, fix = (v) => () => v;
      ribbon(mid - wd / 2, mid + wd / 2, fix(y), fix(y + 0.12), o.roof);
      for (const s of [-1, 1]) {
        const c = mid + s * (wd / 2 + 0.04); ribbon(c - 0.04, c + 0.04, fix(y - 0.28), fix(y + 0.18), o.carCols[0], CREAM);
        segs.forEach((i, q) => { if (q % 2 && q !== segs.length - 1) return; const e = Q[i].clone().addScaledVector(N0[i], mid + s * (wd / 2 - 0.16)); S.bar([e.x, 0, e.z], [e.x, y, e.z], 0.075, STEEL, 8); });
        if (!lo) at.forEach((i) => { const e = Q[i].clone().addScaledVector(N0[i], mid + s * (wd / 2 + 0.1)); P.ball(e.x, y - 0.05, e.z, 0.05, 0.05, 0.05, BULB, 6); });
      }
    }
  }
  return Q;
}

// one car, its wheels on the rails at y = 0, facing +x. thrill: a low sports car for four; ship, beach: for small coasters
const carG = {};
function carOf(kind, c, gauge, pitch, lead, lo) {
  const key = [kind, c.getHexString(), gauge, pitch, lead, lo].join(); if (carG[key]) return carG[key];
  return (carG[key] = make((m) => {
    const L = pitch * 0.92, h = L / 2, w = gauge + 0.42, nose = lead ? 0.42 : 0.05, d = shade(c, 0.72);
    m.box(0, 0.12, 0, L * 0.9, 0.12, gauge * 0.7, DARK);
    for (const x of [-h * 0.66, h * 0.66]) for (const s of [-1, 1]) m.cyl(x, 0.1, s * (gauge / 2 + 0.06) - 0.04, 0.11, 0.08, RUBBER, 8, 1, Math.PI / 2);
    for (const s of [-1, 1]) m.slab([[-h, 0.18], [h, 0.18], [h + nose, 0.3], [h + nose * 0.7, 0.44], [h * 0.8, 0.66], [h * 0.45, 0.6], [h * 0.05, 0.62], [-h * 0.2, 0.82], [-h * 0.5, 0.64], [-h * 0.86, 0.78], [-h, 0.7]], 0.07, 0, 0, s * (w / 2 - 0.035), c);
    m.box(0, 0.24, 0, L * 0.96, 0.1, w - 0.1, DARK);
    m.slab([[h * 0.72, 0.2], [h + nose, 0.3], [h + nose * 0.7, 0.44], [h * 0.8, 0.66]], w - 0.1, 0, 0, 0, d);
    for (const s of [-1, 1]) m.box(0, 0.34, s * (w / 2 + 0.005), L * 0.8, 0.07, 0.012, WHT);
    for (const x of [-h * 0.72, h * 0.12]) {
      m.box(x + 0.24, 0.42, 0, 0.42, 0.16, w - 0.2, DARK); m.box(x, 0.76, 0, 0.12, 0.66, w - 0.2, d, 0, 0, 0.14);
      for (const s of [-1, 1]) { m.soft(x - 0.03, 1.12, s * w * 0.22, 0.12, 0.26, 0.26, RUBBER); if (kind === 'thrill' && !lo) for (const e of [-1, 1]) m.path([[x, 1.18, s * w * 0.22 + e * 0.13], [x + 0.26, 1.08, s * w * 0.22 + e * 0.13], [x + 0.32, 0.66, s * w * 0.22 + e * 0.12]], 0.035, YEL, 4); }
      if (kind !== 'thrill' || lo) m.bar([x + 0.46, 0.68, -w * 0.4], [x + 0.46, 0.68, w * 0.4], 0.03, STEEL, 5);
    }
    if (lead && kind === 'thrill') { for (const s of [-1, 1]) m.ball(h + nose * 0.6, 0.38, s * w * 0.32, 0.07, 0.06, 0.09, col(0xfdf3cf), 8); m.slab([[-0.02, 0.62], [0.4, 0.62], [0.1, 0.9]], w * 0.6, h * 0.42, 0, 0, col(0x223038)); }
    if (lead && kind === 'ship') {   // a small bow with a carved head, a lantern and a mast with a sail
      m.slab([[0, 0.2], [0.5, 0.55], [0.72, 1.05], [0.5, 1.0], [0, 0.72]], 0.16, h, 0, 0, col(0x6b3f22)); m.ball(h + 0.72, 1.12, 0, 0.2, 0.17, 0.15, GOLD, 9); m.slab([[0, 0], [0.32, 0.05], [0, 0.12]], 0.06, h + 0.84, 1.06, 0, GOLD);
      m.bar([h * 0.7, 0.6, 0], [h * 0.7, 2.0, 0], 0.035, col(0x4a3020), 6); m.slab([[-0.42, 0], [0.42, 0], [0.34, 0.72], [-0.34, 0.72]], 0.03, h * 0.7 + 0.06, 1.15, 0, RUBBER, Math.PI / 2);
    }
    if (lead && kind === 'beach') { m.ball(h + 0.3, 0.75, 0, 0.42, 0.42, 0.44, c, 12); for (const s of [-1, 1]) { m.ball(h + 0.52, 1.08, s * 0.2, 0.13, 0.15, 0.13, WHT, 9); m.ball(h + 0.62, 1.1, s * 0.2, 0.05, 0.07, 0.06, RUBBER, 7); } m.path([[h + 0.62, 0.62, -0.24], [h + 0.72, 0.56, 0], [h + 0.62, 0.62, 0.24]], 0.03, RED, 4); }
  }));
}

// arc length along a closed track from sample i0; at(s) sets p, t, u, n (one shared set)
export function runner(Q, U, i0) {
  const n = Q.length, S = new Float64Array(n + 1);
  for (let j = 0; j < n; j++) S[j + 1] = S[j] + Q[(i0 + j) % n].distanceTo(Q[(i0 + j + 1) % n]);
  const L = S[n], R = { L, S, p: V(0, 0, 0), t: V(0, 0, 0), u: V(0, 0, 0), n: V(0, 0, 0), at: null };
  R.at = (s) => {
    s = ((s % L) + L) % L;
    let lo = 0, hi = n;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
    const a = (i0 + lo) % n, b = (i0 + lo + 1) % n, f = (s - S[lo]) / Math.max(1e-6, S[lo + 1] - S[lo]);
    R.p.lerpVectors(Q[a], Q[b], f); R.t.copy(Q[b]).sub(Q[a]).normalize();
    R.u.lerpVectors(U[a], U[b], f); R.u.addScaledVector(R.t, -R.u.dot(R.t)).normalize(); R.n.crossVectors(R.t, R.u).normalize();
    return R.p;
  };
  return R;
}
// A coaster's train: cars a pitch apart run the track from the station: pulled up the lift at 3 m/s, then as fast
// as the drop from the highest point allows (less a share for friction), braked into the station, where they
// wait while riders change. The cars sit on the track and follow its slope and turns.
export function train(K, tr, k) {
  const { Q, U, i0, cars, pitch, geo } = tr, n = Q.length, R = runner(Q, U, i0), L = R.L;
  let top = 0, jTop = 0;
  for (let j = 0; j < n; j++) { const y = Q[(i0 + j) % n].y; if (y > top) { top = y; jTop = j; } }
  const sTop = R.S[jTop], g = 9.81, _b = new THREE.Matrix4(), carsW = [];
  for (let c = 0; c < cars; c++) { const C = mover(K, V(0, 0, 0)); C.P.part(geo(c), 0, 0, 0); carsW.push(C); }
  const st = { s: (cars - 1) * pitch, wait: 6 + k * 3.5 };
  carsW[0].anim = (W, t, dt) => {
    if (st.wait > 0) st.wait -= dt;
    else {
      const back = (cars - 1) * pitch, sl = (((st.s - back) % L) + L) % L, h = R.at(st.s - back / 2).y;
      let v = sl < sTop ? 3 : Math.sqrt(Math.max(0, 9 + 2 * g * 0.8 * (top - h)));
      const left = L - sl; if (left < 16) v = Math.min(v, 1.2 + left * 0.45);
      const s1 = st.s + v * dt;
      if (Math.floor((s1 - back) / L) > Math.floor((st.s - back) / L)) { st.s = Math.ceil((st.s - back) / L) * L + back; st.wait = 14; }
      else st.s = s1;
    }
    carsW.forEach((C, c) => { const p = R.at(st.s - c * pitch); _b.makeBasis(R.t, R.u, R.n); C.group.quaternion.setFromRotationMatrix(_b); C.group.position.copy(p); });
  };
}

// profile: station at the start, a lift to `top` over [l0, l1] (fractions), then down to the station with hills
function profile(L, top, l0, l1, low = 1.2, hills = 3, amp = 0.18) {
  return (s) => {
    const f = s / L;
    if (f < l0) return low;
    if (f < l1) { const t = (f - l0) / (l1 - l0); return low + (top - low) * (t + 0.12 * Math.sin(t * Math.PI * 2) * -0.5); }
    const t = (f - l1) / (1 - l1), base = top + (low - top) * Math.pow(t, 0.85);
    return Math.max(low, base + Math.sin(t * Math.PI * hills) * (top - low) * amp * (1 - t));
  };
}
const rect = (f, w, h) => [[-w, -h], [w, -h], [w, h], [-w, h]].map(([u, v]) => f.plan(u, v));
const nearest = (pts, q) => { let b = 0, bd = Infinity; pts.forEach((p, i) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; b = i; } }); return b; };

const ORANGE_SUP = col(0xd9512c), TEAL_RAIL = col(0x1b8c95), GREEN_RAIL = col(0x45b98a), OFFWHITE = col(0xe6e6e0);

// Energizer: the drawing writes 55 x 30 and H = 22 m, and draws the track as one line that winds round itself.
export function energizer(K) {
  const f = frame([-107.6, 56.78], -48.2 * Math.PI / 180), fz = rect(f, 15, 27.5);
  const ds = 0.6, R = resample(rideOf('Energizer').pls[21].slice(), true, ds), prof = profile(R.L, 20.3, 0.055, 0.25, 1.3, 4, 0.12), S0 = 206;
  // the train waits on the longest straight of the line (13 m, near plan 107, 67) and the lift starts beyond it: an assumption
  const H = R.s.map((v) => prof((v - S0 + R.L) % R.L)), st = R.s.findIndex((v) => v >= 209.2);
  separate(R.pts, H, 2.9);
  const in_ = f.plan(15, -18);
  barriers(K, fz, true, [[in_, 1.9]]); gate(K, 'Energizer', in_, f.rot, 3, ORANGE_SUP);
  coaster(K, R.pts, H, { ds, gauge: 1.0, rail: 0.065, spine: 0.17, railCol: TEAL_RAIL, tieCol: shade(TEAL_RAIL, 0.8), supCol: ORANGE_SUP, sup: 'frame', bank: 55, colR: 0.15, support: 4.2, station: st, cars: 4, pitch: 2.4, carCols: [ORG, YEL], walk: 1, walkCol: TEAL_RAIL });
  // the station platform drawn beside the lift line, with its steps and control booth
  const q = site(K, [-100.85, 50.19], -138.2 * Math.PI / 180);
  q.P.box(0, 0.5, 0, 12.88, 1.0, 2.26, PLATE); q.P.box(0, 1.01, 0, 12.8, 0.02, 0.2, YEL);
  steps(q.P, q.S, -6.44 - 1.75, 0, 1.6, 1.0, 0);
  booth(K, q.f.plan(4.8, 0), q.f.rot, 1.6, 1.6, TEAL, 1.0);
  return { c: [-107.6, 56.78], r: 30 };
}

// Double Loop coaster: the drawing writes 80 x 32 and draws the track as a chain of lines with two loops; no height.
const DL_CHAIN = [[41, 0], [22, 0], [8, 0], [21, 0], [20, 0], [42, 0], [19, 0], [7, 0], [6, 0], [17, 0], [37, 0], [39, 0], [36, 0], [16, 0], [35, 0], [34, 0], [33, 0], [32, 0], [31, 0], [40, 0], [15, 1], [14, 1], [13, 1], [30, 1], [12, 1], [29, 1], [28, 1], [27, 1], [26, 1], [11, 1], [10, 1], [9, 1], [25, 1]];
export function doubleLoop(K) {
  const r = rideOf('Double Loop coaster'), pts = [], mark = {}, in_ = [-41, 61.75], out_ = [-46, 61.75];
  barriers(K, [[-47.4, 61.75], [32.6, 61.75], [32.6, 93.75], [-47.4, 93.75]], true, [[in_, 1.9]]); void out_;
  gate(K, 'Double Loop', in_, Math.PI / 2, 3.2, PUR);
  let s = 0;
  for (const [i, rev] of DL_CHAIN) {
    const pl = i === 41 ? [[-8.3, 79.5], [-1, 74.2], [5.5, 70.8], [12, 67.6], [20.3, 66.8]] : r.pls[i].slice();
    if (rev) pl.reverse();
    mark[i] = s;
    for (const p of pl) { if (pts.length) { const q = pts[pts.length - 1], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < 0.05) continue; s += d; } pts.push(p); }
  }
  const ds = 0.6, R = resample(pts, true, ds), at = (i) => mark[i] * R.L / s;
  // heights: station on the west side, lift along the south straight, first drop into the east helix, back over the
  // loops' line, the west helix, then the two loops and the return along the north straight
  const K2 = [[at(41), 1.6], [at(22), 2.4], [at(21), 4.5], [at(42), 5.2], [at(42) + 60 * R.L / s, 4.2], [at(7), 1.5], [at(17), 1.6], [at(37), 25.2], [at(39), 24.6],
    [at(36), 3.2], [at(35), 8], [at(33), 13], [at(31), 17], [at(40) + 10 * R.L / s, 15.5], [at(15), 10], [at(29), 6.5], [at(26), 4.2], [at(9), 2.4], [at(25) + 5, 1.7]].sort((a, b) => a[0] - b[0]);
  const H = R.s.map(keyed(K2, R.L, true));
  separate(R.pts, H, 3.2);
  // the two loops where the drawing draws them, near (-15, 81.5) and (-1, 73)
  const loops = [{ i: nearest(R.pts, [-15, 81.5]), r: 5.6, lat: 1.8 }, { i: nearest(R.pts, [-1, 73.6]), r: 5.2, lat: 1.8 }];
  for (const lp of loops) for (let k = -32; k <= 32; k++) { const i = (lp.i + k + H.length) % H.length, d = Math.max(0, Math.abs(k) - 6) / 26, w = 1 - d * d * (3 - 2 * d); H[i] += (Math.min(H[i], 1.6) - H[i]) * w; }
  const st = nearest(R.pts, [-44.8, 82]), nH = H.length, away = (i, q) => Math.min(Math.abs(i - q), nH - Math.abs(i - q));
  const pin = (i) => loops.some((l) => away(i, l.i) < 9) || away(i, st) < 32;
  for (let it = 0; it < 4; it++) {   // clear the crossings, then take the kinks out of the line between them
    separate(R.pts, H, 3.4, 8, pin);
    for (let k = 0; k < 10; k++) { const h = H.slice(); for (let i = 0; i < nH; i++) if (!pin(i)) H[i] = (h[(i - 2 + nH) % nH] + h[(i - 1 + nH) % nH] * 2 + h[i] * 2 + h[(i + 1) % nH] * 2 + h[(i + 2) % nH]) / 8; }
  }
  // the beam under the rails: purple at the foot of the loops, off-white over their top, as in the photo
  let q0 = []; loops.slice().sort((a, b) => a.i - b.i).forEach((lp, k) => q0.push(lp.i + 1 + k * 39));
  const spineCol = (j) => { for (const a of q0) { const d = j - a; if (d > 9 && d < 30) return OFFWHITE; if (d > -16 && d < 55) return PUR; } return GREEN_RAIL; };
  coaster(K, R.pts, H, { ds, gauge: 1.0, rail: 0.07, spine: 0.19, spineCol, railCol: GREEN_RAIL, tieCol: shade(GREEN_RAIL, 0.9), supCol: OFFWHITE, sup: 'mast', bank: 60, colR: 0.17, support: 5.4, loops, station: st, cars: 6, pitch: 2.3, carCols: [PUR, GRN], roof: WHT, walk: 1 });
  return { c: [-7.39, 77.75], r: 42 };
}

// small coasters: Pirate Coaster (H = 6 m) and Coco Beach (no height)
export function pirate(K) {
  const ringP = rideOf('Pirate Coaster').pls[0].slice(0, -1), line = offsetRing(polyArea(ringP) > 0 ? ringP : ringP.slice().reverse(), -0.8);
  const { f, P, S } = site(K, [-2.13, 25.33], -173.9 * Math.PI / 180), in_ = f.plan(-0.9, -5.8);
  barriers(K, rect(f, 11.4, 5.8), true, [[in_, 1.9]]);
  gate(K, 'Pirate Coaster', in_, f.rot + Math.PI / 2, 2.8, col(0x6b3f22));
  const ds = 0.5, R = resample(line, true, ds), st = nearest(R.pts, [-1.2, 29.6]);   // station at the waist, where the drawing marks the way in and out
  const prof = profile(R.L, 4.6, 0.06, 0.3, 0.9, 3, 0.22), H = R.pts.map((_, i) => prof((R.s[i] - R.s[st] + R.L) % R.L));
  const W = [col(0x6b3f22), col(0x7d4c2a), col(0x5a3520)];
  coaster(K, R.pts, H, { ds, gauge: 0.7, rail: 0.05, railCol: col(0x8c9296), tieCol: W[1], supCol: W[0], sup: 'trestle', bank: 25, colR: 0.065, support: 2.3, station: st, cars: 5, pitch: 1.6, car: 'ship', carCols: [RED, col(0x3a2a20)], oneSide: true });
  // scenery inside the two rings (assumed): a small galleon in one, a sandy islet with palms and a chest in the other
  const hull = [[-2.2, 0.5], [1.9, 0.35], [2.7, 1.5], [1.7, 1.35], [0.9, 1.1], [-1.1, 1.1], [-1.5, 1.75], [-2.5, 1.85]], X = 5.1;
  P.cyl(X, 0, 0, 3.4, 0.12, col(0x2f7fa3), 28);
  for (const [k, w] of [[1, 0.8], [0.93, 1.15], [0.84, 1.4]]) P.slab(hull.map(([x, y]) => [x * k, y]), w, X, 0, 0, W[k === 1 ? 0 : 1]);
  P.slab([[-1.5, 1.1], [1.5, 1.1], [1.6, 1.2], [-1.6, 1.2]], 1.45, X, 0, 0, GOLD);
  for (const [x, h] of [[-0.9, 4.2], [0.9, 4.9]]) {
    P.bar([X + x, 1, 0], [X + x, h, 0], 0.07, W[2], 7);
    for (const [y, w, hh] of [[1.55, 2.3, 1.35], [3.05, 1.7, 1.05]]) { if (y + hh > h) continue; P.bar([X + x, y + hh, -w / 2], [X + x, y + hh, w / 2], 0.045, W[2], 5); P.slab([[-w / 2, 0], [0, 0.16], [w / 2, 0], [w * 0.45, hh], [-w * 0.45, hh]], 0.03, X + x + 0.12, y, 0, CREAM, Math.PI / 2); }
  }
  P.slab([[0, 0], [0.7, 0.05], [0.66, 0.42], [0, 0.45]], 0.03, X + 0.9, 4.45, 0, RUBBER); P.ball(X + 1.22, 4.68, 0, 0.1, 0.1, 0.03, WHT, 8);
  for (const s of [-1, 1]) S.bar([X + 0.9, 4.4, 0], [X + 0.9, 1.15, s * 0.68], 0.012, RUBBER, 3);
  P.lathe(-5.2, 0, 0, [[3.2, 0], [2.9, 0.12], [1.6, 0.42], [0.4, 0.55], [0, 0.56]], col(0xd8bf8a), 24);
  palm(P, -5.7, 0.4, 3.9, K.lo); palm(P, -4.6, -0.7, 3.1, K.lo);
  P.box(-4.3, 0.62, 0.9, 0.9, 0.42, 0.55, W[1], 0.5); P.cyl(-4.3, 0.82, 0.9, 0.27, 0.05, GOLD, 10); P.box(-4.3, 0.62, 0.9, 0.94, 0.06, 0.58, GOLD, 0.5);
  return { c: [-2.13, 25.33], r: 13 };
}
export function coco(K) {
  const cN = [-74.74, -30.8], cS = [-74.74, -49.38], rr = 5.6, line = [];
  for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24; line.push([cN[0] + Math.cos(a) * rr, cN[1] + Math.sin(a) * rr]); }
  for (let i = 0; i <= 24; i++) { const a = Math.PI + Math.PI * i / 24; line.push([cS[0] + Math.cos(a) * rr, cS[1] + Math.sin(a) * rr]); }
  const in_ = [-85.24, -44];
  barriers(K, [[-85.24, -56.76], [-68.24, -56.76], [-68.24, -23.76], [-85.24, -23.76]], true, [[in_, 1.9]]);
  gate(K, 'Coco Beach', in_, 0, 2.8, col(0x1f8e8a));
  const { P } = site(K, [-74.74, -40.1]), SAND = col(0xdcc593);
  P.box(0, 0.06, 0, 12.6, 0.12, 32.6, SAND);
  const ds = 0.5, R = resample(line, true, ds), st = nearest(R.pts, [-80.3, -44]);
  const prof = profile(R.L, 4.2, 0.05, 0.3, 0.9, 2, 0.25), H = R.pts.map((_, i) => prof((R.s[i] - R.s[st] + R.L) % R.L));
  coaster(K, R.pts, H, { ds, gauge: 0.7, rail: 0.05, spine: 0.09, spineDrop: 0.3, railCol: YEL, tieCol: col(0xf4f0e4), supCol: col(0x1f8e8a), sup: 'mast', bank: 30, colR: 0.09, support: 3, station: st, cars: 6, pitch: 1.5, car: 'beach', carCols: [col(0x35a7d8), YEL], oneSide: true });
  // the beach inside the track (assumed): a lagoon, palms, parasols, boards and a hut
  const pool = make((m) => m.lathe(0, 0, 0, [[3.4, 0], [3.2, 0.1], [2.9, 0.04], [0, 0.04]], col(0x2fa9c9), 26));
  P.part(pool, 0.2, 0.12, 9.3); P.part(pool, 0, 0.12, -9.6, 0, 0, 0, 0.8);
  P.ring(0.2, 0.17, 9.3, 3.3, 0.12, col(0xefe0ba), 30, 5); P.ring(0, 0.17, -9.6, 2.65, 0.12, col(0xefe0ba), 28, 5);
  for (const [x, z, h] of [[-2.8, 5, 4.4], [3, 4.2, 3.7], [2.4, -5, 4.5], [-2.9, -4.6, 3.6], [0.4, 0.6, 5]]) palm(P, x, z, h, K.lo);
  const sun = [[RED, WHT], [BLU, WHT], [YEL, WHT], [GRN, WHT]];
  [[-1.4, 3], [2.2, 1.2], [-2.4, -1.4], [1.2, -3]].forEach(([x, z], i) => {
    P.bar([x, 0.1, z], [x + 0.18, 2.1, z], 0.03, WHT, 6);
    for (let q = 0; q < 8; q++) P.put(wedge(), x + 0.18, 1.75, z, 1.05, 0.42, 1.05, sun[i][q % 2], q * Math.PI / 4);
    P.box(x + 0.9, 0.3, z + 0.3, 1.5, 0.07, 0.55, sun[i][0], 0.4, 0, 0.12);
  });
  [[-1, -6.2, RED], [-0.45, -6.3, YEL], [0.1, -6.2, TEAL]].forEach(([x, z, c]) => { P.ball(x, 1.15, z, 0.24, 1.05, 0.05, c, 12, 0, 0.06); P.ball(x, 1.15, z, 0.06, 1.0, 0.06, WHT, 8, 0, 0.06); });
  P.box(0.2, 1.1, -13.2, 2.6, 2, 1.9, col(0xb98b54)); P.box(0.2, 1.35, -12.24, 1.7, 0.85, 0.05, RUBBER); P.box(0.2, 0.9, -12.1, 1.9, 0.07, 0.4, col(0x8a5a3a));
  P.cyl(0.2, 2.05, -13.2, 2.1, 1.3, col(0xc9a45a), 10, 0.12);
  return { c: [-76.74, -40.26], r: 17 };
}
let _w = null;
const wedge = () => (_w ||= new THREE.ConeGeometry(1, 1, 2, 1, false, 0, Math.PI / 4));

