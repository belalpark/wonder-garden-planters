// Numbered points on one planter (P01). From the overview a blinking star marks the planter; pressing it flies
// the camera to the front wall, where five numbered points blink. Each point opens a card: a cross-section
// that builds the planter layer by layer and then lights the layer the point is on, and the site photos of it.
// Built by AITCO on the earlier version of the page; text in both languages, sources on every card.
import * as THREE from 'three';
import { WALL_H, SOIL_TOP, GRAVEL, COURSE, COURSES, CAP, ORIGIN } from './const.js?v=560248f2fa';
import { LAYERS } from './layers.js?v=560248f2fa';
import { t, pick, getLang, onLang } from './i18n.js?v=560248f2fa';
import { opened, closed } from './back.js?v=560248f2fa';

export const TOUR_PLANTER = 'P01';

const WATER = { src: 'img/photos/water.webp?v=560248f2fa', w: 760, h: 874, cap: { ar: 'الري في الموقع', en: 'Watering on site' }, alt: { ar: 'عامل يرش الماء بخرطوم برأس رش على حوض فيه عشب وزهور بيضاء، وغطاء الجدار مبتل، وعلى الصورة ختم التاريخ والوقت.', en: 'A worker watering a planter of grass and white flowers with a hose and shower head; the wall cap is wet; the photo carries a date and time stamp.' } };
const photoOf = (k) => { if (k === 'water') return WATER; const L = LAYERS.find((x) => x.key === k); return L && { src: L.photo, w: L.w, h: L.h, alt: L.alt, cap: L.name }; };

// Top to bottom. hi: layers lit in the section. at: where the point sits on the chosen run of wall
// (s along the wall in metres, out from the outer face in metres, y height in metres).
export const POINTS = [
  {
    n: 1, key: 'top', hi: ['soil', 'gravel', 'plants'], photos: ['soil', 'gravel'],
    title: { ar: 'سطح الحوض', en: 'Planter top' },
    spec: { ar: 'تربة 40 سم فوق حصى 70 سم', en: '40 cm soil over 70 cm gravel' },
    text: { ar: 'تربة زراعية سماكتها 40 سم فوق طبقة حصى سماكتها 70 سم، وسطح التربة بمستوى رأس الجدار تقريباً.', en: 'Planting soil 40 cm deep over a 70 cm layer of gravel; the soil surface is almost level with the top of the wall.' },
    src: { ar: 'السماكات بإفادة مهندس الموقع. طلبا فحص الحصى والتربة (WIR-AR-006 وWIR-AR-007) عليهما Noted من الاستشاري في 7 ديسمبر 2026.', en: 'Depths as stated by the site engineer. The inspection requests for the gravel and the soil (WIR-AR-006 and WIR-AR-007) were marked Noted by the consultant on 7 Dec 2026.' },
    at: { s: 0.4, out: -1.7, y: SOIL_TOP + 0.12 },
  },
  {
    n: 2, key: 'rim', hi: ['cap', 'water'], photos: ['water'], water: true,
    title: { ar: 'الحافة', en: 'The rim' },
    spec: { ar: 'من هنا يخرج ماء الري الزائد', en: 'Where surplus irrigation water leaves' },
    text: { ar: 'سطح التربة يكاد يساوي رأس الجدار، فالماء الذي يزيد عمّا تتشربه التربة يغمر السطح ثم يجري فوق الغطاء إلى الأرض. هذا ما يعرضه مشهد الري.', en: 'The soil surface is almost level with the top of the wall, so water beyond what the soil can take floods the surface and runs over the cap to the ground. This is what the irrigation scene shows.' },
    src: { ar: 'صورة من الموقع بتاريخ 20 ديسمبر 2026 الساعة 7:34 صباحاً بحسب ختمها. طلب فحص شبكة الري المؤقتة (WIR-ME-001) حصل على B من الاستشاري في 6 ديسمبر 2026 مع السماح بالري اليدوي بالخراطيم.', en: 'Site photo of 20 Dec 2026, 7:34 am by its stamp. The inspection request for the temporary irrigation network (WIR-ME-001) got B from the consultant on 6 Dec 2026, with manual watering by hose allowed.' },
    at: { s: -1.5, out: -0.19, y: WALL_H + 0.04 }, more: { label: { ar: 'شاهد مشهد الري', en: 'Watch the irrigation scene' }, act: 'water' },
  },
  {
    n: 3, key: 'wall', hi: ['wall', 'cap', 'liner'], photos: ['wall', 'liner'],
    title: { ar: 'الجدار والمشمع', en: 'Wall and liner' },
    spec: { ar: 'بلوك 110 سم، ومشمع 400 ميكرون حتى أسفل الغطاء', en: '110 cm blockwork; 400 micron liner up to under the cap' },
    text: { ar: 'جدار من البلوك بغطاء علوي، ارتفاعه 110 سم وسماكته 38 سم. من الداخل يبطّن مشمع بولي إيثيلين قاع الحوض ووجه الجدار حتى أسفل الغطاء، فيفصل الحصى والتربة عن فواصل البلوك.', en: 'A block wall with a cap, 110 cm high and 38 cm thick. Inside, a polyethylene liner lines the base and the inner face of the wall up to under the cap, keeping the gravel and soil off the block joints.' },
    src: { ar: 'الارتفاع ونوع المشمع بإفادة مهندس الموقع، والسماكة من المخطط التنفيذي. طلبا فحص تركيب الأحواض (WIR-AR-004) والعزل الداخلي (WIR-AR-005) حصلا على B مع عبارة «لا مانع لدينا من الاستلام» في 7 ديسمبر 2026.', en: 'Height and liner type as stated by the site engineer; thickness from the as-built drawing. The inspection requests for installing the planters (WIR-AR-004) and the internal waterproofing (WIR-AR-005) got B with "no objection to handover" on 7 Dec 2026.' },
    at: { s: 0.4, out: 0.02, y: 0.42 }, more: { label: { ar: 'منظور الطبقات', en: 'Layers view' }, act: 'layers', layer: 'liner' },
  },
  {
    n: 4, key: 'pipe', hi: ['pipe'], photos: ['pipe'],
    title: { ar: 'مخرج التصريف', en: 'Drain outlet' },
    spec: { ar: 'ماسورة 6 بوصة', en: '6 inch pipe' },
    text: { ar: 'ماسورة تصريف تمتد في قاع الحوض تحت المشمع وتخرج من وجه أول مدماك. في الصورة مخرجها أسفل الجدار.', en: 'A drain pipe runs along the base of the planter under the liner and comes out through the face of the first course. The photo shows the outlets at the foot of the wall.' },
    src: { ar: 'صورة من الموقع. موضع الماسورة بإفادة مهندس الموقع، ومكانها على طول الجدار في المشهد توضيحي.', en: 'Site photo. The pipe position as stated by the site engineer; where it sits along the wall in the scene is illustrative.' },
    at: { s: 2.0, out: 0.02, y: 0.11 }, more: { label: { ar: 'منظور الطبقات', en: 'Layers view' }, act: 'layers', layer: 'pipe' },
  },
  {
    n: 5, key: 'base', hi: ['asphalt'], photos: ['asphalt'],
    title: { ar: 'القاعدة', en: 'Base' },
    spec: { ar: 'أسفلت، ومونة حيث لا أسفلت', en: 'Asphalt; mortar where there is none' },
    text: { ar: 'أول مدماك مبني مباشرة على أرضية الأسفلت، وحيث لا يوجد أسفلت فُرشت مونة بمنسوبه.', en: 'The first course is laid directly on the asphalt; where there is no asphalt, a mortar bed was laid at its level.' },
    src: { ar: 'صورة من الموقع أثناء البناء. القاعدة بإفادة مهندس الموقع.', en: 'Site photo during construction. Base as stated by the site engineer.' },
    at: { s: -0.6, out: 0.75, y: 0.02 }, more: { label: { ar: 'منظور الطبقات', en: 'Layers view' }, act: 'layers', layer: 'asphalt' },
  },
];

// ---------- the cross-section ----------
// One metre = 145 px. Inside of the planter on the left, the wall and the outside on the right.
const S = 1.45, G0 = 196, WI = 245, WO = 300;          // ground line; inner and outer face of the wall (38 cm)
const y = (cm) => G0 - cm * S;
// heights in cm: top of the blocks, of the wall, of the gravel and of the soil; one course
const HB = COURSE * COURSES * 100, HW = WALL_H * 100, HG = GRAVEL * 100, HS = SOIL_TOP * 100, HC = COURSE * 100;
function section(hi, water) {
  const lab = (v) => pick(v), en = getLang() === 'en';
  const L = (key, d, body, extra = '') => `<g class="L${hi.includes(key) ? ' hi' : ''}${extra}" data-k="${key}" style="--d:${d}s"><g class="in">${body}</g></g>`;
  const courses = [];
  for (let i = 0; i < COURSES; i++) {
    const top = y(HC * (i + 1)), h = HC * S;
    courses.push(`<rect x="${WI}" y="${top}" width="${WO - WI}" height="${h}" rx="1.5" class="blk"/>`);
    courses.push(`<line x1="${WI + 3}" y1="${top + h * 0.5}" x2="${WO - 3}" y2="${top + h * 0.5}" class="blkln"/>`);
  }
  const grass = [];
  for (let x = 14; x < WI - 6; x += 9) { const h = 5 + ((x * 37) % 7); grass.push(`<path d="M${x} ${y(HS)}q1.5 -${h} 4 -${h + 2}M${x + 3} ${y(HS)}q0.5 -${h - 1} -2 -${h + 1}" class="gr"/>`); }
  const flowers = [];
  for (let x = 22; x < WI - 10; x += 23) flowers.push(`<circle cx="${x}" cy="${y(HS) - 9 - (x % 5)}" r="3.2" class="fl${(x / 23 | 0) % 3}"/>`);
  const dim = (x, a, b, t) => `<line x1="${x}" y1="${y(a)}" x2="${x}" y2="${y(b)}" class="dm"/><line x1="${x - 4}" y1="${y(a)}" x2="${x + 4}" y2="${y(a)}" class="dm"/><line x1="${x - 4}" y1="${y(b)}" x2="${x + 4}" y2="${y(b)}" class="dm"/><text x="${x - 6}" y="${(y(a) + y(b)) / 2 + 4}" class="dt">${t}</text>`;
  const linerD = `M8 ${G0 - 2.5} H150 Q156 ${G0 - 2.5} 158 ${G0 - 12} Q162 ${G0 - 25} 178 ${G0 - 25} H${WI - 2} Q${WI - 1.5} ${G0 - 25} ${WI - 1.5} ${G0 - 30} V${y(HB) + 1.5}`;
  const parts = [
    L('asphalt', 0, `<rect x="0" y="${G0}" width="400" height="13" class="asp"/><rect x="0" y="${G0 + 13}" width="400" height="12" class="sub"/><text x="368" y="${G0 + 10}" class="lb lbw">${lab({ ar: 'أسفلت', en: 'Asphalt' })}</text>`),
    L('wall', 0.15, courses.join('') + `<text x="${WO + 9}" y="${y(HW / 2) + 4}" class="lbn">${lab({ ar: '110 سم', en: '110 cm' })}</text>`),
    L('cap', 0.75, `<rect x="${WI - 4}" y="${y(HW)}" width="${WO - WI + 8}" height="${CAP * 100 * S}" rx="2" class="cap"/>`),
    L('pipe', 0.95, `<rect x="160" y="${G0 - 22}" width="${WO + 6 - 160}" height="20" rx="3" class="pp"/><ellipse cx="${WO + 6}" cy="${G0 - 12}" rx="4" ry="10" class="ppe"/><ellipse cx="${WO + 6}" cy="${G0 - 12}" rx="2.2" ry="6.5" class="pph"/>`),
    L('liner', 1.1, `<path d="${linerD}" class="ln"/><path d="${linerD}" class="ln2"/>`, ' draw'),
    L('gravel', 1.3, `<rect x="8" y="${y(HG)}" width="${WI - 11}" height="${HG * S - 3}" fill="url(#pg)"/><text x="${WI / 2}" y="${y(HG / 2) + 5}" class="lb">${lab({ ar: 'حصى 70 سم', en: 'Gravel 70 cm' })}</text>`),
    L('soil', 1.5, `<rect x="8" y="${y(HS)}" width="${WI - 11}" height="${(HS - HG) * S}" fill="url(#ps)"/><text x="${WI / 2 - 30}" y="${y((HG + HS) / 2) + 5}" class="lb lbw">${lab({ ar: 'تربة 40 سم', en: 'Soil 40 cm' })}</text>`),
    L('plants', 1.65, grass.join('') + flowers.join('')),
    L('dims', 1.8, dim(4.5, HG, HS, '') + `<line x1="8" y1="${y(HS)}" x2="8" y2="${G0}" class="cut"/>`),
  ];
  const ringFor = {
    soil: `<rect x="7" y="${y(HS)}" width="${WI - 9}" height="${(HS - HG) * S}" rx="2"/>`,
    gravel: `<rect x="7" y="${y(HG)}" width="${WI - 9}" height="${HG * S - 2}" rx="2"/>`,
    plants: '',
    wall: `<rect x="${WI - 1}" y="${y(HB)}" width="${WO - WI + 2}" height="${HB * S + 1}" rx="2"/>`,
    cap: `<rect x="${WI - 5}" y="${y(HW) - 1}" width="${WO - WI + 10}" height="${CAP * 100 * S + 2}" rx="3"/>`,
    liner: `<path d="${linerD}" fill="none"/>`,
    pipe: `<rect x="158" y="${G0 - 24}" width="${WO + 12 - 158}" height="24" rx="4"/>`,
    asphalt: `<rect x="1" y="${G0}" width="398" height="13" rx="2"/>`,
    water: '',
  };
  let wet = '';
  if (water) {
    const drops = [];
    for (let i = 0; i < 7; i++) drops.push(`<circle cx="${WO + 4 + (i % 3) * 3}" cy="${y(HW)}" r="2.1" class="dr" style="--i:${i}"/>`);
    wet = `<g class="L hi wet" data-k="water" style="--d:1.9s"><g class="in">
      <rect x="8" y="${y(HW + 0.5)}" width="${WI - 8}" height="${3.2}" class="wf"/>
      <path d="M${WI - 4} ${y(HW + 0.5) + 1} H${WO + 3} q4 0 4 6 V${G0 - 1}" class="ws"/>
      <ellipse cx="${WO + 34}" cy="${G0 + 1}" rx="30" ry="2.6" class="wp"/>
      ${drops.join('')}
      <path d="M${WI - 60} ${y(HW + 0.5) - 12} q30 -14 ${60 + WO - WI} 4" class="wa" marker-end="url(#ah)"/>
    </g></g>`;
  }
  const rings = hi.map((k) => ringFor[k] || '').join('');
  return `<svg viewBox="0 0 400 222" role="img" aria-label="${t('secAria')}" direction="${en ? 'ltr' : 'rtl'}">
    <defs>
      <pattern id="pg" width="10" height="9" patternUnits="userSpaceOnUse"><rect width="10" height="9" fill="#dcd8cf"/><circle cx="2.5" cy="2.5" r="1.9" fill="#bdb7ab"/><circle cx="7.5" cy="6.5" r="2.1" fill="#c9c3b8"/><circle cx="7" cy="1.5" r="1" fill="#efece6"/></pattern>
      <pattern id="ps" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#c86a3a"/><circle cx="2" cy="3" r="0.9" fill="#a9532a"/><circle cx="6" cy="6" r="0.8" fill="#d98457"/></pattern>
      <marker id="ah" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="#1f7fe0"/></marker>
    </defs>
    ${parts.join('')}${wet}<g class="rings">${rings}</g>
  </svg>`;
}

// ---------- points on the planter ----------
// Arc-length walk along a closed ring (plan coordinates). Returns point, unit tangent and outward normal.
function ringWalker(ring) {
  let a2 = 0; for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; a2 += p[0] * q[1] - q[0] * p[1]; }
  const ccw = a2 > 0, cum = [0];
  for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; cum.push(cum[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); }
  const len = cum[ring.length];
  const at = (s) => {
    s = ((s % len) + len) % len;
    let i = 0; while (i < ring.length - 1 && cum[i + 1] < s) i++;
    const p = ring[i], q = ring[(i + 1) % ring.length], l = cum[i + 1] - cum[i] || 1, k = (s - cum[i]) / l;
    return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  };
  const frame = (s) => {
    const a = at(s - 0.35), b = at(s + 0.35); let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    return { p: at(s), t: [tx, ty], n: ccw ? [ty, -tx] : [-ty, tx] };
  };
  return { len, frame };
}
const W3 = (p, h) => new THREE.Vector3(p[0] - ORIGIN[0], h, -(p[1] - ORIGIN[1]));
const V3 = (v) => new THREE.Vector3(v[0], 0, -v[1]);

// Of the planter's outer wall, the run of about four metres that faces the given horizontal direction best
// and is nearly straight.
export function placePoints(pl, facing) {
  const R = ringWalker(pl.outer), f = new THREE.Vector3(facing.x, 0, facing.z).normalize();
  // how far towards the viewer a point of the ring lies, 0 at the back of the planter and 1 at the front
  const fw = (p) => V3([p[0], p[1]]).dot(f), fs = pl.outer.map(fw), f0 = Math.min(...fs), f1 = Math.max(...fs);
  let best = null;
  for (let s = 0; s < R.len; s += 0.25) {
    const c = R.frame(s), a = R.frame(s - 2.2), b = R.frame(s + 2.4);
    const face = V3(c.n).dot(f), straight = a.t[0] * b.t[0] + a.t[1] * b.t[1];
    if (straight < 0.86 || face < 0.5) continue;
    const score = face + 0.25 * straight + 0.9 * (fw(c.p) - f0) / Math.max(1, f1 - f0);
    if (!best || score > best.score) best = { s, score };
  }
  const s0 = best ? best.s : 0, c0 = R.frame(s0);
  const out = {};
  for (const P of POINTS) {
    const c = R.frame(s0 + P.at.s);
    out[P.key] = W3([c.p[0] + c.n[0] * P.at.out, c.p[1] + c.n[1] * P.at.out], P.at.y);
  }
  return { pos: out, mid: W3(c0.p, 0.6), normal: V3(c0.n).normalize(), tangent: V3(c0.t).normalize(), star: W3([c0.p[0] + c0.n[0] * 0.3, c0.p[1] + c0.n[1] * 0.3], 0.45) };
}

// ---------- the card ----------
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
// document codes such as WIR-AR-006 stay on one line and keep their own direction inside Arabic text
const CODE = /([A-Z]{2,}(?:-[A-Z0-9]+)+)/;
function withCodes(box, s) {
  box.textContent = '';
  for (const part of s.split(CODE)) { if (!part) continue; box.append(CODE.test(part) ? el('bdi', 'code', part) : part); }
}
const NAMES = {
  soil: { ar: 'التربة', en: 'soil' }, gravel: { ar: 'الحصى', en: 'gravel' }, wall: { ar: 'البلوك', en: 'blocks' }, cap: { ar: 'الغطاء', en: 'cap' },
  liner: { ar: 'المشمع', en: 'liner' }, pipe: { ar: 'التصريف', en: 'drain' }, asphalt: { ar: 'الأسفلت', en: 'asphalt' }, water: { ar: 'الماء الزائد', en: 'surplus water' },
};

export function makeTour({ box, card, onAct, onOpen }) {
  const btns = {}, star = el('button', 'hot star'), starLabel = el('span', 'sl');
  star.type = 'button';
  const starIcon = el('span', 'st', '\u2605'); starIcon.setAttribute('aria-hidden', 'true');
  star.append(starIcon, starLabel);
  box.append(star);
  for (const P of POINTS) {
    const b = el('button', 'hot'); b.type = 'button';
    b.append(el('span', 'hn num', String(P.n)));
    b.addEventListener('click', () => open(P.key));
    box.append(b); btns[P.key] = b;
  }
  const head = el('div', 'hc-head'), num = el('span', 'hc-n num'), tt = el('div'), title = el('p', 'hc-title'), spec = el('p', 'hc-spec');
  title.id = 'hc-title'; tt.append(title, spec); head.append(num, tt);
  const x = el('button', 'hc-x', '\u00d7'); x.type = 'button';
  const sec = el('div', 'hc-sec'), legend = el('p', 'hc-legend');
  const fig = el('figure', 'hc-photo'), img = el('img'), thumbs = el('div', 'hc-thumbs'), cap = el('figcaption'), text = el('p', 'hc-text'), src = el('p', 'src');
  img.decoding = 'async'; cap.append(text, src); fig.append(img, thumbs, cap);
  const nav = el('div', 'hc-nav'), prev = el('button', 'hc-step'), more = el('button', 'hc-more'), next = el('button', 'hc-step');
  for (const b of [prev, more, next]) b.type = 'button';
  nav.append(prev, more, next);
  card.append(x, head, sec, legend, fig, nav);
  card.setAttribute('aria-labelledby', 'hc-title');
  let cur = null, curPhoto = null, entry = 0;

  function labels() {
    starLabel.textContent = t('star');
    star.setAttribute('aria-label', t('starAria', { id: TOUR_PLANTER }));
    for (const P of POINTS) btns[P.key].setAttribute('aria-label', t('hotAria', { n: P.n, title: pick(P.title) }));
    x.setAttribute('aria-label', t('lbClose'));
    prev.textContent = t('hcPrev'); next.textContent = t('hcNext');
  }
  function showPhoto(k) {
    const ph = photoOf(k); if (!ph) return;
    curPhoto = k;
    if (img.getAttribute('src') !== ph.src) { img.width = ph.w; img.height = ph.h; img.src = ph.src; }
    img.alt = pick(ph.alt);
    for (const b of thumbs.children) b.setAttribute('aria-pressed', b.dataset.k === k ? 'true' : 'false');
  }
  function open(key) {
    const P = POINTS.find((p) => p.key === key); if (!P) return;
    cur = P;
    num.textContent = String(P.n); title.textContent = pick(P.title); spec.textContent = pick(P.spec);
    sec.innerHTML = section(P.hi, P.water);
    const list = P.hi.filter((k) => k !== 'plants').map((k) => pick(NAMES[k])).join(getLang() === 'ar' ? '، ' : ', ');
    legend.textContent = t('hcLegend', { list });
    thumbs.textContent = '';
    if (P.photos.length > 1) for (const k of P.photos) {
      const ph = photoOf(k), b = el('button', 'hc-th'); b.type = 'button'; b.dataset.k = k;
      const ti = el('img'); ti.src = ph.src; ti.alt = ''; b.append(ti, el('span', '', pick(ph.cap)));
      b.addEventListener('click', () => showPhoto(k)); thumbs.append(b);
    }
    thumbs.hidden = P.photos.length < 2;
    showPhoto(curPhoto && P.photos.includes(curPhoto) ? curPhoto : P.photos[0]);
    withCodes(text, pick(P.text)); withCodes(src, pick(P.src));
    more.hidden = !P.more; if (P.more) more.textContent = pick(P.more.label);
    const i = POINTS.indexOf(P); prev.disabled = i === 0; next.disabled = i === POINTS.length - 1;
    for (const k of Object.keys(btns)) btns[k].classList.toggle('on', k === key);
    const fresh = card.hidden;
    card.hidden = false; if (fresh) card.scrollTop = 0;
    // the phone's back button closes the card
    if (fresh) entry = opened(() => close(true));
    if (onOpen) onOpen(P);
  }
  function close(fromBack) {
    if (!card.hidden && fromBack !== true && entry) closed(entry);
    if (!card.hidden) entry = 0;
    card.hidden = true; cur = null; curPhoto = null; for (const k of Object.keys(btns)) btns[k].classList.remove('on');
  }
  x.addEventListener('click', () => close());
  prev.addEventListener('click', () => { const i = POINTS.indexOf(cur); if (i > 0) { curPhoto = null; open(POINTS[i - 1].key); } });
  next.addEventListener('click', () => { const i = POINTS.indexOf(cur); if (i < POINTS.length - 1) { curPhoto = null; open(POINTS[i + 1].key); } });
  more.addEventListener('click', () => { if (cur && cur.more && onAct) onAct(cur.more); });
  card.addEventListener('keydown', (e) => { if (e.key === 'Escape') { close(); star.focus({ preventScroll: true }); } });
  labels();
  onLang(() => { labels(); if (cur) open(cur.key); });
  return { btns, star, open, close, get current() { return cur; } };
}
