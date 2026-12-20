// 2D plan geometry helpers. Plan coordinates are metres, x east, y plan-up.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function polyArea(p) {
  let s = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }
  return s / 2;
}

export function bbox(p) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of p) { if (q[0] < x0) x0 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[0] > x1) x1 = q[0]; if (q[1] > y1) y1 = q[1]; }
  return [x0, y0, x1, y1];
}

export function pointInPoly(x, y, p) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const xi = p[i][0], yi = p[i][1], xj = p[j][0], yj = p[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

export function distToSeg(px, py, a, b) {
  const vx = b[0] - a[0], vy = b[1] - a[1];
  const l = vx * vx + vy * vy;
  let t = l ? ((px - a[0]) * vx + (py - a[1]) * vy) / l : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - a[0] - t * vx, py - a[1] - t * vy);
}

export function distToRing(px, py, p) {
  let m = Infinity;
  for (let i = 0; i < p.length; i++) { const d = distToSeg(px, py, p[i], p[(i + 1) % p.length]); if (d < m) m = d; }
  return m;
}

// Cumulative arc lengths of a closed ring; last entry is the total length.
export function ringLengths(p) {
  const L = [0];
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; L.push(L[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  return L;
}

// Point at arc length s along an open polyline with cumulative lengths L.
export function pointAt(pts, L, s) {
  const total = L[L.length - 1];
  if (s <= 0) return pts[0].slice();
  if (s >= total) return pts[pts.length - 1].slice();
  let lo = 0, hi = L.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m] <= s) lo = m; else hi = m; }
  const t = (s - L[lo]) / (L[hi] - L[lo] || 1);
  return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * t, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * t];
}

export function polyLengths(pts) {
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return L;
}

// Split a closed CCW ring into runs at sharp corners. Returns [{pts, closed, a0, a1}] where a0/a1 are
// the signed turn angles (radians, + = convex for a CCW ring) at the run's first and last point.
export function splitRuns(ring, sharpDeg = 24) {
  const n = ring.length;
  const turn = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = ring[(i - 1 + n) % n], b = ring[i], c = ring[(i + 1) % n];
    const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
    turn[i] = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  }
  const lim = (sharpDeg * Math.PI) / 180;
  const corners = [];
  for (let i = 0; i < n; i++) if (Math.abs(turn[i]) > lim) corners.push(i);
  if (!corners.length) return [{ pts: ring.concat([ring[0]]), closed: true, a0: 0, a1: 0 }];
  const runs = [];
  for (let k = 0; k < corners.length; k++) {
    const i0 = corners[k], i1 = corners[(k + 1) % corners.length];
    const pts = [];
    let i = i0;
    for (;;) { pts.push(ring[i]); if (i === i1 && pts.length > 1) break; i = (i + 1) % n; if (pts.length > n + 1) break; }
    runs.push({ pts, closed: false, a0: turn[i0], a1: turn[i1] });
  }
  return runs;
}

// Principal axis of a ring (unit vector) from its vertices.
export function majorAxis(p) {
  let cx = 0, cy = 0;
  for (const q of p) { cx += q[0]; cy += q[1]; }
  cx /= p.length; cy /= p.length;
  let sxx = 0, syy = 0, sxy = 0;
  for (const q of p) { const dx = q[0] - cx, dy = q[1] - cy; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  return { c: [cx, cy], u: [Math.cos(ang), Math.sin(ang)] };
}

// Parameters t where the line o + t*d crosses a closed ring, sorted ascending.
export function lineCrossings(o, d, ring) {
  const out = [];
  const nx = -d[1], ny = d[0];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const sa = (a[0] - o[0]) * nx + (a[1] - o[1]) * ny;
    const sb = (b[0] - o[0]) * nx + (b[1] - o[1]) * ny;
    if ((sa > 0) === (sb > 0)) continue;
    const k = sa / (sa - sb);
    const px = a[0] + (b[0] - a[0]) * k, py = a[1] + (b[1] - a[1]) * k;
    out.push((px - o[0]) * d[0] + (py - o[1]) * d[1]);
  }
  return out.sort((x, y) => x - y);
}

// Smooth value noise in 2D, deterministic for a seed.
export function makeNoise(seed) {
  const rnd = mulberry32(seed);
  const perm = new Uint8Array(512);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const val = (ix, iy) => perm[(perm[ix & 255] + iy) & 255] / 255;
  const sm = (t) => t * t * (3 - 2 * t);
  return function (x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = sm(x - ix), fy = sm(y - iy);
    const a = val(ix, iy), b = val(ix + 1, iy), c = val(ix, iy + 1), d = val(ix + 1, iy + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

// Distance field of a planter on a regular grid: >0 outside the outer wall line (metres to it),
// <0 inside the soil (metres to the inner wall line), 0 inside the wall itself.
export function planterField(outer, inners, margin = 3, res = 16) {
  const bb = bbox(outer);
  const x0 = bb[0] - margin, y0 = bb[1] - margin;
  const w = Math.ceil((bb[2] - bb[0] + 2 * margin) * res), h = Math.ceil((bb[3] - bb[1] + 2 * margin) * res);
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true });
  const path = (ring) => {
    g.beginPath();
    ring.forEach((q, i) => { const px = (q[0] - x0) * res, py = (q[1] - y0) * res; if (i) g.lineTo(px, py); else g.moveTo(px, py); });
    g.closePath();
  };
  const mask = (rings) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff';
    for (const r of rings) { path(r); g.fill(); }
    const d = g.getImageData(0, 0, w, h).data;
    const m = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) m[i] = d[i * 4] > 127 ? 1 : 0;
    return m;
  };
  // chamfer distance (in pixels) to the nearest pixel where inside !== the pixel's own state
  const dist = (m, wantInside) => {
    const INF = 1e9, D = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) D[i] = (m[i] === 1) === wantInside ? INF : 0;
    const a = 1, b = Math.SQRT2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; let v = D[i]; if (v === 0) continue;
      if (x > 0) v = Math.min(v, D[i - 1] + a);
      if (y > 0) { v = Math.min(v, D[i - w] + a); if (x > 0) v = Math.min(v, D[i - w - 1] + b); if (x < w - 1) v = Math.min(v, D[i - w + 1] + b); }
      D[i] = v;
    }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x; let v = D[i]; if (v === 0) continue;
      if (x < w - 1) v = Math.min(v, D[i + 1] + a);
      if (y < h - 1) { v = Math.min(v, D[i + w] + a); if (x < w - 1) v = Math.min(v, D[i + w + 1] + b); if (x > 0) v = Math.min(v, D[i + w - 1] + b); }
      D[i] = v;
    }
    return D;
  };
  const mo = mask([outer]), mi = mask(inners);
  const dOut = dist(mo, false);  // for pixels outside the outer line: distance to it
  const dIn = dist(mi, true);    // for pixels inside the soil: distance to the inner line
  const F = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) F[i] = mi[i] ? -dIn[i] / res : mo[i] ? 0 : dOut[i] / res;
  const sample = (x, y) => {
    const fx = (x - x0) * res - 0.5, fy = (y - y0) * res - 0.5;
    const ix = Math.max(0, Math.min(w - 2, Math.floor(fx))), iy = Math.max(0, Math.min(h - 2, Math.floor(fy)));
    const tx = Math.max(0, Math.min(1, fx - ix)), ty = Math.max(0, Math.min(1, fy - iy));
    const i = iy * w + ix;
    return (F[i] * (1 - tx) + F[i + 1] * tx) * (1 - ty) + (F[i + w] * (1 - tx) + F[i + w + 1] * tx) * ty;
  };
  return { F, w, h, x0, y0, res, sample, size: [w / res, h / res] };
}
