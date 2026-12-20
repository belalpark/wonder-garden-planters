// Checks the two languages and the consultant's records on the page: both languages carry the same keys and the
// same {placeholders}; every key the page uses exists; the Arabic written in index.html (what shows before the
// scripts run) is the Arabic of the dictionary; the NCR table lists only closed reports; and the figures written
// in index.html (AITCO's figures, the fixed watering values) match the data they come from.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { strings, LANGS } from '../site/js/i18n.js';
import { NCRS } from '../site/js/ncr.js';
import { DOCS } from '../site/js/docs.js';
import { LAYERS } from '../site/js/layers.js';
import { DEFAULTS } from '../site/js/sim.js';
import GARDEN from '../site/data/garden.js';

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

// the reports: closed ones only, complete in both languages, dates real, closures as found in the closure packages
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const real = (d) => { assert.match(d, ISO); const [y, mo, da] = d.split('-').map(Number), t = new Date(Date.UTC(y, mo - 1, da)); assert.equal(t.getUTCDate(), da, d + ' is a real date'); return d; };
const both = (v, what) => { assert.ok(v && v.ar && v.en, what + ' in both languages'); };
assert.equal(new Set(NCRS.map((r) => r.no)).size, NCRS.length, 'each report once');
for (const r of NCRS) {
  both(r.subject, `NCR-${r.no} subject`);
  assert.ok(r.close, `NCR-${r.no} is listed only because it was closed`);
  real(r.close.date); assert.ok(r.close.who, `NCR-${r.no} names who closed it`);
  if (r.close.note) both(r.close.note, `NCR-${r.no} closure note`);
}
assert.deepEqual(Object.fromEntries(NCRS.map((r) => [r.no, r.close.date])), { '092': '2026-12-12', 107: '2026-12-12', 108: '2026-12-08', 109: '2026-12-09' });
// reports with no closure document are not on the page at all (AITCO, 20-12-2026)
const files = ['index.html', ...readdirSync(new URL('../site/js/', import.meta.url)).map((f) => 'js/' + f)];
for (const f of files) {
  const text = readFileSync(new URL('../site/' + f, import.meta.url), 'utf8');
  assert.ok(!/NCR-?(106|111)|'106'|'111'/.test(text), f + ' does not mention NCR-106 or NCR-111');
}

// every key the scripts ask for exists, and no key is left unused
const used = new Set();
for (const f of files.filter((f) => f.endsWith('.js') && f !== 'js/i18n.js')) {
  const text = readFileSync(new URL('../site/' + f, import.meta.url), 'utf8');
  for (const m of text.matchAll(/\bt\('(\w+)'/g)) { assert.ok(m[1] in ar, `${f} asks for the key ${m[1]}`); used.add(m[1]); }
  for (const m of text.matchAll(/'(\w+)'/g)) if (m[1] in ar) used.add(m[1]);   // keys picked from a list or by a condition
}
for (const m of html.matchAll(/data-t(?:-aria|-alt)?="(\w+)"/g)) used.add(m[1]);
const unused = Object.keys(ar).filter((k) => !used.has(k) && !['docTitle', 'docDesc', 'langBtn', 'langAria', 'langOf', 'cdnFail'].includes(k));
assert.deepEqual(unused, [], 'every key is used somewhere');

// the consultant's documents behind AITCO's figures
for (const d of DOCS) { real(d.date); both(d.subject, d.code + ' subject'); both(d.decision, d.code + ' decision'); }
const wirs = DOCS.filter((d) => d.wir).length;

// figures written into index.html
const kpis = [...html.matchAll(/<li[^>]*><b class="num">([^<]+)<\/b>/g)].map((m) => m[1]);
const soil = GARDEN.planters.reduce((a, p) => a + p.soilA, 0);
assert.deepEqual(kpis, [String(GARDEN.planters.length), Math.round(soil).toLocaleString('en-US'), String(GARDEN.trees.length), String(NCRS.length), String(wirs), 'A'], 'AITCO\'s figures match the drawing data and the records');
// the cover's line on inspections counts what the figures count
assert.ok(ar.pf2.startsWith(`${wirs} `) && ar.pf2.includes(`و${NCRS.length} `), 'the cover counts the signed WIRs and the closed NCRs as the figures do');
assert.ok(en.pf2.startsWith(`${wirs} `) && en.pf2.includes(` ${NCRS.length} NCR`), 'and so does the English cover');
const vals = html.slice(html.indexOf('class="vals"'), html.indexOf('</ul>', html.indexOf('class="vals"')));
assert.deepEqual([...vals.matchAll(/<b class="num">(\d+)<\/b>/g)].map((m) => +m[1]), [DEFAULTS.minutes, DEFAULTS.flow, DEFAULTS.intake], 'the watering values shown are the ones the scene runs');
console.log(`language and record tests passed: ${Object.keys(ar).length} keys, ${n} texts in index.html, ${NCRS.length} closed reports, ${DOCS.length} documents, figures ${kpis.join(' / ')}`);
