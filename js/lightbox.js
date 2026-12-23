// A photo shown large over the page: press a photo to open it, and the close button, Escape, a press outside
// the photo or the phone's back button to close it. Focus returns to the photo that opened it.
// Two fingers zoom the photo (the page itself does not zoom), one finger moves a zoomed photo, and a double tap
// zooms in on that spot or back out. On a computer: double click, or Ctrl and the wheel.
import { t, onLang } from './i18n.js?v=560248f2fa';
import { opened, closed } from './back.js?v=560248f2fa';

let box = null, img, cap, close, back = null, entry = 0;
const MAX = 4;
// the photo is drawn translated by (tx, ty) and scaled by s from its top-left corner
let s = 1, tx = 0, ty = 0;
const pts = new Map();
let pinch = null, pan = null, lastTap = null;

function draw() { img.style.transform = s === 1 && !tx && !ty ? '' : `translate(${tx}px, ${ty}px) scale(${s})`; }
// a zoomed photo keeps covering its own box, so it cannot be pushed off the screen
function clamp() {
  const w = img.clientWidth, h = img.clientHeight;
  s = Math.min(MAX, Math.max(1, s));
  tx = Math.min(0, Math.max(w - w * s, tx));
  ty = Math.min(0, Math.max(h - h * s, ty));
}
// zoom to the scale ns, keeping the point (px, py) of the photo's box where it is
function zoomAt(ns, px, py) {
  const k = Math.min(MAX, Math.max(1, ns)) / s;
  tx = px - (px - tx) * k; ty = py - (py - ty) * k; s *= k;
  clamp(); draw();
}
const unzoom = () => { s = 1; tx = 0; ty = 0; draw(); };
// a pointer's place in the photo's box as laid out, before the zoom
const boxPt = (e) => { const r = img.getBoundingClientRect(); return { x: e.clientX - (r.left - tx), y: e.clientY - (r.top - ty) }; };
function reset() { pts.clear(); pinch = null; pan = null; lastTap = null; if (img) unzoom(); }

function build() {
  box = document.createElement('div'); box.className = 'lb'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
  const fig = document.createElement('figure'); fig.className = 'lb-fig';
  img = document.createElement('img'); img.decoding = 'async'; img.draggable = false;
  cap = document.createElement('figcaption'); cap.id = 'lb-cap';
  close = document.createElement('button'); close.type = 'button'; close.className = 'lb-x'; close.textContent = '\u00d7';
  const label = () => close.setAttribute('aria-label', t('lbClose'));
  label(); onLang(label);
  fig.append(img, cap); box.append(fig, close);
  box.setAttribute('aria-labelledby', 'lb-cap');
  box.addEventListener('click', (e) => { if (e.target === box) hide(); });
  close.addEventListener('click', () => hide());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.hidden) hide(); });

  img.addEventListener('pointerdown', (e) => {
    pts.set(e.pointerId, boxPt(e));
    try { img.setPointerCapture(e.pointerId); } catch (err) { /* capture is a nicety */ }
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, tx, ty };
      pan = null; lastTap = null;
    } else if (pts.size === 1) {
      const p = pts.get(e.pointerId);
      pan = { x: p.x, y: p.y, tx, ty, moved: false };
    }
  });
  img.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, boxPt(e));
    if (pinch && pts.size >= 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const ns = Math.min(MAX, Math.max(1, pinch.s * d / pinch.d)), k = ns / pinch.s;
      // the spot under the fingers at the start stays under them
      s = ns; tx = mx - (pinch.mx - pinch.tx) * k; ty = my - (pinch.my - pinch.ty) * k;
      clamp(); draw();
    } else if (pan && pts.size === 1) {
      const p = pts.get(e.pointerId), dx = p.x - pan.x, dy = p.y - pan.y;
      if (Math.hypot(dx, dy) > 6) pan.moved = true;
      if (s > 1) { tx = pan.tx + dx; ty = pan.ty + dy; clamp(); draw(); }
    }
  });
  const up = (e) => {
    if (!pts.has(e.pointerId)) return;
    const p = pts.get(e.pointerId);
    pts.delete(e.pointerId);
    if (pinch) {
      if (pts.size < 2) pinch = null;
      if (pts.size === 1) { const q = [...pts.values()][0]; pan = { x: q.x, y: q.y, tx, ty, moved: true }; }
      return;
    }
    if (e.type === 'pointerup' && pan && !pan.moved && e.pointerType !== 'mouse') {
      // a second tap near the first, soon after it, zooms there, or back out
      const now = performance.now();
      if (lastTap && now - lastTap.t < 320 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 30) {
        if (s > 1) unzoom(); else zoomAt(2.5, p.x, p.y);
        lastTap = null;
      } else lastTap = { t: now, x: p.x, y: p.y };
    }
    pan = null;
  };
  img.addEventListener('pointerup', up);
  img.addEventListener('pointercancel', up);
  img.addEventListener('dblclick', (e) => { const p = boxPt(e); if (s > 1) unzoom(); else zoomAt(2.5, p.x, p.y); });
  img.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); const p = boxPt(e); zoomAt(s * Math.exp(-e.deltaY * 0.01), p.x, p.y); }, { passive: false });
  document.body.append(box);
}

function hide(fromBack) {
  if (!box || box.hidden) return;
  box.hidden = true; reset();
  if (!fromBack && entry) closed(entry);
  entry = 0;
  if (back && back.isConnected) back.focus({ preventScroll: true });
  back = null;
}
// photo: {src, w, h, alt, cap}; from: the element to focus again on closing
export function openPhoto(photo, from) {
  if (!box) build();
  back = from || null;
  reset();
  img.width = photo.w; img.height = photo.h; img.alt = photo.alt || ''; img.src = photo.src;
  cap.textContent = photo.cap || '';
  if (box.hidden) { box.hidden = false; entry = opened(() => hide(true)); }
  close.focus({ preventScroll: true });
}
