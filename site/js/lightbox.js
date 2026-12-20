// A photo shown large over the page: press a photo to open it, and the close button, Escape or a press outside
// the photo to close it. Focus returns to the photo that opened it.
import { t, onLang } from './i18n.js';

let box = null, img, cap, close, back = null;
function build() {
  box = document.createElement('div'); box.className = 'lb'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
  const fig = document.createElement('figure'); fig.className = 'lb-fig';
  img = document.createElement('img'); img.decoding = 'async';
  cap = document.createElement('figcaption'); cap.id = 'lb-cap';
  close = document.createElement('button'); close.type = 'button'; close.className = 'lb-x'; close.textContent = '\u00d7';
  const label = () => close.setAttribute('aria-label', t('lbClose'));
  label(); onLang(label);
  fig.append(img, cap); box.append(fig, close);
  box.setAttribute('aria-labelledby', 'lb-cap');
  box.addEventListener('click', (e) => { if (e.target === box) hide(); });
  close.addEventListener('click', hide);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.hidden) hide(); });
  document.body.append(box);
}
function hide() {
  box.hidden = true;
  if (back && back.isConnected) back.focus({ preventScroll: true });
  back = null;
}
// photo: {src, w, h, alt, cap}; from: the element to focus again on closing
export function openPhoto(photo, from) {
  if (!box) build();
  back = from || null;
  img.width = photo.w; img.height = photo.h; img.alt = photo.alt || ''; img.src = photo.src;
  cap.textContent = photo.cap || '';
  box.hidden = false;
  close.focus({ preventScroll: true });
}
