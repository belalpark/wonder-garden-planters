// Arabic and English text of the page. Static text in index.html carries data-t="key" (its text), data-t-aria
// (aria-label), data-t-alt (alt) or data-t-label (the label of a control); text written by scripts asks t(key).
// The language comes from ?lang=en|ar, then from the last choice on this device, else Arabic.
import { readState, saveState } from './store.js?v=560248f2fa';

const STR = {
  ar: {
    docTitle: 'Softscape Works - Wonder Garden 2026 - Boulevard City',
    docDesc: 'صفحة تفاعلية ثلاثية الأبعاد لأحواض مدخل وندر قاردن 2026 في بوليفارد سيتي بالرياض: طبقات الحوض كما نُفذت مع صور من الموقع، ومشهد الري اليدوي، وتقارير عدم المطابقة المُقفلة، وإنجاز AITCO.',
    hProj: 'المشروع',
    gCC: 'العميل والاستشاري', gCS: 'المقاول ونطاق العمل', gPO: 'أمر الشراء والموقع',
    iClient: 'العميل', iClientV: 'صلة',
    iCons: 'الاستشاري المشرف', iConsV: 'دار الرياض',
    iContr: 'المقاول', iContrV: 'AITCO',
    iScope: 'نطاق العمل', iScopeV: 'أعمال الزراعة',
    iPo: 'أمر الشراء', iPoD: '4 نوفمبر 2026',
    iLoc: 'الموقع', iLocV: 'بوليفارد سيتي، الرياض',
    infoAria: 'معلومات المشروع',
    langBtn: 'English', langAria: 'Switch the page to English', langOf: 'en',
    gardenAria: 'مخطط الحديقة ثلاثي الأبعاد',
    gCanvasAria: 'مشهد ثلاثي الأبعاد لمخطط الحديقة بأحواضه الـ42، وأحواض المدخل الأربعة بالتفصيل. اسحب للدوران وقرّب للتكبير، أو اختر الحوض من الأزرار فوق لوحة التفاصيل.',
    gardenH: 'أحواض المدخل',
    hint: 'اسحب للدوران، واضغط على حوض',
    hintNear: 'اضغط على الأرقام لترى طبقات الحوض وصور الموقع',
    home: 'المنظر العام',
    whole: 'المخطط كاملاً',
    pcT: 'الحوض {id}', pcClose: 'إغلاق',
    pcSoil: 'مساحة التربة الزراعية', pcWall: 'محيط الحوض', pcTrees: 'الأشجار', pcBask: 'السلال المعلّقة',
    m2: 'م²', mU: 'م',
    pcSrc: 'الأرقام من المخطط المعتمد (As-Built)، والزراعة في المشهد توضيحية.',
    fcRide: 'لعبة {name}', fcKiosk: 'كشك {name}', fcGame: 'كشك الألعاب {name}',
    fcShown: 'الشكل في المشهد', fcType: 'النوع', fcSize: 'المقاس في المخطط', fcH: 'الارتفاع', fcCode: 'رمزه في المخطط',
    fcFromDwg: 'مكتوب في المخطط', fcEst: 'تقدير، ليس في المخطط',
    fcSrcRide: 'الموقع والمساحة من المخطط المعتمد (As-Built). الشكل والألوان توضيحية، وحركة اللعبة تقريبية.',
    fcSrcStand: 'الموقع والمقاس من المخطط المعتمد (As-Built). الشكل والارتفاع توضيحيان.',
    k_retail: 'بيع', k_fb: 'أطعمة ومشروبات', k_ticket: 'تذاكر', k_game: 'كشك ألعاب',
    rk_tilt: 'عجلة مقاعد تدور وتميل', rk_spin: 'برج بحلقة مقاعد', rk_family: 'أفعوانية صغيرة', rk_round: 'حوض دوّار مائل بمقاعد',
    rk_crosses: 'منصة بأذرع وعربات تدور', rk_drop: 'برج سقوط', rk_cars: 'مسار سيارات على شكل 8', rk_arms: 'أفيال طائرة على أذرع دوّارة',
    rk_loops: 'أفعوانية بحلقتين', rk_coaster: 'أفعوانية', rk_boats: 'سفن دوّارة على أذرع', rk_arm: 'ذراع عملاقة تدور رأسياً', rk_kids: 'طائرات أطفال معلّقة تحت سكة',
    loading: 'جارٍ تجهيز المشهد',
    cdnFail: 'تعذّر تحميل مكتبة العرض ثلاثي الأبعاد من الإنترنت. تحقق من الاتصال ثم أعد فتح الصفحة.',
    glFail: 'تعذّر تشغيل العرض ثلاثي الأبعاد على هذا المتصفح.',
    sceneFail: 'تعذّر تجهيز المشهد: {msg}',
    tagAria: 'اعرض الحوض {id}',
    sheetAria: 'تفاصيل الأحواض',
    sumH: 'ملخص تشطيب الأعمال في الأحواض',
    chipsAria: 'اختر الحوض',
    navAria: 'أقسام الصفحة',
    s1: 'الحوض', s2: 'استعراض الطبقات', s3: 'مشهد الري', s4: 'تقارير NCR',
    s1s: 'الحوض', s2s: 'الطبقات', s3s: 'الري', s4s: 'NCR',
    cutAria: 'مقطع ثلاثي الأبعاد من الحوض يُظهر طبقاته. اسحب أفقياً للتدوير.',
    perspAlt: 'منظور مقطوع لجدار حوض: تربة زراعية بنباتات مزهرة فوق طبقة حصى، ومشمع أبيض يبطّن القاع ووجه الجدار حتى أسفل الغطاء، وماسورة تصريف تحت المشمع، وجدار بلوك بغطاء، وقاعدة أسفلت.',
    keyAria: '{n}، {name}، اعرض صورتها',
    keysAria: 'طبقات الحوض',
    cm: 'سم',
    photoOpen: 'كبّر الصورة: {name}',
    lbClose: 'إغلاق',
    wAria: 'مشهد الري ثلاثي الأبعاد. اسحب أفقياً للدوران حول الحوض.',
    wTag: 'الحوض {id}',
    go: 'ري يدوي', stop: 'إيقاف الري',
    clkRun: 'الدقيقة {x} من {min}',
    clkAfter: 'توقف الري عند الدقيقة {x}',
    clkDone: 'اكتمل الري',
    valsAria: 'قيم الري الثابتة',
    vMin: 'مدة الري', vMinU: 'دقائق',
    vFlow: 'تدفق الخرطوم', vFlowU: 'لتر في الدقيقة',
    vInt: 'تشرّب التربة', vIntU: 'ملم في الساعة',
    fieldAlt: 'عامل يرش الماء بخرطوم برأس رش على حوض فيه عشب وزهور بيضاء، وغطاء الجدار مبتل.',
    fieldT: 'صورة من الموقع',
    fieldCap: 'الري في الموقع، 20 ديسمبر 2026',
    wNote: 'ملاحظات وجود مياه خارج الأحواض سببها الري اليدوي، خاصة عند الانتقال من حوض إلى آخر، ولا يوجد أي تسريب من داخل الأحواض.',
    coverAria: 'ملخص التقرير',
    pf1T: 'عمل بجودة', pf1: 'طبقات الحوض كما نُفذت، مع صور من الموقع',
    pf2T: 'مفحوص', pf2: '7 طلبات فحص وقّعها الاستشاري، و4 تقارير NCR مُقفلة، واعتماد As-Built في 3 ديسمبر 2026',
    pf3T: 'لا تسريب من الداخل', pf3: 'المياه خارج الأحواض من الري اليدوي، خاصة عند الانتقال من حوض إلى آخر',
    pagerAria: 'التنقل بين الشاشات', pgPrev: 'الشاشة السابقة', pgNext: 'الشاشة التالية', pgCover: 'الملخص',
    tszAria: 'حجم الخط', tzDn: 'أ−', tzDnAria: 'تصغير الخط', tzUp: 'أ+', tzUpAria: 'تكبير الخط',
    ncrH: 'تقارير NCR المُقفلة',
    thNo: 'التقرير', thClose: 'الإقفال', thNote: 'ملاحظة الاستشاري',
    closed: 'تم الإقفال', noNote: 'بلا ملاحظة',
    eng: 'م. ',
    ncrFoot: 'أسماء المهندسين كما وردت في نماذج التقارير.',
    credit: 'من إعداد إدارة تقنية المعلومات والذكاء الاصطناعي',
    dashAria: 'إنجاز AITCO في المشروع',
    dashT: 'إنجاز AITCO في المشروع',
    kPl: 'حوضاً منفذاً', kArea: 'م² تربة زراعية', kTrees: 'شجرة',
    kNcr: 'تقارير NCR مُقفلة', kWir: 'طلبات فحص وقّعها الاستشاري',
    kAb: 'As-Built معتمد', kAbD: '3 ديسمبر 2026',
    dashMore: 'المستندات',
    docCap: 'قرارات الاستشاري دار الرياض كما وردت في النماذج',
    thDoc: 'المستند', thSubj: 'الموضوع', thDec: 'القرار', thDate: 'التاريخ',
    dashSrc: 'عدد الأحواض ومساحة التربة وعدد الأشجار من المخطط التنفيذي WG-ASBUILT-00. القرارات من نماذج الاستشاري الممسوحة ضوئياً.',
    star: 'اكتشف طبقات الحوض',
    starAria: 'اقترب من جدار الحوض {id} واعرض نقاط الطبقات',
    hotAria: '{n}. {title}: اعرض المقطع وصور الموقع',
    hcPrev: 'السابق', hcNext: 'التالي',
    hcLegend: 'المضيء في المقطع: {list}. المقطع رسم توضيحي بالأبعاد التي أفاد بها مهندس الموقع.',
    secAria: 'مقطع في الحوض يُبنى طبقة طبقة: أسفلت، ثم جدار البلوك وغطاؤه، ثم ماسورة التصريف، ثم المشمع، ثم الحصى والتربة والنباتات.',
  },
  en: {
    docTitle: 'Softscape Works - Wonder Garden 2026 - Boulevard City',
    docDesc: 'Interactive 3D page for the entrance planters of Wonder Garden 2026 at Boulevard City, Riyadh: the planter layers as built with site photos, the manual irrigation scene, the closed non-conformance reports, and AITCO\'s delivery.',
    hProj: 'Project',
    gCC: 'Client and consultant', gCS: 'Contractor and scope', gPO: 'PO and location',
    iClient: 'Client', iClientV: 'Sela',
    iCons: 'Supervision consultant', iConsV: 'Dar Al Riyadh',
    iContr: 'Contractor', iContrV: 'AITCO',
    iScope: 'Scope of work', iScopeV: 'Softscape works',
    iPo: 'Purchase order', iPoD: '4 Nov 2026',
    iLoc: 'Location', iLocV: 'Boulevard City, Riyadh',
    infoAria: 'Project information',
    langBtn: 'العربية', langAria: 'تحويل الصفحة إلى العربية', langOf: 'ar',
    gardenAria: '3D plan of the garden',
    gCanvasAria: '3D view of the garden plan with its 42 planters, and the four entrance planters in detail. Drag to rotate and zoom to enlarge, or choose a planter with the buttons above the details pane.',
    gardenH: 'Entrance planters',
    hint: 'Drag to rotate, tap a planter',
    hintNear: 'Tap the numbers to see the planter layers and site photos',
    home: 'Overview',
    whole: 'Whole plan',
    pcT: 'Planter {id}', pcClose: 'Close',
    pcSoil: 'Planting soil area', pcWall: 'Planter perimeter', pcTrees: 'Trees', pcBask: 'Hanging baskets',
    m2: 'm²', mU: 'm',
    pcSrc: 'Figures from the approved as-built drawing; the planting shown is illustrative.',
    fcRide: '{name}', fcKiosk: 'Kiosk {name}', fcGame: 'Game booth {name}',
    fcShown: 'Shown as', fcType: 'Type', fcSize: 'Size on the drawing', fcH: 'Height', fcCode: 'Code on the drawing',
    fcFromDwg: 'written on the drawing', fcEst: 'estimate, not on the drawing',
    fcSrcRide: 'Position and area from the approved as-built drawing. Form and colours are illustrative, and the motion is approximate.',
    fcSrcStand: 'Position and size from the approved as-built drawing. Form and height are illustrative.',
    k_retail: 'Retail', k_fb: 'Food and drink', k_ticket: 'Tickets', k_game: 'Game booth',
    rk_tilt: 'Wheel of seats that turns and tilts', rk_spin: 'Tower with a ring of seats', rk_family: 'Small roller coaster', rk_round: 'Tilted turning bowl with seats round its rim',
    rk_crosses: 'Platform with turning arms and cars', rk_drop: 'Drop tower', rk_cars: 'Figure-8 track for cars', rk_arms: 'Flying elephants on turning arms',
    rk_loops: 'Roller coaster with two loops', rk_coaster: 'Roller coaster', rk_boats: 'Ships flying round a centre', rk_arm: 'Giant arm turning vertically', rk_kids: "Children's planes hung under a track",
    loading: 'Preparing the scene',
    cdnFail: 'The 3D library could not be loaded. Check the connection and open the page again.',
    glFail: 'This browser could not start the 3D view.',
    sceneFail: 'The scene could not be prepared: {msg}',
    tagAria: 'Show planter {id}',
    sheetAria: 'Planter details',
    sumH: 'Summary of the finishing works in the planters',
    chipsAria: 'Choose the planter',
    navAria: 'Page sections',
    s1: 'The planter', s2: 'Layers overview', s3: 'Irrigation', s4: 'NCR reports',
    s1s: 'Planter', s2s: 'Layers', s3s: 'Irrigation', s4s: 'NCR',
    cutAria: '3D cut through the planter showing its layers. Drag sideways to turn it.',
    perspAlt: 'Cutaway of a planter wall: planting soil with flowering plants over a gravel layer, a white liner along the base and the inner wall face up to under the cap, a drain pipe under the liner, a block wall with its cap, and the asphalt base.',
    keyAria: '{n}, {name}: show photo',
    keysAria: 'Planter layers',
    cm: 'cm',
    photoOpen: 'Enlarge the photo: {name}',
    lbClose: 'Close',
    wAria: '3D irrigation scene. Drag sideways to turn around the planter.',
    wTag: 'Planter {id}',
    go: 'Manual irrigation', stop: 'Stop irrigation',
    clkRun: 'Minute {x} of {min}',
    clkAfter: 'Watering stopped at minute {x}',
    clkDone: 'Watering complete',
    valsAria: 'Fixed irrigation values',
    vMin: 'Watering time', vMinU: 'minutes',
    vFlow: 'Hose flow', vFlowU: 'litres per minute',
    vInt: 'Soil intake', vIntU: 'mm per hour',
    fieldAlt: 'A worker watering a planter of grass and white flowers with a hose and shower head; the wall cap is wet.',
    fieldT: 'Photo from the site',
    fieldCap: 'Watering on site, 20 Dec 2026',
    wNote: 'The water observed outside the planters comes from manual irrigation, especially when moving from one planter to the next. There is no leakage from inside the planters.',
    coverAria: 'Report summary',
    pf1T: 'Quality work', pf1: 'The planter layers as built, with photos from the site',
    pf2T: 'Inspected', pf2: '7 WIRs signed by the consultant, 4 NCR reports closed, and As-Built approved on 3 Dec 2026',
    pf3T: 'No leakage from inside', pf3: 'Water outside the planters comes from manual irrigation, especially when moving from one planter to the next',
    pagerAria: 'Move between screens', pgPrev: 'Previous screen', pgNext: 'Next screen', pgCover: 'Summary',
    tszAria: 'Text size', tzDn: 'A−', tzDnAria: 'Smaller text', tzUp: 'A+', tzUpAria: 'Larger text',
    ncrH: 'Closed NCR reports',
    thNo: 'Report', thClose: 'Closure', thNote: 'Consultant\'s note',
    closed: 'Closed', noNote: 'No note',
    eng: 'Eng. ',
    ncrFoot: 'Engineers\' names as written on the report forms.',
    credit: 'Prepared by the Information Technology and AI Department',
    dashAria: 'AITCO\'s delivery on the project',
    dashT: 'AITCO\'s delivery on the project',
    kPl: 'planters built', kArea: 'm² of planting soil', kTrees: 'trees',
    kNcr: 'NCR reports closed', kWir: 'WIRs signed by the consultant',
    kAb: 'As-Built approved', kAbD: '3 Dec 2026',
    dashMore: 'Documents',
    docCap: 'Decisions of the consultant, Dar Al Riyadh, as written on the forms',
    thDoc: 'Document', thSubj: 'Subject', thDec: 'Decision', thDate: 'Date',
    dashSrc: 'Number of planters, soil area and number of trees from the as-built drawing WG-ASBUILT-00. Decisions from the consultant\'s scanned forms.',
    star: 'Explore the planter layers',
    starAria: 'Fly to the wall of planter {id} and show the layer points',
    hotAria: '{n}. {title}: show the section and site photos',
    hcPrev: 'Previous', hcNext: 'Next',
    hcLegend: 'Highlighted in the section: {list}. The section is a diagram drawn to the dimensions stated by the site engineer.',
    secAria: 'A section through the planter, built up layer by layer: asphalt, then the block wall and its cap, the drain pipe, the liner, then gravel, soil and plants.',
  },
};

const OLD_KEY = 'wg-lang';   // where the language was kept before store.js
const subs = new Set();
let lang = (() => {
  let q = null;
  try { q = new URLSearchParams(location.search).get('lang'); } catch (e) { /* no search params */ }
  if (q === 'en' || q === 'ar') return q;
  const s = readState().lang; if (s) return s;
  try { const o = localStorage.getItem(OLD_KEY); if (o === 'en' || o === 'ar') return o; } catch (e) { /* storage may be off */ }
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
  saveState({ lang: l }, true);
  try { localStorage.removeItem(OLD_KEY); } catch (e) { /* storage may be off */ }
  try {
    const u = new URL(location.href);
    if (l === 'ar') u.searchParams.delete('lang'); else u.searchParams.set('lang', l);
    history.replaceState(history.state, '', u.pathname + u.search + u.hash);
  } catch (e) { /* a sandboxed frame may refuse; the language still changes */ }
  apply();
  for (const fn of subs) fn(l);
}
