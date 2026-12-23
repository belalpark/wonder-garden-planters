// The kiosks, the game booths, and what stands round the food stands. From the drawing: every footprint, kind and name.
// From the site photos of 20 Dec 2026: the food stands (upload 7825a418: green boxes, a gold band with an eight-sided
// sign, two wall lamps, a window narrower at its top, a long counter on curved brackets), the picnic tables and queue
// posts in front of them, and one game booth in the background of 6b0fc067 (teal posts, a flowered sign above the front).
// The retail and ticket kiosks are not in any photo: they are taken to be of the food stands' family. Shop names are
// left out.
import * as THREE from 'three';
import G from '../data/garden.js?v=560248f2fa';
import { ORIGIN } from './const.js?v=560248f2fa';
import { pointInPoly } from './geo.js?v=560248f2fa';
import { V, W3, col, frame, site, Maker, make, picture, shade, RED, YEL, BLU, WHT, TEAL, CREAM, DARK, GOLD, RUBBER, STEEL, GREEN_BOX, TRIM, BULB, WOODC, BRIGHT } from './ride_kit.js?v=560248f2fa';

// kiosks and game booths: sizes written in their blocks; heights are estimates
export const STAND_KIND = { retail: { size: '4 × 4', h: 3.4 }, fb: { size: '5 × 5', h: 3.6 }, ticket: { size: '3 × 3', h: 3 }, game: { h: 3.4 } };

const shape = (pts, depth) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }); };
const eight = (w, h, c) => [[-w / 2 + c, -h / 2], [w / 2 - c, -h / 2], [w / 2, -h / 2 + c], [w / 2, h / 2 - c], [w / 2 - c, h / 2], [-w / 2 + c, h / 2], [-w / 2, h / 2 - c], [-w / 2, -h / 2 + c]];
const bracket = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0.1, 0.03), V(0, 0.65, 0.05), V(0, 0.92, 0.14), V(0, 1.08, 0.36)]), 8, 0.035, 5);
const FOOD_MID = [82.35, 57.45], GLASS = col(0x1b2427), ROOF = col(0x174f3f);

// size, angle and front of a footprint. The front of a food stand looks to the middle of the ring; the others open on
// the side with the most free walkway in front of it and, among equal sides, away from the nearest planter.
// K.keepOut: the fenced ground of the rides.
function facing(fp, kind, keepOut = []) {
  const cx = fp.reduce((a, p) => a + p[0], 0) / fp.length, cy = fp.reduce((a, p) => a + p[1], 0) / fp.length;
  const w = Math.hypot(fp[1][0] - fp[0][0], fp[1][1] - fp[0][1]), d = Math.hypot(fp[2][0] - fp[1][0], fp[2][1] - fp[1][1]), a = Math.atan2(fp[1][1] - fp[0][1], fp[1][0] - fp[0][0]);
  let to, best = 0;
  if (kind === 'fb') to = Math.atan2(FOOD_MID[1] - cy, FOOD_MID[0] - cx);
  else { let near = [cx, cy - 1], bd = Infinity; for (const pl of G.planters) { const b = pl.cen || pl.rep, q = Math.hypot(b[0] - cx, b[1] - cy); if (q < bd) { bd = q; near = b; } } to = Math.atan2(cy - near[1], cx - near[0]); }
  let k = Math.round((to - a) / (Math.PI / 2));
  if (kind !== 'fb') {
    const others = [...G.kiosks, ...G.games].map((o) => o.fp).filter((o) => o !== fp).concat(G.planters.map((pl) => pl.outer), keepOut); let bs = -1;
    for (const j of [0, 1, -1, 2].map((e) => k + e)) {
      const t = a + j * Math.PI / 2, W = j % 2 ? w : d, D = j % 2 ? d : w, c = Math.cos(t), s = Math.sin(t); let free = W > 3.5 && W < D - 0.5 ? -2 : 0;   // the short end of a long booth only if it is clearly better
      for (const n of [0.5, 1.2, 2.2, 3.5, 5]) for (const u of [-0.4, -0.2, 0, 0.2, 0.4]) { const x = cx + c * (D / 2 + n) - s * u * W, y = cy + s * (D / 2 + n) + c * u * W; if (y < 101 && !others.some((o) => pointInPoly(x, y, o))) free += n < 3 ? 1.5 : 1; }
      if (free > bs + 0.01) { bs = free; best = j; }
    }
    k = best;
  }
  const out = a + k * Math.PI / 2, W = k % 2 ? w : d, D = k % 2 ? d : w, c = Math.cos(out), s = Math.sin(out);
  // frame of the front: x to the right as seen from outside, z out of the wall, origin at the front's foot
  return { cx, cy, W, D, out, o: [cx + c * D / 2, cy + s * D / 2], rot: out + Math.PI / 2, dir: [c, s] };
}
const wallLamp = make((m) => { m.box(0, 0.16, 0.03, 0.09, 0.13, 0.06, RUBBER); m.box(0, 0.18, 0.12, 0.03, 0.03, 0.16, RUBBER); m.cyl(0, 0.09, 0.17, 0.105, 0.08, RUBBER, 6, 0.3); m.cyl(0, -0.13, 0.17, 0.055, 0.22, col(0xf6e2ae), 6, 1.6); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; m.bar([Math.cos(a) * 0.057, -0.13, 0.17 + Math.sin(a) * 0.057], [Math.cos(a) * 0.092, 0.09, 0.17 + Math.sin(a) * 0.092], 0.008, RUBBER, 3); } m.cyl(0, -0.17, 0.17, 0.065, 0.04, RUBBER, 6); });

function kiosk(K, fp, kind, h, code) {
  const F = facing(fp, kind, K.keepOut), { P, A } = site(K, F.o, F.rot), { W, D } = F, food = kind === 'fb', tick = kind === 'ticket', w = W - 0.1, zc = -D / 2;
  // body: a green box on a dark plinth, flat top with a drip edge; panel seams and a service door at the back
  P.box(0, h / 2, zc, w, h, D - 0.1, GREEN_BOX); P.box(0, 0.06, zc, w + 0.04, 0.12, D - 0.06, shade(GREEN_BOX, 0.45));
  P.box(0, h + 0.02, zc, W, 0.07, D, ROOF); P.box(0, h - 0.06, zc, w + 0.05, 0.05, D - 0.05, ROOF);
  for (const s of [-1, 1]) { P.box(s * w / 2, h / 2, -0.05, 0.07, h, 0.07, shade(GREEN_BOX, 0.85)); P.box(s * w / 2, h / 2, -D + 0.05, 0.07, h, 0.07, shade(GREEN_BOX, 0.85)); if (!K.lo) for (let i = 1; i < 4; i++) P.box(s * (w / 2 + 0.004), h / 2, -D * i / 4, 0.012, h - 0.3, 0.03, ROOF); }
  P.box(-w * 0.22, 1.08, -D + 0.04, 0.95, 2.05, 0.05, shade(GREEN_BOX, 0.8)); P.box(-w * 0.22 + 0.36, 1.05, -D + 0.005, 0.05, 0.16, 0.05, STEEL);
  P.box(w * 0.24, h - 0.75, -D + 0.02, 0.8, 0.55, 0.34, col(0xd6d8d6)); P.cyl(w * 0.24, h - 0.75, -D - 0.17, 0.21, 0.02, DARK, 14, 1, Math.PI / 2);   // air conditioner
  // front: the gold band, the sign and its lamps
  const yb = h - 0.72 * (tick ? 0.8 : 1), sw = Math.min(2.9, W * (tick ? 0.78 : 0.62)), sh = tick ? 0.74 : 0.98;
  P.box(0, yb, 0, W, 0.34, 0.08, TRIM); for (const s of [-1, 1]) P.box(s * (w / 2 + 0.02), yb, -0.3, 0.06, 0.34, 0.6, TRIM);
  P.put(shape(eight(sw, sh, 0.26), 0.12), 0, yb, 0, 1, 1, 1, TRIM); P.put(shape(eight(sw - 0.26, sh - 0.24, 0.2), 0.15), 0, yb, 0, 1, 1, 1, CREAM);
  if (!food) picture(A, tick ? 'TICKETS' : 'SHOP', 0, yb, 0.156, sw - 0.42, sh - 0.36); else { P.box(0, yb, 0.155, sw * 0.5, 0.05, 0.012, TRIM); P.ball(0, yb + 0.16, 0.155, 0.1, 0.1, 0.02, TRIM, 10); P.box(0, yb - 0.17, 0.155, sw * 0.32, 0.03, 0.012, TRIM); }
  for (const s of [-1, 1]) P.part(wallLamp, s * (sw / 2 + (W - sw) / 4), yb, 0.04);
  if (kind === 'retail') {
    // an open shop front: folded-back doors, shelves of goods behind the glass line, a striped awning, two planters
    const ow = W * 0.72, y1 = h - 1.35;
    P.box(0, y1 / 2 + 0.1, -0.01, ow + 0.16, y1 + 0.1, 0.06, TRIM); P.box(0, y1 / 2 + 0.1, 0.015, ow, y1, 0.05, GLASS);
    picture(A, 'prizes', 0, y1 / 2 + 0.42, 0.048, ow - 0.1, y1 - 0.72, 0, { tint: col(0xd9d2c4) }); P.box(0, 0.62, 0.25, ow, 0.07, 0.62, WOODC); P.box(0, 0.33, 0.22, ow - 0.1, 0.55, 0.5, shade(GREEN_BOX, 0.85)); P.box(0, 0.33, 0.475, ow - 0.4, 0.34, 0.01, TRIM);
    for (let i = 0; i < 9; i++) P.soft(-ow / 2 + 0.25 + i * (ow - 0.5) / 8, 0.75, 0.3 + 0.1 * (i % 2), 0.2, 0.18 + 0.05 * (i % 3), 0.18, BRIGHT[(i * 3 + (code ? code.charCodeAt(code.length - 1) : 0)) % 8], i);
    awning(P, 0, y1 + 0.18, 0.02, ow + 0.3, 0.85, 0.36, GREEN_BOX, CREAM);
    for (const s of [-1, 1]) { const x = s * (W / 2 - 0.28); P.cyl(x, 0, 0.32, 0.17, 0.42, TRIM, 10, 1.25); P.ball(x, 0.66, 0.32, 0.27, 0.27, 0.27, col(0x3c6b32), 9); for (let i = 0; i < 7; i++) { const a = i * 0.9; P.ball(x + Math.cos(a) * 0.2, 0.68 + 0.13 * Math.sin(i * 2.1), 0.32 + Math.sin(a) * 0.2, 0.055, 0.055, 0.055, i % 2 ? col(0xe06a95) : WHT, 6); } }
  } else {
    // a serving window narrower at its top, its sashes and menu board, a counter on curved gold brackets
    const ww = Math.min(1.5, W * 0.3), win = (k, d, c, z) => P.put(shape([[-ww * k, 1.22], [ww * k, 1.22], [ww * k * 0.88, 2.3 - (tick ? 0.16 : 0)], [-ww * k * 0.88, 2.3 - (tick ? 0.16 : 0)]], d), 0, 0, z, 1, 1, 1, c);
    win(1.05, 0.03, shade(GREEN_BOX, 0.7), 0); win(1, 0.045, GLASS, 0); picture(A, 'menu', 0, 1.72, 0.055, ww * 1.72, 0.92, 0, { tint: col(0xe8e4da) });
    for (const x of [-0.3, 0.3]) P.box(x * ww, 1.74, 0.06, 0.045, 1.0, 0.03, col(0x2b3032));
    P.box(0, 1.13, 0.24, W + 0.16, 0.06, 0.5, GREEN_BOX); P.box(0, 1.13, 0.5, W + 0.18, 0.08, 0.03, TRIM); P.box(0, 1.05, 0.02, W, 0.07, 0.05, TRIM);
    for (const x of [-W * 0.24, W * 0.24]) P.put(bracket, x, 0, 0, 1, 1, 1, TRIM);
    if (tick) for (const x of [-0.34, 0.34]) { P.box(x, 1.5, 0.1, 0.05, 0.6, 0.12, STEEL); P.cyl(x * 2, 1.17, 0.26, 0.05, 0.12, BULB, 8); }
    else for (let i = 0; i < 4; i++) P.cyl(-W * 0.34 + i * 0.13, 1.16, 0.3, 0.045, 0.2, [RED, YEL, CREAM, shade(GREEN_BOX, 1.4)][i], 8);
  }
  return { c: [F.cx, F.cy], r: Math.max(W, D) * 0.7, h, front: F.o, out: F.dir, width: W };
}

// a striped awning, sloping out of the wall: x centre, y at the wall, depth d, fall f, with a scalloped hem
function awning(P, x, y, z, w, d, f, a, b) {
  const n = Math.max(4, Math.round(w / 0.3) | 1), t = Math.atan2(f, d), L = Math.hypot(d, f), s = w / n;
  const hem = new THREE.CircleGeometry(s / 2, 8, Math.PI, Math.PI); hem.rotateX(0);
  for (let i = 0; i < n; i++) { const c = i % 2 ? b : a, u = x - w / 2 + (i + 0.5) * s; P.box(u, y - f / 2, z + d / 2, s, 0.03, L, c, 0, t); P.box(u, y - f - 0.05, z + d, s, 0.1, 0.02, c); P.put(hem, u, y - f - 0.1, z + d + 0.011, 1, 1, 1, c); }
  hem.dispose(); for (const e of [-1, 1]) P.bar([x + e * w / 2, y - f, z + d], [x + e * w / 2, y - f - 0.35, z], 0.018, STEEL, 5);
}

// a game booth: teal posts at the corners, back and side walls, a counter, prizes at the back, a striped awning, a
// lit sign with the drawing's name, and the game itself
function game(K, fp, name, h, accent, gi) {
  const F = facing(fp, 'game', K.keepOut), { P, S, A } = site(K, F.o, F.rot), { W, D } = F, zc = -D / 2, H = h - 0.55, wall = col(0xf2e9d8);
  P.box(0, 0.07, zc, W + 0.1, 0.14, D + 0.1, col(0x5b8a47)); P.box(0, 0.15, zc, W - 0.1, 0.03, D - 0.1, WOODC);
  P.box(0, H / 2, -D + 0.06, W - 0.1, H, 0.1, wall); for (const s of [-1, 1]) { P.box(s * (W / 2 - 0.06), H / 2, zc - 0.25, 0.09, H, D - 0.7, wall); }
  // broad stripes on the outside of the back and side walls
  { const n = Math.round(W / 0.55) | 1, sw = (W - 0.4) / n; for (let i = 0; i < n; i += 2) P.box(-(W - 0.4) / 2 + (i + 0.5) * sw, H / 2 + 0.1, -D + 0.004, sw, H - 0.25, 0.012, accent); const m = Math.round(D / 0.55) | 1, sd = (D - 0.75) / m; for (const s of [-1, 1]) for (let i = 1; i < m; i += 2) P.box(s * (W / 2 - 0.012), H / 2 + 0.1, zc - 0.25 - (D - 0.75) / 2 + (i + 0.5) * sd, 0.012, H - 0.25, sd, accent); }
  for (const x of [-1, 1]) for (const z of [-0.09, -D + 0.09]) { P.box(x * (W / 2 - 0.09), H / 2, z, 0.2, H, 0.2, TEAL); P.box(x * (W / 2 - 0.09), 0.22, z, 0.28, 0.3, 0.28, shade(TEAL, 0.75)); P.box(x * (W / 2 - 0.09), H - 0.1, z, 0.27, 0.16, 0.27, GOLD); }
  // roof: low hip of accent and cream, bulbs on its edge
  P.box(0, H + 0.06, zc, W + 0.3, 0.14, D + 0.3, accent); P.box(0, H + 0.15, zc, W + 0.36, 0.05, D + 0.36, GOLD);
  const hip = new THREE.CylinderGeometry(0.22, 1, 1, 4, 1); hip.rotateY(Math.PI / 4); P.put(hip, 0, H + 0.42, zc, (W + 0.2) * 0.707, 0.5, (D + 0.2) * 0.707, accent); hip.dispose();
  const nb = K.lo ? 8 : 18; for (let i = 0; i <= nb; i++) P.ball(-W / 2 + W * i / nb, H + 0.07, 0.17, 0.045, 0.045, 0.045, BULB, 5);
  // counter
  P.box(0, 0.56, -0.3, W - 0.4, 0.9, 0.42, accent); P.box(0, 1.04, -0.28, W - 0.36, 0.07, 0.56, WOODC); for (let i = 0; i < 7; i++) P.box(-(W - 0.8) / 2 + i * (W - 0.8) / 6, 0.56, -0.085, 0.16, 0.7, 0.015, CREAM);
  // prizes: painted rows on the back wall, big toys on the side shelves and hanging from the front beam
  picture(A, 'prizes', 0, 1.9, -D + 0.13, W - 0.36, 1.5); picture(A, 'shelf', 0, 0.8, -D + 0.14, W - 0.36, 0.62);
  for (const s of [-1, 1]) picture(A, 'prizes', s * (W / 2 - 0.115), 1.75, zc - 0.3, D - 1.2, 1.35, -s * Math.PI / 2);
  for (let i = 0; i < 6; i++) toy(P, -W / 2 + 0.5 + i * (W - 1) / 5, H - 0.62, -0.42, 0.17, BRIGHT[(i * 5 + gi) % 8]);
  awning(P, 0, H - 0.02, 0.02, W + 0.1, 0.95, 0.34, accent, CREAM);
  // the sign, with a flowered crest
  const sw = Math.min(W * 0.78, 3.4), sy = h + 0.32; P.box(0, sy, 0.1, sw + 0.12, sw / 2 * 0.62 + 0.1, 0.12, GOLD); picture(A, name, 0, sy, 0.166, sw, sw / 2 * 0.62); for (const s of [-1, 1]) { P.bar([s * sw * 0.36, H, 0.05], [s * sw * 0.36, sy - 0.2, 0.05], 0.05, TEAL, 6); for (let i = 0; i < 5; i++) P.ball(s * (sw / 2 + 0.05), sy - 0.3 + i * 0.16, 0.14, 0.13, 0.12, 0.1, [col(0xe06a95), CREAM, col(0xf0a04b), col(0x3c6b32), col(0xe06a95)][i], 7); }
  // the game
  const mid = zc - 0.1;
  if (name === 'Hook a Duck') { P.cyl(0, 0.16, mid, 1.15, 0.75, accent, 24); P.cyl(0, 0.9, mid, 1.08, 0.03, col(0x3fb0d0), 24); P.ring(0, 0.93, mid, 1.12, 0.06, CREAM, 24, 5); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, r = i % 2 ? 0.85 : 0.5; P.ball(Math.cos(a) * r, 0.99, mid + Math.sin(a) * r, 0.12, 0.08, 0.09, YEL, 7, a); P.ball(Math.cos(a) * r + 0.08 * Math.cos(a), 1.09, mid + Math.sin(a) * r, 0.055, 0.055, 0.055, YEL, 6); } }
  else if (name === 'Spin the Wheel') { const y = 1.75, z = -D + 0.55; for (let i = 0; i < 12; i++) { const g = new THREE.CircleGeometry(0.95, 3, i / 12 * Math.PI * 2, Math.PI / 6); P.put(g, 0, y, z, 1, 1, 1, BRIGHT[i % 8]); g.dispose(); } P.ring(0, y, z, 0.96, 0.06, GOLD, 28, 6, 0); P.ball(0, y, z + 0.04, 0.13, 0.13, 0.08, CREAM, 10); P.slab([[-0.08, 0], [0.08, 0], [0, -0.24]], 0.04, 0, y + 1.16, z + 0.04, RED); S.bar([0, 0.15, z - 0.1], [0, y, z - 0.08], 0.07, STEEL, 6); }
  else if (name === 'Down the Clown' || name === 'Pyramid Smash') for (const x of name === 'Pyramid Smash' ? [-1.5, 0, 1.5] : [-1.2, 0, 1.2]) { P.box(x, 0.62, -D + 0.75, 0.95, 0.95, 0.5, shade(accent, 0.8)); for (let r = 0; r < 3; r++) for (let q = 0; q < 3 - r; q++) name === 'Pyramid Smash' ? P.cyl(x + (q - (2 - r) / 2) * 0.24, 1.1 + r * 0.27, -D + 0.75, 0.1, 0.26, r % 2 ? RED : STEEL, 10) : (r < 2 && P.ball(x + (q - (2 - r) / 2) * 0.3, 1.26 + r * 0.32, -D + 0.75, 0.12, 0.17, 0.1, r ? RED : WHT, 8)); }
  else for (let i = 0; i < 4; i++) { const x = -W / 2 + 0.8 + i * (W - 1.6) / 3; P.box(x, 1.2, -D + 0.7, 0.55, 0.55, 0.06, i % 2 ? RED : BLU); P.ring(x, 1.2, -D + 0.75, 0.17, 0.03, CREAM, 16, 5, 0); P.ball(x, 1.2, -D + 0.74, 0.08, 0.08, 0.02, YEL, 8); P.bar([x, 0.15, -D + 0.7], [x, 0.95, -D + 0.7], 0.04, STEEL, 5); }
  return { c: [F.cx, F.cy], r: Math.max(W, D) * 0.7, h, front: F.o, out: F.dir, width: W };
}
function toy(P, x, y, z, r, c) { P.ball(x, y, z, r * 0.85, r, r * 0.75, c, 8); P.ball(x, y + r * 1.35, z, r * 0.72, r * 0.68, r * 0.66, c, 8); P.ball(x, y - r * 0.05, z + r * 0.45, r * 0.5, r * 0.6, r * 0.36, CREAM, 7); for (const s of [-1, 1]) { P.ball(x + s * r * 0.55, y + r * 1.9, z, r * 0.28, r * 0.28, r * 0.16, c, 6); P.ball(x + s * r * 0.85, y + r * 0.2, z + r * 0.2, r * 0.28, r * 0.5, r * 0.28, c, 6); P.ball(x + s * r * 0.45, y - r * 0.9, z + r * 0.4, r * 0.3, r * 0.3, r * 0.45, c, 6); } }

export const stand = (K, fp, kind, o = {}) => (kind === 'game' ? game(K, fp, o.name, STAND_KIND.game.h, o.accent, o.i || 0) : kiosk(K, fp, kind, STAND_KIND[kind].h, o.code));

// What the same photo shows in front of the food stands: picnic tables of brown wood, and short queue lanes of black
// posts with belts. The drawing has neither, so how many there are and where they stand is an estimate.
const WOOD = [col(0x8f5a37), col(0x9b6540), col(0x84502f)], POSTC = col(0x1a1b1d);
let _table = null;
export function picnicTable(K, c, a) {
  _table ||= make((m) => {
    const L = 1.8;
    for (let i = 0; i < 5; i++) m.box(0, 0.74, -0.3 + i * 0.15, L, 0.04, 0.135, WOOD[i % 3]);
    for (const v of [-0.68, 0.68]) for (const e of [-0.075, 0.075]) m.box(0, 0.44, v + e, L, 0.04, 0.135, WOOD[e > 0 ? 1 : 2]);
    for (const u of [-0.62, 0.62]) { for (const v of [-1, 1]) m.bar([u, 0, v * 0.72], [u, 0.72, v * 0.26], 0.045, WOOD[0], 4); m.bar([u, 0.4, -0.78], [u, 0.4, 0.78], 0.04, WOOD[2], 4); m.bar([u, 0.7, -0.36], [u, 0.7, 0.36], 0.035, WOOD[2], 4); }
  });
  const f = frame(c, a); new Maker(K.paint, f.M).part(_table, 0, 0, 0);
  return [[-0.9, -0.8], [0.9, -0.8], [0.9, 0.8], [-0.9, 0.8]].map(([u, v]) => { const p = f(u, v); return [p.x + ORIGIN[0], ORIGIN[1] - p.z]; });
}
export function queueLane(K, s) {
  const r = [-s.out[1], s.out[0]], at = (u, n) => [s.front[0] + r[0] * u + s.out[0] * n, s.front[1] + r[1] * u + s.out[1] * n], S = new Maker(K.steel);
  for (const u of [0.7, 1.75]) for (let i = 0; i < 3; i++) {
    const p = W3(at(u, 1.1 + i * 1.3));
    S.cyl(p.x, 0, p.z, 0.16, 0.025, POSTC, 10); S.cyl(p.x, 0, p.z, 0.03, 0.95, POSTC, 8); S.cyl(p.x, 0.85, p.z, 0.042, 0.1, POSTC, 8);
    if (i) { const q = W3(at(u, 1.1 + (i - 1) * 1.3)), rot = Math.atan2(-(q.z - p.z), q.x - p.x); S.box((p.x + q.x) / 2, 0.89, (p.z + q.z) / 2, 1.28, 0.05, 0.006, POSTC, rot); }
  }
}

// The strings of lights the drawing draws in four arcs between the food stands: each from the front corner of one stand
// to a lamp post inside the ring and on to a corner of the stand two places along. Height and sag are estimates.
export function stringLights(K, stands) {
  const S = new Maker(K.steel), P = new Maker(K.paint), H = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const posts = G.poles.filter((p) => p.k === 'p4' && H(p.p, FOOD_MID) < 17 && !G.planters.some((pl) => pointInPoly(p.p[0], p.p[1], pl.outer)));
  for (const { p } of posts) {
    const near = stands.slice().sort((a, b) => H(a.c, p) - H(b.c, p)).slice(0, 3), mid = near[0];
    for (const s of near.slice(1)) {
      const r = [-s.out[1], s.out[0]], cs = [-1, 1].map((e) => [s.front[0] + r[0] * e * s.width * 0.48, s.front[1] + r[1] * e * s.width * 0.48]), c = H(cs[0], mid.c) < H(cs[1], mid.c) ? cs[0] : cs[1];
      const a = W3(c, s.h - 0.02), b = W3(p, 3.44), n = K.lo ? 8 : 14, at = (t) => { const q = a.clone().lerp(b, t); q.y -= 0.55 * 4 * t * (1 - t); return q; };
      for (let i = 0; i < n; i++) { const u = at(i / n), v = at((i + 1) / n); S.bar(u, v, 0.012, RUBBER, 3); const m = at((i + 0.5) / n); P.cyl(m.x, m.y - 0.07, m.z, 0.022, 0.06, RUBBER, 5); P.ball(m.x, m.y - 0.12, m.z, 0.052, 0.065, 0.052, BULB, K.lo ? 5 : 7); }
    }
  }
}
