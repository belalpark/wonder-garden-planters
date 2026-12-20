// The layers view: a Blender render of one planter wall with each layer cut back (img/layers_*.webp). Which layer
// the pointer is over comes from an index map of the same picture (data/layers-map.js). The chosen layer stays
// clear while the others are dimmed, and its photo from the site is shown below the picture.
import MAP from '../data/layers-map.js';

export const LAYERS = [
  {
    key: 'soil', short: 'التربة', name: 'تربة زراعية', spec: '40 سم', legend: 'تربة زراعية، 40 سم',
    photo: 'img/photos/soil.webp', w: 500, h: 375,
    alt: 'تربة زراعية حمراء فوق حصى فاتح داخل حوض أثناء الردم، وعلى الجانب ماسورة رمادية',
    text: 'التربة الحمراء تُفرد فوق طبقة الحصى أثناء الردم، وفيها تُزرع النباتات.',
    src: 'صورة من الموقع أثناء التنفيذ. السماكة بإفادة مهندس الموقع.',
  },
  {
    key: 'gravel', short: 'الحصى', name: 'حصى', spec: '70 سم', legend: 'حصى، 70 سم',
    photo: 'img/photos/gravel.webp', w: 480, h: 360,
    alt: 'حبيبات حصى فاتحة مع تربة حمراء في حوض أثناء التنفيذ',
    text: 'حبيبات الحصى الفاتحة تحت التربة، وهي أسمك طبقة في الحوض.',
    src: 'صورة من الموقع أثناء التنفيذ. السماكة بإفادة مهندس الموقع.',
  },
  {
    key: 'liner', short: 'المشمع', name: 'مشمع بولي إيثيلين', spec: '400 ميكرون', legend: 'مشمع بولي إيثيلين 400 ميكرون حتى أسفل الغطاء',
    photo: 'img/photos/liner.webp', w: 960, h: 375,
    alt: 'حوض مبطّن بالكامل بمشمع أبيض يغطي القاع وجوانب الجدار قبل وضع الحصى والتربة',
    text: 'المشمع يبطّن قاع الحوض ووجه الجدار الداخلي قبل الردم، وبحسب إفادة الموقع يصعد حتى أسفل الغطاء.',
    src: 'صورة من الموقع أثناء التنفيذ. نوع المشمع وسماكته بإفادة مهندس الموقع.',
  },
  {
    key: 'wall', short: 'الجدار', name: 'جدار بلوك وغطاء', spec: '110 سم', legend: 'جدار بلوك من خمسة مداميك وغطاء، ارتفاعه 110 سم وسماكته 38 سم',
    photo: 'img/photos/wall.webp', w: 640, h: 480,
    alt: 'جدار حوض منحن من البلوك بغطاء علوي على أرضية أسفلت، والنباتات فوقه',
    text: 'خمسة مداميك من البلوك يعلوها غطاء، وسماكة الجدار 38 سم.',
    src: 'صورة من الموقع بعد الإنجاز. الارتفاع بإفادة مهندس الموقع، والسماكة من المخطط التنفيذي.',
  },
  {
    key: 'pipe', short: 'ماسورة التصريف', name: 'ماسورة تصريف', spec: '6 بوصة', legend: 'ماسورة تصريف 6 بوصة أسفل الحوض تحت المشمع، تخرج من وجه أول مدماك',
    photo: 'img/photos/pipe.webp', w: 650, h: 370,
    alt: 'طرف ماسورة تصريف رمادية يخرج من أسفل جدار البلوك',
    text: 'تمتد في قاع الحوض تحت المشمع وتخرج من وجه أول مدماك، وفي الصورة مخرجها أسفل الجدار.',
    src: 'صورة من الموقع أثناء التنفيذ. موضعها بإفادة مهندس الموقع.',
  },
  {
    key: 'asphalt', short: 'القاعدة', name: 'قاعدة أسفلت', spec: '', legend: 'قاعدة أسفلت، ومونة حيث لا أسفلت',
    photo: 'img/photos/asphalt.webp', w: 840, h: 530,
    alt: 'أول مدماك من البلوك يُبنى مباشرة على أرضية أسفلت ليلاً',
    text: 'أول مدماك يُبنى مباشرة على الأسفلت، وحيث لا يوجد أسفلت تُفرد مونة بمنسوبه.',
    src: 'صورة من الموقع أثناء البناء. القاعدة بإفادة مهندس الموقع.',
  },
];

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

export function makeLayers({ figure, img, mask, marks, picker, ev, onPick }) {
  const W = MAP.w, H = MAP.h, idx = decode(MAP.rle, W * H);
  const indexOf = (key) => LAYERS.findIndex((L) => L.key === key) + 1;
  let sel = 'liner', hover = null;

  const markEls = {}, btns = {};
  LAYERS.forEach((L, i) => {
    const m = el('span', 'k num', String(i + 1)), [x, y] = MAP.anchors[L.key];
    m.style.left = (x * 100) + '%'; m.style.top = (y * 100) + '%';
    marks.append(m); markEls[L.key] = m;
    const b = el('button'); b.type = 'button'; b.setAttribute('aria-pressed', 'false');
    b.append(el('span', 'k num', String(i + 1)), L.short);
    b.addEventListener('click', () => pick(L.key));
    picker.append(b); btns[L.key] = b;
  });

  // The other layers are dimmed with the sheet colour; the chosen one gets a teal outline, the hovered one a dark one.
  const off = document.createElement('canvas'); off.width = W; off.height = H;
  const octx = off.getContext('2d'), data = octx.createImageData(W, H), d = data.data;
  function paint() {
    const s = indexOf(sel), h = hover ? indexOf(hover) : -1;
    for (let p = 0, o = 0; p < W * H; p++, o += 4) {
      const v = idx[p];
      if (v === 0 || v === s) { d[o + 3] = 0; continue; }
      d[o] = 238; d[o + 1] = 241; d[o + 2] = 239; d[o + 3] = 115;
    }
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1, p = y * W + 1; x < W - 1; x++, p++) {
        const v = idx[p];
        if ((v !== s && v !== h) || v === 0) continue;
        if (idx[p - 1] === v && idx[p + 1] === v && idx[p - W] === v && idx[p + W] === v) continue;
        const o = p * 4;
        if (v === s) { d[o] = 11; d[o + 1] = 143; d[o + 2] = 139; d[o + 3] = 255; } else { d[o] = 27; d[o + 1] = 30; d[o + 2] = 31; d[o + 3] = 210; }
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
    const L = LAYERS.find((x) => x.key === key); if (!L) return;
    sel = key;
    for (const k of Object.keys(btns)) { btns[k].setAttribute('aria-pressed', k === key ? 'true' : 'false'); markEls[k].classList.toggle('on', k === key); }
    ev.img.width = L.w; ev.img.height = L.h; ev.img.alt = L.alt; ev.img.src = L.photo;
    ev.title.textContent = L.name;
    if (L.spec) ev.title.append(el('span', '', L.spec));
    ev.text.textContent = L.text; ev.src.textContent = L.src;
    paint();
    if (onPick) onPick(key);
  }
  return { pick, redraw: draw, get selected() { return sel; } };
}
