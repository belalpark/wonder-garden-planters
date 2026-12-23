// The rest of the as-built drawing around the planters, in 3D where the drawing puts it: the fourteen rides, the
// thirty kiosks, the seven game booths, and the towers and poles of the audio-visual and lighting system.
//
// From the drawing (WG-ASBUILT-00.dwg, ride, kiosk, game and AVL blocks): every position and outline, the fence
// and ride circles, the track lines of the coasters, the sizes written in the blocks, and the heights the ride
// blocks state (H=..). Not from the drawing: the form of each ride beyond its lines (coasters.js, rides.js) and of
// the stands (booths.js), the colours (from site photos where they show them), the height profile of the tracks, and
// the heights the drawing leaves out, which are estimates; the card of each ride says which is which.
//
// The rides run: the parts that move on the real kind of ride (wheels, arms, gondolas, planes, trains) are built
// apart from the rest and turned or moved through an illustrative cycle of loading, running and stopping. The
// speeds and timings are not from the drawing or the operators.
import * as THREE from 'three';
import G from '../data/garden.js?v=560248f2fa';
import { wx, wz } from './const.js?v=560248f2fa';
import { MeshBatch } from './batch.js?v=560248f2fa';
import { pointInPoly, distToRing } from './geo.js?v=560248f2fa';
import { V, UP, W3, artMaterial, RED, BLU, PUR, ORG, GRN, PINK, TEAL } from './ride_kit.js?v=560248f2fa';
import { rideOf, train, energizer, doubleLoop, pirate, coco } from './coasters.js?v=560248f2fa';
import { RIDE_BUILDERS } from './rides.js?v=560248f2fa';
import { stand, STAND_KIND, picnicTable, queueLane, stringLights } from './booths.js?v=560248f2fa';

export { STAND_KIND };
const BUILDERS = { ...RIDE_BUILDERS, energizer, dloop: doubleLoop, pirate, coco };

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
  { id: 'marco', name: 'Marco Polo', h: 5, src: 'est', size: 'Ø 10', kind: 'boats' },
  { id: 'extreme', name: '2 Extreme', h: 55, src: 'dwg', size: '19.2 × 9.3', kind: 'arm' },
  { id: 'coco', name: 'Coco Beach', h: 6, src: 'est', size: '33 × 17', kind: 'family' },
  { id: 'baby', name: 'Baby Aviator', h: 6.7, src: 'dwg', size: '20 × 20', kind: 'kids' },
];
const DWG_NAME = { endeavor: 'Endeavor', spin: 'Spin & Drop', pirate: 'Pirate Coaster', turbine: 'Turbine', breakdance: 'Breakdance', drop: 'Drop Tower', fig8: 'Figure 8', dumbo: 'Dumbo', dloop: 'Double Loop coaster', energizer: 'Energizer', marco: 'marco polo', extreme: '2 Extreme', coco: 'coco beach', baby: 'babyaviator' };

const GAME_CODE = { HOOKADUCK: 'SG01', sinthewheel: 'SG03', sat3: 'SG', DOWNTHECLOWN: 'SG', sat02: 'SG', sat01: 'SG07', pyramid: 'SG08' };
const GAME_NAME = { HOOKADUCK: 'Hook a Duck', sinthewheel: 'Spin the Wheel', sat3: 'SAT 03', DOWNTHECLOWN: 'Down the Clown', sat02: 'SAT 02', sat01: 'SAT 01', pyramid: 'Pyramid Smash' };

// ---------------- building it all ----------------
const pause = () => new Promise((r) => setTimeout(r, 0));
export async function buildFair(H = {}) {
  const group = new THREE.Group(); group.name = 'fair';
  const K = { paint: new MeshBatch(), steel: new MeshBatch(), art: new MeshBatch(), fences: null, lo: !!H.small, mov: [], trains: [] };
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
    const FENCES = K.fences = [];
    const it = BUILDERS[ride.id](K), fences = (it.noFence ? [] : FENCES).concat(it.fp || []);
    for (const f of FENCES.concat(it.fp || [])) blocks.push(clean(f));
    for (const f of FENCES) rideFences.push(clean(f));
    K.fences = null;
    const id = 'ride:' + ride.id, top = Math.max(topOf(K.paint, p0), topOf(K.steel, s0));
    for (const f of fences) prism(id, f, it.low ? 3 : top);
    for (const [a, b, rr] of it.tall || []) rod(id, a, b, rr);
    items.push({ id, c: W3(it.c, 1), r: it.r, h: ride.h, top, name: ride.name, fp: fences.length ? clean(fences[0]) : null });
    await pause();
  }
  // kiosks and game booths
  const food = []; K.keepOut = rideFences;
  for (const k of G.kiosks) {
    const s = stand(K, k.fp, k.kind, { code: k.code });
    const id = 'k:' + k.code; prism(id, k.fp, s.h + 0.3);
    items.push({ id, c: W3(s.c, 1), r: s.r, h: s.h, name: k.code, kind: k.kind, fp: k.fp, front: s.front, out: s.out, width: s.width });
    blocks.push(clean(k.fp));
    if (k.kind === 'fb') {
      food.push(s); queueLane(K, s);
      const r = [-s.out[1], s.out[0]], tilt = Math.atan2(r[1], r[0]);
      for (const [u, n] of [[-1.3, 5.4], [1.5, 6.6]]) {
        const c = [s.front[0] + r[0] * u + s.out[0] * n, s.front[1] + r[1] * u + s.out[1] * n];
        if (G.planters.some((p) => pointInPoly(c[0], c[1], p.outer) || distToRing(c[0], c[1], p.outer) < 1.6) || G.benches.some((b) => Math.hypot(b.p[0] - c[0], b.p[1] - c[1]) < 1.8)) continue;
        blocks.push(picnicTable(K, c, tilt + (u > 0 ? 0.2 : -0.12)));
      }
    }
  }
  stringLights(K, food);
  G.games.forEach((g, i) => {
    const s = stand(K, g.fp, 'game', { name: GAME_NAME[g.name] || g.name, accent: [RED, BLU, PUR, ORG, GRN, PINK, TEAL][i % 7], i });
    const id = 'g:' + g.name; prism(id, g.fp, s.h + 0.3);
    items.push({ id, c: W3(s.c, 1), r: s.r, h: s.h, name: GAME_NAME[g.name] || g.name, code: GAME_CODE[g.name], kind: 'game', fp: g.fp, front: s.front, out: s.out, width: s.width });
    blocks.push(clean(g.fp));
  });
  K.trains.forEach((tr, k) => train(K, tr, k));
  await pause();
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.08 });
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.45 });
  for (const [B, mat] of [[K.paint, paint], [K.steel, steel], [K.art, artMaterial(K.lo)]]) {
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
