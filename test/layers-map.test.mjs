// Checks the data behind the layers view: the index map decodes to the size of the picture, every layer is in it,
// each numbered marker sits on its own layer, and every photo exists with the size the page reserves for it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import MAP from '../site/data/layers-map.js';
import { decode, LAYERS } from '../site/js/layers.js';

const N = MAP.w * MAP.h, idx = decode(MAP.rle, N);
assert.equal(idx.length, N);
assert.throws(() => decode(MAP.rle, N + 1), /expected/, 'a map of the wrong size is refused');

const counts = new Array(LAYERS.length + 1).fill(0);
for (const v of idx) counts[v]++;
LAYERS.forEach((L, i) => {
  assert.ok(counts[i + 1] > 1000, `${L.key} covers ${counts[i + 1]} cells`);
  const [u, v] = MAP.anchors[L.key];
  const x = Math.floor(u * MAP.w), y = Math.floor(v * MAP.h);
  assert.equal(idx[y * MAP.w + x], i + 1, `the marker of ${L.key} sits on ${L.key}`);
});

// Width and height of a WebP file, read from its header (lossy VP8, lossless VP8L or extended VP8X).
function webpSize(file) {
  const b = readFileSync(new URL('../site/' + file, import.meta.url));
  assert.equal(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 12), 'RIFFWEBP', file + ' is a WebP file');
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === 'VP8L') return [1 + (((b[22] & 0x3f) << 8) | b[21]), 1 + (((b[24] & 0x0f) << 10) | (b[23] << 2) | ((b[22] & 0xc0) >> 6))];
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  throw new Error(file + ': unknown WebP chunk ' + kind);
}
for (const L of LAYERS) assert.deepEqual(webpSize(L.photo), [L.w, L.h], L.photo + ' has the size given in js/layers.js');
const [pw, ph] = webpSize('img/layers_1600.webp');
assert.equal(pw * MAP.h, ph * MAP.w, 'the index map has the proportions of the picture');
console.log('layer map tests passed:', LAYERS.map((L, i) => `${L.key} ${counts[i + 1]}`).join(', '));
