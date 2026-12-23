// Adds ?v=<version> to every local file the page loads, so a browser never mixes files from two versions.
// With --csp it also writes a Content-Security-Policy into index.html: GitHub Pages cannot send that header, and
// the artifact copy of the page must not carry it because the artifact viewer sets its own.
// usage: node tools/stamp.mjs <folder> <version> [--csp]
import fs from 'node:fs';
import path from 'node:path';

const [dir, version, flag] = process.argv.slice(2);
if (!dir || !/^[\w.-]+$/.test(version || '') || (flag && flag !== '--csp')) {
  console.error('usage: node tools/stamp.mjs <folder> <version> [--csp]');
  process.exit(2);
}
const CDNS = 'https://cdn.jsdelivr.net https://unpkg.com';
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${CDNS}`,   // inline: the language set-up, the import map and its fallback
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",                              // no web fonts: the page uses the reader's Times New Roman
  "img-src 'self' data: blob:",
  `connect-src 'self' ${CDNS}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');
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
const assetRe = new RegExp(String.raw`(['"(,])${local}((?:\.\.\/)?(?:img|data|css|js)\/[^'"()?#\s,]+\.(?:webp|png|jpe?g|svg|json|css|js|woff2))(?=['")\s,])`, 'g');

for (const file of walk(dir)) {
  const ext = path.extname(file);
  if (ext === '.js') edit(file, (s) => s.replace(importRe, (m, a, quote, p) => `${a}${quote}${p}${q}${quote}`).replace(assetRe, (m, a, p) => a + p + q));
  else if (ext === '.html' || ext === '.css') edit(file, (s) => s.replace(assetRe, (m, a, p) => a + p + q));
}
// The service worker (sw.js) keeps a copy of the page on the phone: give it this version, which names its copy,
// and the files to copy ahead, addressed exactly as the stamped page asks for them.
const sw = path.join(dir, 'sw.js');
if (fs.existsSync(sw)) {
  const ahead = (rel) => /^(css|js|data)\/[^/]+\.(css|js)$/.test(rel) ||
    /^img\/(aitco\.png|plan-band(-phone)?\.webp|layers_(960|1600)\.webp|sky(_site)?(_s)?\.webp|people\.webp|photos\/[\w-]+\.webp)$/.test(rel);
  const files = walk(dir).map((f) => path.relative(dir, f).split(path.sep).join('/')).filter(ahead).sort();
  const core = ['./', ...files.map((f) => f + q)];
  edit(sw, (s) => {
    if (!s.includes("/*WG_VERSION*/'dev'") || !s.includes('/*WG_CORE*/')) throw new Error('sw.js has lost its version or file-list marker');
    return s.replace("/*WG_VERSION*/'dev'", JSON.stringify(version)).replace('/*WG_CORE*/', core.map((u) => JSON.stringify(u)).join(', '));
  });
}
if (flag === '--csp') {
  edit(path.join(dir, 'index.html'), (h) => {
    if (h.includes('http-equiv="Content-Security-Policy"')) return h;
    return h.replace('<meta charset="utf-8">\n', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${CSP}">\n`);
  });
}
console.log(`stamped ${changed} files with ${q}${flag ? ' and a security policy' : ''}`);
