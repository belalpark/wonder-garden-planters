// The consultant's non-conformance reports that were closed, and how: the date, the engineer who signed the
// closure and the consultant's note on it. Sources: the NCR forms RY63-BDTS-DAR-26-NCR-092, -107, -108 and -109
// and the closure packages AITCO received (decision boxes, dates and signatures read from the scans). Reports
// with no closure document in the files are not listed (AITCO, 20-12-2026). Names as written on the forms.
import { t, pick, fmtDate } from './i18n.js?v=560248f2fa';

const HATIM = 'Hatim Fathi', BILAL = 'Bilal Tumeh', MAGZOUB = 'Mohamed Magzoub';

export const NCRS = [
  {
    no: '092', subject: { ar: 'أحواض الزراعة', en: 'Planter beds' },
    close: { date: '2026-12-12', who: HATIM, note: { ar: 'لا مانع من الاعتماد وفق المرفقات، مع استكمال الإجراءات التصحيحية بالكامل.', en: 'No objection to approval as per the attachments; the corrective actions must be fully completed.' } },
  },
  {
    no: '107', subject: { ar: 'أعمال التشطيب', en: 'Finishing works' },
    close: { date: '2026-12-12', who: HATIM, note: { ar: 'لا مانع من الاعتماد وفق المرفق، بشرط معالجة جميع الملاحظات بالكامل.', en: 'No objection to approval as attached, provided that all comments are fully addressed.' } },
  },
  {
    no: '108', subject: { ar: 'قواعد الأشجار الصناعية', en: 'Artificial tree foundations' },
    close: { date: '2026-12-08', who: BILAL, note: { ar: 'يبقى تقديم التحقق من اتزان القواعد ووصلة القاعدة إلزامياً، ويتحمل المقاول المسؤولية كاملة إلى أن يُقدَّم ويُقبل، ولا يعفيه إقفال التقرير من تقديمه.', en: 'Submitting the footing stability and base connection verification remains mandatory; the contractor bears full liability until it is submitted and accepted, and closing this NCR does not relieve the contractor of submitting it.' } },
  },
  {
    no: '109', subject: { ar: 'تمديدات وكابلات الجهد المنخفض', en: 'LV conduits and cables' },
    close: { date: '2026-12-09', who: MAGZOUB, note: null },
  },
];

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

// one row per report: the report and what it is | that it was closed, when and by whom | the consultant's note
export function renderNcr(box) {
  const table = el('table', 'ncr'), head = el('thead'), hr = el('tr'), body = el('tbody');
  for (const k of ['thNo', 'thClose', 'thNote']) { const th = el('th', '', t(k)); th.scope = 'col'; hr.append(th); }
  head.append(hr);
  for (const n of NCRS) {
    const tr = el('tr'); tr.dataset.no = n.no;
    const th = el('th'); th.scope = 'row';
    th.append(el('span', 'no num', 'NCR-' + n.no), el('span', 'subj', pick(n.subject)));
    const cl = el('td', 'cl'), who = el('bdi', 'who');
    who.textContent = t('eng') + n.close.who;
    cl.append(el('span', 'badge ok', t('closed')), el('span', 'd', fmtDate(n.close.date)), who);
    const note = el('td', 'note');
    if (n.close.note) note.textContent = pick(n.close.note); else note.append(el('span', 'none', t('noNote')));
    tr.append(th, cl, note);
    body.append(tr);
  }
  table.append(head, body);
  box.textContent = '';
  box.append(table);
}
