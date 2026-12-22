// The site around the planters, from the as-built drawing (data/site.js, written by tools/site/site_ctx.py): the
// ground of the Wonder Garden zone and the light paving outside it, the perimeter hoarding with its gates, the
// outlines of the VIP lounge and Sela offices, and the existing softscape on the south edge. The shapes are the
// drawing's; what stands on them is estimated: dark green hoarding panels about 2.4 m high on a concrete footing,
// like the panels behind the planters in the site photos, and crowd fences round the two areas.
import * as THREE from 'three';
import S from '../data/site.js';
import { wx, wz, offsetRing, lin } from './const.js';
import { MeshBatch, QuadBatch } from './batch.js';
import { mulberry32, pointInPoly, bbox } from './geo.js';
import { CELL } from './tex.js';

export const SITE = S;
export const HOARD_H = 2.4;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const GB = new THREE.BoxGeometry(1, 1, 1);
const PANEL = new THREE.Color(0x24493b), POST = new THREE.Color(0x2b3133), FOOT = new THREE.Color(0xa29f97), KERB = new THREE.Color(0xc9c5bc), RAIL = new THREE.Color(0xb9bfc3);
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

// A hoarding along a polyline: panels of at most 2.4 m between posts, on a concrete footing.
function hoarding(B, pts, closed, rnd, h = HOARD_H) {
  const m = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < m; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    if (L < 0.05) continue;
    const rot = Math.atan2(dy, dx), n = Math.max(1, Math.round(L / 2.4)), w = L / n;
    box(B, V(wx((a[0] + b[0]) / 2), 0.11, wz((a[1] + b[1]) / 2)), L + 0.3, 0.22, 0.34, FOOT, rot);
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

// A crowd fence along a closed outline, as round the rides: posts about every 2 m, a top rail and a mid rail.
function crowdFence(B, pts, h = 1.1) {
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 0.05) continue;
    const k = Math.max(1, Math.round(L / 2)), A = V(wx(a[0]), 0, wz(a[1])), Bv = V(wx(b[0]), 0, wz(b[1]));
    for (let j = 0; j < k; j++) { const p = A.clone().lerp(Bv, j / k); B.bar(p, p.clone().setY(h), 0.028, 0.028, RAIL, 5); }
    B.bar(A.clone().setY(h), Bv.clone().setY(h), 0.024, 0.024, RAIL, 5);
    B.bar(A.clone().setY(h * 0.5), Bv.clone().setY(h * 0.5), 0.016, 0.016, RAIL, 4);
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
  for (const p of S.hoarding) hoarding(solid, p, false, rnd);
  // the VIP lounge and Sela offices: the drawing shows their outline only, so a crowd fence marks it
  for (const e of S.enclosures) crowdFence(solid, offsetRing(e.pts, -0.4));
  // a kerb along the rest of the zone's edge (the entrance side, the south side and the line inside the L)
  const segs = [];
  for (const p of S.hoarding) for (let i = 0; i < p.length - 1; i++) segs.push([p[i], p[i + 1]]);
  const free = [];
  let run = [];
  for (let i = 0; i < S.zone.length; i++) {
    const a = S.zone[i], b = S.zone[(i + 1) % S.zone.length], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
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
  const sm = new THREE.Mesh(solid.build(), M.matte); sm.castShadow = true; sm.receiveShadow = true; group.add(sm);
  return { group };
}
