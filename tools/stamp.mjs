// Adds ?v=<version> to every local file the page loads, so a browser never mixes files from two versions.
// usage: node tools/stamp.mjs <folder> <version>
import fs from 'node:fs';
import path from 'node:path';

const [dir, version] = process.argv.slice(2);
if (!dir || !/^[\w.-]+$/.test(version || '')) {
  console.error('usage: node tools/stamp.mjs <folder> <version>');
  process.exit(2);
}
const q = '?v=' + version;
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(d, e.name);
  return e.isDirectory() ? walk(p) : [p];
});
let changed = 0;
const edit = (file, fn) => {
  const before = fs.readFileSync(file, 'utf8');
  const after = fn(before);
  if (after !== before) { fs.writeFileSync(file, after); changed++; }
};
const local = String.raw`(?!https?:|\/\/|data:|blob:)`;
const importRe = new RegExp(String.raw`(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])${local}(\.{1,2}\/[^'"?#]+\.js)\2`, 'g');
const assetRe = new RegExp(String.raw`(['"(])${local}((?:\.\.\/)?(?:img|data|css|js)\/[^'"()?#\s]+\.(?:webp|png|jpe?g|svg|json|css|js|woff2))(?=['")])`, 'g');

for (const file of walk(dir)) {
  const ext = path.extname(file);
  if (ext === '.js') edit(file, (s) => s.replace(importRe, (m, a, quote, p) => `${a}${quote}${p}${q}${quote}`).replace(assetRe, (m, a, p) => a + p + q));
  else if (ext === '.html' || ext === '.css') edit(file, (s) => s.replace(assetRe, (m, a, p) => a + p + q));
}
console.log(`stamped ${changed} files with ${q}`);
