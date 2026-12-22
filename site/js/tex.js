// Procedural textures. Nothing here is a photograph: colours are matched to the site photos,
// patterns are drawn with canvas so the page ships no third-party images.
import * as THREE from 'three';
import { mulberry32, makeNoise } from './geo.js';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function fbm(n, x, y, oct = 4, lac = 2, gain = 0.5) {
  let a = 0.5, f = 1, s = 0, norm = 0;
  for (let i = 0; i < oct; i++) { s += a * n(x * f, y * f); norm += a; a *= gain; f *= lac; }
  return s / norm;
}

function texFrom(cv, { srgb = true, repeat = null, aniso = 8, mip = true } = {}) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.anisotropy = aniso;
  t.generateMipmaps = mip;
  if (!mip) t.minFilter = THREE.LinearFilter;
  return t;
}

// Height field (Float32Array, w*h, tiling) to a tangent-space normal map canvas.
function normalFromHeight(H, w, h, strength = 2) {
  const cv = canvas(w, h), g = cv.getContext('2d'), img = g.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const xl = H[y * w + ((x + w - 1) % w)], xr = H[y * w + ((x + 1) % w)];
    const yu = H[((y + h - 1) % h) * w + x], yd = H[((y + 1) % h) * w + x];
    let nx = (xl - xr) * strength, ny = (yd - yu) * strength, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * w + x) * 4;
    d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return cv;
}

// Tiling noise helper: sample noise on a torus so the texture repeats without seams.
function tileNoise(n, x, y, w, h, scale) {
  const u = x / w, v = y / h;
  const a = n(u * scale, v * scale), b = n((u - 1) * scale, v * scale), c = n(u * scale, (v - 1) * scale), d = n((u - 1) * scale, (v - 1) * scale);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

function fillPixels(w, h, fn) {
  const cv = canvas(w, h), g = cv.getContext('2d'), img = g.createImageData(w, h), d = img.data;
  const out = [0, 0, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    fn(x, y, out);
    const i = (y * w + x) * 4;
    d[i] = out[0]; d[i + 1] = out[1]; d[i + 2] = out[2]; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return cv;
}

export function asphalt() {
  const S = 512, n = makeNoise(11), n2 = makeNoise(12), rnd = mulberry32(5);
  const H = new Float32Array(S * S);
  const speck = new Float32Array(S * S);
  for (let i = 0; i < 9000; i++) {   // aggregate
    const x = Math.floor(rnd() * S), y = Math.floor(rnd() * S), r = 1 + Math.floor(rnd() * 2), v = 0.35 + rnd() * 0.65;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r) speck[((y + dy + S) % S) * S + ((x + dx + S) % S)] = v;
  }
  const cv = fillPixels(S, S, (x, y, o) => {
    const m = tileNoise(n, x, y, S, S, 9), f = tileNoise(n2, x, y, S, S, 90);
    const s = speck[y * S + x];
    const v = 80 + m * 5 + f * 13 + s * 30;
    H[y * S + x] = f * 0.6 + s * 0.8;
    o[0] = v; o[1] = v + 1; o[2] = v + 3;
  });
  return { map: texFrom(cv, { repeat: [1, 1] }), normalMap: texFrom(normalFromHeight(H, S, S, 2.2), { srgb: false, repeat: [1, 1] }) };
}

// 2 x 2 atlas of split-face blocks. Each cell is one block face with a worn chamfer round it.
export function blockAtlas() {
  const CW = 512, CH = 256, W = CW * 2, Hh = CH * 2;
  const H = new Float32Array(W * Hh);
  const noises = [makeNoise(21), makeNoise(22), makeNoise(23), makeNoise(24)];
  const fine = makeNoise(29), rnd = mulberry32(77);
  const specks = new Float32Array(W * Hh);
  for (let i = 0; i < 26000; i++) { const x = Math.floor(rnd() * W), y = Math.floor(rnd() * Hh); specks[y * W + x] = rnd() < 0.5 ? -(0.3 + rnd() * 0.5) : 0.3 + rnd() * 0.6; }
  const cv = fillPixels(W, Hh, (x, y, o) => {
    const cx = x >= CW ? 1 : 0, cy = y >= CH ? 1 : 0, c = cy * 2 + cx;
    const u = (x - cx * CW) / CW, v = (y - cy * CH) / CH;
    const n = noises[c];
    const lump = fbm(n, u * 5 + c * 7.3, v * 2.6, 4);            // broad split-face relief
    const ridge = 1 - Math.abs(2 * fbm(n, u * 11 + 3.1, v * 6 + c, 3) - 1);
    const grain = fine(x * 0.35, y * 0.35);
    const edge = Math.min(u, 1 - u) * CW, edgeV = Math.min(v, 1 - v) * CH;
    const e = Math.min(edge, edgeV);
    const bevel = Math.min(1, e / 13);                           // 0 at the arris
    const h = (lump * 0.9 + ridge * 0.35 + grain * 0.12) * (0.25 + 0.75 * bevel) + bevel * 0.5;
    H[y * W + x] = h;
    const sp = specks[y * W + x];
    const tone = 0.80 + lump * 0.26 + ridge * 0.06 + sp * 0.10;
    const ao = 0.62 + 0.38 * Math.min(1, e / 9);
    const warm = [0, 0.012, -0.012, 0.02][c];
    o[0] = Math.min(255, 201 * tone * ao * (1 + warm));
    o[1] = Math.min(255, 183 * tone * ao);
    o[2] = Math.min(255, 146 * tone * ao * (1 - warm));
  });
  return { map: texFrom(cv), normalMap: texFrom(normalFromHeight(H, W, Hh, 5.5), { srgb: false }) };
}

export function capConcrete() {
  const S = 512, n = makeNoise(31), n2 = makeNoise(32), rnd = mulberry32(8);
  const H = new Float32Array(S * S);
  const pits = new Float32Array(S * S);
  for (let i = 0; i < 700; i++) { const x = Math.floor(rnd() * S), y = Math.floor(rnd() * S); pits[y * S + x] = 1; pits[y * S + ((x + 1) % S)] = 0.6; }
  const cv = fillPixels(S, S, (x, y, o) => {
    const m = tileNoise(n, x, y, S, S, 4), f = tileNoise(n2, x, y, S, S, 60);
    const p = pits[y * S + x];
    const t = 0.90 + m * 0.13 + f * 0.05 - p * 0.22;
    H[y * S + x] = f * 0.25 - p;
    o[0] = 214 * t; o[1] = 207 * t; o[2] = 192 * t;
  });
  return { map: texFrom(cv, { repeat: [1, 1] }), normalMap: texFrom(normalFromHeight(H, S, S, 1.2), { srgb: false, repeat: [1, 1] }) };
}

export function lawn() {
  const S = 512, rnd = mulberry32(41), n = makeNoise(42);
  const cv = canvas(S, S), g = cv.getContext('2d');
  g.fillStyle = '#4f6f2c'; g.fillRect(0, 0, S, S);
  const greens = ['#5c8232', '#6b9438', '#4a6b28', '#7aa340', '#567a2e', '#88ad48', '#40602a'];
  for (let i = 0; i < 16000; i++) {
    const x = rnd() * S, y = rnd() * S, a = -Math.PI / 2 + (rnd() - 0.5) * 1.5, l = 5 + rnd() * 9;
    g.strokeStyle = greens[Math.floor(rnd() * greens.length)]; g.globalAlpha = 0.55 + rnd() * 0.45; g.lineWidth = 0.8 + rnd() * 0.9;
    for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
      if (ox && (x + ox < -16 || x + ox > S + 16)) continue; if (oy && (y + oy < -16 || y + oy > S + 16)) continue;
      g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke();
    }
  }
  g.globalAlpha = 1;
  const src = g.getImageData(0, 0, S, S).data, H = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) H[i] = (src[i * 4 + 1] / 255) + tileNoise(n, i % S, Math.floor(i / S), S, S, 6) * 0.2;
  return { map: texFrom(cv, { repeat: [1, 1] }), normalMap: texFrom(normalFromHeight(H, S, S, 2.4), { srgb: false, repeat: [1, 1] }) };
}

export function mulch() {
  const S = 256, rnd = mulberry32(47);
  const cv = canvas(S, S), g = cv.getContext('2d');
  g.fillStyle = '#4a3324'; g.fillRect(0, 0, S, S);
  const cols = ['#5d4130', '#3b281c', '#6b4c38', '#2f2018', '#7a5a42'];
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * S, y = rnd() * S, a = rnd() * Math.PI, l = 3 + rnd() * 7;
    g.strokeStyle = cols[Math.floor(rnd() * cols.length)]; g.lineWidth = 1 + rnd() * 2.2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  return { map: texFrom(cv, { repeat: [1, 1] }) };
}

// Section textures: what a saw cut through the planter would show.
export function soilSection() {
  const S = 512, n = makeNoise(51), n2 = makeNoise(52), rnd = mulberry32(53);
  const cv = fillPixels(S, S, (x, y, o) => {
    const m = tileNoise(n, x, y, S, S, 7), f = n2(x * 0.6, y * 0.6);
    const t = 0.78 + m * 0.3 + f * 0.16;
    o[0] = 136 * t; o[1] = 86 * t; o[2] = 56 * t;
  });
  const g = cv.getContext('2d');
  for (let i = 0; i < 520; i++) {
    const x = rnd() * S, y = rnd() * S, r = 0.8 + rnd() * 2.6;
    g.fillStyle = ['#b08a6a', '#6d4a34', '#c2a184', '#553a2a'][Math.floor(rnd() * 4)]; g.globalAlpha = 0.8;
    g.beginPath(); g.ellipse(x, y, r, r * (0.6 + rnd() * 0.4), rnd() * 3, 0, 6.3); g.fill();
  }
  g.globalAlpha = 0.5; g.strokeStyle = '#d7c0a0'; g.lineWidth = 1;
  for (let i = 0; i < 26; i++) {
    let x = rnd() * S, y = rnd() * S * 0.5;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 22; y += 8 + rnd() * 14; g.lineTo(x, y); }
    g.stroke();
  }
  g.globalAlpha = 1;
  return texFrom(cv, { repeat: [1, 1] });
}

export function gravelSection() {
  const S = 512, rnd = mulberry32(61), G = 16, cell = S / G;
  const pts = [];
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) pts.push([(i + 0.15 + rnd() * 0.7) * cell, (j + 0.15 + rnd() * 0.7) * cell, 0.72 + rnd() * 0.28, rnd()]);
  const cv = fillPixels(S, S, (x, y, o) => {
    const gi = Math.floor(x / cell), gj = Math.floor(y / cell);
    let d1 = 1e9, d2 = 1e9, best = null;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = (gi + di + G) % G, jj = (gj + dj + G) % G, p = pts[jj * G + ii];
      let dx = p[0] - x, dy = p[1] - y;
      if (dx > S / 2) dx -= S; if (dx < -S / 2) dx += S; if (dy > S / 2) dy -= S; if (dy < -S / 2) dy += S;
      const d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; best = p; } else if (d < d2) d2 = d;
    }
    const edge = Math.sqrt(d2) - Math.sqrt(d1);
    const gap = Math.min(1, edge / 3.2);
    const shade = 0.82 + 0.18 * Math.min(1, edge / 14);
    const t = best[2] * shade * (0.35 + 0.65 * gap);
    const warm = best[3];
    o[0] = (222 + warm * 18) * t; o[1] = (216 + warm * 10) * t; o[2] = (204 - warm * 8) * t;
  });
  return texFrom(cv, { repeat: [1, 1] });
}

// Cross-section of the wall: five courses and the cap, top of the image = top of the wall.
export function wallSection() {
  const W = 192, H = 560, rnd = mulberry32(71), n = makeNoise(72);
  const cv = fillPixels(W, H, (x, y, o) => {
    const capPx = H * (0.10 / 1.10);
    const inCap = y < capPx;
    const t = 0.86 + n(x * 0.09, y * 0.09) * 0.2;
    if (inCap) { o[0] = 205 * t; o[1] = 199 * t; o[2] = 186 * t; }
    else { o[0] = 176 * t; o[1] = 163 * t; o[2] = 138 * t; }
  });
  const g = cv.getContext('2d');
  for (let i = 0; i < 620; i++) {   // aggregate in the cut concrete
    const x = rnd() * W, y = rnd() * H, r = 1 + rnd() * 3.2;
    g.fillStyle = ['#8f8674', '#bdb39b', '#6f6858', '#d8cfb8'][Math.floor(rnd() * 4)]; g.globalAlpha = 0.75;
    g.beginPath(); g.ellipse(x, y, r, r * (0.55 + rnd() * 0.45), rnd() * 3, 0, 6.3); g.fill();
  }
  g.globalAlpha = 1; g.strokeStyle = '#3b352c'; g.lineWidth = 2.2;
  const capPx = H * (0.10 / 1.10), course = (H - capPx) / 5;
  for (let k = 0; k <= 5; k++) { const y = capPx + k * course; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.strokeRect(1, 1, W - 2, H - 2);
  return texFrom(cv, { mip: true });
}

export function wicker() {
  const S = 512, cv = canvas(S, S), g = cv.getContext('2d');
  g.fillStyle = '#7a5a2e'; g.fillRect(0, 0, S, S);
  const cols = 16, rows = 32, cw = S / cols, rh = S / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const over = (r + c) % 2 === 0;
    const x = c * cw, y = r * rh;
    const grad = g.createLinearGradient(0, y, 0, y + rh);
    if (over) { grad.addColorStop(0, '#b98f4c'); grad.addColorStop(0.45, '#e9c77f'); grad.addColorStop(1, '#a57a3c'); }
    else { grad.addColorStop(0, '#8c6a36'); grad.addColorStop(0.5, '#b78d4b'); grad.addColorStop(1, '#7d5d2d'); }
    g.fillStyle = grad;
    const inset = over ? 0 : cw * 0.22;
    g.beginPath(); g.roundRect(x - cw * 0.5 + inset, y + 1, cw * 2 - inset * 2, rh - 2, rh * 0.45); g.fill();
  }
  return { map: texFrom(cv, { repeat: [1, 1] }) };
}

export function bark() {
  const S = 256, n = makeNoise(81), rnd = mulberry32(82);
  const H = new Float32Array(S * S);
  const cv = fillPixels(S, S, (x, y, o) => {
    const a = tileNoise(n, x * 6, y * 0.6, S * 6, S * 0.6, 26);
    const b = n(x * 0.5, y * 0.07);
    const t = 0.62 + a * 0.5 + b * 0.18;
    H[y * S + x] = a;
    o[0] = 210 * t; o[1] = 205 * t; o[2] = 196 * t;
  });
  const birch = canvas(S, S), g = birch.getContext('2d');
  g.fillStyle = '#e9e6dc'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 70; i++) {
    const x = rnd() * S, y = rnd() * S, w = 8 + rnd() * 46, h = 1.5 + rnd() * 4;
    g.fillStyle = rnd() < 0.3 ? '#2b2924' : '#8d877a'; g.globalAlpha = 0.55 + rnd() * 0.4;
    g.beginPath(); g.ellipse(x, y, w / 2, h / 2, 0, 0, 6.3); g.fill();
  }
  g.globalAlpha = 1;
  return {
    map: texFrom(cv, { repeat: [1, 1] }), normalMap: texFrom(normalFromHeight(H, S, S, 3), { srgb: false, repeat: [1, 1] }),
    birch: texFrom(birch, { repeat: [1, 1] }),
  };
}

// Running-water streaks, white on transparent. Tiles vertically.
export function streaks() {
  const W = 256, H = 256, cv = canvas(W, H), g = cv.getContext('2d'), rnd = mulberry32(91);
  g.clearRect(0, 0, W, H);
  for (let i = 0; i < 46; i++) {
    const x = rnd() * W, w = 2 + rnd() * 9;
    const grad = g.createLinearGradient(x - w, 0, x + w, 0);
    const a = 0.25 + rnd() * 0.6;
    grad.addColorStop(0, 'rgba(255,255,255,0)'); grad.addColorStop(0.5, `rgba(255,255,255,${a})`); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(x - w, 0, w * 2, H);
  }
  // break the streaks up along their length, keeping the texture tileable in y
  const img = g.getImageData(0, 0, W, H), d = img.data, n = makeNoise(92);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = 0.45 + 0.55 * tileNoise(n, x, y, W, H, 9);
    d[(y * W + x) * 4 + 3] *= k;
  }
  g.putImageData(img, 0, 0);
  const t = texFrom(cv, { srgb: true, repeat: [1, 1] });
  return t;
}

/* ---------- flora atlas: 4 x 4 cells, light-valued so vertex colours tint them ---------- */
// maple: the red show tree's florets (its legend name is Maple Tree (S))
export const CELL = { vine: 0, leaf: 1, rose: 2, roseSide: 3, petunia: 4, pompon: 5, daisy: 6, grass: 7, maple: 8, ginkgo: 9, ficus: 10, trail: 11, spike: 12, tiny: 13, cassia: 14, blob: 15 };

export function floraAtlas() {
  const C = 256, S = C * 4, cv = canvas(S, S), g = cv.getContext('2d');
  const rnd = mulberry32(101);
  const cell = (i, draw) => { g.save(); g.translate((i % 4) * C, Math.floor(i / 4) * C); g.beginPath(); g.rect(3, 3, C - 6, C - 6); g.clip(); draw(); g.restore(); };
  const shade = (base, k) => { const c = new THREE.Color(base); c.multiplyScalar(k); return '#' + c.getHexString(); };

  // one leaf: tip at (0,-len), stem at (0,0)
  const leaf = (len, wid, tone, heart = 0) => {
    g.beginPath(); g.moveTo(0, 0);
    if (heart) {
      g.bezierCurveTo(-wid * 0.2, -len * 0.05, -wid * 1.05, -len * 0.05, -wid * 0.95, -len * 0.45);
      g.bezierCurveTo(-wid * 0.85, -len * 0.8, -wid * 0.2, -len * 0.9, 0, -len);
      g.bezierCurveTo(wid * 0.2, -len * 0.9, wid * 0.85, -len * 0.8, wid * 0.95, -len * 0.45);
      g.bezierCurveTo(wid * 1.05, -len * 0.05, wid * 0.2, -len * 0.05, 0, 0);
    } else {
      g.bezierCurveTo(-wid, -len * 0.25, -wid * 0.8, -len * 0.8, 0, -len);
      g.bezierCurveTo(wid * 0.8, -len * 0.8, wid, -len * 0.25, 0, 0);
    }
    const gr = g.createLinearGradient(-wid, 0, wid, 0);
    gr.addColorStop(0, shade('#ffffff', tone * 0.82)); gr.addColorStop(0.5, shade('#ffffff', tone)); gr.addColorStop(1, shade('#ffffff', tone * 0.74));
    g.fillStyle = gr; g.fill();
    g.strokeStyle = shade('#ffffff', tone * 0.6); g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len * 0.92); g.stroke();
    g.lineWidth = 0.6;
    for (let k = 1; k <= 3; k++) { const y = -len * (0.2 + k * 0.18); g.beginPath(); g.moveTo(0, y); g.lineTo(-wid * 0.6, y - len * 0.1); g.moveTo(0, y); g.lineTo(wid * 0.6, y - len * 0.1); g.stroke(); }
  };
  const at = (x, y, rot, fn) => { g.save(); g.translate(x, y); g.rotate(rot); fn(); g.restore(); };

  // 0 vine: heart leaves fanning from the bottom centre
  cell(CELL.vine, () => {
    const L = [[-0.9, 96, 0.72], [0.9, 96, 0.76], [-0.45, 118, 0.86], [0.45, 118, 0.9], [0, 128, 1.0], [-1.25, 70, 0.66], [1.25, 70, 0.7]];
    for (const [a, len, tone] of L) at(128, 246, a, () => at(0, -len * 0.55, 0, () => leaf(len, len * 0.36, tone, 1)));
  });
  // 1 leaf: oval leaves on short stems
  cell(CELL.leaf, () => {
    for (let i = 0; i < 9; i++) { const a = -1.3 + (i / 8) * 2.6 + (rnd() - 0.5) * 0.2, d = 70 + rnd() * 80; at(128, 248, a, () => at(0, -d, (rnd() - 0.5) * 0.6, () => leaf(78 + rnd() * 22, 19 + rnd() * 6, 0.7 + rnd() * 0.3))); }
  });
  // 2 rose from above: spiral of petals
  cell(CELL.rose, () => {
    g.translate(128, 128);
    for (let ring = 0; ring < 5; ring++) {
      const R = 112 - ring * 23, n = 6 - Math.min(2, ring), tone = 0.62 + ring * 0.09;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + ring * 0.7;
        g.save(); g.rotate(a);
        g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(R * 0.75, -R * 0.2, R * 1.02, R * 0.25, R * 0.72, R * 0.72); g.bezierCurveTo(R * 0.3, R * 0.92, R * 0.05, R * 0.5, 0, 0);
        const gr = g.createRadialGradient(0, 0, R * 0.1, 0, 0, R);
        gr.addColorStop(0, shade('#ffffff', tone * 0.7)); gr.addColorStop(0.8, shade('#ffffff', tone)); gr.addColorStop(1, shade('#ffffff', Math.min(1, tone * 1.12)));
        g.fillStyle = gr; g.fill(); g.strokeStyle = shade('#ffffff', tone * 0.62); g.lineWidth = 1.6; g.stroke();
        g.restore();
      }
    }
    g.fillStyle = shade('#ffffff', 0.55); g.beginPath(); g.arc(0, 0, 9, 0, 6.3); g.fill();
  });
  // 3 rose from the side: a cup on a short stalk
  cell(CELL.roseSide, () => {
    g.translate(128, 250);
    const pet = (dx, w, h, tone) => { g.beginPath(); g.moveTo(dx - w * 0.2, 0); g.bezierCurveTo(dx - w, -h * 0.2, dx - w * 0.9, -h, dx, -h * 1.02); g.bezierCurveTo(dx + w * 0.9, -h, dx + w, -h * 0.2, dx + w * 0.2, 0); g.closePath(); g.fillStyle = shade('#ffffff', tone); g.fill(); g.strokeStyle = shade('#ffffff', tone * 0.62); g.lineWidth = 1.6; g.stroke(); };
    g.translate(0, -30);
    pet(-58, 52, 150, 0.66); pet(58, 52, 150, 0.7); pet(-26, 58, 178, 0.8); pet(28, 58, 176, 0.84); pet(0, 50, 196, 0.98);
  });
  // 4 petunia: five-lobed trumpet with a dark throat
  cell(CELL.petunia, () => {
    g.translate(128, 128);
    for (let i = 0; i < 5; i++) { g.save(); g.rotate((i / 5) * 6.283); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-78, -44, -66, -124, 0, -116); g.bezierCurveTo(66, -124, 78, -44, 0, 0); const gr = g.createRadialGradient(0, 0, 8, 0, 0, 120); gr.addColorStop(0, shade('#ffffff', 0.42)); gr.addColorStop(0.35, shade('#ffffff', 0.8)); gr.addColorStop(1, '#ffffff'); g.fillStyle = gr; g.fill(); g.strokeStyle = shade('#ffffff', 0.7); g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -104); g.stroke(); g.restore(); }
    g.fillStyle = shade('#ffffff', 0.34); g.beginPath(); g.arc(0, 0, 13, 0, 6.3); g.fill();
  });
  // 5 pompon: ruffled rings
  cell(CELL.pompon, () => {
    g.translate(128, 128);
    for (let ring = 0; ring < 6; ring++) { const R = 114 - ring * 19, n = 16 - ring * 2, tone = 0.6 + ring * 0.08; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + ring * 0.33; g.fillStyle = shade('#ffffff', tone * (0.9 + rnd() * 0.12)); g.beginPath(); g.ellipse(Math.cos(a) * R * 0.78, Math.sin(a) * R * 0.78, R * 0.3, R * 0.2, a, 0, 6.3); g.fill(); } }
  });
  // 6 daisy: white rays, yellow disc (use a white tint)
  cell(CELL.daisy, () => {
    g.translate(128, 128);
    for (let i = 0; i < 18; i++) { g.save(); g.rotate((i / 18) * 6.283); g.fillStyle = i % 2 ? '#ffffff' : '#ecebe6'; g.beginPath(); g.ellipse(0, -72, 15, 46, 0, 0, 6.3); g.fill(); g.restore(); }
    g.fillStyle = '#e9b21c'; g.beginPath(); g.arc(0, 0, 30, 0, 6.3); g.fill(); g.fillStyle = '#c98f12'; g.beginPath(); g.arc(4, 4, 16, 0, 6.3); g.fill();
  });
  // 7 grass tuft
  cell(CELL.grass, () => {
    for (let i = 0; i < 34; i++) { const a = (rnd() - 0.5) * 1.5, len = 120 + rnd() * 110, x = 128 + (rnd() - 0.5) * 60; g.strokeStyle = shade('#ffffff', 0.6 + rnd() * 0.4); g.lineWidth = 3 + rnd() * 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, 250); g.quadraticCurveTo(x + Math.sin(a) * len * 0.4, 250 - len * 0.6, x + Math.sin(a) * len, 250 - Math.cos(a) * len); g.stroke(); }
  });
  // 8 the red show tree: one plume, a mass of round pompons of small florets along a twig that enters at the
  // bottom centre (close-ups of the tree, 20 Dec 2026). From the paths a plume reads as a lumpy mass, so the
  // pompons overlap with no holes inside and only the rim is broken up (scattered florets alias into red
  // shards at page scale). Drawn in its own measured reds, not light-valued: its cards carry a near-white tint.
  cell(CELL.maple, () => {
    const rm = mulberry32(808);       // its own sequence: the cells after it keep their drawing
    const PAL = ['#ea2a3a', '#e02436', '#f2404a', '#d01c30', '#bc1428', '#f45656', '#e6303f'].map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
    const rgb = (c, k) => `rgb(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0})`;
    const pick = () => PAL[Math.floor(rm() * PAL.length)];
    const bend = (rm() - 0.5) * 30, tilt = (rm() - 0.5) * 16;
    const axis = (t) => [128 + bend * 2 * t * (1 - t) + tilt * t, 252 - 226 * t];
    const half = (t) => 26 + 64 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + t * 1.02)), 0.7);
    g.strokeStyle = '#6b5646'; g.lineCap = 'round'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(...axis(0)); g.lineTo(...axis(0.25)); g.stroke();
    const poms = [];
    for (let k = 0; k < 88; k++) {
      const t = 0.06 + rm() * 0.9, w = half(t), sd = (rm() + rm() - 1) * w, [ax, ay] = axis(t);
      const R = (12 + rm() * 12) * (1 - 0.45 * Math.abs(sd) / w);
      const x = ax + sd, y = ay + (rm() - 0.5) * 10;
      if (Math.hypot(x - 128, y - 128) + R < 124) poms.push([x, y, R, rm()]);
    }
    poms.sort((a, b) => a[3] - b[3]);                                 // back first
    for (const [px, py, R, depth] of poms) {
      const base = pick().map((v) => v * (0.78 + 0.26 * depth));
      const gr = g.createRadialGradient(px - R * 0.35, py - R * 0.4, R * 0.1, px, py, R);
      const hi = base.map((v) => v * 1.25 * 0.88 + 255 * 0.12);           // sunlit side, a little paler (the photo's highlights)
      gr.addColorStop(0, rgb(hi, 1)); gr.addColorStop(0.6, rgb(base, 1.0)); gr.addColorStop(1, rgb(base, 0.62));
      g.fillStyle = gr; g.beginPath(); g.arc(px, py, R, 0, 6.3); g.fill();
      for (let j = 0, m = 5 + Math.floor(rm() * 4); j < m; j++) {       // florets on the pompon's face
        const rr = R * 0.72 * Math.sqrt(rm()), a = rm() * 6.283, fx = px + rr * Math.cos(a), fy = py + rr * Math.sin(a);
        const lam = Math.max(0, 0.5 - ((fx - px) * 0.42 + (fy - py) * 0.5) / R);
        g.fillStyle = rgb(pick(), 0.9 + 0.5 * lam); g.beginPath(); g.arc(fx, fy, R * (0.17 + rm() * 0.1), 0, 6.3); g.fill();
      }
    }
  });
  for (let i = 0; i < 60; i++) rnd();   // what the old maple-leaf cell drew from the shared sequence
  // 9 the yellow show tree: one spray of fan-shaped (ginkgo) leaves on short spurs along a twig that enters at the
  // bottom centre (site photos of 20 Dec 2026: leaves 7-10 cm wide in clusters of 3-6). Drawn in the leaves'
  // golden yellow (the photo taken in plain daylight: lemon-gold to amber), darker toward each petiole, with fine
  // veins; its cards carry a near-white tint. Its own random sequence, so the cells after it keep their drawing.
  cell(CELL.ginkgo, () => {
    const rm = mulberry32(909);
    const PAL = ['#e2b93b', '#d9a92e', '#ebc950', '#cf9e2a', '#e6c445', '#d4b040', '#c79630', '#e9bd3f'].map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
    const rgb = (c, k) => `rgb(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0})`;
    const bend = (rm() - 0.5) * 36;
    const axis = (t) => [128 + bend * 2 * t * (1 - t), 252 - 214 * t];
    g.strokeStyle = '#6f6253'; g.lineCap = 'round'; g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(...axis(0)); for (let t = 0.1; t <= 0.96; t += 0.1) g.lineTo(...axis(t)); g.stroke();
    const fans = [];
    for (let k = 0; k < 11; k++) {                                     // spurs, alternating sides
      const t = 0.14 + k * 0.078 + (rm() - 0.5) * 0.03, [sx, sy] = axis(t), side = k % 2 ? 1 : -1;
      const n = 3 + Math.floor(rm() * 4), base = -Math.PI / 2 + side * (0.55 + rm() * 0.35);
      for (let j = 0; j < n; j++) {
        const a = base + (j - (n - 1) / 2) * (0.42 + rm() * 0.2) + (rm() - 0.5) * 0.25;
        const R = (19 + rm() * 10) * (1.05 - 0.3 * t), stem = 12 + rm() * 9;
        const x = sx + Math.cos(a) * stem, y = sy + Math.sin(a) * stem;
        if (Math.hypot(x - 128, y - 128) + R < 122) fans.push([sx, sy, x, y, a, R, rm(), PAL[Math.floor(rm() * PAL.length)]]);
      }
    }
    fans.sort((p, q) => p[6] - q[6]);                                  // back first
    for (const [sx, sy, x, y, a, R, depth, col] of fans) {
      const k = 0.74 + 0.3 * depth, spread = 0.86 + depth * 0.14;
      g.strokeStyle = rgb([120, 100, 60], k); g.lineWidth = 1.2; g.beginPath(); g.moveTo(sx, sy); g.lineTo(x, y); g.stroke();
      g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2);
      g.beginPath(); g.moveTo(0, 0);                                   // the fan: two lobes with a shallow notch
      for (let i = 0; i <= 16; i++) {
        const u = -1 + i / 8, ang = u * spread, r = R * (1 - 0.15 * Math.exp(-((u / 0.13) ** 2))) * (1 - 0.08 * Math.abs(u) ** 3);
        g.lineTo(Math.sin(ang) * r, -Math.cos(ang) * r);
      }
      g.closePath();
      const gr = g.createRadialGradient(0, 0, R * 0.08, 0, 0, R);
      gr.addColorStop(0, rgb(col, k * 0.62)); gr.addColorStop(0.55, rgb(col, k * 0.95)); gr.addColorStop(1, rgb(col, k * 1.08));
      g.fillStyle = gr; g.fill();
      g.strokeStyle = rgb(col, k * 0.78); g.lineWidth = 0.7;           // veins
      for (let v = -3; v <= 3; v++) { const ang = v * spread * 0.27; g.beginPath(); g.moveTo(0, -2); g.lineTo(Math.sin(ang) * R * 0.9, -Math.cos(ang) * R * 0.9); g.stroke(); }
      g.restore();
    }
  });
  for (let i = 0; i < 85; i++) rnd();   // what the old ginkgo cell drew from the shared sequence
  // 10 the green show tree (ficus): a clump of small pointed oval leaves, 6-8 cm on the card's scale, alternate along
  // four thin stems that leave the twig at the lower middle, with shaded leaves behind; grey, the tree tints it.
  // A clump, not a thin spray: thin sprays turn to dust beyond about 25 m. The birch borrows it until it is modelled.
  cell(CELL.ficus, () => {
    const rm = mulberry32(1010);      // its own sequence: the cells after it keep their drawing
    const sh = (k) => { const v = Math.max(0, Math.min(255, 255 * k)) | 0; return `rgb(${v},${v},${v})`; };
    const blade = (len, wid, tone, flip) => {         // stalk at (0,0), tip at (0,-len), glossy along one side
      g.beginPath(); g.moveTo(0, 0);
      g.bezierCurveTo(-wid * 0.95, -len * 0.1, -wid * 1.08, -len * 0.62, 0, -len);
      g.bezierCurveTo(wid * 1.08, -len * 0.62, wid * 0.95, -len * 0.1, 0, 0);
      const gr = g.createLinearGradient(-wid, 0, wid, 0);
      gr.addColorStop(0, sh(tone * (flip ? 0.72 : 0.9))); gr.addColorStop(0.5, sh(tone)); gr.addColorStop(1, sh(tone * (flip ? 0.9 : 0.7)));
      g.fillStyle = gr; g.fill();
      g.strokeStyle = sh(tone * 0.62); g.lineWidth = 1.1; g.beginPath(); g.moveTo(0, -1); g.lineTo(0, -len * 0.88); g.stroke();
    };
    const B = [128, 206], stems = [];
    for (const [a0, L0] of [[-0.85, 120], [-0.12, 158], [0.62, 132], [1.25, 96]]) {
      const a = a0 + (rm() - 0.5) * 0.25, L = L0 * (0.9 + rm() * 0.2), bend = (rm() - 0.5) * 0.5, pts = [];
      for (let i = 0; i <= 8; i++) { const t = i / 8, aa = a + bend * t; pts.push([B[0] + Math.sin(a) * L * t + Math.sin(aa) * 6 * t, B[1] - Math.cos(a) * L * t * (1 - 0.1 * t)]); }
      stems.push({ a, pts });
    }
    for (let k = 0; k < 17; k++) {                    // behind, in shade
      const s = stems[Math.floor(rm() * stems.length)], t = 0.25 + rm() * 0.7, p = s.pts[Math.round(t * 8)];
      at(p[0] + (rm() - 0.5) * 16, p[1] + (rm() - 0.5) * 16, s.a + (rm() < 0.5 ? -1 : 1) * (0.6 + rm() * 0.7), () => { const len = 40 + rm() * 12; blade(len, len * 0.24, 0.42 + rm() * 0.18, rm() < 0.5); });
    }
    g.lineCap = 'round';
    for (const s of stems) { g.strokeStyle = sh(0.36); g.lineWidth = 2.2; g.beginPath(); g.moveTo(...s.pts[0]); for (const p of s.pts) g.lineTo(...p); g.stroke(); }
    for (const s of stems) {                          // in front: alternate leaves and one at the tip
      const n = 6 + Math.floor(rm() * 3);
      for (let k = 0; k < n; k++) {
        const t = 0.2 + 0.78 * (k + 0.5) / n, p = s.pts[Math.min(8, Math.round(t * 8))], sg = k % 2 ? 1 : -1;
        at(p[0], p[1], s.a + sg * (0.75 + rm() * 0.35), () => { const len = (44 + rm() * 12) * (1 - 0.18 * t); blade(len, len * 0.235, 0.66 + rm() * 0.34, sg > 0); });
      }
      const e = s.pts[8];
      at(e[0], e[1], s.a + (rm() - 0.5) * 0.3, () => { const len = 40 + rm() * 8; blade(len, len * 0.235, 0.75 + rm() * 0.25, rm() < 0.5); });
    }
    for (const sg of [-1, 1]) at(B[0] + sg * 8, B[1] - 4, Math.PI + sg * (0.7 + rm() * 0.4), () => { const len = 38 + rm() * 8; blade(len, len * 0.235, 0.5 + rm() * 0.2, sg > 0); });
  });
  for (let i = 0; i < 240; i++) rnd();   // what the old twig cell drew from the shared sequence
  // 11 trail: a hanging strand, pivot at the top centre
  cell(CELL.trail, () => {
    for (let s = -1; s <= 1; s++) { let x = 128 + s * 46, y = 6; for (let k = 0; k < 8; k++) { x += (rnd() - 0.5) * 22; y += 29; at(x, y, Math.PI + (k % 2 ? 0.8 : -0.8) + (rnd() - 0.5) * 0.4, () => leaf(42, 17, 0.68 + rnd() * 0.32, 1)); } }
  });
  // 12 spike: an upright flower spike
  cell(CELL.spike, () => {
    for (const dx of [-52, 0, 50]) { g.strokeStyle = shade('#ffffff', 0.5); g.lineWidth = 3; g.beginPath(); g.moveTo(128 + dx, 250); g.lineTo(128 + dx, 60 + Math.abs(dx) * 0.5); g.stroke(); for (let k = 0; k < 22; k++) { const y = 52 + Math.abs(dx) * 0.5 + k * 6.4, w = 6 + k * 0.55; g.fillStyle = shade('#ffffff', 0.72 + rnd() * 0.28); g.beginPath(); g.ellipse(128 + dx + (rnd() - 0.5) * w * 2, y, 5.5, 4, 0, 0, 6.3); g.fill(); } }
  });
  // 13 tiny: a spray of small four-petal flowers
  cell(CELL.tiny, () => {
    for (let i = 0; i < 26; i++) at(26 + rnd() * 204, 26 + rnd() * 204, rnd() * 6.3, () => { const tone = 0.78 + rnd() * 0.22; for (let k = 0; k < 4; k++) { g.save(); g.rotate(k * 1.5708); g.fillStyle = shade('#ffffff', tone); g.beginPath(); g.ellipse(0, -10, 7.5, 10.5, 0, 0, 6.3); g.fill(); g.restore(); } g.fillStyle = shade('#ffffff', 0.5); g.beginPath(); g.arc(0, 0, 3.4, 0, 6.3); g.fill(); });
  });
  // 14 the cassia show tree: a clump of pinnate leaves on a shoot entering at the bottom centre, six in shade behind
  // it, eight on alternate sides in front and one at the tip, each a stalk with 5-8 pairs of small oval leaflets
  // (site photos of 20 Dec 2026: leaflets 3-4.5 cm, a dull olive grey-green). A clump, not a single spray, so it
  // still shows from afar: thin sprays thinned to a dust of dots there. Drawn in the leaves' own colours, a little
  // warmer than the photo because the page's sky light cools them, darker toward the back; its cards carry a
  // near-white tint. Its own random sequence, so the cells after it keep their drawing. (This cell was a frond
  // nothing used.)
  cell(CELL.cassia, () => {
    const rm = mulberry32(1414);
    const PAL = ['#82886d', '#787e63', '#8c9178', '#6e7359', '#959985', '#7c816a', '#898f70', '#72775f'].map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
    const rgb = (c, k) => `rgb(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0})`;
    const bend = (rm() - 0.5) * 30;
    const axis = (t) => [128 + bend * 2 * t * (1 - t), 252 - 210 * t];
    const stalks = [], blades = [];
    const pinnate = (sx, sy, ang, L, np, depth) => {               // a leaf: a stalk with np pairs of oval leaflets
      const ex = sx + Math.cos(ang) * L, ey = sy + Math.sin(ang) * L;
      stalks.push([sx, sy, ex, ey, depth]);
      for (let j = 0; j < np; j++) {
        const f = (j + 0.55) / (np + 0.15), px = sx + (ex - sx) * f, py = sy + (ey - sy) * f;
        for (const sg of [-1, 1]) {
          const la = ang + sg * (0.9 + (rm() - 0.5) * 0.4), len = (20 + rm() * 7) * (1 - 0.15 * f), wid = len * (0.5 + rm() * 0.12);
          const tx = px + Math.cos(la) * len, ty = py + Math.sin(la) * len;
          if (Math.hypot(tx - 128, ty - 128) < 121) blades.push([px, py, la, len, wid, depth + rm() * 0.12, PAL[Math.floor(rm() * PAL.length)]]);
        }
      }
    };
    for (let k = 0; k < 6; k++) {                                     // behind: leaves fanning out from the shoot, in shade
      const t = 0.2 + rm() * 0.6, [sx, sy] = axis(t);
      pinnate(sx, sy, -Math.PI / 2 + (rm() - 0.5) * 2.8, (58 + rm() * 30) * (1.05 - 0.3 * t), 5 + Math.floor(rm() * 3), rm() * 0.3);
    }
    for (let k = 0; k < 8; k++) {                                     // in front: leaves on alternate sides of the shoot
      const t = 0.08 + k * 0.105 + (rm() - 0.5) * 0.03, [sx, sy] = axis(t), side = k % 2 ? 1 : -1;
      pinnate(sx, sy, -Math.PI / 2 + side * (0.5 + rm() * 0.45), (76 + rm() * 30) * (1.08 - 0.38 * t), 5 + Math.floor(rm() * 4), 0.45 + rm() * 0.5);
    }
    { const [sx, sy] = axis(0.94); pinnate(sx, sy, -Math.PI / 2 + (rm() - 0.5) * 0.4, 42, 3, 0.8); }
    g.strokeStyle = '#5e5a44'; g.lineCap = 'round'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(...axis(0)); for (let t = 0.1; t <= 1.0; t += 0.1) g.lineTo(...axis(t)); g.stroke();
    for (const [sx, sy, ex, ey, depth] of stalks) {
      g.strokeStyle = rgb([92, 98, 72], 0.75 + 0.35 * depth); g.lineWidth = 1.3; g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.stroke();
    }
    blades.sort((p, q) => p[5] - q[5]);                                // back first
    for (const [px, py, la, len, wid, depth, col] of blades) {
      const k = 0.64 + 0.4 * depth;
      g.save(); g.translate(px, py); g.rotate(la);
      g.beginPath(); g.ellipse(len / 2, 0, len / 2, wid / 2, 0, 0, 6.3);
      const gr = g.createLinearGradient(0, -wid / 2, 0, wid / 2);
      gr.addColorStop(0, rgb(col, k * 1.1)); gr.addColorStop(0.5, rgb(col, k)); gr.addColorStop(1, rgb(col, k * 0.8));
      g.fillStyle = gr; g.fill();
      g.strokeStyle = rgb(col, k * 0.72); g.lineWidth = 0.7; g.beginPath(); g.moveTo(1, 0); g.lineTo(len * 0.92, 0); g.stroke();   // midrib
      g.restore();
    }
  });
  for (let i = 0; i < 26; i++) rnd();   // what the old frond cell drew from the shared sequence
  // 15 blob: dense small leaves filling the card
  cell(CELL.blob, () => {
    for (let i = 0; i < 90; i++) at(22 + rnd() * 212, 22 + rnd() * 212, rnd() * 6.3, () => leaf(30 + rnd() * 14, 10 + rnd() * 4, 0.6 + rnd() * 0.4));
  });

  // bleed colour into the transparent pixels so mip levels do not pick up black fringes
  const img = g.getImageData(0, 0, S, S), d = img.data;
  for (let pass = 0; pass < 6; pass++) {
    const src = new Uint8ClampedArray(d);
    for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
      const i = (y * S + x) * 4;
      if (src[i + 3] > 8) continue;
      let r = 0, gg = 0, b = 0, n = 0;
      for (const o of [-4, 4, -S * 4, S * 4]) { const j = i + o; if (src[j + 3] > 8 || (pass > 0 && (src[j] | src[j + 1] | src[j + 2]))) { r += src[j]; gg += src[j + 1]; b += src[j + 2]; n++; } }
      if (n) { d[i] = r / n; d[i + 1] = gg / n; d[i + 2] = b / n; }
    }
  }
  g.putImageData(img, 0, 0);
  const t = texFrom(cv, { aniso: 4 });
  return t;
}

// The painted panel on the big basket: a few stylised flowers on a pale ground.
export function basketPanel() {
  const S = 256, cv = canvas(S, S), g = cv.getContext('2d');
  g.fillStyle = '#ecdcae'; g.fillRect(0, 0, S, S);
  g.strokeStyle = '#c9a866'; g.lineWidth = 6; g.strokeRect(5, 5, S - 10, S - 10);
  const stem = (x0, y0, x1, y1) => { g.strokeStyle = '#4f7d3a'; g.lineWidth = 3; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + 12, (y0 + y1) / 2, x1, y1); g.stroke(); };
  const fl = (x, y, r, c1, c2) => { for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 - 1.57; g.fillStyle = c1; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.55, r * 0.42, a, 0, 6.3); g.fill(); } g.fillStyle = c2; g.beginPath(); g.arc(x, y, r * 0.3, 0, 6.3); g.fill(); };
  const lf = (x, y, a) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#5b9146'; g.beginPath(); g.ellipse(0, -16, 8, 18, 0, 0, 6.3); g.fill(); g.restore(); };
  stem(128, 220, 108, 120); stem(128, 220, 158, 104); stem(128, 220, 132, 70);
  lf(118, 180, -0.9); lf(140, 170, 0.9); lf(112, 150, -1.2); lf(150, 140, 1.1);
  fl(104, 112, 26, '#e86f8c', '#f3c94b'); fl(160, 98, 30, '#f08a72', '#f3c94b'); fl(132, 62, 20, '#e86f8c', '#f6dd7a');
  return texFrom(cv);
}

// Soft round blob, used for contact shadows and the water spray sprite.
export function softDot() {
  const S = 64, cv = canvas(S, S), g = cv.getContext('2d');
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return texFrom(cv, { mip: false });
}

// Ground plan drawn as paint on the asphalt: other planters, ride outlines, site lines.
export function textLabel(text, { px = 64, color = '#ffffff', font = "'Times New Roman', Times, serif", weight = 600 } = {}) {
  const m = canvas(8, 8).getContext('2d');
  m.font = `${weight} ${px}px ${font}`;
  const w = Math.ceil(m.measureText(text).width) + px * 0.5, h = Math.ceil(px * 1.5);
  const cv = canvas(w, h), g = cv.getContext('2d');
  g.font = `${weight} ${px}px ${font}`; g.fillStyle = color; g.textBaseline = 'middle'; g.textAlign = 'center';
  g.fillText(text, w / 2, h / 2);
  return { tex: texFrom(cv, { aniso: 4 }), aspect: w / h };
}
