// The planter's layers, numbered from the top, with a photo of each from the site. Two parts of the page use
// them: the 3D cut (numbers placed by main.js) and the layers picture, a Blender render of one planter wall
// with each layer cut back (img/layers_*.webp?v=560248f2fa). Which layer the pointer is over in that picture comes from an
// index map of the same picture (data/layers-map.js?v=560248f2fa). Clicking a number or a layer shows its photo beside it.
import MAP from '../data/layers-map.js?v=560248f2fa';
import { t, pick, onLang } from './i18n.js?v=560248f2fa';
import { openPhoto } from './lightbox.js?v=560248f2fa';

export const LAYERS = [
  {
    key: 'soil', name: { ar: 'تربة زراعية', en: 'Planting soil' }, spec: { ar: '40 سم', en: '40 cm' },
    // chosen by AITCO (20-12-2026, the second photo sent for 1); the top strip of site clutter cropped away
    photo: 'img/photos/soil.webp?v=560248f2fa', w: 692, h: 439,
    alt: { ar: 'تربة زراعية حمراء داخل المشمع الأبيض أثناء التنفيذ، والمشمع مثنيّ فوق حافة الجدار', en: 'Red planting soil inside the white liner during construction, with the liner folded over the edge of the wall' },
  },
  {
    key: 'gravel', name: { ar: 'حصى', en: 'Gravel' }, spec: { ar: '70 سم', en: '70 cm' },
    // chosen by AITCO (20-12-2026); cropped beside the photographer's shadow
    photo: 'img/photos/gravel.webp?v=560248f2fa', w: 641, h: 580,
    alt: { ar: 'حصى فاتح يملأ الحوض داخل المشمع، والمشمع ممتد فوق حافة الجدار', en: 'Light gravel filling the planter inside the liner, with the liner running over the edge of the wall' },
  },
  {
    key: 'liner', name: { ar: 'مشمع بولي إيثيلين', en: 'Polyethylene liner' }, spec: { ar: '400 ميكرون، حتى أسفل الغطاء', en: '400 micron, up to under the cap' },
    photo: 'img/photos/liner.webp?v=560248f2fa', w: 960, h: 375,
    alt: { ar: 'حوض مبطّن بالكامل بمشمع أبيض يغطي القاع وجوانب الجدار قبل وضع الحصى والتربة', en: 'A planter fully lined with a white sheet over the base and the wall sides, before the gravel and soil' },
  },
  {
    key: 'wall', name: { ar: 'جدار بلوك وغطاء', en: 'Block wall and cap' }, spec: { ar: 'ارتفاع 110 سم، سماكة 38 سم', en: '110 cm high, 38 cm thick' },
    // chosen by AITCO (20-12-2026); cropped below the people and signs in the background
    photo: 'img/photos/wall.webp?v=560248f2fa', w: 709, h: 275,
    alt: { ar: 'جدار حوض منحنٍ من البلوك بغطائه على أرضية الأسفلت، وفوقه نباتات خضراء مصفرّة وأرجوانية', en: 'A curved block planter wall with its cap on the asphalt, with yellow-green and purple plants above' },
  },
  {
    key: 'pipe', name: { ar: 'ماسورة تصريف تحت المشمع', en: 'Drain pipe under the liner' }, spec: { ar: '6 بوصة', en: '6 inch' },
    // chosen by AITCO (20-12-2026); cropped below the people and signs in the background
    photo: 'img/photos/pipe.webp?v=560248f2fa', w: 436, h: 279,
    alt: { ar: 'جدار حوض مكتمل بزهور بيضاء، وفي أسفل البلوك فتحتا مخرج تصريف فوق الأسفلت الملوّن', en: 'A finished planter wall with white flowers, and two drain outlets at the foot of the blocks above the painted asphalt' },
  },
  {
    key: 'asphalt', name: { ar: 'قاعدة أسفلت', en: 'Asphalt base' }, spec: { ar: 'ومونة حيث لا أسفلت', en: 'mortar where there is none' },
    // chosen by AITCO (20-12-2026); the whole photo
    photo: 'img/photos/asphalt.webp?v=560248f2fa', w: 643, h: 648,
    alt: { ar: 'أول مدماك من البلوك عند زاوية الحوض، موضوع مباشرة على أرضية الأسفلت', en: 'The first block course at a corner of the planter, laid directly on the asphalt' },
  },
];
export const layerIndex = (key) => LAYERS.findIndex((L) => L.key === key);

export function decode(rle, n) {
  const out = new Uint8Array(n), re = /([a-g])(\d*)/g;
  let p = 0, m;
  while ((m = re.exec(rle))) {
    const len = m[2] ? +m[2] : 1;
    out.fill(m[1].charCodeAt(0) - 97, p, p + len);
    p += len;
  }
  if (p !== n) throw new Error('layer map has ' + p + ' cells, expected ' + n);
  return out;
}

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const say = (o) => pick(o);   // makeLayers has a pick of its own

// The photo beside a picture: <figure> with an <img> and a caption of number, name and size. The frame takes the
// photo's own proportions, so no part of a chosen photo is cut off; pressing the photo shows it large.
export function makePhoto(fig, first) {
  const frame = fig.querySelector('.frame'), img = fig.querySelector('img'), k = fig.querySelector('.k'), nm = fig.querySelector('.nm'), sp = fig.querySelector('.sp');
  let cur = null;
  function show(key) {
    const i = layerIndex(key); if (i < 0) return;
    const L = LAYERS[i]; cur = key;
    if (img.getAttribute('src') !== L.photo) { img.width = L.w; img.height = L.h; img.src = L.photo; frame.style.aspectRatio = L.w + ' / ' + L.h; frame.style.setProperty('--ar', (L.w / L.h).toFixed(4)); }
    img.alt = pick(L.alt); k.textContent = String(i + 1); nm.textContent = pick(L.name); sp.textContent = pick(L.spec);
    frame.setAttribute('aria-label', t('photoOpen', { name: pick(L.name) }));
    fig.dataset.layer = key;
  }
  frame.addEventListener('click', () => { const L = LAYERS[layerIndex(cur)]; if (L) openPhoto({ src: L.photo, w: L.w, h: L.h, alt: pick(L.alt), cap: (layerIndex(cur) + 1) + '. ' + pick(L.name) + pick({ ar: '، ', en: ', ' }) + pick(L.spec) }, frame); });
  onLang(() => cur && show(cur));
  show(first);
  return { show, get key() { return cur; } };
}

// A numbered button for a layer: the number only, its name for screen readers.
export function layerButton(key, cls) {
  const i = layerIndex(key), b = el('button', cls, String(i + 1));
  b.type = 'button'; b.setAttribute('aria-pressed', 'false');
  const label = () => b.setAttribute('aria-label', t('keyAria', { n: i + 1, name: pick(LAYERS[i].name) }));
  label(); onLang(label);
  return b;
}

export function makeLayers({ figure, img, mask, marks, photo, list }) {
  const W = MAP.w, H = MAP.h, idx = decode(MAP.rle, W * H);
  const indexOf = (key) => layerIndex(key) + 1;
  let sel = photo.key || 'liner', hover = null;

  const markEls = {};
  for (const L of LAYERS) {
    const m = layerButton(L.key, 'k num'), [x, y] = MAP.anchors[L.key];
    m.style.left = (x * 100) + '%'; m.style.top = (y * 100) + '%';
    m.addEventListener('click', (e) => { e.stopPropagation(); pick(L.key); });
    marks.append(m); markEls[L.key] = m;
  }
  // on a phone, every layer by name under the picture (index.html hides the list elsewhere)
  const rowEls = {};
  if (list) {
    for (const L of LAYERS) {
      const li = el('li'), b = el('button', 'ly'), nm = el('span', 'nm');
      b.type = 'button'; b.setAttribute('aria-pressed', 'false');
      b.append(el('span', 'n num', String(indexOf(L.key))), nm);
      const name = () => { nm.textContent = say(L.name); };
      name(); onLang(name);
      b.addEventListener('click', () => pick(L.key));
      li.append(b); list.append(li); rowEls[L.key] = b;
    }
  }

  // The other layers are dimmed with the panel colour; the chosen one gets an amber outline, the hovered one a dark one.
  const off = document.createElement('canvas'); off.width = W; off.height = H;
  const octx = off.getContext('2d'), data = octx.createImageData(W, H), d = data.data;
  function paint() {
    const s = indexOf(sel), h = hover ? indexOf(hover) : -1;
    for (let p = 0, o = 0; p < W * H; p++, o += 4) {
      const v = idx[p];
      if (v === 0 || v === s) { d[o + 3] = 0; continue; }
      d[o] = 237; d[o + 1] = 243; d[o + 2] = 238; d[o + 3] = 115;
    }
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1, p = y * W + 1; x < W - 1; x++, p++) {
        const v = idx[p];
        if ((v !== s && v !== h) || v === 0) continue;
        if (idx[p - 1] === v && idx[p + 1] === v && idx[p - W] === v && idx[p + W] === v) continue;
        const o = p * 4;
        if (v === s) { d[o] = 217; d[o + 1] = 154; d[o + 2] = 20; d[o + 3] = 255; } else { d[o] = 14; d[o + 1] = 43; d[o + 2] = 36; d[o + 3] = 210; }
      }
    }
    octx.putImageData(data, 0, 0);
    draw();
  }
  function draw() {
    const w = figure.clientWidth; if (!w) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), cw = Math.round(w * dpr), ch = Math.round(w * H / W * dpr);
    if (mask.width !== cw || mask.height !== ch) { mask.width = cw; mask.height = ch; }
    const c = mask.getContext('2d');
    c.clearRect(0, 0, cw, ch); c.imageSmoothingEnabled = true; c.drawImage(off, 0, 0, cw, ch);
  }

  // A finger is less precise than a mouse: when it lands just outside every layer, take the nearest one.
  function at(e, reach) {
    const r = img.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height;
    if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return null;
    const x0 = Math.floor(u * W), y0 = Math.floor(v * H);
    let best = idx[y0 * W + x0], bd = Infinity;
    if (!best) {
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const x = x0 + dx, y = y0 + dy, dd = dx * dx + dy * dy;
          if (x < 0 || y < 0 || x >= W || y >= H || dd > reach * reach || dd >= bd) continue;
          const val = idx[y * W + x];
          if (val) { bd = dd; best = val; }
        }
      }
    }
    return best ? LAYERS[best - 1].key : null;
  }
  figure.addEventListener('click', (e) => { const k = at(e, e.pointerType === 'mouse' ? 0 : 10); if (k) pick(k); });
  figure.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const k = at(e, 0);
    figure.style.cursor = k ? 'pointer' : 'default';
    if (k !== hover) { hover = k; paint(); }
  });
  figure.addEventListener('pointerleave', () => { if (hover) { hover = null; paint(); } });
  new ResizeObserver(draw).observe(figure);

  function pick(key) {
    if (layerIndex(key) < 0) return;
    sel = key;
    for (const k of Object.keys(markEls)) { const on = k === key; markEls[k].setAttribute('aria-pressed', on ? 'true' : 'false'); markEls[k].classList.toggle('on', on); }
    for (const k of Object.keys(rowEls)) rowEls[k].setAttribute('aria-pressed', k === key ? 'true' : 'false');
    photo.show(key);
    paint();
  }
  pick(sel);
  return { pick, redraw: draw, get selected() { return sel; } };
}
