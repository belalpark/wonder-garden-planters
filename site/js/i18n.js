// Arabic and English text of the page. Static text in index.html carries data-t="key" (its text), data-t-aria
// (aria-label), data-t-alt (alt) or data-t-label (the label of a control); text written by scripts asks t(key).
// The language comes from ?lang=en|ar, then from the last choice on this device, else Arabic.
const STR = {
  ar: {
    docTitle: 'ري أحواض المدخل، وندر قاردن 2026',
    docDesc: 'صفحة تفاعلية ثلاثية الأبعاد لأحواض مدخل وندر قاردن 2026 في بوليفارد سيتي بالرياض: طبقات الحوض كما نُفذت مع صور من الموقع، ومشهد الري اليدوي، وتقارير عدم المطابقة من الاستشاري وإقفالها.',
    projName: 'وندر قاردن 2026',
    projSub: 'ري أحواض المدخل',
    iClient: 'العميل', iClientV: 'صلة',
    iCons: 'الاستشاري المشرف', iConsV: 'دار الرياض',
    iContr: 'المقاول', iContrV: 'AITCO',
    iScope: 'نطاق العمل', iScopeV: 'أعمال الزراعة (Softscape)',
    iPo: 'أمر الشراء', iPoV: '⁨PO-38748⁩، 4 نوفمبر 2026',
    iLoc: 'الموقع', iLocV: 'بوليفارد سيتي، الرياض',
    infoAria: 'معلومات المشروع',
    langBtn: 'English', langAria: 'Switch the page to English', langOf: 'en',
    gardenAria: 'مخطط الحديقة ثلاثي الأبعاد',
    gCanvasAria: 'مشهد ثلاثي الأبعاد لأحواض المدخل. اسحب للدوران وقرّب للتكبير، أو اختر الحوض من القائمة.',
    hint: 'اسحب للدوران، واضغط على حوض',
    home: 'المنظر العام',
    loading: 'جارٍ تجهيز المشهد',
    cdnFail: 'تعذّر تحميل مكتبة العرض ثلاثي الأبعاد من الإنترنت. تحقق من الاتصال ثم أعد فتح الصفحة.',
    glFail: 'تعذّر تشغيل العرض ثلاثي الأبعاد على هذا المتصفح.',
    sceneFail: 'تعذّر تجهيز المشهد: {msg}',
    tagAria: 'اعرض الحوض {id}',
    sheetAria: 'تفاصيل الحوض',
    selLabel: 'الحوض', selOpt: 'الحوض {id}',
    fArea: 'المساحة', fPerim: 'المحيط', fTrees: 'الأشجار', uM2: 'م²', uM: 'م',
    navAria: 'أقسام الصفحة',
    s1: 'الحوض', s2: 'الطبقات والمشمع', s3: 'مشهد الري', s4: 'تقارير NCR',
    cutAria: 'مقطع ثلاثي الأبعاد من الحوض يُظهر طبقاته. اسحب أفقياً للتدوير.',
    perspAlt: 'منظور مقطوع لجدار حوض: تربة زراعية بنباتات مزهرة فوق طبقة حصى، ومشمع أبيض يبطّن القاع ووجه الجدار حتى أسفل الغطاء، وماسورة تصريف تحت المشمع، وجدار بلوك بغطاء، وقاعدة أسفلت.',
    keyAria: '{n}، {name}، اعرض صورتها',
    keysAria: 'طبقات الحوض',
    cm: 'سم',
    wAria: 'مشهد الري ثلاثي الأبعاد. اسحب أفقياً للدوران حول الحوض.',
    go: 'الري اليدوي', stop: 'إيقاف الري',
    clkIdle: '{min} دقيقة ري تُعرض في 6 ثوانٍ',
    clkRun: 'الدقيقة {x} من {min}',
    clkAfter: 'توقف الري عند الدقيقة {x}',
    clkDone: 'بعد {x} دقيقة ري',
    total: 'الماء المصبوب {l} لتر = {min} دقيقة × {flow} لتر/دقيقة',
    rSoaked: 'تشرّبته التربة', rOver: 'طفح خارج الحوض', rHeld: 'بقي على السطح', rLiner: 'عبر المشمع',
    overRange: 'المدى {lo} إلى {hi} لتر', noOver: 'لا طفح بهذه القيم',
    litre: 'لتر', barAria: 'توزيع ماء الري',
    sMin: 'مدة الري', sFlow: 'تدفق الخرطوم', sInt: 'تشرّب التربة',
    uMin: 'دقيقة', uFlow: 'لتر/دقيقة', uInt: 'مم/ساعة',
    fieldAlt: 'عامل يرش الماء بخرطوم برأس رش على حوض فيه عشب وزهور بيضاء، وغطاء الجدار مبتل.',
    fieldCap: 'الري في الموقع، 20 ديسمبر 2026',
    howSum: 'طريقة الحساب',
    how1: 'الماء المصبوب = تدفق الخرطوم × المدة. تتشرب التربة بمعدل ثابت من المساحة المبتلة، ويحتجز السطح 3 مم، والزائد يطفح من فوق الحافة لأن التربة بمستوى الغطاء. لا يمر ماء من المشمع، وهذا هو السيناريو المعروض.',
    how2: 'انتشار الماء على السطح قبل وصوله إلى الحافة غير معروف، فحُسب حدّان: أعلى إذا طفح فائض كل جزء فور ريّه، وأدنى إذا انتشر الماء على سطح الحوض كله أولاً. الرقم المعروض متوسطهما.',
    how3: 'معدل التشرّب الافتراضي 25 مم/ساعة من نطاق التربة الطميية الرملية (20 إلى 30 مم/ساعة) في جدول منظمة الأغذية والزراعة: FAO, Irrigation Methods, Annex 2, Table 7. مدة الري وتدفق الخرطوم قيم قابلة للتعديل إلى أن تُقاس في الموقع.',
    ncrH: 'تقارير عدم المطابقة من الاستشاري',
    ncrSum: '{n} تقارير من دار الرياض: {a} مقبولة ومُقفلة، و{b} بلا مستند إقفال ضمن الملفات.',
    thNo: 'التقرير', thSubj: 'الموضوع', thDec: 'القرار', thClose: 'الإقفال',
    issuedBy: 'أصدره {who}، {role}',
    eng: 'م. ',
    decAccept: 'مقبول', decNone: 'بلا مستند إقفال',
    noneLong: 'لا يوجد مستند إقفال ضمن الملفات',
    detSum: 'سجل الإقفال',
    kReject: 'رُفض', kRework: 'طُلب تعديل', kAccept: 'قُبل',
    closeNote: 'ملاحظة الاستشاري عند القبول',
    attach: 'مرفقات الإقفال',
    handwritten: 'التاريخ مكتوب بخط اليد',
    ncrFoot: 'أسماء المهندسين كما وردت في نماذج التقارير.',
  },
  en: {
    docTitle: 'Entrance planter irrigation, Wonder Garden 2026',
    docDesc: 'Interactive 3D page for the entrance planters of Wonder Garden 2026 at Boulevard City, Riyadh: the planter layers as built with site photos, the manual irrigation scene, and the consultant\'s non-conformance reports and their closure.',
    projName: 'Wonder Garden 2026',
    projSub: 'Entrance planter irrigation',
    iClient: 'Client', iClientV: 'Sela',
    iCons: 'Supervision consultant', iConsV: 'Dar Al Riyadh',
    iContr: 'Contractor', iContrV: 'AITCO',
    iScope: 'Scope', iScopeV: 'Softscape works',
    iPo: 'Purchase order', iPoV: 'PO-38748, 4 Nov 2026',
    iLoc: 'Location', iLocV: 'Boulevard City, Riyadh',
    infoAria: 'Project information',
    langBtn: 'العربية', langAria: 'تحويل الصفحة إلى العربية', langOf: 'ar',
    gardenAria: '3D plan of the garden',
    gCanvasAria: '3D view of the entrance planters. Drag to rotate and zoom to enlarge, or choose a planter from the list.',
    hint: 'Drag to rotate, tap a planter',
    home: 'Overview',
    loading: 'Preparing the scene',
    cdnFail: 'The 3D library could not be loaded. Check the connection and open the page again.',
    glFail: 'This browser could not start the 3D view.',
    sceneFail: 'The scene could not be prepared: {msg}',
    tagAria: 'Show planter {id}',
    sheetAria: 'Planter details',
    selLabel: 'Planter', selOpt: 'Planter {id}',
    fArea: 'Soil area', fPerim: 'Perimeter', fTrees: 'Trees', uM2: 'm²', uM: 'm',
    navAria: 'Page sections',
    s1: 'The planter', s2: 'Layers and liner', s3: 'Irrigation', s4: 'NCR reports',
    cutAria: '3D cut through the planter showing its layers. Drag sideways to turn it.',
    perspAlt: 'Cutaway of a planter wall: planting soil with flowering plants over a gravel layer, a white liner along the base and the inner wall face up to under the cap, a drain pipe under the liner, a block wall with its cap, and the asphalt base.',
    keyAria: '{n}, {name}: show photo',
    keysAria: 'Planter layers',
    cm: 'cm',
    wAria: '3D irrigation scene. Drag sideways to turn around the planter.',
    go: 'Manual irrigation', stop: 'Stop irrigation',
    clkIdle: '{min} minutes of watering shown in 6 seconds',
    clkRun: 'Minute {x} of {min}',
    clkAfter: 'Watering stopped at minute {x}',
    clkDone: 'After {x} minutes of watering',
    total: 'Water applied {l} L = {min} min × {flow} L/min',
    rSoaked: 'Soaked into the soil', rOver: 'Overflowed out of the planter', rHeld: 'Left on the surface', rLiner: 'Through the liner',
    overRange: 'Range {lo} to {hi} L', noOver: 'No overflow with these values',
    litre: 'L', barAria: 'Where the water goes',
    sMin: 'Watering time', sFlow: 'Hose flow', sInt: 'Soil intake rate',
    uMin: 'min', uFlow: 'L/min', uInt: 'mm/h',
    fieldAlt: 'A worker watering a planter of grass and white flowers with a hose and shower head; the wall cap is wet.',
    fieldCap: 'Watering on site, 20 Dec 2026',
    howSum: 'How the numbers are worked out',
    how1: 'Water applied = hose flow × time. The soil takes water at a steady rate over the wetted area, the surface holds 3 mm, and the rest flows over the rim because the soil is level with the cap. No water passes the liner: that is the scenario shown.',
    how2: 'How far the water spreads before it reaches the rim is unknown, so two bounds are computed: an upper one if each strip\'s surplus spills as it is watered, and a lower one if the water first spreads over the whole surface. The figure shown is their mean.',
    how3: 'The default intake rate of 25 mm/h lies in the sandy loam range (20 to 30 mm/h) of FAO, Irrigation Methods, Annex 2, Table 7. Watering time and hose flow can be adjusted until they are measured on site.',
    ncrH: 'Non-conformance reports from the consultant',
    ncrSum: '{n} reports from Dar Al Riyadh: {a} accepted and closed, {b} with no closure document on file.',
    thNo: 'Report', thSubj: 'Subject', thDec: 'Decision', thClose: 'Closure',
    issuedBy: 'Issued by {who}, {role}',
    eng: 'Eng. ',
    decAccept: 'Accepted', decNone: 'No closure document',
    noneLong: 'No closure document in the files',
    detSum: 'Closure record',
    kReject: 'Rejected', kRework: 'Rework requested', kAccept: 'Accepted',
    closeNote: 'Consultant\'s note on acceptance',
    attach: 'Closure attachments',
    handwritten: 'date handwritten on the form',
    ncrFoot: 'Engineers\' names as written on the report forms.',
  },
};

const KEY = 'wg-lang';
const subs = new Set();
let lang = (() => {
  let q = null;
  try { q = new URLSearchParams(location.search).get('lang'); } catch (e) { /* no search params */ }
  if (q === 'en' || q === 'ar') return q;
  try { const s = localStorage.getItem(KEY); if (s === 'en' || s === 'ar') return s; } catch (e) { /* storage may be off */ }
  return 'ar';
})();

export const LANGS = Object.keys(STR);
export const getLang = () => lang;
export const strings = (l) => STR[l];

// t('key', {name: value}) fills {name} placeholders.
export function t(key, vars) {
  let s = STR[lang][key];
  if (s === undefined) s = STR.ar[key] ?? key;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m)) : s;
}
// a value given in both languages: {ar, en}
export const pick = (v) => (v && typeof v === 'object' ? (v[lang] ?? v.ar) : v);

// Numbers keep Latin digits in both languages, as on the drawings and the forms.
export function fmt(v, d = 0) {
  const x = Math.abs(v) < 0.5 * Math.pow(10, -d) ? 0 : v;
  return x.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
}
// A calendar date written as YYYY-MM-DD, in the page's language.
export function fmtDate(iso) {
  const [y, m, d] = iso.split('-').map(Number), when = new Date(Date.UTC(y, m - 1, d));
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { day: 'numeric', month: lang === 'ar' ? 'long' : 'short', year: 'numeric', timeZone: 'UTC' }).format(when);
  } catch (e) { return iso; }
}

export function onLang(fn) { subs.add(fn); }

export function apply(root = document) {
  const html = document.documentElement;
  html.lang = lang; html.dir = lang === 'ar' ? 'rtl' : 'ltr';
  for (const e of root.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
  for (const e of root.querySelectorAll('[data-t-aria]')) e.setAttribute('aria-label', t(e.dataset.tAria));
  for (const e of root.querySelectorAll('[data-t-alt]')) e.setAttribute('alt', t(e.dataset.tAlt));
  if (root === document) {
    document.title = t('docTitle');
    const desc = document.querySelector('meta[name="description"]'); if (desc) desc.setAttribute('content', t('docDesc'));
  }
}

export function setLang(l) {
  if (!STR[l] || l === lang) return;
  lang = l;
  try { localStorage.setItem(KEY, l); } catch (e) { /* storage may be off */ }
  try {
    const u = new URL(location.href);
    if (l === 'ar') u.searchParams.delete('lang'); else u.searchParams.set('lang', l);
    history.replaceState(history.state, '', u.pathname + u.search + u.hash);
  } catch (e) { /* a sandboxed frame may refuse; the language still changes */ }
  apply();
  for (const fn of subs) fn(l);
}
