// The consultant's non-conformance reports on the Wonder Garden works and how each was closed. Sources: the NCR
// forms RY63-BDTS-DAR-26-NCR-092, -106, -107, -108, -109 and -111, and the closure packages AITCO received
// (decision boxes, dates and signatures read from the scans). Engineers' names as written on the forms.
import { t, pick, fmtDate } from './i18n.js';

const HATIM = { name: 'Hatim Fathi', role: { ar: 'مهندس معماري', en: 'architectural engineer' } };
const BILAL = { name: 'Bilal Tumeh', role: { ar: 'مهندس إنشائي', en: 'structural engineer' } };
const MAGZOUB = { name: 'Mohamed Magzoub', role: { ar: 'مهندس كهربائي', en: 'electrical engineer' } };

export const NCRS = [
  {
    no: '092', issued: '2026-11-10', by: HATIM,
    subject: { ar: 'أحواض الزراعة', en: 'Planter beds' },
    points: {
      ar: ['ضبط منسوب أعلى الأحواض ليكون مستقيماً.', 'استُخدمت قطع صغيرة مكسّرة من بقايا المواد في بناء الأحواض.', 'فراغات كبيرة غير منتظمة عند المنحنيات.', 'وحدات تالفة أو مشوهة يجب استبدالها.', 'خرسانة نظافة تحت المدماك الأول حيث لا يوجد أسفلت.', 'لم تُقدَّم المخططات التنفيذية المعمارية (مخطط الموقع وأعمال الزراعة).'],
      en: ['Level the top of the planters to a straight line.', 'Small broken pieces of leftover material were used to build the planters.', 'Large irregular gaps at the curves.', 'Damaged or deformed units must be replaced.', 'Blinding concrete under the first course where there is no asphalt.', 'No architectural shop drawings (layout plan, softscape) submitted.'],
    },
    history: [{ date: '2026-11-20', kind: 'reject', who: HATIM, what: { ar: 'الرد الأول: مخططات معمارية كما نُفذت.', en: 'First response: architectural as-built drawings.' } }],
    close: {
      date: '2026-12-12', who: HATIM,
      note: { ar: 'لا مانع من الاعتماد وفق المرفقات، مع استكمال الإجراءات التصحيحية بالكامل.', en: 'No objection to approval as per the attachments; the corrective actions must be fully completed.' },
      attach: {
        ar: ['صور بعد الإجراءات التصحيحية، 8 ديسمبر 2026', 'طلبات فحص وقّعها الاستشاري في 7 ديسمبر 2026:', 'AR-003 فك الأحواض ونقلها: B', 'AR-004 تركيب الأحواض وتثبيتها: B', 'AR-005 العزل الداخلي بطبقة واحدة من لفائف الممبرين: B، لا مانع من الاستلام', 'AR-006 ردم الطبقة السفلية حتى 70 سم: Noted', 'AR-007 التربة الزراعية 30 إلى 40 سم: Noted', 'AR-010 الزراعة: Noted'],
        en: ['Photos after the corrective actions, 8 Dec 2026', 'Inspection requests signed by the consultant on 7 Dec 2026:', 'AR-003 dismantling and moving the planters: B', 'AR-004 installing and fixing the planters: B', 'AR-005 single-layer internal waterproofing with membrane rolls: B, no objection to handover', 'AR-006 sub-base backfill up to 70 cm: Noted', 'AR-007 planting soil 30 to 40 cm: Noted', 'AR-010 planting: Noted'],
      },
    },
  },
  {
    no: '106', issued: '2026-11-16', by: HATIM,
    subject: { ar: 'عدم تقديم المستندات المعمارية للاعتماد', en: 'Failure to submit the architectural submittals' },
    points: {
      ar: ['مخططات تنفيذية تفصيلية.', 'تصميم الزراعة بالأصناف والأحجام والأعداد.', 'طرق تنفيذ الأشجار الصناعية، والأشجار الطبيعية والمسطحات الخضراء، والردم وطبقات التربة وتعبئة الأحواض مع مخططاتها ومقاطعها، والعزل الداخلي للأحواض.'],
      en: ['Detailed shop drawings.', 'Planting design with varieties, sizes and numbers.', 'Method statements for the artificial trees; natural trees and turf; backfilling, soil layers and filling the planters, with plans and sections; internal waterproofing of the planters.'],
    },
    history: [], close: null,
  },
  {
    no: '107', issued: '2026-11-16', by: HATIM,
    subject: { ar: 'أعمال التشطيب', en: 'Finishing works' },
    points: {
      ar: ['لم تُقدَّم مخططات تنفيذية تفصيلية.', 'لم تُقدَّم طرق تنفيذ للأشجار الصناعية، والأشجار الطبيعية والعشب، والردم وطبقات التربة والتعبئة داخل الأحواض مع مخططاتها ومقاطعها، والعزل الداخلي للأحواض.'],
      en: ['No detailed shop drawings submitted.', 'No method statements for the artificial trees; natural trees and turf; backfilling, soil layering and filling inside the planters, with plans and sections; internal waterproofing of the planters.'],
    },
    history: [{ date: '2026-11-20', kind: 'reject', who: HATIM, what: { ar: 'الرد الأول: مخططات الأحواض والزراعة كما نُفذت، وطرق التنفيذ.', en: 'First response: as-built drawings of the planters and planting, and method statements.' } }],
    close: {
      date: '2026-12-12', who: HATIM,
      note: { ar: 'لا مانع من الاعتماد وفق المرفق، بشرط معالجة جميع الملاحظات بالكامل.', en: 'No objection to approval as attached, provided that all comments are fully addressed.' },
    },
  },
  {
    no: '108', issued: '2026-11-16', by: BILAL,
    subject: { ar: 'تركيب الأشجار الصناعية على قواعد خرسانية غير مناسبة الأبعاد دون حسابات إنشائية معتمدة', en: 'Artificial trees installed on improperly sized concrete foundations without approved structural calculations' },
    points: {
      ar: ['القواعد الخرسانية منقولة من موقع آخر، وأبعادها غير صحيحة، ولم يُتحقق منها أو تُعتمد.', 'لم تُقدَّم حسابات إنشائية للأشجار وقواعدها ووصلاتها.', 'ألواح القاعدة أكبر من أبعاد القاعدة الخرسانية.', 'لم تُقدَّم تفاصيل إنشائية معتمدة تثبت الاتزان.'],
      en: ['The concrete foundations were moved from another site, are of incorrect size and were not verified or approved.', 'No structural calculations for the trees, their foundations or connections.', 'The base plates are larger than the concrete foundations.', 'No approved structural details showing stability.'],
    },
    history: [],
    close: {
      date: '2026-12-08', handwritten: true, who: BILAL,
      note: { ar: 'يبقى تقديم التحقق من اتزان القواعد ووصلة القاعدة إلزامياً، ويتحمل المقاول المسؤولية كاملة إلى أن يُقدَّم ويُقبل، ولا يعفيه إقفال التقرير من تقديمه.', en: 'Submitting the footing stability and base connection verification remains mandatory; the contractor bears full liability until it is submitted and accepted, and closing this NCR does not relieve the contractor of submitting it.' },
    },
  },
  {
    no: '109', issued: '2026-11-16', by: MAGZOUB,
    subject: { ar: 'تلف تمديدات وكابلات الجهد المنخفض القائمة', en: 'Damaged existing LV conduits and cables' },
    points: {
      ar: ['تلفت تمديدات وكابلات الجهد المنخفض القائمة أثناء الأعمال، والمطلوب إصلاحها أو استبدالها.'],
      en: ['Existing LV conduits and cables were damaged during the works; repair or replace them.'],
    },
    history: [{ date: '2026-12-02', kind: 'rework', who: MAGZOUB, what: { ar: 'طُلب إرفاق صور توضح الإجراء التصحيحي للكابلات والتمديدات.', en: 'Asked for photos showing the corrective action on the cables and conduits.' } }],
    close: { date: '2026-12-09', who: MAGZOUB, note: null },
  },
  {
    no: '111', issued: '2026-11-17', by: HATIM,
    subject: { ar: 'الخرسانة الزخرفية مسبقة الصب', en: 'Precast decorative concrete' },
    points: {
      ar: ['المدماك العلوي من البلوك في جميع الأحواض غير ثابت ويتحرك بسهولة، وفيه خطر على الزوار، ويجب تثبيته بحلول آمنة.'],
      en: ['The top course of blocks in all planters is unstable and shifts easily, a risk to visitors; it must be fixed securely.'],
    },
    history: [], close: null,
  },
];

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const person = (p) => { const b = el('bdi', 'who'); b.textContent = t('eng') + p.name; return b; };

export function renderNcr(sumEl, box) {
  const closed = NCRS.filter((n) => n.close).length;
  sumEl.textContent = t('ncrSum', { n: NCRS.length, a: closed, b: NCRS.length - closed });
  const table = el('table', 'ncr'), head = el('thead'), hr = el('tr'), body = el('tbody');
  for (const k of ['thNo', 'thSubj', 'thDec', 'thClose']) { const th = el('th', '', t(k)); th.scope = 'col'; hr.append(th); }
  head.append(hr);
  for (const n of NCRS) {
    const tr = el('tr', n.close ? 'ok' : 'open'); tr.dataset.no = n.no;
    const th = el('th'); th.scope = 'row';
    th.append(el('span', 'no num', 'NCR-' + n.no), el('span', 'd', fmtDate(n.issued)));
    const subj = el('td', 'subj');
    subj.append(el('p', 'nm', pick(n.subject)));
    // the name sits in its own isolated run inside the sentence, whatever the language around it
    const by = el('p', 'by'), [a, b] = t('issuedBy', { who: '\u0000', role: pick(n.by.role) }).split('\u0000');
    by.append(a, person(n.by), b);
    subj.append(by);
    const ol = el('ol', 'pts'); for (const p of pick(n.points)) ol.append(el('li', '', p)); subj.append(ol);
    if (n.history.length || (n.close && (n.close.note || n.close.attach))) {
      const det = el('details'), sum = el('summary', '', t('detSum')), list = el('ul', 'hist');
      for (const h of n.history) {
        const li = el('li'); li.append(el('span', 'hd', fmtDate(h.date)), el('span', 'hk ' + h.kind, t(h.kind === 'reject' ? 'kReject' : 'kRework')), ' ', pick(h.what), ' ', person(h.who));
        list.append(li);
      }
      if (n.close) {
        const li = el('li'); li.append(el('span', 'hd', fmtDate(n.close.date)), el('span', 'hk accept', t('kAccept')), ' ', person(n.close.who));
        list.append(li);
      }
      det.append(sum, list);
      if (n.close && n.close.note) { det.append(el('p', 'cap', t('closeNote')), el('p', 'note', pick(n.close.note))); }
      if (n.close && n.close.attach) { det.append(el('p', 'cap', t('attach'))); const ul = el('ul', 'att'); for (const x of pick(n.close.attach)) ul.append(el('li', '', x)); det.append(ul); }
      subj.append(det);
    }
    const dec = el('td', 'dec'); dec.append(el('span', 'badge ' + (n.close ? 'ok' : 'none'), t(n.close ? 'decAccept' : 'decNone')));
    const cl = el('td', 'cl');
    if (n.close) {
      const d = el('span', 'd', fmtDate(n.close.date)); cl.append(d);
      if (n.close.handwritten) cl.append(el('span', 'hw', t('handwritten')));
      cl.append(person(n.close.who));
    } else cl.append(el('span', 'none', t('noneLong')));
    tr.append(th, subj, dec, cl);
    body.append(tr);
  }
  table.append(head, body);
  box.textContent = '';
  box.append(table);
}
