// The site around the planters, from the as-built drawing (data/site.js?v=560248f2fa, written by tools/site/site_ctx.py): the
// ground of the Wonder Garden zone and the light paving outside it, the perimeter hoarding with its gates, the
// outlines of the VIP lounge and Sela offices, and the existing softscape on the south edge. The shapes are the
// drawing's; what stands on them is estimated: white hoarding panels printed with pink flowers along their foot, as
// behind the planters in the site photos of 20 Dec 2026 (6b0fc067, 8a9cfd9b, 41a74eb0; the partners' names on them
// are left out), on a concrete footing; a low kerb round each of the two areas.
// Height of the hoarding: about 2.4 m. Read off 8a9cfd9b, taken at the east end of P31 looking south with the
// hoarding 18 to 20 m away (camera placed on the plan by the hoarding's foot and the notch in its line, the wall of
// P26 and the corner of a game booth): its top stands 2.7 degrees above eye level. It reads 2.4 m on the left of
// the photo and nearer 2.2 m on the right, so good to about 0.3 m; it was 3 m by eye before.
// South of the zone, inside the L, stand things the as-built does not draw: see NEIGHBOURS below.
import * as THREE from 'three';
import S from '../data/site.js?v=560248f2fa';
import { wx, wz, offsetRing, lin } from './const.js?v=560248f2fa';
import { MeshBatch, QuadBatch } from './batch.js?v=560248f2fa';
import { mulberry32, pointInPoly, bbox } from './geo.js?v=560248f2fa';
import { CELL } from './tex.js?v=560248f2fa';

export const SITE = S;
export const HOARD_H = 2.4;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const GB = new THREE.BoxGeometry(1, 1, 1);
const PANEL = new THREE.Color(0xe9e7e1), POST = new THREE.Color(0x2b3133), FOOT = new THREE.Color(0xa29f97), KERB = new THREE.Color(0xc9c5bc);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color();
function box(B, p, sx, sy, sz, c, rotY) { _q.setFromAxisAngle(V(0, 1, 0), rotY); _m.compose(p, _q, _s.set(sx, sy, sz)); B.add(GB, _m, c); }

// Zone mask for the ground shader: 1 inside the zone, 0 outside, on a grid in world x, z.
export function zoneMask(size = 2048) {
  const xs = S.zone.map((p) => wx(p[0])), zs = S.zone.map((p) => wz(p[1])), pad = 8;
  const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, z0 = Math.min(...zs) - pad, z1 = Math.max(...zs) + pad;
  const W = size, H = Math.max(4, Math.round(size * (z1 - z0) / (x1 - x0) / 4) * 4);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.beginPath();
  S.zone.forEach((p, i) => { const u = (wx(p[0]) - x0) / (x1 - x0) * W, v = (wz(p[1]) - z0) / (z1 - z0) * H; if (i) g.lineTo(u, v); else g.moveTo(u, v); });
  g.closePath(); g.fill();
  const src = g.getImageData(0, 0, W, H).data, a = new Uint8Array(W * H);
  for (let i = 0; i < a.length; i++) a[i] = src[i * 4];
  const tex = new THREE.DataTexture(a, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.unpackAlignment = 1; tex.needsUpdate = true;
  return { tex, box: new THREE.Vector4(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0)) };
}

// The ground shader: asphalt inside the zone, light paving outside, keeping a little of the asphalt's grain.
export function zoneGround(mat, mask) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uZone = { value: mask.tex }; sh.uniforms.uZoneBox = { value: mask.box }; sh.uniforms.uOut = { value: new THREE.Color(0xa8a297) };
    sh.vertexShader = 'varying vec2 vZoneP;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vZoneP = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;');
    sh.fragmentShader = 'uniform sampler2D uZone;\nuniform vec4 uZoneBox;\nuniform vec3 uOut;\nvarying vec2 vZoneP;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 zq = ( vZoneP - uZoneBox.xy ) * uZoneBox.zw;
        float zin = texture2D( uZone, zq ).r * step( 0.0, zq.x ) * step( zq.x, 1.0 ) * step( 0.0, zq.y ) * step( zq.y, 1.0 );
        float grain = clamp( diffuseColor.g / 0.11, 0.6, 1.5 );
        diffuseColor.rgb = mix( uOut * mix( 1.0, grain, 0.3 ), diffuseColor.rgb, zin ); }`);
  };
  mat.customProgramCacheKey = () => 'zone';
  mat.needsUpdate = true;
  return mat;
}

// The print of the hoarding, 4.8 m (two panels) wide: white with a row of pink flowers and green leaves at the foot.
function hoardPrint() {
  const W = 1024, H = 640, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), k = W / 4.8; g.fillStyle = '#f3f1ec'; g.fillRect(0, 0, W, H);
  const petal = (x, y, a, l, w, c) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-w, -l * 0.35, -w * 0.7, -l * 0.8, 0, -l); g.bezierCurveTo(w * 0.7, -l * 0.8, w, -l * 0.35, 0, 0); g.fill(); g.restore(); };
  const pinks = ['#d9306f', '#ea5f92', '#f490b3', '#c4215c'], greens = ['#2f7d5b', '#3f9a6b', '#1f6650'];
  for (let i = 0; i < 17; i++) for (const ox of [-W, 0, W]) {
    const x = ((i + 0.5) / 17) * W + ox, h = (0.5 + ((i * 7) % 5) * 0.13) * k, y = H - h, s = (0.15 + ((i * 3) % 4) * 0.025) * k, dx = ((i * 5) % 3 - 1) * 10;
    g.strokeStyle = greens[i % 3]; g.lineWidth = 5; g.beginPath(); g.moveTo(x, H); g.quadraticCurveTo(x + dx, H - h * 0.5, x, y); g.stroke();
    petal(x, H - h * 0.18, 0.7, h * 0.55, 15, greens[(i + 1) % 3]); petal(x, H - h * 0.1, -0.75, h * 0.6, 16, greens[(i + 2) % 3]);
    if (i % 3 === 2) for (let q = 0; q < 6; q++) petal(x, y, q * Math.PI / 3, s * 0.8, s * 0.3, pinks[(q + i) % 4]);
    else { for (const a of [-0.95, 0.95, -0.5, 0.5, 0]) petal(x, y + s * 0.4, a, s * 1.35, s * 0.36, pinks[Math.abs(Math.round(a * 4) + i) % 4]); }
  }
  g.fillStyle = 'rgba(70,80,80,.35)'; for (const x of [0, W / 2]) g.fillRect(x, 0, 3, H);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
// A hoarding along a polyline: panels of at most 2.4 m between posts, on a concrete footing.
// F: the printed faces, toward the site (inside: a point within it).
function hoarding(B, F, pts, closed, rnd, inside, h = HOARD_H) {
  const m = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < m; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    if (L < 0.05) continue;
    const rot = Math.atan2(dy, dx), n = Math.max(1, Math.round(L / 2.4)), w = L / n;
    box(B, V(wx((a[0] + b[0]) / 2), 0.11, wz((a[1] + b[1]) / 2)), L + 0.3, 0.22, 0.34, FOOT, rot);
    { // the print runs along the whole wall
      const s0 = Math.sign(dx * (inside[1] - a[1]) - dy * (inside[0] - a[0])) || 1, nx = -dy / L * s0 * 0.032, ny = dx / L * s0 * 0.032, y0 = 0.22, y1 = h - 0.05, i0 = F.pos.length / 3;
      for (const [q, y, u, v] of [[a, y0, 0, 0], [b, y0, 1, 0], [b, y1, 1, 1], [a, y1, 0, 1]]) { F.pos.push(wx(q[0] + nx), y, wz(q[1] + ny)); F.nor.push(nx / 0.032, 0, -ny / 0.032); F.uv.push(u * n / 2 * s0, v); }
      if (s0 < 0) F.idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3); else F.idx.push(i0, i0 + 2, i0 + 1, i0, i0 + 3, i0 + 2);
    }
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, cx = a[0] + dx * t, cy = a[1] + dy * t;
      box(B, V(wx(cx), 0.2 + (h - 0.2) / 2, wz(cy)), w - 0.04, h - 0.2, 0.05, _c.copy(PANEL).multiplyScalar(0.9 + rnd() * 0.16), rot);
      box(B, V(wx(cx), h - 0.03, wz(cy)), w, 0.06, 0.07, POST, rot);
    }
    for (let k = 0; k <= n; k++) {
      if (k === n && (closed || i < m - 1)) continue;   // the next segment puts its own first post here
      const t = k / n;
      box(B, V(wx(a[0] + dx * t), h / 2 + 0.03, wz(a[1] + dy * t)), 0.09, h + 0.06, 0.09, POST, rot);
    }
  }
}

// A raised kerb along a polyline.
function kerb(B, pts, closed, w = 0.3, h = 0.12, c = KERB) {
  const m = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < m; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    if (L < 0.05) continue;
    box(B, V(wx((a[0] + b[0]) / 2), h / 2, wz((a[1] + b[1]) / 2)), L + w * 0.5, h, w, c, Math.atan2(dy, dx));
  }
}

const segDist = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
};

// ---------------------------------------------------------------------------------------------------------------
// The line inside the L, and what stands behind it. The as-built draws this line red like the hoarding; on the shop
// drawing ATICO-RY63-BDTS-AB-AR-26-001 (sheet 5) it is the boundary of the neighbouring plot. Photo 8a9cfd9b shows
// the white printed hoarding on its east stretch, behind P26; the rest of the line is taken to be the same. The
// shop drawing marks an "Existing Gate" 42 m long on it from plan x -7.4 to 34.4: what the gate looks like is not
// known, so that stretch is left open. (Indices are those of the zone polygon in data/site.js.)
const Z = S.zone, GATE_END = [34.4, Z[3][1]];
const INNER = [
  { pts: [Z[9], Z[8], Z[7], Z[6], Z[5], Z[4], Z[3], GATE_END], inside: [60, 40] },
  { pts: [Z[2], Z[1], Z[0]], inside: [-100, -20] },
];

// NEIGHBOURS: what stands behind that line, as far as the photos of 20 Dec 2026 show it. Nothing here is on a
// drawing with its shape. Everything is placed by sight lines read off one phone photo (8a9cfd9b, taken at the east
// end of P31 looking south) and scaled by taking the cladding's bands as 1 m high, so sizes are estimates: good to
// some 15 % in the lines of sight, and to a quarter or so in distance and height. Seen from other places it may
// well be off; a second photo (6b0fc067) shows the same things from the north-east but could not be fitted.
// tent     a white fabric tent running south-west. A steel truss stands at its end: about 20 m across and 14.5 m
//          high, with short straight legs and a roof squarer than an ellipse (fitted to the truss's outer edge in
//          the photo to 2 pixels). The cloth's frames follow every 10 m (their feet fall where the photo has
//          them), a little inside that line, and the cloth swells between them (both fitted to the tent's line
//          against the sky, to about 5 pixels). Each bay has a wide arched way in on the garden side, about 7.6 m
//          by 5.5 m, between lattice legs. Four bays are seen; what lies beyond them is not.
// annex    a flat-roofed building clad in white bands, standing before the tent's end and running north-east
//          towards the hoarding: about 9 m high. Its far sides are not seen.
// block    the outlined block east of P27 and P32, with the strip the as-built labels SCAFFOLDING along its west
//          side: outline from the drawing. 6b0fc067 shows a tall violet printed wall there; its artwork is left
//          out. Heights (6 m and 5.5 m) and the block's own look are guesses.
// The shop drawing has a solid black block of 40.7 x 28.4 m where the annex and the tent's end stand. What it is
// is not said, and the photo's walls do not run along its sides, so it is not built.
const FABRIC = new THREE.Color(0xf0eee8), CLAD = new THREE.Color(0xe5e3dd), JOINT = new THREE.Color(0xb4b2ab), TRUSS = new THREE.Color(0xf2e6c6);
const ROOF = new THREE.Color(0xd6d4cd), DARK = new THREE.Color(0x2c3033), INSIDE = new THREE.Color(0xad9883), BANNER = new THREE.Color(0x6c5cab), HALLB = new THREE.Color(0xdbd8d0);
// near, far: the outer feet of the truss at the tent's end; heading: the way the tent runs from it; leg, rise, pow:
// the truss's outer line; truss: its depth; inset: how far inside that line the cloth's frames lie; bay: the spacing
// of the frames; door: width and height of the way in under each bay; lobe: how far the cloth swells between two
// frames; hem: how high the frames' lattice legs show.
const TENT = { near: [103.6, 2.4], far: [119.9, -8.8], heading: 215.6, leg: 2.9, rise: 11.7, pow: 3.4, truss: 1.3, inset: 0.6, bay: 10, bays: 4, door: [7.6, 5.5], lobe: 0.7, hem: 4.4 };
const ANNEX = { ring: [[105.6, 3.1], [116.6, 10.2], [123.7, -0.7], [117.3, -4.8]], h: 9 };
const BLOCK = { c: [129.35, 36.64], along: [0.3967, 0.918], len: 20.15, deep: 15.03, h: 5.5 };
const SCAF = { h: 6, deep: 3, wings: [[[114.5, 28.79], [118.13, 37.27]], [[121.17, 44.38], [124.92, 52.81]]] };

// A frame on the plan: origin o, heading ang (radians, anticlockwise from plan x). p(s, t, y): the point s along
// it, t to its left, y up, in the scene's coordinates; d: the same for a direction.
const frame = (o, ang) => {
  const ux = Math.cos(ang), uy = Math.sin(ang);
  return { ang, p: (s, t, y) => V(wx(o[0] + ux * s - uy * t), y, wz(o[1] + uy * s + ux * t)), d: (s, t, y) => V(ux * s - uy * t, y, -(uy * s + ux * t)) };
};
// The tent's cross-section over its legs: |t / w|^pow + (z / rise)^pow = 1. a runs 0..PI across the span; gives
// t (to the left), the height and the outward normal there.
const profile = (a, w, leg, rise, pow) => {
  const c = Math.cos(a), s = Math.max(0, Math.sin(a)), e = 2 / pow, sg = Math.sign(c);
  const nt = -sg * Math.abs(c) ** (2 - e) / w, nz = s ** (2 - e) / rise, l = Math.hypot(nt, nz) || 1;
  return [-sg * w * Math.abs(c) ** e, leg + rise * s ** e, nt / l, nz / l];
};
function tri(idx, pos, nor, a, b, c) {   // wound to agree with the normals given
  const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2];
  const vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
  const d = (uy * vz - uz * vy) * nor[a * 3] + (uz * vx - ux * vz) * nor[a * 3 + 1] + (ux * vy - uy * vx) * nor[a * 3 + 2];
  if (d >= 0) idx.push(a, b, c); else idx.push(a, c, b);
}
function geomOf(pos, nor, idx) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
// The fabric over one bay, in frame f: from the line s = sa(t) to s = sb, down to the height low(q); qs: where
// along the bay (0..1) its columns stand. T: half-span w, leg, rise, pow, lobe. inward: the lining, a little inside
// and seen from within.
function bayGeom(f, T, sa, sb, low, qs, rows, inward = false) {
  const pos = [], nor = [], idx = [], sg = inward ? -1 : 1, d = inward ? -0.35 : 0, N = rows + 3, cols = qs.length - 1;
  for (const q of qs) {
    const swell = inward ? 0 : T.lobe * Math.sin(Math.PI * q), w = T.w + d + swell / 2, rise = T.rise + d + swell;
    const tilt = inward ? 0 : T.lobe * Math.PI * Math.cos(Math.PI * q);   // the swell's slope along the bay, times its length
    const lo = low(q), a0 = lo > T.leg ? Math.asin(Math.min(1, ((lo - T.leg) / rise) ** (T.pow / 2))) : 0, row = [];
    for (let k = 0; k <= rows; k++) row.push(profile(a0 + (Math.PI - 2 * a0) * k / rows, w, T.leg, rise, T.pow));
    const a = row[0], b = row[rows];
    row.unshift([a[0], Math.min(lo, a[1]), a[2], a[3]]); row.push([b[0], Math.min(lo, b[1]), b[2], b[3]]);   // down the legs
    for (const [t, z, nt, nz] of row) {
      const s0 = sa(t), L = sb - s0, p = f.p(s0 + L * q, t, z), n = f.d(-tilt / L * (0.5 * nt * nt + nz * nz) * sg, nt * sg, nz * sg).normalize();
      pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z);
    }
  }
  for (let i = 0; i < cols; i++) for (let k = 0; k < N - 1; k++) { const a = i * N + k, b = a + N; tri(idx, pos, nor, a, b, b + 1); tri(idx, pos, nor, a, b + 1, a + 1); }
  return geomOf(pos, nor, idx);
}
// The end wall under the frame on the line s = sa(t), facing out = 1 towards +s or -1 towards -s.
function endGeom(f, T, sa, out) {
  const pos = [], nor = [], idx = [], rows = 24, k = sa(1) - sa(0), l = Math.hypot(1, k), n = f.d(out / l, -out * k / l, 0);
  for (let i = 0; i <= rows; i++) {
    const [t, z] = profile(Math.PI * i / rows, T.w, T.leg, T.rise, T.pow);
    for (const y of [0, z]) { const p = f.p(sa(t), t, y); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); }
  }
  for (let i = 0; i < rows; i++) { const a = i * 2; tri(idx, pos, nor, a, a + 2, a + 3); tri(idx, pos, nor, a, a + 3, a + 1); }
  return geomOf(pos, nor, idx);
}
// The frame's own line from foot to foot: [t, z, normal] at n steps over the roof, with the legs below.
const frameLine = (T, n) => [[-T.w, 0, -1, 0], [-T.w, T.leg / 2, -1, 0], ...Array.from({ length: n + 1 }, (_, k) => profile(Math.PI * k / n, T.w, T.leg, T.rise, T.pow)), [T.w, T.leg / 2, 1, 0], [T.w, 0, 1, 0]];
// The steel truss at the tent's end: two chords with posts and braces, in two planes a metre apart, standing just
// off the end wall on the line s = sa(t). T is its outer line; the inner chord lies depth inside it.
function trussFrame(B, f, T, sa, depth) {
  const line = frameLine(T, 26), at = (q, off, ds) => { const t = q[0] - q[2] * off; return f.p(sa(t) - ds, t, Math.max(0, q[1] - q[3] * off)); };
  for (const ds of [0.3, 1.3]) {
    const I = line.map((q) => at(q, depth, ds)), O = line.map((q) => at(q, 0, ds));
    for (let k = 0; k < line.length; k++) {
      B.bar(I[k], O[k], 0.05, 0.05, TRUSS, 5);
      if (k < line.length - 1) { B.bar(I[k], I[k + 1], 0.09, 0.09, TRUSS, 5); B.bar(O[k], O[k + 1], 0.09, 0.09, TRUSS, 5); B.bar(k % 2 ? O[k] : I[k], k % 2 ? I[k + 1] : O[k + 1], 0.045, 0.045, TRUSS, 5); }
    }
  }
  for (const q of line) for (const off of [0, depth]) B.bar(at(q, off, 0.3), at(q, off, 1.3), 0.04, 0.04, TRUSS, 5);
}
// A wall of level bands of cladding from a to b, each about a metre high.
function banded(B, a, b, h, t = 0.3) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), rot = Math.atan2(dy, dx), c = V(wx((a[0] + b[0]) / 2), 0, wz((a[1] + b[1]) / 2)), n = Math.round(h), bh = h / n;
  box(B, c.clone().setY(h / 2), L, h, t, JOINT, rot);
  for (let k = 0; k < n; k++) box(B, c.clone().setY((k + 0.5) * bh), L + 0.06, bh - 0.07, t + 0.1, _c.copy(CLAD).multiplyScalar(0.96 + 0.02 * ((k * 7) % 3)), rot);
}
// B: everything that is not cloth; C: the tent's cloth, which lets the daylight through (see buildSite).
function neighbours(B, C) {
  const I4 = new THREE.Matrix4(), put = (to, g, c) => { to.add(g, I4, c); g.dispose(); };
  { // the tent: the truss at its end stands askew to its length, as measured, so the first bay starts on a slant
    const P = TENT, ang = P.heading * Math.PI / 180, ux = Math.cos(ang), uy = Math.sin(ang), dx = P.far[0] - P.near[0], dy = P.far[1] - P.near[1];
    const across = -uy * dx + ux * dy, slant = (ux * dx + uy * dy) / across;
    const O = { ...P, w: across / 2 }, T = { ...P, w: O.w - P.inset, rise: P.rise - P.inset };   // the truss's outer line; the cloth's frames
    const f = frame([(P.near[0] + P.far[0]) / 2, (P.near[1] + P.far[1]) / 2], ang), end = (t) => slant * t;
    const s1 = end(-O.w) + P.bay, at = (j) => (j ? s1 + (j - 1) * P.bay : null), last = at(P.bays), hw = P.door[0] / 2 / P.bay;
    const door = (q) => { const x = Math.abs(q - 0.5) / hw; return x < 1 ? P.door[1] * (1 - x ** 3) ** (1 / 3) : 0; };   // upright sides, a flat arch over them
    const qs = [0, 0.04, 0.08, ...Array.from({ length: 15 }, (_, i) => 0.5 - hw * Math.cos(Math.PI * i / 14)), 0.92, 0.96, 1];   // close together where the way in begins
    for (let j = 0; j < P.bays; j++) put(C, bayGeom(f, T, j ? () => at(j) : end, at(j + 1), door, qs, 22), _c.copy(FABRIC).multiplyScalar(j % 2 ? 0.97 : 1));
    put(B, bayGeom(f, T, (t) => end(t) + 0.4, last - 0.4, () => 0, [0, 0.2, 0.4, 0.6, 0.8, 1], 22, true), INSIDE);   // the dim inside, seen through the ways in
    put(C, endGeom(f, T, end, -1), FABRIC); put(C, endGeom(f, T, () => last, 1), FABRIC);
    trussFrame(B, f, O, end, P.truss);
    const rib = _c.copy(FABRIC).multiplyScalar(0.84).clone();
    for (let j = 1; j <= P.bays; j++) {
      const s = at(j), line = frameLine(T, 18).map((q) => f.p(s, q[0] + q[2] * 0.05, q[1] + q[3] * 0.05));   // the frames show as ribs under the cloth
      for (let k = 0; k < line.length - 1; k++) B.bar(line[k], line[k + 1], 0.12, 0.12, rib, 5);
      for (const t of [-T.w - 0.15, T.w + 0.15]) {   // and their lattice legs stand before it between the ways in
        const p = (ds, y) => f.p(s + ds, t, y), h = P.hem, m = h / 2;
        for (const ds of [-0.9, 0.9]) B.bar(p(ds, 0), p(ds, h), 0.07, 0.07, TRUSS, 5);
        for (const y of [m, h]) B.bar(p(-0.9, y), p(0.9, y), 0.05, 0.05, TRUSS, 5);
        for (const y of [0, m]) { B.bar(p(-0.9, y), p(0.9, y + m), 0.04, 0.04, TRUSS, 5); B.bar(p(0.9, y), p(-0.9, y + m), 0.04, 0.04, TRUSS, 5); }
      }
    }
  }
  { // the banded building before the tent's end
    const A = ANNEX, r = A.ring, pos = [], nor = [], idx = [];
    for (let i = 0; i < r.length; i++) banded(B, r[i], r[(i + 1) % r.length], A.h);
    for (const [x, y] of r) { pos.push(wx(x), A.h + 0.05, wz(y)); nor.push(0, 1, 0); }
    for (let i = 1; i < r.length - 1; i++) tri(idx, pos, nor, 0, i, i + 1);
    put(B, geomOf(pos, nor, idx), ROOF);
  }
  { // the block east of P27 and P32 and the scaffolding along its west side
    const K = BLOCK, rot = Math.atan2(K.along[1], K.along[0]);
    box(B, V(wx(K.c[0]), K.h / 2, wz(K.c[1])), K.len, K.h, K.deep, HALLB, rot);
    const n = [K.along[1], -K.along[0]];   // from the scaffolding's face towards the block
    for (const [a, b] of SCAF.wings) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), mx = (a[0] + b[0]) / 2 + n[0] * SCAF.deep / 2, my = (a[1] + b[1]) / 2 + n[1] * SCAF.deep / 2;
      box(B, V(wx(mx), SCAF.h / 2, wz(my)), L, SCAF.h, SCAF.deep, BANNER, rot);
      box(B, V(wx(mx), 0.25, wz(my)), L + 0.06, 0.5, SCAF.deep + 0.06, _c.copy(BANNER).multiplyScalar(0.55), rot);
    }
    const a = SCAF.wings[0][1], b = SCAF.wings[1][0], L = Math.hypot(b[0] - a[0], b[1] - a[1]);   // over the way in between the wings
    box(B, V(wx((a[0] + b[0]) / 2 + n[0] * 0.2), 4.9, wz((a[1] + b[1]) / 2 + n[1] * 0.2)), L, 2.2, 0.4, BANNER, rot);
    box(B, V(wx((a[0] + b[0]) / 2 + n[0] * (SCAF.deep - 0.1)), 1.9, wz((a[1] + b[1]) / 2 + n[1] * (SCAF.deep - 0.1))), L, 3.8, 0.2, DARK, rot);
  }
}

function flatGeom(ring, y, uvScale) {
  const sh = new THREE.Shape(ring.map(([x, yy]) => new THREE.Vector2(wx(x), -wz(yy))));
  const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); g.translate(0, y, 0);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / uvScale, p.getZ(i) / uvScale);
  return g;
}

// M: material library of the garden view; small: phones (fewer shrubs).
export function buildSite(M, { small = false } = {}) {
  const group = new THREE.Group(); group.name = 'site';
  const rnd = mulberry32(2026), solid = new MeshBatch();
  // perimeter hoarding and the two fenced areas
  const F = { pos: [], nor: [], uv: [], idx: [] };
  for (const p of S.hoarding) hoarding(solid, F, p, false, rnd, [0, 40]);
  for (const p of INNER) hoarding(solid, F, p.pts, false, rnd, p.inside);
  {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(F.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(F.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(F.uv, 2)); g.setIndex(F.idx);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: hoardPrint(), roughness: 0.75, side: THREE.DoubleSide })); m.receiveShadow = true; m.name = 'hoarding-print'; group.add(m);
  }
  // the VIP lounge and Sela offices: the drawing shows their outline only, so a low kerb marks it and nothing is
  // built on them
  for (const e of S.enclosures) kerb(solid, e.pts, true, 0.22, 0.1);
  // a kerb along the rest of the zone's edge (the entrance side and the existing gate)
  const segs = [];
  for (const p of [...S.hoarding, ...INNER.map((q) => q.pts)]) for (let i = 0; i < p.length - 1; i++) segs.push([p[i], p[i + 1]]);
  const free = [], edge = [...Z.slice(0, 3), GATE_END, ...Z.slice(3)];   // the gate's end splits its edge
  let run = [];
  for (let i = 0; i < edge.length; i++) {
    const a = edge[i], b = edge[(i + 1) % edge.length], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const covered = segs.some(([s, t]) => segDist(mid, s, t) < 1.2 && segDist(a, s, t) < 1.2 && segDist(b, s, t) < 1.2);
    if (covered) { if (run.length > 1) free.push(run); run = []; continue; }
    if (!run.length) run.push(a);
    run.push(b);
  }
  if (run.length > 1) free.push(run);
  for (const r of free) kerb(solid, r, false);
  // outlines outside the zone, from the drawing: kerbs only (what stands there is not drawn)
  for (const o of S.outlines) kerb(solid, o, true, 0.25, 0.1, FOOT);
  // existing softscape: lawn inside a kerb, with low shrubs
  const lawn = new THREE.Group(), cards = new QuadBatch();
  const greens = ['#3f5f2b', '#4d6e31', '#5a7a35', '#36532a'].map(lin);
  for (const ring of S.softscape) {
    const g = flatGeom(ring, 0.1, 1.6), m = new THREE.Mesh(g, M.lawn); m.receiveShadow = true; lawn.add(m);
    kerb(solid, ring, true, 0.2, 0.16);
    const [x0, y0, x1, y1] = bbox(ring), area = (x1 - x0) * (y1 - y0), n = Math.round(area / (small ? 9 : 5));
    for (let k = 0, tries = 0; k < n && tries < n * 20; tries++) {
      const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0);
      if (!pointInPoly(x, y, ring)) continue;
      if (ring.some((q, i) => segDist([x, y], q, ring[(i + 1) % ring.length]) < 0.7)) continue;
      k++;
      const s = 0.7 + rnd() * 0.6, c0 = greens[Math.floor(rnd() * greens.length)], c1 = c0.map((v) => v * 1.25);
      for (let j = 0; j < 3; j++) {
        const a = rnd() * Math.PI + j * Math.PI / 3, side = [Math.cos(a), 0, Math.sin(a)];
        cards.card([wx(x), 0.1, wz(y)], [0, 1, 0], side, s * 1.3, s, CELL.ficus, c0, c1, 0.6);
      }
    }
  }
  group.add(lawn);
  if (!cards.empty()) { const m = new THREE.Mesh(cards.build(), M.floraFree); m.castShadow = true; m.receiveShadow = true; group.add(m); }
  const cloth = new MeshBatch();
  neighbours(solid, cloth);
  const sm = new THREE.Mesh(solid.build(), M.matte); sm.castShadow = true; sm.receiveShadow = true; group.add(sm);
  // White tent cloth lets daylight through: its shaded side stays nearly as bright as the sky (8a9cfd9b). The page's
  // lights do not pass through things, so the cloth is given a steady glow of its own in their place.
  const cm = new THREE.Mesh(cloth.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, emissive: 0xfffaf0, emissiveIntensity: 0.2 }));
  cm.castShadow = true; cm.receiveShadow = true; cm.name = 'tent-cloth'; group.add(cm);
  return { group };
}
