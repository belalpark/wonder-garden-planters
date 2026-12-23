// What the consultant signed for AITCO's softscape works: the as-built transmittals and the work inspection
// requests (WIR) for the planters and their watering. Read from the scanned forms in the closure packages; the
// date is the date of the consultant's decision on each form.
import { t, pick, fmtDate } from './i18n.js?v=560248f2fa';

const B_OK = { ar: 'B، لا مانع لدينا من الاستلام', en: 'B, no objection to handover' };
export const DOCS = [
  { code: 'As-Built AR', subject: { ar: 'المخططات المعمارية كما نُفذت', en: 'Architectural as-built drawings' }, decision: { ar: 'A، معتمد', en: 'A, approved' }, date: '2026-12-03', kind: 'a' },
  { code: 'As-Built SV', subject: { ar: 'أعمال المساحة كما نُفذت', en: 'Survey as-built' }, decision: { ar: 'A، معتمد', en: 'A, approved' }, date: '2026-11-26', kind: 'a' },
  { code: 'WIR-AR-003', subject: { ar: 'فك الأحواض ونقلها', en: 'Dismantling and moving the planter boxes' }, decision: B_OK, date: '2026-12-07', kind: 'b', wir: true },
  { code: 'WIR-AR-004', subject: { ar: 'تركيب الأحواض وتثبيتها', en: 'Installing and fixing the planter boxes' }, decision: B_OK, date: '2026-12-07', kind: 'b', wir: true },
  { code: 'WIR-AR-005', subject: { ar: 'العزل الداخلي بطبقة واحدة من لفائف الممبرين', en: 'Single-layer internal waterproofing with membrane rolls' }, decision: B_OK, date: '2026-12-07', kind: 'b', wir: true },
  { code: 'WIR-AR-006', subject: { ar: 'ردم الطبقة السفلية حتى 70 سم', en: 'Sub-base backfill up to 70 cm' }, decision: { ar: 'Noted', en: 'Noted' }, date: '2026-12-07', kind: 'n', wir: true },
  { code: 'WIR-AR-007', subject: { ar: 'التربة الزراعية 30 إلى 40 سم', en: 'Planting soil 30 to 40 cm' }, decision: { ar: 'Noted', en: 'Noted' }, date: '2026-12-07', kind: 'n', wir: true },
  { code: 'WIR-AR-010', subject: { ar: 'زراعة الشجيرات والعشب والمغطيات والزهور الموسمية', en: 'Planting shrubs, grass, ground cover and seasonal flowers' }, decision: { ar: 'Noted', en: 'Noted' }, date: '2026-12-07', kind: 'n', wir: true },
  { code: 'WIR-ME-001', subject: { ar: 'شبكة الري المؤقتة، مع السماح بالري اليدوي بالخراطيم', en: 'Temporary irrigation network, with manual watering by hose allowed' }, decision: { ar: 'B', en: 'B' }, date: '2026-12-06', kind: 'b', wir: true },
];

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

export function renderDocs(box) {
  const table = el('table'), cap = el('caption', '', t('docCap')), head = el('thead'), hr = el('tr'), body = el('tbody');
  for (const k of ['thDoc', 'thSubj', 'thDec', 'thDate']) { const th = el('th', '', t(k)); th.scope = 'col'; hr.append(th); }
  head.append(hr);
  for (const d of DOCS) {
    const tr = el('tr'), th = el('th', 'num', d.code); th.scope = 'row';
    const dec = el('td'); dec.append(el('span', 'st ' + d.kind, pick(d.decision)));
    tr.append(th, el('td', '', pick(d.subject)), dec, el('td', 'dt', fmtDate(d.date)));
    body.append(tr);
  }
  table.append(cap, head, body);
  box.textContent = '';
  box.append(table, el('p', 'dash-src', t('dashSrc')));
}
