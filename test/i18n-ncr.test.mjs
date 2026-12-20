// Checks the two languages and the consultant's reports on the page: both languages carry the same keys and the
// same {placeholders}; every key the page uses exists; the Arabic written in index.html (what shows before the
// scripts run) is the Arabic of the dictionary; and the NCR data is complete and in date order.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { strings, LANGS } from '../site/js/i18n.js';
import { NCRS } from '../site/js/ncr.js';
import { LAYERS } from '../site/js/layers.js';

const ar = strings('ar'), en = strings('en');
assert.deepEqual([...LANGS].sort(), ['ar', 'en']);
assert.deepEqual(Object.keys(en).sort(), Object.keys(ar).sort(), 'Arabic and English have the same keys');
const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join(' ');
for (const k of Object.keys(ar)) {
  assert.ok(ar[k].trim() && en[k].trim(), `${k} is written in both languages`);
  assert.equal(holes(en[k]), holes(ar[k]), `${k} has the same placeholders in both languages`);
}

const html = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, '\u00a0').replace(/&amp;/g, '&');
const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`)); return m ? unescape(m[1]) : null; };
let n = 0;
for (const m of html.matchAll(/<(\w+)\b[^>]*>/g)) {
  const tag = m[0];
  for (const [name, target] of [['data-t-aria', 'aria-label'], ['data-t-alt', 'alt']]) {
    const k = attr(tag, name); if (k === null) continue;
    assert.ok(k in ar, `index.html uses the key ${k}`);
    assert.equal(attr(tag, target), ar[k], `${target} of ${k} in index.html is the Arabic of the dictionary`);
    n++;
  }
  const k = attr(tag, 'data-t'); if (k === null) continue;
  assert.ok(k in ar, `index.html uses the key ${k}`);
  const rest = html.slice(m.index + tag.length), close = rest.indexOf(`</${m[1]}>`), inner = rest.slice(0, close);
  assert.ok(!inner.includes('<'), `the element of ${k} holds text only, since the language switch replaces its text`);
  assert.equal(unescape(inner).trim(), ar[k], `the text of ${k} in index.html is the Arabic of the dictionary`);
  n++;
}
assert.equal(unescape(html.match(/<title>([^<]*)<\/title>/)[1]), ar.docTitle, 'the title is the Arabic of the dictionary');
assert.equal(attr(html.match(/<meta name="description"[^>]*>/)[0], 'content'), ar.docDesc, 'the description is the Arabic of the dictionary');
assert.ok(n > 40, `index.html has ${n} translated texts`);

for (const L of LAYERS) for (const f of ['name', 'spec', 'alt']) assert.ok(L[f].ar && L[f].en, `layer ${L.key} has its ${f} in both languages`);

// the reports: complete in both languages, dates real and in order, closures as found in the closure packages
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const real = (d) => { assert.match(d, ISO); const [y, mo, da] = d.split('-').map(Number), t = new Date(Date.UTC(y, mo - 1, da)); assert.equal(t.getUTCDate(), da, d + ' is a real date'); return d; };
const both = (v, what) => { assert.ok(v && v.ar && v.en, what + ' in both languages'); if (Array.isArray(v.ar)) assert.equal(v.ar.length, v.en.length, what + ': as many lines in each language'); };
assert.equal(new Set(NCRS.map((r) => r.no)).size, NCRS.length, 'each report once');
for (const r of NCRS) {
  real(r.issued); both(r.subject, `NCR-${r.no} subject`); both(r.points, `NCR-${r.no} points`);
  assert.ok(r.by && r.by.name, `NCR-${r.no} names who issued it`); both(r.by.role, `NCR-${r.no} issuer's role`);
  for (const h of r.history) { assert.ok(real(h.date) >= r.issued, `NCR-${r.no}: a step after the issue date`); both(h.what, `NCR-${r.no} step`); }
  if (r.close) {
    assert.ok(real(r.close.date) >= r.issued, `NCR-${r.no} closed after it was issued`);
    for (const h of r.history) assert.ok(h.date <= r.close.date, `NCR-${r.no}: history before the closure`);
    assert.ok(r.close.who && r.close.who.name, `NCR-${r.no} names who closed it`);
    if (r.close.note) both(r.close.note, `NCR-${r.no} closure note`);
    if (r.close.attach) both(r.close.attach, `NCR-${r.no} attachments`);
  }
}
const closed = Object.fromEntries(NCRS.map((r) => [r.no, r.close && r.close.date]));
assert.deepEqual(closed, { '092': '2026-12-12', 106: null, 107: '2026-12-12', 108: '2026-12-08', 109: '2026-12-09', 111: null });
console.log(`language and NCR tests passed: ${Object.keys(ar).length} keys, ${n} texts in index.html, ${NCRS.length} reports`);
