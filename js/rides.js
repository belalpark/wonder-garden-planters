// The ten rides of the plan that are not coasters. From the drawing: each outline, platform, arm, car, step and foot
// pad it draws, and the heights it writes. What kind of ride a name stands for is from the makers' and enthusiasts'
// pages (Marco Polo: Gosetto's flying gondolas, 5 m high; Baby Aviator: Technical Park's suspended monorail, four
// seats a car; Turbine: a Huss "Disco Round"; Endeavor: Zamperla's tilting wheel with seats and restraints), looked up
// 23 Dec 2026. Colours and decoration are made up, apart from the drop tower's red and white lattice (site photo).
import * as THREE from 'three';
import {
  V, W3, col, frame, site, circle, mover, smooth, cycle, running, barriers, deck, steps, rail, canopy, bulbs, seatOf, booth, gate, palm, picture, make, shade,
  RED, YEL, BLU, GRN, WHT, ORG, PUR, TEAL, PINK, STEEL, DARK, GOLD, CREAM, RUBBER, PLATE, BULB, BRIGHT, WOODC,
} from './ride_kit.js?v=560248f2fa';
import { rideOf, resample, runner } from './coasters.js?v=560248f2fa';

const BACK = col(0x3b434a);   // the plain back of scenery panels
const D2 = Math.PI / 180, TAU = Math.PI * 2;
const ringOf = (n, fn, a0 = 0) => { for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; fn(a, i, Math.cos(a), Math.sin(a)); } };

// Endeavor: drawn as a ride circle of 20 m inside a fence circle of 24 m, with its way in and out on the south side. A
// wheel of 24 seats on spokes, on an arm that lifts and tilts it; shown at rest (level); tilted it reaches the
// drawing's 21 m.
function endeavor(K) {
  const c = [-104.74, -40.25], { f, P, S } = site(K, c), in_ = f.plan(-3.6, -11.45);
  barriers(K, circle(c, 12, 60), true, [[in_, 1.9]]); gate(K, 'Endeavor', in_, 72 * D2, 3, BLU);
  deck(K, c, 10, 0.45, BLU, YEL);
  booth(K, f.plan(-9.2, -5.6), 30 * D2, 1.6, 1.6, BLU, 0.45);
  P.box(0, 0.75, 0, 4.6, 0.6, 2.6, DARK); P.cyl(0, 0.45, 0, 1.75, 1.2, col(0x223e6b), 12, 0.8);
  S.cyl(0, 1.6, 0, 0.9, 2.2, STEEL, 20);
  for (const s of [-1, 1]) S.bar([0, 1.0, s * 1.5], [0, 3.1, s * 0.75], 0.16, STEEL, 7);
  const hub = W3(c, 3.6);
  // in motion the wheel spins, then the arm under it rises and tilts it up, to about the drawing's 21 m
  const lift = mover(K, hub), tilt = mover(K, hub, { parent: lift }), spin = mover(K, hub, { parent: tilt });
  lift.S.cyl(0, -6.6, 0, 0.62, 6.6, STEEL, 16);   // the ram, inside the column at rest
  tilt.P.cyl(0, -0.45, 0, 1.6, 0.75, YEL, 24, 0.8);
  const Q = spin.P, R = 8.9, n = 24, y = -0.05;
  Q.ring(0, y, 0, R, 0.16, YEL, 48, 7); Q.ring(0, y + 0.55, 0, R * 0.62, 0.09, YEL, 36, 6); Q.cyl(0, -0.2, 0, 1.25, 1.15, BLU, 24, 0.55); Q.ball(0, 1.05, 0, 0.7, 0.45, 0.7, GOLD, 14);
  ringOf(12, (a, i, x, z) => {   // spokes: a lower and an upper chord with webs, and a painted ray between
    const p = (r, h) => [x * r, h, z * r];
    Q.bar(p(0.9, -0.05), p(R, y), 0.12, YEL, 6); Q.bar(p(0.8, 0.85), p(R * 0.96, y + 0.1), 0.07, YEL, 5);
    for (const [r1, h1, r2, h2] of [[2.2, 0, 3.4, 0.6], [3.4, 0.6, 4.6, 0], [4.6, 0, 5.8, 0.38], [5.8, 0.38, 7, 0]]) if (!K.lo) Q.bar(p(r1, h1), p(r2, h2), 0.045, YEL, 4);
    Q.slab([[1.2, 0], [5.4, 0], [3.2, 0.02]], 0.9, 0, 0.95, 0, i % 2 ? RED : WHT, -a, 0, -0.13);
    for (let k = 0; k < (K.lo ? 3 : 7); k++) Q.ball(x * (1.6 + k), 1.0 - k * 0.12, z * (1.6 + k), 0.06, 0.06, 0.06, BULB, 5);
  });
  ringOf(n, (a, i, x, z) => {   // the seats hang under the rim on their own frames, facing out
    const s = seatOf(i % 2 ? BLU : RED, true, K.lo), r = R - 0.1;
    Q.part(s, x * r, -2.55, z * r, -a); Q.bar([x * (r - 0.3), y, z * (r - 0.3)], [x * (r - 0.36), -1.4, z * (r - 0.36)], 0.06, STEEL, 5); Q.bar([x * r, y - 0.1, z * r], [x * (r - 0.36), -1.0, z * (r - 0.36)], 0.035, STEEL, 4);
    Q.box(x * (r + 0.3), -2.45, z * (r + 0.3), 0.3, 0.04, 0.4, DARK, -a);
  }, TAU / 48);
  if (!K.lo) bulbs(Q, 0, y + 0.2, 0, R, 48, 0.06);
  lift.anim = (W, t, dt) => {
    const u = cycle(t, 76, 0), w = running(u, 10, 6, 42);
    spin.state.a += w * 1.15 * dt; spin.group.rotation.y = spin.state.a;
    const k = u < 16 ? 0 : u < 25 ? smooth((u - 16) / 9) : u < 47 ? 1 : u < 56 ? 1 - smooth((u - 47) / 9) : 0;
    tilt.group.rotation.x = k * 1.13;
    W.group.position.y = W.rest.y + k * 6.3;
  };
  return { c, r: 12 };
}

// Spin & Drop: rings of 8, 5.6 and 5 m and an operator box. A small tower with a ring of seats; its height is
// not in the drawing.
function spinDrop(K) {
  const c = [-118.18, 4.27], H = 9, { f, P, S } = site(K, c), in_ = f.plan(3.9, -0.8);
  barriers(K, circle(c, 4, 30), true, [[in_, 1.5]]); gate(K, 'Spin & Drop', in_, -11 * D2, 2.2, RED);
  deck(K, c, 2.8, 0.35, RED, YEL);
  // a square lattice mast with painted corner panels, rings of lights and a flower-like crown
  for (const x of [-0.36, 0.36]) for (const z of [-0.36, 0.36]) S.bar([x, 0.35, z], [x, H - 0.9, z], 0.055, YEL, 6);
  for (let y = 0.6, i = 0; y < H - 1.6; y += 0.72, i++) for (let k = 0; k < 4; k++) { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]], a = q[k], b = q[(k + 1) % 4]; S.bar([a[0] * 0.36, y, a[1] * 0.36], [b[0] * 0.36, y + 0.72, b[1] * 0.36], 0.026, WHT, 4); S.bar([a[0] * 0.36, y, a[1] * 0.36], [b[0] * 0.36, y, b[1] * 0.36], 0.026, YEL, 4); }
  P.cyl(0, 0.35, 0, 0.75, 0.55, BLU, 12, 0.75);
  canopy(P, 0, H - 1.0, 0, 1.5, 0.8, [RED, WHT, RED, WHT, RED, WHT, RED, WHT]);
  bulbs(P, 0, H - 1.0, 0, 1.52, 16, 0.045);
  // the ring of seats climbs the tower turning, and drops
  const o = W3(c), ring = mover(K, V(o.x, 0.9, o.z)), Q = ring.P;
  Q.ring(0, 0.3, 0, 1.15, 0.1, BLU, 24, 6); Q.ring(0, 1.35, 0, 1.0, 0.07, BLU, 24, 6); Q.cyl(0, 0.12, 0, 0.62, 1.3, YEL, 12, 1);
  ringOf(10, (a, i, x, z) => { Q.part(seatOf(BRIGHT[i % 4], true, K.lo), x * 1.52, 0, z * 1.52, -a); Q.bar([x * 0.6, 1.2, z * 0.6], [x * 1.22, 0.9, z * 1.22], 0.045, YEL, 5); });
  ring.anim = (W, t, dt) => {
    const u = cycle(t, 46, 13), up = u < 8 ? 0 : u < 20 ? smooth((u - 8) / 12) : u < 30 ? 1 : u < 31.2 ? 1 - ((u - 30) / 1.2) ** 2 : 0;
    W.group.position.y = W.rest.y + up * 5.4;
    W.state.a += (u > 8 && u < 31.2 ? 0.9 : 0) * dt; W.group.rotation.y = W.state.a;
  };
  booth(K, [-122.88, 3.44], 9.5 * D2, 1.3, 1.3, RED);
  return { c, r: 4.5 };
}

// Breakdance: platform circle of 23 m, a hub, four crosses with four cars each, the scenery wall round its west and
// south side, and an operator box (all drawn).
function breakdance(K) {
  const c = [35.39, 31.46], { f, P, S, A } = site(K, c), in_ = f.plan(4.5, 14.3), out_ = f.plan(15.1, 2.4);
  barriers(K, rideOf('Breakdance').pls[79], true, [[in_, 2.2], [out_, 2.0]]); gate(K, 'Breakdance', in_, -108 * D2, 3.4, PUR);
  deck(K, c, 11.52, 0.75, PUR, YEL);
  // steps and floor on the open side
  for (const a of [72 * D2, 9 * D2]) { const r = 13.1; steps(P, S, Math.cos(a) * r, -Math.sin(a) * r, 2.4, 0.75, a + Math.PI); }
  // scenery wall along the drawn band, 149 to 300 degrees
  const n = 18, a0 = 149 * D2, a1 = 300 * D2, H = 4.6;
  for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * (i + 0.5) / n, w = 12.3 * (a1 - a0) / n, x = Math.cos(a) * 12.3, z = -Math.sin(a) * 12.3, ry = a - Math.PI / 2, h = H + (i % 3 === 1 ? 0.7 : 0);
    P.box(x, h / 2 + 0.1, z, w + 0.06, h, 0.1, BACK, ry);
    picture(A, 'scene', x - Math.cos(a) * 0.07, h / 2 + 0.1, z + Math.sin(a) * 0.07, w + 0.02, h - 0.1, a - Math.PI / 2, { u0: (i % 6) / 6, u1: (i % 6 + 1) / 6 });
    picture(A, 'scene', x + Math.cos(a) * 0.055, h / 2 + 0.1, z - Math.sin(a) * 0.055, w + 0.02, h - 0.1, a + Math.PI / 2, { u0: (i % 6) / 6, u1: (i % 6 + 1) / 6 });
    P.box(x, h + 0.14, z, w + 0.08, 0.12, 0.2, GOLD, ry); if (!K.lo) for (let k = 0; k < 4; k++) { const b = a + ((k + 0.5) / 4 - 0.5) * (a1 - a0) / n; P.ball(Math.cos(b) * 12.18, h + 0.14, -Math.sin(b) * 12.18, 0.06, 0.06, 0.06, BULB, 5); }
    const e = a0 + (a1 - a0) * i / n; S.bar([Math.cos(e) * 12.42, 0, -Math.sin(e) * 12.42], [Math.cos(e) * 12.42, h, -Math.sin(e) * 12.42], 0.07, STEEL, 5); if (i % 2) S.bar([Math.cos(e) * 12.45, h * 0.75, -Math.sin(e) * 12.45], [Math.cos(e) * 13.05, 0, -Math.sin(e) * 13.05], 0.05, STEEL, 5);
  }
  // the hub: a painted drum, a star of lights on top at the drawing's 9 m
  P.lathe(0, 0.75, 0, [[2.27, 0], [2.27, 0.35], [1.7, 0.55], [1.1, 1.0], [0.85, 2.6], [1.0, 4.4], [1.5, 5.3]], PUR, 24);
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; P.slab([[0.9, 1.9], [1.05, 1.9], [1.62, 5.95], [1.3, 5.95]], 0.12, 0, 0, 0, i % 2 ? YEL : TEAL, a); }
  canopy(P, 0, 6.0, 0, 3.4, 1.5, Array.from({ length: 12 }, (_, i) => (i % 2 ? YEL : PUR))); bulbs(P, 0, 6.0, 0, 3.44, 30, 0.06);
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; P.bar([0, 7.9, 0], [Math.cos(a) * 0.62, 8.2 + 0.32 * (i % 2 ? 1 : 0.2), Math.sin(a) * 0.62], 0.05, GOLD, 5); P.ball(Math.cos(a) * 0.62, 8.2 + 0.32 * (i % 2 ? 1 : 0.2), Math.sin(a) * 0.62, 0.1, 0.1, 0.1, BULB, 6); }
  P.cyl(0, 7.6, 0, 0.12, 1.2, GOLD, 8, 0.4); P.ball(0, 8.82, 0, 0.17, 0.17, 0.17, BULB, 8);
  // in motion the four crosses go round the centre and each turns the other way about its own hub
  const o = W3(c), hubs = [[40.73, 36.6], [30.05, 26.32], [30.25, 36.8], [40.52, 26.12]];
  const turn = mover(K, V(o.x, 0.75, o.z)), crosses = [];
  turn.P.cyl(0, 0, 0, 11.1, 0.03, col(0x5f6a72), 40); ringOf(8, (a, i, x, z) => turn.P.box(x * 6.6, 0.035, z * 6.6, 8.4, 0.012, 0.5, i % 2 ? PUR : YEL, -a));
  const car = (c1) => make((m) => {   // a two-seat tub open to the front (+x), high round back, on a turning foot
    m.cyl(0, 0.05, 0, 0.55, 0.12, DARK, 14); m.lathe(0, 0, 0, [[0.5, 0.15], [0.86, 0.26], [0.95, 0.5], [0.92, 0.72], [0.8, 0.74]], c1, K.lo ? 12 : 18, 1.12, 0.92);
    // the back: a curved shell, highest behind the riders, with a rolled rim
    const nb = K.lo ? 10 : 18, pos = [], idx = [], rim = [], ang = (k) => (k / nb - 0.5) * 2.7, top = (t) => 0.72 + 0.86 * Math.pow(Math.max(0, Math.cos(t * 1.08)), 0.7);
    for (let k = 0; k <= nb; k++) { const t = ang(k), h = top(t), c = Math.cos(t), s = Math.sin(t), fl = 0.1 * (h - 0.7); pos.push(-c * 0.98, 0.6, s * 0.84, -c * (0.98 + fl), h, s * (0.84 + fl), -c * 0.9, 0.6, s * 0.77, -c * (0.92 + fl), h, s * (0.78 + fl)); rim.push([-c * (0.95 + fl), h, s * (0.81 + fl)]); }
    for (let k = 0; k < nb; k++) { const q = k * 4, w = q + 4; idx.push(q, w, q + 1, w, w + 1, q + 1, q + 2, q + 3, w + 2, w + 2, q + 3, w + 3); }
    const sh = new THREE.BufferGeometry(); sh.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sh.setIndex(idx); sh.computeVertexNormals(); m.put(sh, 0, 0, 0, 1, 1, 1, c1); sh.dispose();
    m.tube(rim, 0.055, CREAM, nb, K.lo ? 5 : 7);
    m.box(-0.28, 0.5, 0, 0.62, 0.2, 1.24, DARK); m.box(-0.66, 0.88, 0, 0.14, 0.62, 1.2, DARK, 0, 0, 0.15); m.bar([0.24, 0.92, -0.72], [0.24, 0.92, 0.72], 0.045, STEEL, 6);
    for (const s of [-1, 1]) m.bar([-0.2, 0.7, s * 0.72], [0.24, 0.92, s * 0.72], 0.035, STEEL, 5); m.box(0.9, 0.5, 0, 0.12, 0.12, 0.7, GOLD);
  });
  hubs.forEach((h, k) => {
    const X = mover(K, W3(h, 0.75), { parent: turn }); crosses.push(X);
    X.P.lathe(0, 0, 0, [[0.72, 0.03], [0.6, 0.35], [0.3, 0.6], [0.22, 1.0]], DARK, 14); X.P.ball(0, 1.12, 0, 0.26, 0.22, 0.26, GOLD, 10);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2, ex = Math.cos(a) * 2.5, ez = -Math.sin(a) * 2.5;
      X.S.bar([0, 0.42, 0], [ex, 0.2, ez], 0.1, STEEL, 6); X.P.part(car(BRIGHT[(k * 4 + i) % BRIGHT.length]), ex, 0.05, ez, a + 0.6 * (i % 2 ? 1 : -1));
    }
  });
  turn.anim = (W, t, dt) => {
    const w = running(cycle(t, 52, 27), 9, 5, 30);
    W.state.a += w * 0.55 * dt; W.group.rotation.y = W.state.a;
    crosses.forEach((X, k) => { X.state.a -= w * (1.5 + 0.15 * k) * dt; X.group.rotation.y = X.state.a; });
  };
  booth(K, [21.98, 36.8], -18.4 * D2, 2.5, 3.4, PUR);
  // picked by its platform: the drawn fence runs along P23 and cuts into its outline by up to 1.7 m
  return { c, r: 15, noFence: true, fp: [circle(c, 11.6, 40)] };
}

// Drop Tower: the drawing writes 21.4 x 21.4 and H = 80 m, and draws the 12-sided deck, the gondola ring, four
// stabiliser feet with struts, two cable blocks, the raised walkways with their steps and a row of turnstile boxes. A
// red and white lattice tower, as in the site photos.
function dropTower(K) {
  const c = [125.83, 87.74], H = 80, a0 = -55.3 * D2, { f, P, S } = site(K, c, a0);
  const f2 = frame([125.3, 87.38], a0), in_ = f2.plan(-6, -12);
  barriers(K, [[-10.7, -12.0], [10.7, -12.0], [10.7, 12.0], [-10.7, 12.0]].map(([u, v]) => f2.plan(u, v)), true, [[in_, 2.2]]);
  const dk = new THREE.CylinderGeometry(6.55, 6.75, 0.85, 12, 1); dk.rotateY(Math.PI / 12);
  P.put(dk, 0, 0.43, 0, 1, 1, 1, shade(PLATE, 0.9)); ringOf(12, (a, i, x, z) => { P.box(x * 6.42, 0.45, z * 6.42, 0.06, 0.6, 3.2, i % 2 ? RED : WHT, -a); if (i % 2 === 0) P.box(x * 5.4, 0.865, z * 5.4, 1.6, 0.012, 0.16, YEL, -a); });
  // the tower: four corner posts with cross bracing, 2.6 m square, in bands of red and white; four guide rails, a ladder
  const s = 1.3, q4 = [[s, s], [-s, s], [-s, -s], [s, -s]], band = (y) => (Math.floor(y / 8) % 2 ? WHT : RED), B = K.lo ? 4 : 2;
  for (const [x, z] of q4) for (let y = 0.85; y < H - 4; y += 8) S.bar([x, y, z], [x, Math.min(H - 4, y + 8), z], 0.13, band(y), 7);
  for (let y = 0.85; y < H - 4.2; y += B) for (let k = 0; k < 4; k++) {
    const a = q4[k], b = q4[(k + 1) % 4], y1 = Math.min(H - 4, y + B), cc = band(y);
    S.bar([a[0], y, a[1]], [b[0], y, b[1]], 0.055, cc, 4); S.bar([a[0], y, a[1]], [b[0], y1, b[1]], 0.04, cc, 4); if (!K.lo) S.bar([b[0], y, b[1]], [a[0], y1, a[1]], 0.04, cc, 4);
  }
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, x = Math.cos(a) * 1.46, z = Math.sin(a) * 1.46; S.box(x, H / 2 - 1.6, z, 0.14, H - 5, 0.18, STEEL, -a); }
  S.bar([0.5, 0.9, 0.9], [0.5, H - 4, 0.9], 0.03, STEEL, 4); S.bar([0.9, 0.9, 0.9], [0.9, H - 4, 0.9], 0.03, STEEL, 4);
  // machine head: a drum of sheaves behind lit panels, a railed platform, a mast light
  P.box(0, H - 4, 0, 4.4, 0.16, 4.4, DARK); rail(S, [[-2.2, -2.2], [2.2, -2.2], [2.2, 2.2], [-2.2, 2.2], [-2.2, -2.2]], H - 3.92, WHT);
  P.box(0, H - 2.3, 0, 3.1, 3.1, 3.1, RED); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, x = Math.cos(a), z = Math.sin(a); P.box(x * 1.57, H - 2.3, z * 1.57, 0.06, 2.3, 2.3, WHT, -a); P.box(x * 1.61, H - 2.3, z * 1.61, 0.06, 1.5, 1.5, YEL, -a, 0, 0); for (const e of [-1, 1]) S.cyl(x * 1.9 - z * e * 0.7 - (z ? 0.05 : 0), H - 3.3, z * 1.9 + x * e * 0.7, 0.42, 0.1, STEEL, 14, 1, z ? 0 : Math.PI / 2, z ? Math.PI / 2 : 0); }
  P.cyl(0, H - 0.75, 0, 2.4, 0.75, WHT, 4, 0.2); S.cyl(0, H, 0, 0.07, 2.2, DARK, 6); P.ball(0, H + 2.3, 0, 0.22, 0.22, 0.22, RED, 10);
  // gondola ring: loads at the foot, is lifted to about 66 m, falls freely, and brakes
  const o = W3(c), gon = mover(K, V(o.x, 1.4, o.z)), Q = gon.P, n = 24;
  Q.ring(0, 0.45, 0, 3.1, 0.17, YEL, 24, 6); Q.ring(0, 1.95, 0, 2.8, 0.13, YEL, 24, 6); Q.ring(0, 0.45, 0, 2.05, 0.12, DARK, 24, 6);
  ringOf(12, (a, i, x, z) => { Q.bar([x * 2.05, 0.45, z * 2.05], [x * 3.1, 0.45, z * 3.1], 0.07, DARK, 5); Q.bar([x * 3.1, 0.45, z * 3.1], [x * 2.8, 1.95, z * 2.8], 0.07, YEL, 5); Q.box(x * 2.86, 1.25, z * 2.86, 0.05, 1.1, 1.3, i % 2 ? RED : WHT, -a, 0, 0.18); }, TAU / 24);
  ringOf(n, (a, i, x, z) => Q.part(seatOf(i % 2 ? BLU : RED, true, K.lo), x * 3.55, -0.12, z * 3.55, -a), TAU / 48);
  const TOP = 66, FREE = 44, g = 9.81, tf = Math.sqrt(2 * FREE / g), vf = g * tf, ab = vf * vf / (2 * (TOP - FREE)), tb = vf / ab;
  gon.anim = (W, t) => {
    const u = cycle(t, 64, 41);
    let y = 0;
    if (u >= 12 && u < 36) y = TOP * smooth((u - 12) / 24);
    else if (u >= 36 && u < 40) y = TOP;
    else if (u >= 40) { const e = u - 40; if (e < tf) y = TOP - 0.5 * g * e * e; else if (e < tf + tb) { const r = e - tf; y = TOP - FREE - (vf * r - 0.5 * ab * r * r); } }
    W.group.position.y = W.rest.y + Math.max(0, y);
    W.group.rotation.y = u >= 12 && u < 40 ? 0.35 * smooth((u - 12) / 24) : 0.35 * (u >= 40 ? 1 : 0);
  };
  // stabiliser feet, with a strut to the deck and one up to the tower
  for (const u of [-1, 1]) for (const v of [-1, 1]) {
    const x = u * 8, z = v * 4.65, w = 1.7;
    P.box(x, 0.09, z, 3.3, 0.18, 3.3, col(0x9a9c99)); P.box(x, 0.36, z, 1.6, 0.36, 1.6, DARK); S.cyl(x, 0.54, z, 0.45, 0.25, STEEL, 14); void w;
    S.bar([x, 0.75, z], [u * 5.4, 0.6, v * 3.4], 0.26, RED, 8); S.bar([x, 0.8, z], [u * 1.35, 15, v * 1.3], 0.2, RED, 8); S.bar([u * 5.47, 6.2, v * 3.38], [u * 1.35, 6.9, v * 1.3], 0.09, WHT, 6);
  }
  // the two cable blocks and their ramps, the walkways and steps, the turnstile boxes under a small roof
  for (const v of [-1, 1]) { const z = v * (v < 0 ? 9.25 : 9.7); P.box(0, 0.09, z, 3.3, 0.18, 3.4, col(0x9a9c99)); P.box(0, 0.8, z, 2.2, 1.3, 2.2, DARK); P.cyl(0, 1.45, z, 1.45, 0.5, RED, 4, 0.2); P.box(0, 0.78, v * 7.3, 2.1, 0.12, 1.5, PLATE); }
  P.box(5.5, 0.45, -8.65, 7.6, 0.9, 1.4, PLATE); P.box(10, 0.45, 0.4, 1.4, 0.9, 16.8, PLATE); P.box(0, 0.45, 11.85, 17.7, 0.9, 1.6, PLATE); P.box(-6.8, 0.45, 9.9, 4, 0.9, 2.2, PLATE); P.box(6.8, 0.45, 9.9, 4, 0.9, 2.2, PLATE);
  steps(P, S, -10.45, 10.9, 3.6, 0.9, 0); steps(P, S, 10.45, 10.9, 3.6, 0.9, Math.PI);
  rail(S, [[-4.8, 12.6], [8.9, 12.6]], 0.9, STEEL); rail(S, [[10.65, 8.7], [10.65, -9.3], [1.8, -9.3]], 0.9, STEEL); rail(S, [[9.35, 8.7], [9.35, -7.95], [1.8, -7.95]], 0.9, STEEL);
  for (let i = 0; i < 8; i++) { const x = -4.24 + i * 1.21; if (Math.abs(x) < 1.2) continue; P.box(x, 0.9 + 0.55, 10, 0.35, 1.1, 1.1, i % 2 ? RED : BLU); P.box(x, 2.03, 10, 0.4, 0.06, 1.2, CREAM); }
  gate(K, 'Drop Tower', f.plan(0, -12), a0 + Math.PI / 2, 5.2, RED);
  // picked by its fenced ground and the tower with its gondola ring, not by an 80 m block
  return { c, r: 12, low: true, tall: [[V(o.x, 0, o.z), V(o.x, H + 3, o.z), 4.6]] };
}

// Figure 8: a 17 x 15 m area and H = 5 m in the drawing, nothing inside; the festival's own list calls it "Figure 8
// Convoy". A figure-8 road for small lorries, with a fuel stop, signs and a little garden.
function figure8(K) {
  const { f, P } = site(K, [-131.74, -40.23], 89.9 * D2), w = 17.01 / 2, h = 14.99 / 2, in_ = f.plan(0, -h);
  barriers(K, [[-w, -h], [w, -h], [w, h], [-w, h]].map(([u, v]) => f.plan(u, v)), true, [[in_, 1.9]]);
  gate(K, 'Figure 8', in_, f.rot + Math.PI / 2, 2.8, ORG);
  P.box(0, 0.12, 0, 16.6, 0.24, 14.6, col(0x5f8a48)); P.box(0, 0.1, 0, 16.75, 0.2, 14.75, CREAM);
  const flat = (r0, r1, y, c, x) => { const g = new THREE.RingGeometry(r0, r1, 44); g.rotateX(-Math.PI / 2); P.put(g, x, y, 0, 1, 1, 1, c); g.dispose(); };
  for (const s of [-1, 1]) {   // the road: two rings that meet in the middle, white edges and a dashed centre line
    const x = s * 3.9; flat(2.95, 4.85, 0.262 + (s > 0 ? 0.004 : 0), col(0x43494d), x);
    flat(4.66, 4.74, 0.275, WHT, x); flat(3.06, 3.14, 0.275, WHT, x);
    ringOf(20, (a, i, cx, cz) => { if (Math.abs(x + cx * 3.9) > 0.9) P.box(x + cx * 3.9, 0.277, cz * 3.9, 0.06, 0.006, 0.6, YEL, -a); });
  }
  const lorry = (c, k) => make((m) => {   // 1.9 m long, nose toward +x: bonnet, cab, stacks, and a load
    m.box(0, 0.24, 0, 1.8, 0.1, 0.5, DARK); m.soft(0.72, 0.5, 0, 0.5, 0.42, 0.66, c); m.box(0.985, 0.48, 0, 0.03, 0.3, 0.42, STEEL); m.box(0.98, 0.27, 0, 0.1, 0.1, 0.8, STEEL);
    for (const s of [-1, 1]) { m.ball(0.96, 0.52, s * 0.27, 0.05, 0.07, 0.07, BULB, 8); m.cyl(0.18, 0.6, s * 0.4, 0.035, 0.85, STEEL, 7); for (const x of [0.66, -0.28, -0.68]) { m.cyl(x, 0.2, s * 0.38 - 0.06, 0.2, 0.12, RUBBER, 12, 1, Math.PI / 2); m.cyl(x, 0.2, s * 0.38 - 0.064, 0.1, 0.13, WHT, 8, 1, Math.PI / 2); } m.slab([[0.45, 0.42], [0.88, 0.42], [0.8, 0.56], [0.55, 0.56]], 0.14, 0, 0, s * 0.4, shade(c, 0.8)); }
    m.soft(0.32, 0.62, 0, 0.42, 0.66, 0.74, c); for (const x of [0.12, 0.5]) m.box(x, 1.06, 0, 0.05, 0.34, 0.68, c); m.soft(0.31, 1.26, 0, 0.56, 0.1, 0.8, c); m.box(0.2, 0.86, 0, 0.08, 0.3, 0.6, DARK); m.ring(0.44, 0.92, 0, 0.12, 0.018, RUBBER, 12, 4, 0, 0);
    if (k === 0) { m.cyl(-0.95, 0.72, 0, 0.36, 1.05, WHT, 14, 1, 0, -Math.PI / 2); m.box(-0.42, 0.72, 0.36, 0.7, 0.12, 0.02, c); }
    else if (k === 1) for (const [y, z] of [[0.46, -0.2], [0.46, 0.2], [0.78, 0]]) m.cyl(-0.98, y, z, 0.18, 1.08, WOODC, 10, 1, 0, -Math.PI / 2);
    else { m.box(-0.42, 0.36, 0, 1.05, 0.08, 0.78, shade(c, 0.7)); for (const s of [-1, 1]) m.box(-0.42, 0.56, s * 0.38, 1.05, 0.36, 0.04, k === 2 ? YEL : CREAM); for (const s of [-1, 1]) m.box(-0.42 + s * 0.5, 0.56, 0, 0.04, 0.36, 0.76, k === 2 ? YEL : CREAM); for (let i = 0; i < 6; i++) m.ball(-0.75 + (i % 3) * 0.32, 0.72, i < 3 ? -0.17 : 0.17, 0.19, 0.17, 0.17, k === 2 ? ORG : GRN, 8); }
  });
  // driving round the figure 8 on the middle of the road (rings of 3.9 m that meet at the centre): once round the
  // west ring, then the other way round the east ring
  const R8 = 3.9, L8 = TAU * R8 * 2;
  const along = (s) => {
    s = ((s % L8) + L8) % L8;
    const half = L8 / 2, k = s < half ? -1 : 1, a = (s < half ? s : s - half) / R8, ang = k < 0 ? a : Math.PI - a, cu = k * 3.9;
    const u = cu + Math.cos(ang) * R8, v = Math.sin(ang) * R8, du = Math.sin(ang) * k, dv = -Math.cos(ang) * k;   // the direction of travel in the frame
    const p = f(u, v, 0.28), q = f(u + du, v + dv, 0.28);
    return [p, Math.atan2(-(q.z - p.z), q.x - p.x)];
  };
  for (let i = 0; i < 4; i++) {
    const T = mover(K, f(0, 0, 0.28)); T.P.part(lorry([RED, BLU, GRN, PUR][i], i), 0, 0, 0);
    T.anim = (W, t, dt) => { W.state.a += running(cycle(t, 40, 3), 6, 2, 28) * 2.6 * dt; const [q, rot] = along(W.state.a + i * L8 / 4); W.group.position.copy(q); W.group.rotation.y = rot; };
  }
  // inside the loops: a fuel stop under a roof, and a pavilion up to the drawing's 5 m
  P.cyl(3.9, 0.24, 0, 1.9, 0.12, CREAM, 24); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; P.cyl(3.9 + Math.cos(a) * 1.25, 0.36, Math.sin(a) * 1.25, 0.06, 2.6, WHT, 8); }
  P.cyl(3.9, 0.36, 0, 0.7, 1.5, ORG, 12, 0.8); canopy(P, 3.9, 2.95, 0, 1.65, 1.6, [RED, YEL, RED, YEL, RED, YEL, RED, YEL]);
  P.cyl(-3.9, 0.24, 0, 1.95, 0.08, PLATE, 24); for (const z of [-0.7, 0.7]) P.cyl(-3.9, 0.3, z, 0.07, 2.2, WHT, 8); P.box(-3.9, 2.55, 0, 2.2, 0.22, 2.6, RED); P.box(-3.9, 2.55, 0, 2.24, 0.1, 2.64, WHT);
  for (const z of [-0.35, 0.35]) { P.soft(-3.9, 0.85, z, 0.36, 1.1, 0.3, RED); P.box(-3.71, 1.1, z, 0.02, 0.26, 0.2, CREAM); P.ball(-3.9, 1.5, z, 0.14, 0.14, 0.14, WHT, 9); }
  for (const [x, z] of [[-7.6, -6.6], [7.6, -6.6], [-7.6, 6.6], [7.6, 6.6], [0, -5.2], [0, 5.2]]) { P.cyl(x, 0.24, z, 0.09, 0.6, WOODC, 6); P.cyl(x, 0.6, z, 0.62, 1.2, GRN, 9, 0); P.cyl(x, 1.15, z, 0.45, 1, shade(GRN, 1.15), 9, 0); }
  for (const [x, z, c] of [[-1.6, 4.4, RED], [1.6, -4.4, BLU]]) { P.cyl(x, 0.24, z, 0.035, 1.2, STEEL, 6); P.cyl(x, 1.55, z, 0.26, 0.03, c, 8, 1, Math.PI / 2); }
  return { c: [-131.74, -40.23], r: 11 };
}

// a seated flying elephant for two, facing +x, held from below and behind by its arm
const elephant = (c, hat, lo) => make((m) => {
  const n = lo ? 9 : 14, d = shade(c, 0.88), pk = col(0xf2b3c0);
  m.ball(-0.15, 0.55, 0, 0.98, 0.6, 0.66, c, n); m.ball(0.72, 0.98, 0, 0.52, 0.5, 0.47, c, n);
  m.tube([[1.1, 0.92, 0], [1.38, 0.72, 0], [1.46, 0.95, 0], [1.4, 1.22, 0], [1.52, 1.36, 0]], 0.105, c, lo ? 6 : 12, lo ? 5 : 8);
  for (const s of [-1, 1]) {
    m.ball(0.5, 1.06, s * 0.74, 0.1, 0.52, 0.56, c, lo ? 9 : 16, s * -0.5); m.ball(0.545, 1.06, s * 0.745, 0.085, 0.4, 0.43, pk, lo ? 9 : 16, s * -0.5);
    m.ball(1.06, 1.17, s * 0.27, 0.075, 0.11, 0.085, WHT, 9); m.ball(1.12, 1.17, s * 0.28, 0.035, 0.065, 0.05, RUBBER, 7); m.ball(1.05, 0.93, s * 0.33, 0.06, 0.05, 0.07, pk, 7);
    for (const [x, t] of [[0.52, 0.35], [-0.62, -0.3]]) { m.cyl(x + t * 0.25, -0.12, s * 0.38, 0.2, 0.55, d, lo ? 8 : 12, 1.05, 0, t * 0.5); m.ball(x + t * 0.25, -0.1, s * 0.38, 0.215, 0.09, 0.215, d, lo ? 8 : 12); if (!lo) for (const q of [-1, 0, 1]) m.ball(x + t * 0.25 + 0.19 - Math.abs(q) * 0.03, -0.09, s * 0.38 + q * 0.1, 0.045, 0.05, 0.05, CREAM, 6); }
    m.soft(-0.2, 1.14, s * 0.46, 0.95, 0.4, 0.09, hat); m.box(-0.2, 1.35, s * 0.46, 0.93, 0.035, 0.11, GOLD);
  }
  m.ball(-0.2, 0.55, 0, 0.5, 0.63, 0.695, hat, n);
  m.box(-0.2, 1.1, 0, 0.9, 0.1, 0.86, DARK); m.soft(-0.68, 1.33, 0, 0.12, 0.78, 0.98, hat, 0, 0, 0.12); m.soft(0.27, 1.12, 0, 0.09, 0.36, 0.95, hat); m.bar([0.2, 1.36, -0.4], [0.2, 1.36, 0.4], 0.03, STEEL, 6);
  m.cyl(0.66, 1.42, 0, 0.27, 0.09, hat, 12); m.cyl(0.66, 1.5, 0, 0.22, 0.42, hat, 12, 0.1); m.ball(0.66, 1.95, 0, 0.07, 0.07, 0.07, GOLD, 7);
  m.path([[-1.08, 0.7, 0], [-1.24, 0.55, 0], [-1.3, 0.35, 0]], 0.03, d, 4);
});
// Dumbo: platform circle of 17 m, twelve arms to cars on a circle of 14.6 m, the way in on its west side (all drawn). H = 6 m.
function dumbo(K) {
  const c = [82.36, 57.53], { f, P, S } = site(K, c), in_ = f.plan(-9.3, 0);
  barriers(K, circle(c, 9.3, 50), true, [[in_, 2.2]]); gate(K, 'Dumbo', in_, 0, 2.8, col(0x3f86b8)); booth(K, f.plan(-7.7, -4.6), 0.5, 1.3, 1.3, col(0x3f86b8), 0);
  deck(K, c, 8.5, 0.5, col(0x6fb3dc), CREAM, col(0xb9c3c6)); steps(P, S, -9.35, 0, 1.8, 0.5, 0);
  P.lathe(0, 0.5, 0, [[1.9, 0], [1.75, 0.3], [1.35, 0.55], [1.25, 0.9], [0.75, 1.3], [0.6, 2.2], [0.6, 3.6], [0.95, 3.9]], col(0x3f86b8), 24);
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; P.ball(Math.cos(a) * 1.42, 1.0, Math.sin(a) * 1.42, 0.11, 0.18, 0.11, GOLD, 7); P.bar([Math.cos(a) * 0.64, 2.4, Math.sin(a) * 0.64], [Math.cos(a + 0.52) * 0.64, 4.1, Math.sin(a + 0.52) * 0.64], 0.035, GOLD, 4); }
  canopy(P, 0, 4.65, 0, 2.6, 1.0, Array.from({ length: 12 }, (_, i) => (i % 2 ? WHT : RED))); bulbs(P, 0, 4.65, 0, 2.64, 24, 0.05);
  // the twelve arms and their cars go round the centre
  const o = W3(c), arms = mover(K, V(o.x, 1.3, o.z)), cs = [col(0x9fb9cf), col(0xa9b0bd), col(0xb4bfd0), col(0x9aa9b8)], hats = [YEL, RED, TEAL, PUR].map((h) => h);
  const E = cs.map((q, i) => elephant(q, hats[i], K.lo));
  arms.P.cyl(0, 2.35, 0, 0.9, 0.4, GOLD, 16);
  for (let i = 0; i < 12; i++) {
    const a = (25.5 + i * 30) * D2, x = Math.cos(a), z = -Math.sin(a);
    for (const e of [-1, 1]) arms.S.bar([x * 0.7 - z * e * 0.42, 2.55, z * 0.7 + x * e * 0.42], [x * 6.7 - z * e * 0.06, 0.28, z * 6.7 + x * e * 0.06], 0.065, GOLD, 6);
    arms.S.bar([x * 0.7, 1.3, z * 0.7], [x * 3.4, 1.5, z * 3.4], 0.07, STEEL, 6); arms.S.bar([x * 6.6, 0.32, z * 6.6], [x * 7.3, 0.2, z * 7.3], 0.09, STEEL, 6);
    arms.P.part(E[i % 4], x * 7.3, -0.02, z * 7.3, a + Math.PI / 2);   // they fly nose first round the circle
  }
  arms.anim = (W, t, dt) => { W.state.a += running(cycle(t, 40, 5), 8, 3, 23) * 0.5 * dt; W.group.rotation.y = W.state.a; };
  return { c, r: 9.5 };
}

// Marco Polo: fence circle of 10 m (78.5 m² in the block), a turntable of 7 m, four gondolas on four arms and the way in
// on the west side (drawn). Gosetto's ride of this name flies its gondolas, four seats each, round a centre 5 m high.
function marcoPolo(K) {
  const c = [52.94, 57.46], { f, P, S } = site(K, c), in_ = f.plan(-4.9, -0.2), SEA = col(0x2378a8);
  barriers(K, circle(c, 5, 38), true, [[in_, 1.6]]); gate(K, 'Marco Polo', in_, 0, 2.2, SEA);
  deck(K, c, 3.5, 0.3, SEA, CREAM); booth(K, f.plan(-2.4, 4.1), -60 * D2, 1.1, 1.1, SEA);
  P.lathe(0, 0.3, 0, [[1.0, 0], [0.95, 0.25], [0.6, 0.45], [0.42, 0.8], [0.4, 2.2], [0.62, 2.45]], WOODC, 18); P.ring(0, 0.85, 0, 0.62, 0.05, GOLD, 18, 5);
  // a globe with its rings on the centre column, up to 5 m
  P.ball(0, 3.75, 0, 0.82, 0.82, 0.82, SEA, 18); for (const [x, y, z, r] of [[0.3, 0.3, 0.62, 0.34], [-0.55, 0.2, 0.42, 0.3], [0.5, -0.35, -0.45, 0.32], [-0.3, 0.5, -0.5, 0.3], [0.62, 0.42, 0.1, 0.2]]) P.ball(x, 3.75 + y, z, r, r, r * 0.8, GRN, 9);
  P.ring(0, 3.75, 0, 1.02, 0.035, GOLD, 30, 5); P.ring(0, 3.75, 0, 1.04, 0.03, GOLD, 30, 5, 0.4, 0.3); P.cyl(0, 4.55, 0, 0.05, 0.3, GOLD, 6); P.ball(0, 4.92, 0, 0.09, 0.09, 0.09, GOLD, 8);
  const boat = (c1) => make((m) => {   // a caravel for four: a round hull, a raised stern, one striped sail
    const hull = [[0.05, 0], [0.42, 0.06], [0.66, 0.28], [0.74, 0.55], [0.7, 0.58], [0.6, 0.32], [0.1, 0.16]]; m.lathe(0, 0, 0, hull, WOODC, 16, 1.62, 0.95);
    m.ring(0, 0.57, 0, 0.72, 0.045, GOLD, 18, 5); for (const x of [-0.45, 0.4]) { m.box(x, 0.4, 0, 0.36, 0.12, 0.95, DARK); m.box(x - 0.2, 0.66, 0, 0.07, 0.42, 0.9, c1, 0, 0, 0.12); }
    m.slab([[-1.2, 0.35], [-0.85, 0.35], [-0.95, 1.05], [-1.42, 1.15]], 0.72, 0, 0, 0, c1); m.slab([[1.0, 0.35], [1.24, 0.5], [1.62, 0.92], [1.05, 0.62]], 0.14, 0, 0, 0, GOLD);
    m.bar([0.05, 0.3, 0], [0.05, 2.0, 0], 0.035, WOODC, 6); m.bar([0.05, 1.86, -0.62], [0.05, 1.86, 0.62], 0.028, WOODC, 5);
    for (let k = 0; k < 5; k++) m.slab([[-0.12, 1.12], [0.12, 1.12], [0.12, 1.84], [-0.12, 1.84]], 0.03, 0.12, 0, -0.48 + k * 0.24, k % 2 ? WHT : c1, Math.PI / 2);
    m.slab([[0, 0], [0.3, 0.08], [0, 0.16]], 0.02, 0.05, 2.0, 0, c1);
  });
  const table = mover(K, W3(c, 0.3)), boats = []; table.P.cyl(0, 1.95, 0, 0.75, 0.3, GOLD, 16);
  [[55.53, 57.47], [52.9, 60.04], [50.36, 57.49], [53.03, 54.87]].forEach((q, i) => {
    const x = q[0] - c[0], z = c[1] - q[1], a = Math.atan2(-z, x), C = mover(K, W3(q, 0.75), { parent: table }); boats.push(C);
    for (const e of [-1, 1]) { const ex = -Math.sin(a) * e, ez = -Math.cos(a) * e; table.S.bar([ex * 0.4, 2.15, ez * 0.4], [x * 0.78 + ex * 0.06, 0.62, z * 0.78 + ez * 0.06], 0.055, GOLD, 6); }
    table.S.bar([x * 0.2, 1.1, z * 0.2], [x * 0.52, 1.25, z * 0.52], 0.05, STEEL, 5); C.S.bar([-x * 0.24, 0.32, -z * 0.24], [0, 0.12, 0], 0.07, STEEL, 6);
    C.P.part(boat([RED, BLU, YEL, TEAL][i]), 0, 0, 0, a + Math.PI / 2);
  });
  table.anim = (W, t, dt) => {   // the gondolas circle, rising and dipping and swinging as they go
    const w = running(cycle(t, 38, 19), 8, 3, 21); W.state.a += w * 0.8 * dt; W.group.rotation.y = W.state.a;
    boats.forEach((C, i) => { const q = W.state.a * 2 + i * 1.57; C.group.position.y = C.rest.y + w * (0.45 + 0.35 * Math.sin(q)); C.group.rotation.x = 0.12 * w * Math.sin(q * 1.3); });
  };
  return { c, r: 5.5 };
}

// Turbine: a circle of 14 m in an area of 16.5 x 15.5 m, and a strip 3.5 m wide along its east side (drawn). The drawing
// gives no height. A round tub with seats against its rim, facing in, that turns and tilts.
function turbine(K) {
  const c = [-129.86, 18.24], { f, P, S, A } = site(K, c), in_ = [-122.11, 14.2];
  barriers(K, [[-137.61, 10.0], [-122.11, 10.0], [-122.11, 26.49], [-137.61, 26.49]], true, [[in_, 1.9]]); gate(K, 'Turbine', in_, Math.PI, 2.8, TEAL);
  P.cyl(0, 0, 0, 7, 0.3, DARK, 40); P.ring(0, 0.3, 0, 6.98, 0.05, YEL, 40, 5);
  P.cyl(0, 0.3, 0, 2.2, 1.0, DARK, 16, 0.7); ringOf(3, (a, i, x, z) => { S.bar([x * 3.6, 0.35, z * 3.6], [x * 2.6, 1.75, z * 2.6], 0.22, STEEL, 10); S.bar([x * 3.1, 1.05, z * 3.1], [x * 2.5, 1.95, z * 2.5], 0.13, WHT, 8); P.box(x * 3.6, 0.42, z * 3.6, 0.8, 0.24, 0.8, DARK, -a); });
  // loading floor with steps and the desk on the drawn strip side, a lit arch behind
  P.box(6.35, 0.75, 1.2, 1.9, 1.5, 7.2, PLATE); P.box(7.32, 0.75, 1.2, 0.06, 1.2, 7.1, TEAL); steps(P, S, 7.55, 7.3, 1.8, 1.5, Math.PI / 2 + Math.PI / 2 * 0 + 0); booth(K, f.plan(6.35, 1.6), 0, 1.5, 1.5, TEAL, 1.5);
  rail(S, [[7.25, 4.7], [7.25, -2.3]], 1.5, STEEL);
  for (let i = 0; i < 9; i++) { const a = (118 + i * 15.5) * D2, x = Math.cos(a) * 7.05, z = -Math.sin(a) * 7.05, h = 4.4 + 1.3 * Math.sin((i + 0.5) / 9 * Math.PI); P.box(x, h / 2, z, 1.92, h, 0.1, BACK, a - Math.PI / 2); picture(A, 'scene', x - Math.cos(a) * 0.07, h / 2, z + Math.sin(a) * 0.07, 1.9, h - 0.12, a - Math.PI / 2, { u0: (i % 6) / 6, u1: (i % 6 + 1) / 6, tint: col(0xbff0ee) }); picture(A, 'scene', x + Math.cos(a) * 0.055, h / 2, z - Math.sin(a) * 0.055, 1.9, h - 0.12, a + Math.PI / 2, { u0: (i % 6) / 6, u1: (i % 6 + 1) / 6, tint: col(0x9fd8d8) }); P.box(x, h + 0.05, z, 1.98, 0.12, 0.2, YEL, a - Math.PI / 2); S.bar([x * 1.01, 0, z * 1.01], [x * 1.01, h, z * 1.01], 0.07, STEEL, 5); }
  // the tub, built level in a batch of its own, then tilted as a whole
  const tilt = 0.2, g = make((m) => {
    m.lathe(0, 0, 0, [[0.5, -0.35], [4.6, -0.3], [5.5, 0.1], [5.85, 1.2], [5.95, 1.75], [5.82, 1.78], [5.6, 1.2], [5.3, 0.16], [0.1, 0.08]], col(0x1f5f8f), K.lo ? 32 : 48);
    m.cyl(0, 0.09, 0, 4.4, 0.02, PLATE, 32); ringOf(8, (a, i, x, z) => m.box(x * 2.6, 0.115, z * 2.6, 3, 0.012, 0.3, i % 2 ? YEL : ORG, -a)); m.lathe(0, 0.1, 0, [[1.15, 0], [1.0, 0.28], [0.5, 0.4], [0.3, 1.1], [0.42, 1.3], [0, 1.45]], YEL, 18);
    ringOf(40, (a, i, x, z) => { m.box(x * 5.02, 0.36, z * 5.02, 0.62, 0.34, 0.74, i % 2 ? ORG : YEL, -a); m.box(x * 5.42, 0.95, z * 5.42, 0.14, 0.95, 0.7, i % 2 ? ORG : YEL, -a, 0, -0.16); if (i % 2) m.box(x * 5.94, 1.1, z * 5.94, 0.05, 0.9, 0.5, i % 4 === 1 ? YEL : WHT, -a, 0, -0.1); });
    m.ring(0, 1.82, 0, 5.72, 0.05, STEEL, 48, 5); m.ring(0, 1.78, 0, 5.92, 0.06, GOLD, 48, 5); if (!K.lo) bulbs(m, 0, 1.5, 0, 6.0, 44, 0.06);
  });
  // in motion the ring turns about its tilted axis, and tilts further as it speeds up
  const p = W3(c, 2.0), lean = mover(K, p), spin = mover(K, p, { parent: lean, shadow: true });
  spin.P.part(g, 0, 0, 0); g.dispose();
  lean.anim = (W, t, dt) => {
    const w = running(cycle(t, 44, 8), 8, 4, 24);
    spin.state.a += w * 1.3 * dt; spin.group.rotation.y = spin.state.a;
    W.group.rotation.x = tilt * 0.45 + 0.2 * w;
  };
  return { c, r: 9 };
}

// 2 Extreme: a base of 19.2 x 9.3 m, a safety zone 44.6 m long and 3.2 m wide across it, H = 55 m, and on the base a
// trailer with its machinery, a mast, four stabiliser legs, a loading floor with steps, the way in and out (all drawn).
// The long thin zone is what a giant arm sweeps as it turns in a vertical plane; shown at rest, arm upright.
function extreme(K) {
  const ua = 51.1 * D2, fz = frame([47.70, 83.78], ua), { f: fb, P, S } = site(K, [47.87, 85.86], ua);   // u along the zone, v across it
  const zM = 1.17, xM = -1.73, Hp = 32.5, L = 19.5, back = zM - 2.6, IRON = col(0xe9e7e0);
  P.box(0, 0.05, 0, 19.2, 0.1, 9.26, col(0x858c8f));
  const mk = site(K, [47.70, 83.78], ua); mk.P.box(0, 0.02, 0, 44.6, 0.04, 3.15, col(0xb4babd)); for (let i = 0; i < 32; i++) mk.P.box(-21.6 + i * 1.39, 0.045, 0, 0.5, 0.012, 3.1, YEL, -0.6);
  barriers(K, [[-22.3, -1.6], [22.3, -1.6], [22.3, 1.6], [-22.3, 1.6]].map(([u, v]) => fz.plan(u, v)));
  // the trailer and what stands on it
  P.box(-0.6, 0.75, -1.2, 13.4, 0.35, 1.2, DARK); for (const x of [-6.3, -5.4, -4.5]) for (const s of [-1, 1]) P.cyl(x, 0.45, -1.2 + s * 0.6 - 0.1, 0.42, 0.24, RUBBER, 14, 1, Math.PI / 2);
  P.box(0.6, 1.35, -2.1, 2.6, 1.3, 0.75, BLU); P.box(3, 1.25, -2.1, 1, 1.1, 0.7, STEEL); P.box(3.6, 1.6, -1.2, 2.4, 1.6, 1.1, shade(BLU, 0.8)); P.box(5.9, 0.6, -1.3, 0.7, 1.2, 1.4, STEEL);
  // the mast: a lattice of four chords, narrowing, braced to four outriggers
  const w0 = 1.05, w1 = 0.62, q = [[1, 1], [-1, 1], [-1, -1], [1, -1]], at = (k, y) => { const w = w0 + (w1 - w0) * (y / Hp); return [xM + q[k][0] * w, y, back + q[k][1] * w * 0.8]; };
  const N = K.lo ? 9 : 16, y0 = 0.9; for (let k = 0; k < 4; k++) { S.bar(at(k, y0), at(k, Hp + 0.9), 0.15, IRON, 7); for (let i = 0; i < N; i++) { const a = y0 + (Hp - y0) * i / N, b = y0 + (Hp - y0) * (i + 1) / N, k1 = (k + 1) % 4; S.bar(at(k, a), at(k1, b), 0.06, i % 2 ? RED : IRON, 4); S.bar(at(k, a), at(k1, a), 0.06, IRON, 4); } }
  P.box(xM, Hp, back + 0.2, 1.7, 1.9, 1.7, RED); S.bar([xM, Hp, back + 0.6], [xM, Hp, zM + 0.55], 0.5, DARK, 14);
  for (const [x, z] of [[-5.5, -4.1], [5.9, -4], [-6.5, 3.5], [5.9, 3.5]]) { P.box(x, 0.16, z, 1.3, 0.3, 1.3, DARK); S.cyl(x, 0.3, z, 0.22, 0.4, STEEL, 10); S.bar([x, 0.6, z], [xM + Math.sign(x) * 1.0, 1.3, back + Math.sign(z) * 0.6], 0.17, RED, 7); S.bar([x, 0.7, z], [xM + Math.sign(x) * 0.95, 10.5, back + Math.sign(z) * 0.6], 0.14, IRON, 7); }
  // loading floor and its steps in front of the mast, handrails, booth
  P.box(-2, 0.6, 0.55, 5.1, 1.1, 3.1, PLATE); for (let i = 0; i < 6; i++) P.box(-2, 1.0 - i * 0.18, 2.25 + i * 0.27, 5.1, 0.06, 0.3, PLATE); for (const x of [-4.55, 0.55]) rail(S, [[x, 2.1], [x, -0.9]], 1.15, STEEL);
  P.box(-6.5, 0.45, 4.1, 3.9, 0.9, 1, PLATE); P.box(4.2, 0.45, 4.1, 7.2, 0.9, 1, PLATE); rail(S, [[0.7, 4.55], [7.8, 4.55]], 0.9, STEEL); booth(K, fb.plan(8.4, -2.1), ua, 1.8, 1.8, RED);
  gate(K, '2 Extreme', fb.plan(8.6, -4.05), ua, 2.4, RED);
  // the arm, upright at rest, and a gondola at each end; in motion it swings higher and higher in the plane of the
  // safety zone, and back to rest
  const arm = mover(K, fz(0, 0, Hp)), axis = fz(0, 1, 0).sub(fz(0, 0, 0)).normalize(), T = arm.P, rot = fz.rot, ax = V(Math.cos(rot), 0, -Math.sin(rot)), ay = V(Math.sin(rot), 0, Math.cos(rot));
  const A3 = (u, y, z) => ax.clone().multiplyScalar(u).addScaledVector(ay, z).setY(y), nA = K.lo ? 8 : 14;
  T.box(0, 0, 0, 1.7, 2.4, 1.0, YEL, rot);
  for (const s of [-1, 1]) {
    const w = (y) => 0.62 - 0.3 * y / L, cs = (k, y) => A3(q[k][0] * w(y), s * y, q[k][1] * w(y) * 0.62);
    for (let k = 0; k < 4; k++) { T.bar(cs(k, 1), cs(k, L - 0.9), 0.1, YEL, 6); for (let i = 0; i < nA; i++) { const a = 1 + (L - 1.9) * i / nA, b = 1 + (L - 1.9) * (i + 1) / nA; T.bar(cs(k, a), cs((k + 1) % 4, b), 0.045, i % 2 ? WHT : YEL, 4); } }
    if (!K.lo) for (let i = 0; i < 24; i++) { const p = A3(0, s * (1.4 + i * 0.72), 0.45); T.ball(p.x, p.y, p.z, 0.07, 0.07, 0.07, BULB, 5); }
    // the gondola: two rows of seats back to back on a turning frame
    const g = new THREE.Matrix4().makeRotationY(rot), m = make((M) => { M.box(0, 0, 0, 2.7, 0.22, 0.5, RED); M.soft(0, 0.75, 0, 2.6, 1.3, 0.2, RED); M.cyl(0, 0.35, -0.8, 0.22, 1.6, STEEL, 10, 1, Math.PI / 2); for (const e of [-1, 1]) for (let i = 0; i < 4; i++) M.part(seatOf(BLU, true, K.lo), -0.93 + i * 0.62, -0.35, e * 0.42, e > 0 ? -Math.PI / 2 : Math.PI / 2); for (const x of [-1.38, 1.38]) M.slab([[-0.75, -0.2], [0.75, -0.2], [0.5, 1.2], [0, 1.45], [-0.5, 1.2]], 0.08, x, 0, 0, YEL, Math.PI / 2); });
    void g; T.part(m, 0, s * L - 0.5, 0, rot);
  }
  arm.anim = (W, t) => {
    const u = cycle(t, 70, 33), a = u < 12 ? 0 : u < 30 ? smooth((u - 12) / 18) : u < 52 ? 1 : u < 64 ? 1 - smooth((u - 52) / 12) : 0;
    W.group.quaternion.setFromAxisAngle(axis, a * 2.6 * Math.sin((u - 12) * 2 * Math.PI / 8.5));
  };
  return {
    c: [47.7, 83.78], r: 23, low: true, noFence: true,   // the zone strip reaches 1.3 m into P41
    fp: [[[-9.6, -4.63], [9.6, -4.63], [9.6, 4.63], [-9.6, 4.63]].map(([u, v]) => fb.plan(u, v))],
    tall: [[fb(xM, -back, 0.8), fb(xM, -back, Hp + 1), 1.3], [fz(0, 0, Hp - L - 1), fz(0, 0, Hp + L + 1), 1.9]],
  };
}

// Baby Aviator: 20 x 20 m, H = 6.7 m; the drawing draws the track line, the frame of posts and arms that carries it and,
// on its east side, the raised loading floor with four planes, its steps and a square tower. A monorail with the planes
// hanging under it.
function baby(K) {
  const line = rideOf('babyaviator').pls[244].slice(0, -1), { f, P, S } = site(K, [-59.48, 3.11], 132 * D2), in_ = f.plan(10, -4.6);
  barriers(K, [[-10, -10], [10, -10], [10, 10], [-10, 10]].map(([u, v]) => f.plan(u, v)), true, [[in_, 1.9]]); gate(K, 'Baby Aviator', in_, f.rot + Math.PI, 2.6, BLU);
  const FL = 2.0, HT = 5.35, R = resample(line, true, 0.5), n = R.pts.length, Q = [], U = [], up = V(0, 1, 0);
  // local plan of each point; the track stays level by the floor and rolls gently elsewhere
  R.pts.forEach((p, i) => { const s = R.s[i] / R.L * TAU, d = [p[0] + 59.48, p[1] - 3.11], a = 132 * D2, u = d[0] * Math.cos(a) + d[1] * Math.sin(a), k = Math.min(1, Math.max(0, (3.2 - u) / 3)); Q.push(W3(p, HT + k * (0.35 + 0.45 * Math.sin(s * 3)))); U.push(up); });
  const S0 = new (P.constructor)(K.steel), ORG2 = col(0xe88a2a);
  for (let i = 0; i < n; i++) {   // a box beam with a running flange below
    const a = Q[i], b = Q[(i + 1) % n]; S0.bar(a, b, 0.15, ORG2, 4); if (!K.lo || i % 2 === 0) S0.bar(a.clone().setY(a.y - 0.2), (K.lo ? Q[(i + 2) % n] : b).clone().setY(b.y - 0.2), 0.05, DARK, 4);
  }
  const near = (u, v) => { const p = f(u, v); let bi = 0, bd = Infinity; Q.forEach((q, i) => { const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2; if (d < bd) { bd = d; bi = i; } }); return Q[bi]; };
  // the drawn posts, the beams between them and the arms out to the track
  const T = 6.05, posts = { a: [-4.8, 6.3], b: [2.5, 6.3], c: [-0.8, 3.2], d: [-4.8, 0], e: [-0.8, -3.2], g: [-4.8, -6.2], h: [2.5, -6.2], i: [3.6, 6.5], j: [3.6, -6.5] };
  for (const [u, v] of Object.values(posts)) { S.bar([u, 0, -v], [u, T, -v], 0.13, BLU, 8); P.box(u, 0.07, -v, 0.7, 0.14, 0.7, col(0x9b9a94)); P.cyl(u, T, -v, 0.19, 0.12, YEL, 8); }
  for (const [a, b] of ['ab', 'ad', 'dg', 'gh', 'ac', 'cb', 'cd', 'de', 'eg', 'eh', 'ce', 'bi', 'hj']) { const [p, q] = [posts[a], posts[b]]; S.bar([p[0], T - 0.1, -p[1]], [q[0], T - 0.1, -q[1]], 0.075, BLU, 6); if (Math.abs(p[0] - q[0]) < 0.1 || Math.abs(p[1] - q[1]) < 0.1) S.bar([p[0], T - 0.75, -p[1]], [q[0], T - 0.75, -q[1]], 0.05, BLU, 5); }
  for (const [a, u, v] of [['a', -4.8, 8.6], ['a', -7.1, 6.3], ['b', 2.5, 8.6], ['c', -2.8, 3.2], ['c', 1.4, 3.1], ['c', -0.7, 5.3], ['d', -7.1, 0], ['d', -2.7, 0.1], ['e', 1.4, -3.1], ['e', -0.7, -5.2], ['g', -4.8, -8.6], ['g', -7.1, -6.1], ['g', -4.5, -4.1], ['h', 2.5, -8.6], ['i', 4.7, 6], ['i', 4.7, 2.5], ['j', 4.7, -6], ['j', 4.7, -2.5]]) {
    const p = posts[a], t = near(u, v), w = f(p[0], p[1], T - 0.1); S0.bar(w, V(t.x, T - 0.1, t.z), 0.085, BLU, 6); S0.bar(V(t.x, T - 0.05, t.z), t, 0.08, BLU, 6); S0.bar(f(p[0], p[1], T - 1.1), w.clone().lerp(V(t.x, T - 0.1, t.z), 0.6), 0.045, BLU, 5);
  }
  // loading floor, the steps at both ends, and the tower with its windsock
  P.box(6.75, FL - 0.06, 0.4, 1.7, 0.12, 14.2, PLATE); P.box(3.75, FL - 0.06, 0, 0.5, 0.12, 13, PLATE); P.box(5.93, FL + 0.008, 0.4, 0.14, 0.02, 14, YEL); for (const x of [6.1, 7.5]) for (let i = 0; i < 6; i++) S.bar([x, 0, -6.4 + i * 2.7], [x, FL, -6.4 + i * 2.7], 0.05, STEEL, 5);
  P.box(7.62, FL - 0.35, 0.4, 0.05, 0.6, 14.2, BLU); rail(S, [[7.55, 3.9], [7.55, -6.6], [6, -6.6]], FL, STEEL); steps(P, S, 7.6 + 0.29 * 12, 4.7, 1.3, FL, Math.PI); void in_;
  P.box(7.7, 1.9, 7.4, 1.9, 3.8, 1.9, CREAM); P.box(7.7, 3.95, 7.4, 2.6, 0.18, 2.6, BLU); P.box(7.7, 4.6, 7.4, 2.0, 1.1, 2.0, col(0x35505c)); for (const x of [-1, 1]) for (const z of [-1, 1]) P.box(7.7 + x, 4.6, 7.4 + z, 0.1, 1.15, 0.1, CREAM); P.cyl(7.7, 5.15, 7.4, 1.7, 0.5, RED, 4, 0.3); S.bar([7.7, 5.6, 7.4], [7.7, 6.7, 7.4], 0.03, STEEL, 5); P.cyl(7.72, 6.5, 7.4, 0.16, 0.8, ORG, 8, 0.5, 0, -1.35);
  // ground: a painted runway and a lawn under the track
  P.box(-1.4, 0.03, 0, 15.4, 0.06, 19, col(0x5f8a48)); P.box(-4.8, 0.075, 0, 1.4, 0.03, 15, col(0x4b5257)); for (let i = 0; i < 9; i++) P.box(-4.8, 0.095, -6.4 + i * 1.6, 0.1, 0.01, 0.8, WHT);
  const plane = (c1, c2) => make((m) => {   // hangs from the beam at y = 0: hanger, body with four seats, wings, tail, propeller
    m.box(0, -0.16, 0, 0.9, 0.24, 0.36, DARK); m.bar([0.32, -0.25, 0], [0.2, -1.75, 0], 0.045, STEEL, 6); m.bar([-0.32, -0.25, 0], [-0.24, -1.75, 0], 0.045, STEEL, 6);
    const y = -2.55;
    const nose = new THREE.LatheGeometry([[0.001, -1.15], [0.14, -1.1], [0.32, -0.7], [0.47, 0], [0.47, 0.5], [0.4, 0.92], [0.24, 1.1], [0.001, 1.14]].map(([r, h]) => new THREE.Vector2(r, h)), K.lo ? 10 : 16); nose.rotateZ(-Math.PI / 2); m.put(nose, 0, y, 0, 1, 0.92, 1, c1); nose.dispose();
    for (const x of [-0.42, 0.28]) { m.ball(x, y + 0.38, 0, 0.31, 0.12, 0.36, DARK, 10); m.box(x - 0.24, y + 0.58, 0, 0.09, 0.42, 0.66, c2, 0, 0, 0.12); } m.box(0.62, y + 0.55, 0, 0.03, 0.24, 0.5, col(0x9fd0de), 0, 0, 0.45);
    for (const h of [-0.12, 0.98]) m.soft(0.16, y + h, 0, 0.56, 0.07, 2.3, c2); for (const s of [-1, 1]) for (const x of [0.0, 0.32]) m.bar([x, y - 0.1, s * 0.82], [x, y + 0.96, s * 0.82], 0.022, CREAM, 4);
    m.soft(-1.0, y + 0.12, 0, 0.34, 0.05, 0.95, c2); m.slab([[-1.22, 0.1], [-0.86, 0.1], [-1.02, 0.56], [-1.24, 0.56]], 0.05, 0, y, 0, c2);
    m.cyl(1.1, y, 0, 0.09, 0.14, GOLD, 8, 0.3, 0, -Math.PI / 2); for (const a of [0.4, 0.4 + Math.PI / 2]) m.box(1.17, y, 0, 0.025, 0.95, 0.1, CREAM, 0, a);
    for (const s of [-1, 1]) { m.bar([0.4, y - 0.36, s * 0.2], [0.45, y - 0.62, s * 0.34], 0.025, STEEL, 4); m.cyl(0.45, y - 0.62, s * 0.36 - 0.04, 0.12, 0.08, RUBBER, 10, 1, Math.PI / 2); }
  });
  const st = near(4.8, 5), i0 = Q.indexOf(st), RN = runner(Q, U, i0), geo = [plane(RED, YEL), plane(BLU, WHT), plane(YEL, RED), plane(GRN, CREAM)], N = 6, W = [];
  for (let i = 0; i < N; i++) { const M = mover(K, V(0, 0, 0)); M.P.part(geo[i % 4], 0, 0, 0); W.push(M); }
  const st1 = { s: 0, wait: 5 };
  // drawn standing about 2.9 m apart along the floor; they go round at a walking-to-jogging pace, once a turn
  W[0].anim = (w, t, dt) => {
    if (st1.wait > 0) st1.wait -= dt; else { const left = RN.L - (st1.s % RN.L), v = Math.min(2.6, 0.5 + left * 0.35, 0.5 + (st1.s % RN.L) * 0.35 + 0.1), s1 = st1.s + v * dt; if (Math.floor(s1 / RN.L) > Math.floor(st1.s / RN.L)) { st1.s = 0; st1.wait = 12; } else st1.s = s1; }
    W.forEach((M, i) => { const p = RN.at(st1.s + (i - 1) * 2.9), k = st1.wait > 0 ? 0 : 1; M.group.position.copy(p); M.group.rotation.set(0.05 * k * Math.sin(t * 1.4 + i), Math.atan2(-RN.t.z, RN.t.x), 0, 'YXZ'); });
  };
  return { c: [-59.48, 3.11], r: 14 };
}

export const RIDE_BUILDERS = { endeavor, spin: spinDrop, turbine, breakdance, drop: dropTower, fig8: figure8, dumbo, marco: marcoPolo, extreme, baby };
