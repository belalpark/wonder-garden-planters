// The rest of the as-built drawing around the planters, in 3D where the drawing puts it: the fourteen rides, the
// thirty kiosks, the seven game booths, and the towers and poles of the audio-visual and lighting system.
//
// From the drawing (WG-ASBUILT-00.dwg, ride, kiosk, game and AVL blocks): every position and outline, the fence
// and ride circles, the track lines of the coasters, the sizes written in the blocks, and the heights the ride
// blocks state (H=..). Not from the drawing: the form of each ride beyond its outline (a generic ride of the kind
// the linework shows), the colours (from site photos where they show them: orange supports and teal track on the
// large coasters, a red and white lattice drop tower, green kiosks, dark masts), the height profile of the tracks,
// and the heights the drawing leaves out, which are estimates; the card of each ride says which is which.
//
// The rides run: the parts that move on the real kind of ride (wheels, arms, gondolas, cups, trains) are built
// apart from the rest and turned or moved through an illustrative cycle of loading, running and stopping. The
// speeds and timings are not from the drawing or the operators.
import * as THREE from 'three';
import G from '../data/garden.js';
import { SOIL_TOP, ORIGIN, wx, wz, offsetRing } from './const.js';
import { MeshBatch } from './batch.js';
import { polyArea, pointInPoly, distToRing } from './geo.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const col = (h) => new THREE.Color(h);
const W3 = (p, y = 0) => V(wx(p[0]), y, wz(p[1]));            // plan point to world
const rideOf = (name) => G.rides.find((r) => r.name === name);

// ---------------- the rides: what the drawing says about each ----------------
// h: overall height in metres. src 'dwg': written in the ride block of the drawing; 'est': not in the drawing,
// estimated for the scene. size: what the block writes or draws for the ride's area.
export const RIDES = [
  { id: 'endeavor', name: 'Endeavor', h: 21, src: 'dwg', size: 'Ø 20', kind: 'tilt' },
  { id: 'spin', name: 'Spin & Drop', h: 9, src: 'est', size: 'Ø 8', kind: 'spin' },
  { id: 'pirate', name: 'Pirate Coaster', h: 6, src: 'dwg', size: '23.5 × 11.2', kind: 'family' },
  { id: 'turbine', name: 'Turbine', h: 6, src: 'est', size: '16.5 × 15.5', kind: 'round' },
  { id: 'breakdance', name: 'Breakdance', h: 9, src: 'dwg', size: 'Ø 23', kind: 'crosses' },
  { id: 'drop', name: 'Drop Tower', h: 80, src: 'dwg', size: '21.4 × 21.4', kind: 'drop' },
  { id: 'fig8', name: 'Figure 8', h: 5, src: 'dwg', size: '17 × 15', kind: 'cars' },
  { id: 'dumbo', name: 'Dumbo', h: 6, src: 'dwg', size: 'Ø 17', kind: 'arms' },
  { id: 'dloop', name: 'Double Loop coaster', h: 27, src: 'est', size: '80 × 32', kind: 'loops' },
  { id: 'energizer', name: 'Energizer', h: 22, src: 'dwg', size: '55 × 30', kind: 'coaster' },
  { id: 'marco', name: 'Marco Polo', h: 5, src: 'est', size: 'Ø 10', kind: 'cups' },
  { id: 'extreme', name: '2 Extreme', h: 55, src: 'dwg', size: '19.2 × 9.3', kind: 'arm' },
  { id: 'coco', name: 'Coco Beach', h: 6, src: 'est', size: '33 × 17', kind: 'family' },
  { id: 'baby', name: 'Baby Aviator', h: 6.7, src: 'dwg', size: '20 × 20', kind: 'kids' },
];
const DWG_NAME = { endeavor: 'Endeavor', spin: 'Spin & Drop', pirate: 'Pirate Coaster', turbine: 'Turbine', breakdance: 'Breakdance', drop: 'Drop Tower', fig8: 'Figure 8', dumbo: 'Dumbo', dloop: 'Double Loop coaster', energizer: 'Energizer', marco: 'marco polo', extreme: '2 Extreme', coco: 'coco beach', baby: 'babyaviator' };

// kiosks and game booths: sizes written in their blocks; heights are estimates
export const STAND_KIND = { retail: { size: '4 × 4', h: 3.4 }, fb: { size: '5 × 5', h: 3.6 }, ticket: { size: '3 × 3', h: 3 }, game: { h: 3.4 } };
const GAME_CODE = { HOOKADUCK: 'SG01', sinthewheel: 'SG03', sat3: 'SG', DOWNTHECLOWN: 'SG', sat02: 'SG', sat01: 'SG07', pyramid: 'SG08' };
const GAME_NAME = { HOOKADUCK: 'Hook a Duck', sinthewheel: 'Spin the Wheel', sat3: 'SAT 03', DOWNTHECLOWN: 'Down the Clown', sat02: 'SAT 02', sat01: 'SAT 01', pyramid: 'Pyramid Smash' };

// ---------------- shared pieces ----------------
const GB = new THREE.BoxGeometry(1, 1, 1);
const GC = new THREE.CylinderGeometry(1, 1, 1, 24, 1);
const GC8 = new THREE.CylinderGeometry(1, 1, 1, 8, 1);
const GS = new THREE.SphereGeometry(1, 14, 10);
const GH = new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2);   // a dome
const coneStripes = {};
function stripes(n) {   // a cone cut in n wedges, so each wedge can take its own colour
  if (!coneStripes[n]) coneStripes[n] = Array.from({ length: n }, (_, i) => new THREE.ConeGeometry(1, 1, Math.max(2, Math.round(32 / n)), 1, false, (i / n) * Math.PI * 2, Math.PI * 2 / n));
  return coneStripes[n];
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
function put(B, g, p, sx, sy, sz, c, rotY = 0, rx = 0, rz = 0) { _e.set(rx, rotY, rz, 'YXZ'); _q.setFromEuler(_e); _m.compose(p, _q, _s.set(sx, sy, sz)); B.add(g, _m, c); }
const box = (B, p, sx, sy, sz, c, rotY = 0) => put(B, GB, p, sx, sy, sz, c, rotY);
const cyl = (B, p, r, h, c, g = GC) => put(B, g, V(p.x, p.y + h / 2, p.z), r, h, r, c);
const bar = (B, a, b, r, c, n = 6) => B.bar(a, b, r, r, c, n);

// A moving part: drawn in world coordinates into batches of its own, then turned or moved about its pivot by
// anim(W, t, dt) each frame of the scene (t in seconds). parent: a moving part it rides on. shadow: whether it
// casts a shadow (the shadow map is not redrawn as parts move, so only parts that look alike in every position do).
function mover(K, pivot, o = {}) {
  const W = { paint: new MeshBatch(), steel: new MeshBatch(), pivot: pivot.clone(), parent: o.parent || null, anim: o.anim || null, shadow: !!o.shadow, state: { a: 0 }, group: null, rest: null };
  K.mov.push(W);
  return W;
}
const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const cycle = (t, P, off) => (((t + off) % P) + P) % P;
// a ride's running speed through its cycle of P seconds: still while loading, up over `ramp`, running, down
const running = (u, load, ramp, run) => (u < load ? 0 : u < load + ramp ? (u - load) / ramp : u < load + ramp + run ? 1 : u < load + 2 * ramp + run ? 1 - (u - load - ramp - run) / ramp : 0);

// a local frame on the plan: origin o (plan), angle a (radians, plan x towards plan y); f(u, v, y) is world
function frame(o, a) {
  const c = Math.cos(a), s = Math.sin(a);
  const f = (u, v, y = 0) => V(wx(o[0] + u * c - v * s), y, wz(o[1] + u * s + v * c));
  f.rot = a; f.o = o;
  return f;
}
const circle = (c, r, n = 48) => Array.from({ length: n }, (_, i) => [c[0] + Math.cos(i / n * Math.PI * 2) * r, c[1] + Math.sin(i / n * Math.PI * 2) * r]);

// a crowd fence along a plan line: posts about every 2 m, a top rail and a mid rail
const FENCE = col(0xb9bfc3);
let FENCES = null;   // while buildFair builds a ride: the closed fences it draws, its footprint for picking
function fence(B, pts, closed = true, h = 1.1, y0 = 0) {
  if (FENCES && closed) FENCES.push(pts);
  const n = pts.length, m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const a = pts[i], b = pts[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 0.05) continue;
    const k = Math.max(1, Math.round(L / 2));
    for (let j = 0; j < k; j++) { const t = j / k, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; bar(B, W3(p, y0), W3(p, y0 + h), 0.028, FENCE, 5); }
    bar(B, W3(a, y0 + h), W3(b, y0 + h), 0.024, FENCE, 5);
    bar(B, W3(a, y0 + h * 0.5), W3(b, y0 + h * 0.5), 0.016, FENCE, 4);
  }
}
// a raised round deck with a darker skirt
function deck(B, c, r, h, top = col(0x8f989d), side = col(0x4a5257)) {
  cyl(B, W3(c), r, h - 0.06, side);
  cyl(B, W3(c, h - 0.06), r * 1.004, 0.06, top);
}
// a striped canopy cone: base radius r at height y, apex at y + h
function canopy(B, p, r, h, cols) {
  const g = stripes(cols.length);
  g.forEach((gg, i) => put(B, gg, V(p.x, p.y + h / 2, p.z), r, h, r, cols[i]));
}
// a seat for one or two riders, facing +u of the frame direction rotY
function seat(B, p, rotY, c, w = 0.55) {
  box(B, V(p.x, p.y + 0.22, p.z), w, 0.12, 0.5, c, rotY);
  const back = V(-Math.sin(rotY) * -0.23, 0, -Math.cos(rotY) * -0.23);
  box(B, p.clone().add(back).add(V(0, 0.5, 0)), w, 0.55, 0.1, c, rotY);
}

// ---------------- the rides ----------------
const RED = col(0xc8352c), YEL = col(0xf1b52e), BLU = col(0x2f62b0), GRN = col(0x3f9a58), WHT = col(0xf0efe9), ORG = col(0xe2682d), PUR = col(0x6a43a0), TEAL = col(0x1fa3a1), PINK = col(0xe0679a), STEEL = col(0x8b9399), DARK = col(0x30363a), GOLD = col(0xd6a93a);
const BRIGHT = [RED, YEL, BLU, GRN, ORG, PUR, TEAL, PINK];

// Endeavor: drawn as a ride circle of 20 m inside a fence circle of 24 m. A wheel of 24 standing cages on a
// central column, shown at rest (level); in operation the wheel tilts up to the drawing's 21 m.
function endeavor(K) {
  const c = [-104.74, -40.25];
  fence(K.steel, circle(c, 12, 56));
  deck(K.paint, c, 10, 0.45);
  const o = W3(c);
  cyl(K.paint, V(o.x, 0.45, o.z), 1.7, 1.2, DARK, GC8);
  cyl(K.steel, V(o.x, 1.6, o.z), 0.9, 2.2, STEEL);
  const hub = V(o.x, 3.6, o.z);
  // in motion the wheel spins, then the arm under it rises and tilts it up, to about the drawing's 21 m
  const lift = mover(K, hub), tilt = mover(K, hub, { parent: lift }), spin = mover(K, hub, { parent: tilt });
  cyl(lift.steel, V(o.x, hub.y - 6.6, o.z), 0.62, 6.6, STEEL);   // the ram, inside the column at rest
  cyl(tilt.paint, V(o.x, 3.2, o.z), 1.6, 0.7, YEL);
  const R = 8.9, n = 24, rim = [];
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; rim.push(V(o.x + Math.cos(a) * R, 3.55, o.z + Math.sin(a) * R)); }
  for (let i = 0; i < n; i++) bar(spin.steel, rim[i], rim[(i + 1) % n], 0.16, YEL, 6);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, e = V(o.x + Math.cos(a) * R, 3.55, o.z + Math.sin(a) * R); bar(spin.steel, hub, e, 0.14, YEL, 6); }
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) / n * Math.PI * 2, p = V(o.x + Math.cos(a) * (R - 0.1), 1.0, o.z + Math.sin(a) * (R - 0.1)), rotY = -a + Math.PI / 2;
    const cc = i % 2 ? BLU : RED;
    box(spin.paint, V(p.x, p.y + 0.05, p.z), 0.8, 0.1, 0.7, cc, rotY);
    for (const [du, dv] of [[-0.38, -0.32], [0.38, -0.32], [-0.38, 0.32], [0.38, 0.32]]) {
      const q = p.clone().add(V(Math.cos(rotY) * du + Math.sin(rotY) * dv, 0, -Math.sin(rotY) * du + Math.cos(rotY) * dv));
      bar(spin.steel, q, q.clone().add(V(0, 2.4, 0)), 0.035, cc, 4);
    }
    box(spin.paint, V(p.x, p.y + 2.45, p.z), 0.84, 0.12, 0.74, cc, rotY);
  }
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
  const c = [-118.18, 4.27], o = W3(c), H = 9;
  fence(K.steel, circle(c, 4, 28));
  deck(K.paint, c, 2.8, 0.35, col(0x9aa3a8));
  cyl(K.paint, V(o.x, 0.35, o.z), 0.42, H - 1.2, YEL);
  for (let y = 1.5; y < H - 1.3; y += 1.5) cyl(K.paint, V(o.x, y, o.z), 0.47, 0.12, BLU);
  canopy(K.paint, V(o.x, H - 1.0, o.z), 1.5, 1.0, [RED, WHT, RED, WHT, RED, WHT, RED, WHT]);
  put(K.paint, GS, V(o.x, H + 0.05, o.z), 0.22, 0.22, 0.22, YEL);
  // the ring of seats climbs the tower turning, and drops
  const ring = mover(K, V(o.x, 0.9, o.z));
  cyl(ring.paint, V(o.x, 0.9, o.z), 1.9, 0.18, BLU);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, rotY = -a + Math.PI / 2; seat(ring.paint, V(o.x + Math.cos(a) * 1.75, 1.0, o.z + Math.sin(a) * 1.75), rotY + Math.PI / 2, BRIGHT[i % 4]); }
  ring.anim = (W, t, dt) => {
    const u = cycle(t, 46, 13), up = u < 8 ? 0 : u < 20 ? smooth((u - 8) / 12) : u < 30 ? 1 : u < 31.2 ? 1 - ((u - 30) / 1.2) ** 2 : 0;
    W.group.position.y = W.rest.y + up * 5.4;
    W.state.a += (u > 8 && u < 31.2 ? 0.9 : 0) * dt; W.group.rotation.y = W.state.a;
  };
  const f = frame([-122.88, 3.44], 9.5 * Math.PI / 180);
  box(K.paint, f(0, 0, 1.1), 1.2, 2.2, 1.2, WHT, f.rot);
  box(K.paint, f(0, 0, 2.27), 1.35, 0.14, 1.35, BLU, f.rot);
  return { c, r: 4.5 };
}

// Breakdance: platform circle of 23 m, a hub, four crosses with four cars each (all drawn), an operator box.
function breakdance(K) {
  const c = [35.39, 31.46], o = W3(c);
  fence(K.steel, rideOf('Breakdance').pls[79]);
  deck(K.paint, c, 11.52, 0.75, col(0x7d878d));
  cyl(K.paint, V(o.x, 0.75, o.z), 2.27, 0.5, PUR);
  cyl(K.paint, V(o.x, 1.25, o.z), 1.0, 5.4, DARK);
  canopy(K.paint, V(o.x, 6.4, o.z), 3.4, 1.6, [PUR, YEL, PUR, YEL, PUR, YEL, PUR, YEL, PUR, YEL, PUR, YEL]);
  cyl(K.paint, V(o.x, 6.25, o.z), 3.45, 0.2, GOLD);
  cyl(K.paint, V(o.x, 8.0, o.z), 0.3, 0.7, GOLD);
  put(K.paint, GS, V(o.x, 8.85, o.z), 0.28, 0.28, 0.28, YEL);
  // in motion the four crosses go round the centre and each turns the other way about its own hub
  const hubs = [[40.73, 36.6], [30.05, 26.32], [30.25, 36.8], [40.52, 26.12]];
  const turn = mover(K, V(o.x, 0.75, o.z)), crosses = [];
  hubs.forEach((h, k) => {
    const p = W3(h, 0.75), X = mover(K, p, { parent: turn }); crosses.push(X);
    cyl(X.paint, p, 0.55, 0.9, DARK);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2, e = V(p.x + Math.cos(a) * 2.5, 1.35, p.z - Math.sin(a) * 2.5);
      bar(X.steel, V(p.x, 1.45, p.z), e, 0.1, STEEL, 6);
      const cc = BRIGHT[(k * 4 + i) % BRIGHT.length];
      cyl(X.paint, V(e.x, 0.95, e.z), 1.1, 0.55, cc);
      cyl(X.paint, V(e.x, 1.5, e.z), 1.13, 0.08, WHT);
      box(X.paint, V(e.x, 1.75, e.z), 1.7, 0.55, 0.12, cc, -a);
    }
  });
  turn.anim = (W, t, dt) => {
    const w = running(cycle(t, 52, 27), 9, 5, 30);
    W.state.a += w * 0.55 * dt; W.group.rotation.y = W.state.a;
    crosses.forEach((X, k) => { X.state.a -= w * (1.5 + 0.15 * k) * dt; X.group.rotation.y = X.state.a; });
  };
  const f = frame([21.98, 36.8], -18.4 * Math.PI / 180);
  box(K.paint, f(0, 0, 1.2), 2.5, 2.4, 3.49, WHT, f.rot);
  box(K.paint, f(0, 0, 2.48), 2.7, 0.16, 3.7, PUR, f.rot);
  // picked by its platform: the drawn fence runs along P23 and cuts into its outline by up to 1.7 m
  return { c, r: 15, noFence: true, fp: [circle(c, 11.6, 40)] };
}

// Drop Tower: the drawing writes 21.4 x 21.4 and H = 80 m. The 12-sided deck, the gondola ring, the tower base
// and four stabiliser feet are drawn. A red and white lattice tower, as in the site photos.
function dropTower(K) {
  const c = [125.83, 87.74], o = W3(c), H = 80, a0 = -55.3 * Math.PI / 180;
  fence(K.steel, [[-10.7, -12.0], [10.7, -12.0], [10.7, 12.0], [-10.7, 12.0]].map(([u, v]) => { const cc = Math.cos(a0), s = Math.sin(a0); return [125.3 + u * cc - v * s, 87.38 + u * s + v * cc]; }));
  // deck: 12-sided, 13 m across
  put(K.paint, new THREE.CylinderGeometry(6.55, 6.55, 0.9, 12, 1), V(o.x, 0.45, o.z), 1, 1, 1, col(0x7f878c), a0);
  // the tower: four corner posts and braces, 2.6 m square
  const S = 1.3, corners = [[S, S], [-S, S], [-S, -S], [S, -S]].map(([u, v]) => [u * Math.cos(a0) - v * Math.sin(a0), u * Math.sin(a0) + v * Math.cos(a0)]);
  const at = (k, y) => V(o.x + corners[k][0], y, o.z - corners[k][1]);
  const band = (y) => (Math.floor(y / 8) % 2 ? WHT : RED);
  for (let k = 0; k < 4; k++) for (let y = 0.9; y < H - 4; y += 8) bar(K.steel, at(k, y), at(k, Math.min(H - 4, y + 8)), 0.13, band(y), 6);
  for (let y = 0.9, i = 0; y < H - 4; y += 2.6, i++) {
    for (let k = 0; k < 4; k++) {
      bar(K.steel, at(k, y), at((k + 1) % 4, y), 0.06, band(y), 4);
      bar(K.steel, at(k, y), at((k + 1) % 4, Math.min(H - 4, y + 2.6)), 0.045, band(y), 4);
    }
  }
  // machine head and lights at the top
  put(K.paint, GB, V(o.x, H - 2.0, o.z), 3.6, 4.0, 3.6, RED, a0);
  put(K.paint, GB, V(o.x, H + 0.1, o.z), 3.9, 0.2, 3.9, WHT, a0);
  cyl(K.steel, V(o.x, H + 0.2, o.z), 0.08, 2.6, DARK);
  put(K.paint, GS, V(o.x, H + 2.9, o.z), 0.25, 0.25, 0.25, RED);
  // gondola ring: loads at the foot, is lifted to about 66 m, falls freely, and brakes
  const gon = mover(K, V(o.x, 1.4, o.z));
  cyl(gon.paint, V(o.x, 1.4, o.z), 4.55, 0.5, YEL);
  cyl(gon.paint, V(o.x, 1.4, o.z), 3.15, 0.55, DARK);
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * Math.PI * 2, p = V(o.x + Math.cos(a) * 4.0, 1.85, o.z + Math.sin(a) * 4.0), rotY = -a - Math.PI / 2;
    box(gon.paint, p.clone().add(V(0, 0.25, 0)), 0.6, 0.5, 0.55, BLU, rotY);
    box(gon.paint, V(o.x + Math.cos(a) * 3.65, 2.6, o.z + Math.sin(a) * 3.65), 0.6, 1.5, 0.14, BLU, rotY);
  }
  const TOP = 66, FREE = 44, g = 9.81, tf = Math.sqrt(2 * FREE / g), vf = g * tf, ab = vf * vf / (2 * (TOP - FREE)), tb = vf / ab;
  gon.anim = (W, t) => {
    const u = cycle(t, 64, 41);
    let y = 0;
    if (u >= 12 && u < 36) y = TOP * smooth((u - 12) / 24);
    else if (u >= 36 && u < 40) y = TOP;
    else if (u >= 40) { const s = u - 40; if (s < tf) y = TOP - 0.5 * g * s * s; else if (s < tf + tb) { const r = s - tf; y = TOP - FREE - (vf * r - 0.5 * ab * r * r); } }
    W.group.position.y = W.rest.y + Math.max(0, y);
    W.group.rotation.y = u >= 12 && u < 40 ? 0.35 * smooth((u - 12) / 24) : 0.35 * (u >= 40 ? 1 : 0);
  };
  // stabiliser feet drawn at four points, struts up to the tower
  for (const f of [[125.16, 96.94], [117.45, 91.61], [134.21, 83.87], [126.51, 78.54]]) {
    const p = W3(f);
    box(K.paint, V(p.x, 0.3, p.z), 1.4, 0.6, 1.4, col(0x9aa1a5));
    bar(K.steel, V(p.x, 0.6, p.z), V(o.x, 0.6, o.z), 0.22, RED, 6);
    bar(K.steel, V(p.x, 0.6, p.z), V(o.x + (p.x - o.x) * 0.14, 14, o.z + (p.z - o.z) * 0.14), 0.18, RED, 6);
  }
  // picked by its fenced ground and the tower with its gondola ring, not by an 80 m block
  return { c, r: 12, low: true, tall: [[V(o.x, 0, o.z), V(o.x, H + 3, o.z), 4.6]] };
}

// Figure 8: a 17 x 15 m area and H = 5 m in the drawing, nothing inside. A figure-8 road for small trucks.
function figure8(K) {
  const f = frame([-131.74, -40.23], 89.9 * Math.PI / 180), w = 17.01 / 2, h = 14.99 / 2;
  const rect = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([u, v]) => { const p = f(u, v); return [p.x + (-102.5), -p.z + (-82)]; });
  fence(K.steel, rect);
  box(K.paint, f(0, 0, 0.12), 16.6, 0.24, 14.6, col(0x6e8f5a), f.rot);
  // the road: two rings that meet in the middle
  for (const s of [-1, 1]) {
    const cu = s * 3.9, n = 36;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2;
      const p = f(cu + Math.cos(a) * 3.6, Math.sin(a) * 3.6, 0.26), q = f(cu + Math.cos(b) * 3.6, Math.sin(b) * 3.6, 0.26);
      const m = p.clone().add(q).multiplyScalar(0.5), d = q.clone().sub(p);
      box(K.paint, m, d.length() + 0.05, 0.04, 1.7, col(0x4f5559), Math.atan2(-d.z, d.x));
    }
  }
  // trucks, driving round the figure 8 on the middle of the road (rings of 3.9 m that meet at the centre): once
  // round the west ring, then the other way round the east ring
  const R8 = 3.9, L8 = 2 * Math.PI * R8 * 2;
  const along = (s) => {
    s = ((s % L8) + L8) % L8;
    const half = L8 / 2, k = s < half ? -1 : 1, a = (s < half ? s : s - half) / R8;
    const ang = k < 0 ? a : Math.PI - a, cu = k * 3.9;
    const u = cu + Math.cos(ang) * R8, v = Math.sin(ang) * R8;
    const du = Math.sin(ang) * k, dv = -Math.cos(ang) * k;   // the direction of travel in the frame
    const p = f(u, v, 0.3), q = f(u + du, v + dv, 0.3);
    return [p, Math.atan2(-(q.z - p.z), q.x - p.x)];
  };
  for (let i = 0; i < 4; i++) {
    const p = f(0, 0, 0.3), T = mover(K, p);
    box(T.paint, p.clone().add(V(0, 0.45, 0)), 1.6, 0.7, 0.9, BRIGHT[i], 0);
    box(T.paint, p.clone().add(V(0.5, 0.95, 0)), 0.6, 0.5, 0.86, WHT, 0);
    T.anim = (W, t, dt) => {
      W.state.a += running(cycle(t, 40, 3), 6, 2, 28) * 2.6 * dt;
      const [q, rot] = along(W.state.a + i * L8 / 4);
      W.group.position.copy(q); W.group.rotation.y = rot;
    };
  }
  // a small decorated pavilion inside one loop, up to the drawing's 5 m
  const pc = f(3.9, 0, 0.26);
  cyl(K.paint, pc, 1.1, 2.6, WHT, GC8);
  canopy(K.paint, V(pc.x, 2.86, pc.z), 1.6, 2.1, [RED, YEL, RED, YEL, RED, YEL, RED, YEL]);
  return { c: [-131.74, -40.23], r: 11 };
}

// Dumbo: platform circle of 17 m, twelve arms to cars on a circle of 14.6 m, an entry (all drawn). H = 6 m.
function dumbo(K) {
  const c = [82.36, 57.53], o = W3(c);
  fence(K.steel, circle(c, 9.3, 48));
  deck(K.paint, c, 8.5, 0.5, col(0x8d969b));
  cyl(K.paint, V(o.x, 0.5, o.z), 1.4, 0.8, GOLD);
  cyl(K.paint, V(o.x, 1.3, o.z), 0.6, 3.4, col(0x2a5d8f));
  canopy(K.paint, V(o.x, 4.6, o.z), 2.8, 1.4, [RED, WHT, RED, WHT, RED, WHT, RED, WHT, RED, WHT, RED, WHT]);
  put(K.paint, GS, V(o.x, 6.1, o.z), 0.25, 0.25, 0.25, GOLD);
  // the twelve arms and their cars go round the centre
  const arms = mover(K, V(o.x, 1.3, o.z));
  for (let i = 0; i < 12; i++) {
    const a = (25.5 + i * 30) * Math.PI / 180, e = V(o.x + Math.cos(a) * 7.3, 1.6, o.z - Math.sin(a) * 7.3);
    bar(arms.steel, V(o.x + Math.cos(a) * 0.6, 4.0, o.z - Math.sin(a) * 0.6), V(e.x, 2.55, e.z), 0.08, GOLD, 5);
    const cc = [col(0x8fc3e8), col(0xf0a6c3), col(0xa8d88a), col(0xf3d36b)][i % 4];
    put(arms.paint, GS, V(e.x, 1.75, e.z), 0.85, 0.6, 0.65, cc, -a);
    put(arms.paint, GS, V(e.x + Math.cos(a) * 0.55, 2.1, e.z - Math.sin(a) * 0.55), 0.42, 0.4, 0.4, cc, -a);
  }
  arms.anim = (W, t, dt) => { W.state.a += running(cycle(t, 40, 5), 8, 3, 23) * 0.5 * dt; W.group.rotation.y = W.state.a; };
  return { c, r: 9.5 };
}

// Marco Polo: fence circle of 10 m (78.5 m² in the block), a turntable of 7 m, four cups on four arms (drawn).
function marcoPolo(K) {
  const c = [52.94, 57.46], o = W3(c);
  fence(K.steel, circle(c, 5, 36));
  deck(K.paint, c, 4.5, 0.3, col(0x9aa3a8));
  // the turntable turns, and each cup turns on it
  const table = mover(K, V(o.x, 0.3, o.z), { shadow: true }), cups = [];
  cyl(table.paint, V(o.x, 0.3, o.z), 3.5, 0.25, col(0x2c7fb8));
  cyl(K.paint, V(o.x, 0.55, o.z), 0.35, 3.4, GOLD);
  canopy(K.paint, V(o.x, 3.95, o.z), 1.3, 0.9, [BLU, WHT, BLU, WHT, BLU, WHT]);
  put(K.paint, GS, V(o.x, 5.0, o.z), 0.2, 0.2, 0.2, GOLD);
  [[55.53, 57.47], [52.9, 60.04], [50.36, 57.49], [53.03, 54.87]].forEach((q, i) => {
    const p = W3(q, 0.55), cc = [PINK, YEL, TEAL, ORG][i], C = mover(K, p, { parent: table }); cups.push(C);
    put(C.paint, new THREE.CylinderGeometry(1.12, 0.85, 0.9, 16, 1, true), V(p.x, p.y + 0.45, p.z), 1, 1, 1, cc);
    cyl(C.paint, p, 0.86, 0.12, cc);
    cyl(C.paint, V(p.x, p.y + 0.2, p.z), 0.25, 0.5, WHT);
    put(C.paint, new THREE.TorusGeometry(1.12, 0.06, 5, 20), V(p.x, p.y + 0.9, p.z), 1, 1, 1, WHT, 0, Math.PI / 2);
  });
  table.anim = (W, t, dt) => {
    const w = running(cycle(t, 38, 19), 8, 3, 21);
    W.state.a += w * 0.6 * dt; W.group.rotation.y = W.state.a;
    cups.forEach((C, i) => { C.state.a -= w * (1.6 + 0.25 * i) * dt; C.group.rotation.y = C.state.a; });
  };
  return { c, r: 5.5 };
}

// Turbine: a circle of 14 m in an area of 16.5 x 15.5 m (drawn). A round ride of seats on a tilted ring; the
// drawing gives no height.
function turbine(K) {
  const c = [-129.86, 18.24], o = W3(c);
  fence(K.steel, [[-137.61, 10.0], [-122.11, 10.0], [-122.11, 26.49], [-137.61, 26.49]]);
  deck(K.paint, c, 7, 0.55, col(0x87918f));
  cyl(K.paint, V(o.x, 0.55, o.z), 1.6, 1.4, DARK, GC8);
  // the seat ring is built level in a batch of its own, then tilted as a whole
  const tilt = 0.2, B2 = new MeshBatch();
  cyl(B2, V(0, 0, 0), 5.6, 0.35, col(0x2b6fb3));
  cyl(B2, V(0, -0.25, 0), 5.75, 0.25, YEL);
  cyl(B2, V(0, 0.35, 0), 1.3, 0.9, YEL);
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; seat(B2, V(Math.cos(a) * 5.0, 0.35, Math.sin(a) * 5.0), -a - Math.PI / 2, i % 2 ? ORG : YEL); }
  const g = B2.build();
  // in motion the ring turns about its tilted axis, and tilts further as it speeds up
  const P = V(o.x, 2.3, o.z), lean = mover(K, P), spin = mover(K, P, { parent: lean, shadow: true });
  spin.paint.add(g, new THREE.Matrix4().makeTranslation(o.x, 2.3, o.z), null); g.dispose();
  lean.anim = (W, t, dt) => {
    const w = running(cycle(t, 44, 8), 8, 4, 24);
    spin.state.a += w * 1.3 * dt; spin.group.rotation.y = spin.state.a;
    W.group.rotation.x = tilt + 0.22 * w;
  };
  return { c, r: 9 };
}

// 2 Extreme: a base of 19.2 x 9.3 m, a safety zone 44.6 m long and 3.2 m wide across it, H = 55 m (drawing).
// The long thin zone is what a giant arm sweeps as it turns in a vertical plane; shown at rest, arm upright.
function extreme(K) {
  const ua = 51.1 * Math.PI / 180, fz = frame([47.70, 83.78], ua);   // u along the safety zone, v across it
  const fb = frame([47.87, 85.86], ua);
  box(K.paint, fb(0, 0, 0.4), 19.2, 0.8, 9.26, col(0x7d868b), fb.rot);
  // the safety zone, marked on the ground, fenced
  box(K.paint, fz(0, 0, 0.02), 44.6, 0.04, 3.15, col(0xb9c1c6), fz.rot);
  const zc = [[-22.3, -1.6], [22.3, -1.6], [22.3, 1.6], [-22.3, 1.6]].map(([u, v]) => { const p = fz(u, v); return [p.x - 102.5, -p.z - 82]; });
  fence(K.steel, zc);
  // A-frame in the plane of the arm, set back behind it
  const Hp = 32.5, back = 2.4, apex = fz(0, back, Hp);
  for (const s of [-1, 1]) {
    const foot = fz(s * 8.5, back, 0.8);
    bar(K.steel, foot, apex, 0.55, WHT, 8);
    bar(K.steel, fz(s * 8.5, back - 1.6, 0.8), apex, 0.3, WHT, 6);
  }
  bar(K.steel, fz(-4.25, back, 16.6), fz(4.25, back, 16.6), 0.35, WHT, 6);
  bar(K.steel, apex, fz(0, 0.8, Hp), 0.7, DARK, 10);
  // the arm, upright at rest, and a gondola at each end; in motion it swings higher and higher in the plane
  // of the safety zone, and back to rest
  const L = 19.5, arm = mover(K, fz(0, 0, Hp)), axis = fz(0, 1, 0).sub(fz(0, 0, 0)).normalize();
  bar(arm.steel, fz(0, 0, Hp - L), fz(0, 0, Hp + L), 0.55, YEL, 8);
  for (const s of [-1, 1]) {
    const e = fz(0, 0, Hp + s * L);
    put(arm.paint, GB, e, 3.2, 1.1, 2.4, RED, fz.rot);
    for (let i = 0; i < 4; i++) for (const v of [-0.6, 0.6]) seat(arm.paint, fz(-1.2 + i * 0.8, v - 0.5 * Math.sign(v), Hp + s * L + 0.4), fz.rot + (v > 0 ? 0 : Math.PI), BLU, 0.5);
  }
  arm.anim = (W, t) => {
    const u = cycle(t, 70, 33), A = u < 12 ? 0 : u < 30 ? smooth((u - 12) / 18) : u < 52 ? 1 : u < 64 ? 1 - smooth((u - 52) / 12) : 0;
    W.group.quaternion.setFromAxisAngle(axis, A * 2.6 * Math.sin((u - 12) * 2 * Math.PI / 8.5));
  };
  const plan = (p) => [p.x - 102.5, -p.z - 82];
  return {
    c: [47.7, 83.78], r: 23, low: true, noFence: true,   // the zone strip reaches 1.3 m into P41
    fp: [[[-9.6, -4.63], [9.6, -4.63], [9.6, 4.63], [-9.6, 4.63]].map(([u, v]) => plan(fb(u, v)))],
    tall: [[fz(-8.5, back, 0.8), apex, 1.3], [fz(8.5, back, 0.8), apex, 1.3], [fz(0, 0, Hp - L - 1), fz(0, 0, Hp + L + 1), 1.9]],
  };
}

// ---------------- coasters: a track along the drawn line, with a height profile ----------------
function resample(pts, closed, ds) {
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
// plan crossings between parts of one line that are far apart along it
function separate(pts, h, gap = 2.8, iters = 6) {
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
function coaster(K, plan, H, o) {
  const n0 = plan.length, Q = [], NN = [], inLoop = [];
  // tangents in plan
  const tan = (i) => { const a = plan[(i - 1 + n0) % n0], b = plan[(i + 1) % n0]; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
  const loops = (o.loops || []).slice().sort((a, b) => a.i - b.i);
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
    Q.push(W3(p, H[i])); NN.push(null); inLoop.push(false);
    const lp = loops.find((l) => l.i === i);
    if (lp) {
      const T = V(t[0], 0, -t[1]), Nw = V(nx, 0, -ny), base = W3(plan[i], H[i]), m = 40;
      for (let k = 1; k < m; k++) {
        const th = k / m * Math.PI * 2, lat = lp.lat * (k / m - 0.5);
        Q.push(base.clone().addScaledVector(T, lp.r * Math.sin(th)).addScaledVector(UP, lp.r * (1 - Math.cos(th))).addScaledVector(Nw, lat));
        NN.push(Nw.clone()); inLoop.push(true);
      }
    }
  }
  const n = Q.length, T = [], N = [], U = [];
  for (let i = 0; i < n; i++) {
    const a = Q[(i - 1 + n) % n], b = Q[(i + 1) % n], t = b.clone().sub(a).normalize();
    const nn = NN[i] ? NN[i].clone() : t.clone().cross(UP).normalize();
    const u = nn.clone().cross(t).normalize();
    T.push(t); N.push(nn); U.push(u);
  }
  // rails and spine as tubes
  const gauge = o.gauge || 0.9, rr = o.rail || 0.055;
  // phones and small panes (K.lo): fewer sides on the tubes, every other ring, fewer ties and supports
  const lo = !!K.lo, ring = [];
  for (let i = 0; i < n; i += lo ? 2 : 1) ring.push(i);
  ring.push(0);
  const tube = (off, r, k, c) => {
    const pos = [], nor = [], idx = [];
    if (lo) k = Math.max(4, k - 2);
    ring.forEach((j, i) => {
      const ctr = Q[j].clone().addScaledVector(N[j], off[0]).addScaledVector(U[j], off[1]);
      for (let q = 0; q < k; q++) {
        const ph = q / k * Math.PI * 2, d = U[j].clone().multiplyScalar(Math.cos(ph)).addScaledVector(N[j], Math.sin(ph));
        pos.push(ctr.x + d.x * r, ctr.y + d.y * r, ctr.z + d.z * r); nor.push(d.x, d.y, d.z);
      }
      if (i < ring.length - 1) for (let q = 0; q < k; q++) { const a = i * k + q, b = i * k + (q + 1) % k, c2 = a + k, d2 = b + k; idx.push(a, c2, b, b, c2, d2); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    K.steel.add(g, new THREE.Matrix4(), c); g.dispose();
  };
  tube([gauge / 2, 0], rr, 6, o.railCol);
  tube([-gauge / 2, 0], rr, 6, o.railCol);
  if (o.spine) tube([0, -0.42], o.spine, 7, o.railCol);
  // ties
  const tieEvery = (o.tie || 3) * (lo ? 2 : 1);
  for (let i = 0; i < n; i += tieEvery) {
    const a = Q[i].clone().addScaledVector(N[i], gauge / 2), b = Q[i].clone().addScaledVector(N[i], -gauge / 2);
    if (o.spine) { const s = Q[i].clone().addScaledVector(U[i], -0.42); bar(K.steel, a, s, 0.035, o.railCol, 4); bar(K.steel, b, s, 0.035, o.railCol, 4); }
    else bar(K.steel, a, b, 0.04, o.tieCol || o.railCol, 4);
  }
  // supports: columns to the ground, never inside a loop; tall ones splay into two legs
  const every = Math.max(2, Math.round((o.support || 3.6) * (lo ? 1.5 : 1) / (o.ds || 0.6)));
  for (let i = 0; i < n; i += every) {
    if (inLoop[i] || U[i].y < 0.7) continue;
    const top = Q[i].clone().addScaledVector(U[i], o.spine ? -0.5 : -0.12);
    if (top.y < 0.55) continue;
    const r = o.colR || 0.12;
    if (top.y > 9) {
      for (const s of [-1, 1]) bar(K.steel, V(top.x + N[i].x * s * top.y * 0.12, 0, top.z + N[i].z * s * top.y * 0.12), top, r, o.supCol, 6);
      bar(K.steel, V(top.x + N[i].x * -top.y * 0.06, top.y * 0.5, top.z + N[i].z * -top.y * 0.06), V(top.x + N[i].x * top.y * 0.06, top.y * 0.5, top.z + N[i].z * top.y * 0.06), r * 0.6, o.supCol, 5);
    } else bar(K.steel, V(top.x, 0, top.z), top, r, o.supCol, 6);
    if (top.y > 1.2) bar(K.steel, top.clone().addScaledVector(N[i], -gauge / 2), top.clone().addScaledVector(N[i], gauge / 2), r * 0.7, o.supCol, 4);
  }
  // the station and a train standing in it; the platform and roof are laid one car length at a time so they
  // follow the track where it curves
  if (o.station != null) {
    const i0 = o.station, cars = o.cars || 5, pitch = o.pitch || 2.0, step = Math.max(1, Math.round(pitch / (o.ds || 0.6)));
    // the train: runs the track from the station (see train())
    K.trains.push({ Q, T, U, i0, cars, pitch, gauge, carCols: o.carCols, dir: 1 });
    const segs = [];
    for (let c = -1; c <= cars; c++) segs.push(((i0 + c * step) % n + n) % n);
    for (const i of segs) {
      const t = T[i], rotY = Math.atan2(-t.z, t.x), hy = Math.max(0.3, Q[i].y - 0.15);
      const p = Q[i].clone().addScaledVector(N[i], -(gauge / 2 + 1.1)); p.y = hy / 2;
      box(K.paint, p, pitch * 1.06, hy, 2.0, col(0x8b9398), rotY);
      if (o.roof) { const r0 = Q[i].clone().addScaledVector(N[i], -0.6); r0.y = Q[i].y + 3.2; box(K.paint, r0, pitch * 1.06, 0.2, gauge + 4.2, o.roof, rotY); }
    }
    if (o.roof) for (const i of [segs[0], segs[segs.length - 1]]) for (const off of [gauge / 2 + 0.6, -(gauge / 2 + 2.0)]) {
      const p = Q[i].clone().addScaledVector(N[i], off);
      bar(K.steel, V(p.x, 0, p.z), V(p.x, Q[i].y + 3.1, p.z), 0.08, STEEL, 5);
    }
  }
  return Q;
}

const ORANGE_SUP = col(0xdd5a2b), TEAL_RAIL = col(0x1aa6a3);
// profile: station at the start, a lift to `top` over [l0, l1] (fractions), then down to the station with hills
function profile(L, top, l0, l1, low = 1.2, hills = 3, amp = 0.18) {
  return (s) => {
    const f = s / L;
    if (f < l0) return low;
    if (f < l1) { const t = (f - l0) / (l1 - l0); return low + (top - low) * t; }
    const t = (f - l1) / (1 - l1), base = top + (low - top) * Math.pow(t, 0.85);
    return Math.max(low, base + Math.sin(t * Math.PI * hills) * (top - low) * amp * (1 - t));
  };
}

// A coaster's train: cars a pitch apart run the track from the station: pulled up the lift at 3 m/s, then as fast
// as the drop from the highest point allows (less a share for friction), braked into the station, where they
// wait while riders change. The cars sit on the track and follow its slope and turns.
function train(K, tr, k) {
  const { Q, T, U, i0, cars, pitch, gauge, carCols } = tr, n = Q.length;
  // arc length along the track, starting at the station
  const S = new Float64Array(n + 1);
  for (let j = 0; j < n; j++) S[j + 1] = S[j] + Q[(i0 + j) % n].distanceTo(Q[(i0 + j + 1) % n]);
  const L = S[n];
  let top = 0, jTop = 0;
  for (let j = 0; j < n; j++) { const y = Q[(i0 + j) % n].y; if (y > top) { top = y; jTop = j; } }
  const sTop = S[jTop], g = 9.81;
  const _p = V(0, 0, 0), _t = V(0, 0, 0), _u = V(0, 0, 0), _n = V(0, 0, 0), _b = new THREE.Matrix4();
  const at = (s) => {   // position and frame at arc length s from the station
    s = ((s % L) + L) % L;
    let lo = 0, hi = n;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
    const a = (i0 + lo) % n, b = (i0 + lo + 1) % n, f = (s - S[lo]) / Math.max(1e-6, S[lo + 1] - S[lo]);
    _p.lerpVectors(Q[a], Q[b], f);
    _t.copy(Q[b]).sub(Q[a]).normalize();
    _u.lerpVectors(U[a], U[b], f); _u.addScaledVector(_t, -_u.dot(_t)).normalize();
    _n.crossVectors(_t, _u).normalize();
    return _p;
  };
  const carsW = [];
  for (let c = 0; c < cars; c++) {
    const C = mover(K, V(0, 0, 0)), cc = carCols[c % carCols.length];
    box(C.paint, V(0, 0.42, 0), pitch * 0.82, 0.5, gauge + 0.35, cc);
    box(C.paint, V(-pitch * 0.3, 0.82, 0), 0.14, 0.55, gauge + 0.3, cc);
    carsW.push(C);
  }
  const st = { s: (cars - 1) * pitch, wait: 6 + k * 3.5 };
  carsW[0].anim = (W, t, dt) => {
    if (st.wait > 0) st.wait -= dt;
    else {
      const back = (cars - 1) * pitch, sl = (((st.s - back) % L) + L) % L, h = at(st.s - back / 2).y;
      let v = sl < sTop ? 3 : Math.sqrt(Math.max(0, 9 + 2 * g * 0.8 * (top - h)));
      const left = L - sl; if (left < 16) v = Math.min(v, 1.2 + left * 0.45);
      const s1 = st.s + v * dt;
      if (Math.floor((s1 - (cars - 1) * pitch) / L) > Math.floor((st.s - (cars - 1) * pitch) / L)) { st.s = Math.ceil((st.s - (cars - 1) * pitch) / L) * L + (cars - 1) * pitch; st.wait = 14; }
      else st.s = s1;
    }
    carsW.forEach((C, c) => {
      const p = at(st.s - c * pitch);
      _b.makeBasis(_t, _u, _n); C.group.quaternion.setFromRotationMatrix(_b); C.group.position.copy(p);
    });
  };
}

// Energizer: the drawing writes 55 x 30 and H = 22 m, and draws the track as one line that winds round itself.
function energizer(K) {
  const r = rideOf('Energizer'), line = r.pls[21].slice();
  const f = frame([-107.6, 56.78], -48.2 * Math.PI / 180);
  const fz = [[-15, -27.5], [15, -27.5], [15, 27.5], [-15, 27.5]].map(([u, v]) => { const c = Math.cos(f.rot), s = Math.sin(f.rot); return [-107.6 + u * c - v * s, 56.78 + u * s + v * c]; });
  fence(K.steel, fz);
  const ds = 0.6, R = resample(line, true, ds), prof = profile(R.L, 20.3, 0.03, 0.22, 1.3, 4, 0.12);
  const H = R.s.map(prof);
  separate(R.pts, H, 2.9);
  coaster(K, R.pts, H, { ds, gauge: 1.0, rail: 0.06, spine: 0.16, railCol: TEAL_RAIL, supCol: ORANGE_SUP, colR: 0.15, support: 3.4, station: 2, cars: 4, pitch: 2.4, carCols: [YEL, RED, YEL, RED], roof: col(0xeceae4) });
  // the station platform drawn beside the lift line
  const p = frame([-100.85, 50.19], -138.2 * Math.PI / 180);
  box(K.paint, p(0, 0, 0.5), 12.88, 1.0, 2.26, col(0x8b9398), p.rot);
  return { c: [-107.6, 56.78], r: 30 };
}

// Double Loop coaster: the drawing writes 80 x 32 and draws the track as a chain of lines with two loops; no height.
const DL_CHAIN = [[41, 0], [22, 0], [8, 0], [21, 0], [20, 0], [42, 0], [19, 0], [7, 0], [6, 0], [17, 0], [37, 0], [39, 0], [36, 0], [16, 0], [35, 0], [34, 0], [33, 0], [32, 0], [31, 0], [40, 0], [15, 1], [14, 1], [13, 1], [30, 1], [12, 1], [29, 1], [28, 1], [27, 1], [26, 1], [11, 1], [10, 1], [9, 1], [25, 1]];
function doubleLoop(K) {
  const r = rideOf('Double Loop coaster');
  fence(K.steel, [[-47.4, 61.75], [32.6, 61.75], [32.6, 93.75], [-47.4, 93.75]]);
  const pts = [], keys = [], mark = {};
  let s = 0;
  for (const [i, rev] of DL_CHAIN) {
    let pl = i === 41 ? [[-8.3, 79.5], [-1, 74.2], [5.5, 70.8], [12, 67.6], [20.3, 66.8]] : r.pls[i].slice();
    if (rev) pl.reverse();
    mark[i] = s;
    for (let k = 0; k < pl.length; k++) {
      const p = pl[k];
      if (pts.length) { const q = pts[pts.length - 1], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < 0.05) continue; s += d; }
      pts.push(p);
    }
  }
  const ds = 0.6, R = resample(pts, true, ds);
  // heights: station on the west side, lift along the south straight, first drop into the east helix,
  // back over the loops' line, the west helix, then the two loops and the return along the north straight
  const at = (i) => mark[i] * R.L / s;
  const K2 = [[at(41), 1.6], [at(22), 2.4], [at(21), 4.5], [at(42), 5.2], [at(42) + 60 * R.L / s, 4.2], [at(7), 1.5], [at(17), 1.6], [at(37), 25.2], [at(39), 24.6],
    [at(36), 3.2], [at(35), 8], [at(33), 13], [at(31), 17], [at(40) + 10 * R.L / s, 15.5], [at(15), 10], [at(29), 6.5], [at(26), 4.2], [at(9), 2.4], [at(25) + 5, 1.7]].sort((a, b) => a[0] - b[0]);
  const h = keyed(K2, R.L, true), H = R.s.map(h);
  separate(R.pts, H, 3.2);
  // the two loops where the drawing draws them, near (-15, 81.5) and (-1, 73)
  const near = (q) => { let b = 0, bd = Infinity; R.pts.forEach((p, i) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; b = i; } }); return b; };
  const loops = [{ i: near([-15, 81.5]), r: 5.6, lat: 1.8 }, { i: near([-1, 73.6]), r: 5.2, lat: 1.8 }];
  for (const lp of loops) for (let k = -6; k <= 6; k++) H[(lp.i + k + H.length) % H.length] = Math.min(H[(lp.i + k + H.length) % H.length], 1.6);
  coaster(K, R.pts, H, { ds, gauge: 1.0, rail: 0.065, spine: 0.17, railCol: TEAL_RAIL, supCol: ORANGE_SUP, colR: 0.16, support: 3.4, loops, station: near([-44.8, 82]), cars: 6, pitch: 2.3, carCols: [BLU, WHT], roof: col(0xeceae4) });
  return { c: [-7.39, 77.75], r: 42 };
}

// small coasters: Pirate Coaster (H = 6 m), Coco Beach (no height), Baby Aviator (H = 6.7 m)
function pirate(K) {
  const r = rideOf('Pirate Coaster'), ring = r.pls[0].slice(0, -1);
  const ccw = polyArea(ring) > 0, line = offsetRing(ccw ? ring : ring.slice().reverse(), -0.8);
  const f = frame([-2.13, 25.33], -173.9 * Math.PI / 180);
  fence(K.steel, [[-11.4, -5.8], [11.4, -5.8], [11.4, 5.8], [-11.4, 5.8]].map(([u, v]) => { const c = Math.cos(f.rot), s = Math.sin(f.rot); return [-2.13 + u * c - v * s, 25.33 + u * s + v * c]; }));
  const ds = 0.5, R = resample(line, true, ds);
  // station at the waist where the drawing marks the way in and out
  let st = 0, bd = Infinity; R.pts.forEach((p, i) => { const d = Math.hypot(p[0] + 1.2, p[1] - 29.6); if (d < bd) { bd = d; st = i; } });
  const sh = (i) => R.s[(i + st) % R.pts.length];
  const prof = profile(R.L, 4.6, 0.06, 0.3, 0.9, 3, 0.22), H = R.pts.map((_, i) => prof((R.s[i] - R.s[st] + R.L) % R.L));
  void sh;
  coaster(K, R.pts, H, { ds, gauge: 0.7, rail: 0.05, railCol: col(0x6b3f22), tieCol: col(0x4a3020), supCol: col(0x3a2a1c), colR: 0.09, support: 2.6, station: st, cars: 5, pitch: 1.6, carCols: [RED, col(0x2a2a2a)] });
  return { c: [-2.13, 25.33], r: 13 };
}
function coco(K) {
  const cN = [-74.74, -30.8], cS = [-74.74, -49.38], rr = 5.6, line = [];
  for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24; line.push([cN[0] + Math.cos(a) * rr, cN[1] + Math.sin(a) * rr]); }
  for (let i = 0; i <= 24; i++) { const a = Math.PI + Math.PI * i / 24; line.push([cS[0] + Math.cos(a) * rr, cS[1] + Math.sin(a) * rr]); }
  fence(K.steel, [[-85.24, -56.76], [-68.24, -56.76], [-68.24, -23.76], [-85.24, -23.76]]);
  box(K.paint, W3([-76.74, -40.26], 0.1), 13, 0.2, 33, col(0xd9c79a));
  const ds = 0.5, R = resample(line, true, ds);
  let st = 0, bd = Infinity; R.pts.forEach((p, i) => { const d = Math.hypot(p[0] + 80.3, p[1] + 44); if (d < bd) { bd = d; st = i; } });
  const prof = profile(R.L, 4.2, 0.05, 0.3, 0.9, 2, 0.25), H = R.pts.map((_, i) => prof((R.s[i] - R.s[st] + R.L) % R.L));
  coaster(K, R.pts, H, { ds, gauge: 0.7, rail: 0.05, railCol: YEL, tieCol: col(0x5a5f63), supCol: col(0x1f8e8a), colR: 0.09, support: 2.6, station: st, cars: 6, pitch: 1.5, carCols: [col(0x35a7d8), YEL] });
  return { c: [-76.74, -40.26], r: 17 };
}
function baby(K) {
  const r = rideOf('babyaviator'), line = r.pls[244].slice(0, -1);
  const f = frame([-59.48, 3.11], 132 * Math.PI / 180);
  fence(K.steel, [[-10, -10], [10, -10], [10, 10], [-10, 10]].map(([u, v]) => { const c = Math.cos(f.rot), s = Math.sin(f.rot); return [-59.48 + u * c - v * s, 3.11 + u * s + v * c]; }));
  const ds = 0.5, R = resample(line, true, ds);
  const prof = profile(R.L, 5.2, 0.04, 0.32, 0.9, 3, 0.2), H = R.s.map(prof);
  coaster(K, R.pts, H, { ds, gauge: 0.7, rail: 0.065, spine: 0.11, railCol: col(0xe0a92a), supCol: col(0x2d6cb5), colR: 0.1, support: 2.6, station: 1, cars: 4, pitch: 1.6, carCols: [col(0x35a7d8), RED] });
  return { c: [-59.48, 3.11], r: 14 };
}

const BUILDERS = { endeavor, spin: spinDrop, pirate, turbine, breakdance, drop: dropTower, fig8: figure8, dumbo, dloop: doubleLoop, energizer, marco: marcoPolo, extreme, coco, baby };

// ---------------- kiosks and game booths ----------------
// the middle of a stand's front (plan), the way out of it (unit, plan) and the front's width
function face(cx, cy, a, fu, fv, w, d) {
  const c = Math.cos(a), s = Math.sin(a), u = fu * w / 2, v = fv * d / 2;
  return { front: [cx + u * c - v * s, cy + u * s + v * c], out: [fu * c - fv * s, fu * s + fv * c], width: fu ? d : w };
}
const KIOSK = { retail: col(0x1f6b58), fb: col(0x17594a), ticket: col(0x2a6f9e) };
function stand(K, fp, kind, h, accent) {
  const cx = fp.reduce((a, p) => a + p[0], 0) / fp.length, cy = fp.reduce((a, p) => a + p[1], 0) / fp.length;
  const e0 = [fp[1][0] - fp[0][0], fp[1][1] - fp[0][1]], e1 = [fp[2][0] - fp[1][0], fp[2][1] - fp[1][1]];
  const w = Math.hypot(...e0), d = Math.hypot(...e1), a = Math.atan2(e0[1], e0[0]);
  const f = frame([cx, cy], a);
  // the front faces away from the nearest planter
  let best = null, bd = Infinity;
  for (const pl of G.planters) { const b = pl.cen || pl.rep; const dd = Math.hypot(b[0] - cx, b[1] - cy); if (dd < bd) { bd = dd; best = b; } }
  const toward = best ? [best[0] - cx, best[1] - cy] : [0, 1];
  const along = toward[0] * Math.cos(a) + toward[1] * Math.sin(a), across = -toward[0] * Math.sin(a) + toward[1] * Math.cos(a);
  // front side: (fu, fv) unit in the local frame, opposite the planter
  const fu = Math.abs(along) > Math.abs(across) ? -Math.sign(along) : 0, fv = fu ? 0 : -Math.sign(across || 1);
  if (kind === 'fb') return foodStand(K, cx, cy, w, d, a, h);
  const body = kind === 'game' ? col(0xf4efe6) : KIOSK[kind], H = h - 0.6;
  if (kind === 'game') {
    // three walls, a counter, a striped awning
    const wallT = 0.12;
    const wall = (u, v, lu, lv) => box(K.paint, f(u, v, H / 2), lu, H, lv, body, a);
    if (fu) { wall(-fu * (w / 2 - wallT / 2), 0, wallT, d); wall(0, d / 2 - wallT / 2, w, wallT); wall(0, -d / 2 + wallT / 2, w, wallT); box(K.paint, f(fu * (w / 2 - 0.3), 0, 0.55), 0.6, 1.1, d, accent, a); }
    else { wall(0, -fv * (d / 2 - wallT / 2), w, wallT); wall(w / 2 - wallT / 2, 0, wallT, d); wall(-w / 2 + wallT / 2, 0, wallT, d); box(K.paint, f(0, fv * (d / 2 - 0.3), 0.55), w, 1.1, 0.6, accent, a); }
    box(K.paint, f(0, 0, H + 0.08), w + 0.2, 0.16, d + 0.2, accent, a);
    const n = 8;
    for (let i = 0; i < n; i++) {
      const c = i % 2 ? WHT : accent;
      if (fu) box(K.paint, f(fu * (w / 2 + 0.45), -d / 2 + (i + 0.5) * d / n, H - 0.25), 0.9, 0.08, d / n, c, a);
      else box(K.paint, f(-w / 2 + (i + 0.5) * w / n, fv * (d / 2 + 0.45), H - 0.25), w / n, 0.08, 0.9, c, a);
    }
    box(K.paint, f(fu * (w / 2 - 0.05), fv * (d / 2 - 0.05), H + 0.55), fu ? 0.1 : w * 0.8, 0.8, fu ? d * 0.8 : 0.1, accent, a);
    return { c: [cx, cy], r: Math.max(w, d) * 0.7, h, ...face(cx, cy, a, fu, fv, w, d) };
  }
  box(K.paint, f(0, 0, H / 2), w - 0.1, H, d - 0.1, body, a);
  // serving window: a dark recess and a counter
  const win = (lu, lv, u, v) => box(K.paint, f(u, v, 1.65), lu, 1.1, lv, col(0x1d2326), a);
  if (fu) { win(0.06, d * 0.7, fu * (w / 2 - 0.02), 0); box(K.paint, f(fu * (w / 2 + 0.12), 0, 1.08), 0.3, 0.06, d * 0.74, WHT, a); }
  else { win(w * 0.7, 0.06, 0, fv * (d / 2 - 0.02)); box(K.paint, f(0, fv * (d / 2 + 0.12), 1.08), w * 0.74, 0.06, 0.3, WHT, a); }
  // roof with an overhang, and a sign board above the window
  box(K.paint, f(0, 0, H + 0.07), w + 0.5, 0.14, d + 0.5, WHT, a);
  box(K.paint, f(fu * (w / 2 + 0.2), fv * (d / 2 + 0.2), H + 0.42), fu ? 0.08 : w * 0.86, 0.6, fu ? d * 0.86 : 0.08, col(0xf0e6c8), a);
  return { c: [cx, cy], r: Math.max(w, d) * 0.7, h, ...face(cx, cy, a, fu, fv, w, d) };
}

// The twelve food stands stand in a ring in the drawing. The site photo of 20 Dec 2026 (upload 7825a418, taken from
// P31 toward F&B05 and F&B06) shows two of them: green boxes with a flat top, fronts toward the middle of the ring,
// a window narrower at its top, a long counter on curved gold brackets, a gold band with an eight-sided sign and
// two wall lamps. Heights are read off the counter (taken as 1.1 m); the shops' names are left out. The other ten
// are taken to be alike.
const FOOD_MID = [82.35, 57.45], TRIM = col(0xa98249), CREAM = col(0xf1ead9), GREEN_BOX = col(0x1c6a52);
const poly = (pts, depth) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }); };
const eight = (w, h, c) => [[-w / 2 + c, -h / 2], [w / 2 - c, -h / 2], [w / 2, -h / 2 + c], [w / 2, h / 2 - c], [w / 2 - c, h / 2], [-w / 2 + c, h / 2], [-w / 2, h / 2 - c], [-w / 2, -h / 2 + c]];
const FOOD = {
  window: poly([[-1.5, 1.22], [1.5, 1.22], [1.32, 2.3], [-1.32, 2.3]], 0.04), sash: GB,
  sign: poly(eight(2.9, 0.98, 0.26), 0.12), board: poly(eight(2.6, 0.7, 0.2), 0.15),
  bracket: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0.1, 0.03), V(0, 0.65, 0.05), V(0, 0.92, 0.14), V(0, 1.08, 0.36)]), 8, 0.035, 4),
};
function foodStand(K, cx, cy, w, d, a, h) {
  const to = Math.atan2(FOOD_MID[1] - cy, FOOD_MID[0] - cx), k = Math.round((to - a) / (Math.PI / 2)), out = a + k * Math.PI / 2;   // the side that faces the middle
  const c = Math.cos(out), s = Math.sin(out), W = k % 2 ? w : d, D = k % 2 ? d : w, rot = out + Math.PI / 2;
  // local frame of the front: u to the right as seen from the ring, n out of the wall, y up
  const at = (u, y, n) => W3([cx + c * (D / 2 - 0.05 + n) - s * u, cy + s * (D / 2 - 0.05 + n) + c * u], y);
  const add = (g, u, y, n, col_, sx = 1, sy = 1, sz = 1) => put(K.paint, g, at(u, y, n), sx, sy, sz, col_, rot);
  box(K.paint, W3([cx, cy], h / 2), W - 0.1, h, D - 0.1, GREEN_BOX, rot);
  box(K.paint, W3([cx, cy], h + 0.02), W - 0.02, 0.06, D - 0.02, col(0x174f3f), rot);
  add(FOOD.window, 0, 0, 0, col(0x15191b));
  for (const u of [-0.45, 0.45]) add(GB, u, 1.76, 0.045, col(0x2b3032), 0.05, 1.08, 0.03);
  add(GB, 0, 1.13, 0.24, GREEN_BOX, W + 0.2, 0.06, 0.5);
  add(GB, 0, 1.05, 0.02, TRIM, W, 0.07, 0.04);
  for (const u of [-W * 0.24, W * 0.24]) add(FOOD.bracket, u, 0, 0, TRIM);
  add(GB, 0, h - 0.72, 0.03, TRIM, W, 0.34, 0.07);
  add(FOOD.sign, 0, h - 0.72, 0, TRIM); add(FOOD.board, 0, h - 0.72, 0, CREAM);
  for (const u of [-1.85, 1.85]) { add(GB, u, h - 0.7, 0.14, col(0x17191a), 0.13, 0.24, 0.13); add(GB, u, h - 0.7, 0.14, col(0xf4e2b4), 0.09, 0.15, 0.14); }
  return { c: [cx, cy], r: Math.max(w, d) * 0.7, h, front: [cx + c * D / 2, cy + s * D / 2], out: [c, s], width: W };
}

// What the same photo shows in front of the food stands: picnic tables of brown wood, and short queue lanes of black
// posts with belts. The drawing has neither, so how many there are and where they stand is an estimate.
const WOOD = [col(0x8f5a37), col(0x9b6540), col(0x84502f)], POSTC = col(0x1a1b1d);
function picnicTable(K, c, a) {
  const f = frame(c, a), B = K.paint, L = 1.8;
  for (let i = 0; i < 5; i++) box(B, f(0, -0.3 + i * 0.15, 0.74), L, 0.04, 0.135, WOOD[i % 3], a);
  for (const v of [-0.68, 0.68]) for (const e of [-0.075, 0.075]) box(B, f(0, v + e, 0.44), L, 0.04, 0.135, WOOD[e > 0 ? 1 : 2], a);
  for (const u of [-0.62, 0.62]) {
    for (const v of [-1, 1]) bar(B, f(u, v * 0.72, 0), f(u, v * 0.26, 0.72), 0.045, WOOD[0], 4);
    bar(B, f(u, -0.78, 0.4), f(u, 0.78, 0.4), 0.04, WOOD[2], 4); bar(B, f(u, -0.36, 0.7), f(u, 0.36, 0.7), 0.035, WOOD[2], 4);
  }
  return [[-0.9, -0.8], [0.9, -0.8], [0.9, 0.8], [-0.9, 0.8]].map(([u, v]) => { const p = f(u, v); return [p.x + ORIGIN[0], ORIGIN[1] - p.z]; });
}
function queueLane(K, s) {
  const r = [-s.out[1], s.out[0]], at = (u, n) => [s.front[0] + r[0] * u + s.out[0] * n, s.front[1] + r[1] * u + s.out[1] * n];
  for (const u of [0.7, 1.75]) for (let i = 0; i < 3; i++) {
    const p = at(u, 1.1 + i * 1.3);
    cyl(K.steel, W3(p), 0.16, 0.025, POSTC, GC8); cyl(K.steel, W3(p), 0.03, 0.95, POSTC, GC8);
    if (i) { const q = at(u, 1.1 + (i - 1) * 1.3); bar(K.paint, W3(p, 0.88), W3(q, 0.88), 0.02, POSTC, 4); }
  }
}

// ---------------- building it all ----------------
const pause = () => new Promise((r) => setTimeout(r, 0));
export async function buildFair(H = {}) {
  const group = new THREE.Group(); group.name = 'fair';
  const K = { paint: new MeshBatch(), steel: new MeshBatch(), lo: !!H.small, mov: [], trains: [] };
  const blocks = [], rideFences = [];   // plan outlines nobody walks into: ride fences and footprints, kiosks, game booths
  const pick = [], items = [], hullMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const keep = (id, g) => { const m = new THREE.Mesh(g, hullMat); m.updateMatrixWorld(); m.userData.id = id; pick.push(m); };
  // Picking volumes, never drawn: the fenced ground of a ride (or a stand's footprint) raised to its height, and
  // round bars along the tall thin parts, so a tap on a planter beside a ride still reaches the planter.
  const clean = (pts) => { const ring = pts.slice(), z = ring[0], e = ring[ring.length - 1]; if (ring.length > 3 && Math.hypot(z[0] - e[0], z[1] - e[1]) < 1e-3) ring.pop(); return ring; };
  const prism = (id, pts, h) => {
    const ring = clean(pts), n = ring.length, pos = [], idx = [];
    for (const [x, y] of ring) pos.push(wx(x), 0, wz(y), wx(x), h, wz(y));
    for (let i = 0; i < n; i++) { const a = 2 * i, b = 2 * ((i + 1) % n); idx.push(a, b, a + 1, b, b + 1, a + 1); }
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(ring.map(([x, y]) => new THREE.Vector2(x, y)), [])) idx.push(2 * a + 1, 2 * b + 1, 2 * c + 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeBoundingSphere();
    keep(id, g);
  };
  const rod = (id, a, b, r) => {
    const g = new THREE.CylinderGeometry(r, r, a.distanceTo(b), 10, 1);
    g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), V(1, 1, 1)));
    keep(id, g);
  };
  const topOf = (B, from) => { let y = 0; for (let i = from + 1; i < B.pos.length; i += 3) if (B.pos[i] > y) y = B.pos[i]; return y; };
  for (const ride of RIDES) {
    const r = rideOf(DWG_NAME[ride.id]); if (!r) continue;
    const p0 = K.paint.pos.length, s0 = K.steel.pos.length;
    FENCES = [];
    const it = BUILDERS[ride.id](K), fences = (it.noFence ? [] : FENCES).concat(it.fp || []);
    for (const f of FENCES.concat(it.fp || [])) blocks.push(clean(f));
    for (const f of FENCES) rideFences.push(clean(f));
    FENCES = null;
    const id = 'ride:' + ride.id, top = Math.max(topOf(K.paint, p0), topOf(K.steel, s0));
    for (const f of fences) prism(id, f, it.low ? 3 : top);
    for (const [a, b, rr] of it.tall || []) rod(id, a, b, rr);
    items.push({ id, c: W3(it.c, 1), r: it.r, h: ride.h, top, name: ride.name, fp: fences.length ? clean(fences[0]) : null });
    await pause();
  }
  // kiosks and game booths
  for (const k of G.kiosks) {
    const s = stand(K, k.fp, k.kind, STAND_KIND[k.kind].h);
    const id = 'k:' + k.code; prism(id, k.fp, s.h + 0.3);
    items.push({ id, c: W3(s.c, 1), r: s.r, h: s.h, name: k.code, kind: k.kind, fp: k.fp, front: s.front, out: s.out, width: s.width });
    blocks.push(clean(k.fp));
    if (k.kind === 'fb') {
      queueLane(K, s);
      const r = [-s.out[1], s.out[0]], tilt = Math.atan2(r[1], r[0]);
      for (const [u, n] of [[-1.3, 5.4], [1.5, 6.6]]) {
        const c = [s.front[0] + r[0] * u + s.out[0] * n, s.front[1] + r[1] * u + s.out[1] * n];
        if (G.planters.some((p) => pointInPoly(c[0], c[1], p.outer) || distToRing(c[0], c[1], p.outer) < 1.6) || G.benches.some((b) => Math.hypot(b.p[0] - c[0], b.p[1] - c[1]) < 1.8)) continue;
        blocks.push(picnicTable(K, c, tilt + (u > 0 ? 0.2 : -0.12)));
      }
    }
  }
  G.games.forEach((g, i) => {
    const s = stand(K, g.fp, 'game', STAND_KIND.game.h, [RED, BLU, PUR, ORG, GRN, PINK, TEAL][i % 7]);
    const id = 'g:' + g.name; prism(id, g.fp, s.h + 0.3);
    items.push({ id, c: W3(s.c, 1), r: s.r, h: s.h, name: GAME_NAME[g.name] || g.name, code: GAME_CODE[g.name], kind: 'game', fp: g.fp, front: s.front, out: s.out, width: s.width });
    blocks.push(clean(g.fp));
  });
  K.trains.forEach((tr, k) => train(K, tr, k));
  await pause();
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.08 });
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.45 });
  for (const [B, mat] of [[K.paint, paint], [K.steel, steel]]) {
    if (B.empty()) continue;
    const m = new THREE.Mesh(B.build(), mat); m.castShadow = m.receiveShadow = true; group.add(m);
  }
  // the moving parts: a group each, at its pivot, inside the group of the part it rides on
  const anims = [], casters = [];
  for (const W of K.mov) {
    const g = new THREE.Group(); g.name = 'moving';
    g.position.copy(W.pivot); if (W.parent) g.position.sub(W.parent.pivot);
    for (const [B, mat] of [[W.paint, paint], [W.steel, steel]]) {
      if (B.empty()) continue;
      const geo = B.build(); geo.translate(-W.pivot.x, -W.pivot.y, -W.pivot.z);
      const m = new THREE.Mesh(geo, mat); m.castShadow = W.shadow; m.receiveShadow = true; g.add(m);
      if (W.shadow) casters.push(m);
    }
    (W.parent ? W.parent.group : group).add(g);
    W.group = g; W.rest = g.position.clone();
    if (W.anim) anims.push(W);
  }
  // t: seconds of the scene's own clock; dt: since the last call
  const animate = (t, dt) => { for (const W of anims) W.anim(W, t, dt); };
  animate(0, 0);
  // the sun's shadow map is drawn on demand, not every frame: once the rides run, the few moving parts that cast a
  // shadow at rest stop casting one, like every other moving part. Returns whether anything changed.
  const moving = (on) => { let changed = false; for (const m of casters) if (m.castShadow === on) { m.castShadow = !on; changed = true; } return changed; };
  return { group, pick, items, blocks, rideFences, animate, moving };
}
