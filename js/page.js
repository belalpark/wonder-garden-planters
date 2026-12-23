// The parts of the page that need no 3D: language, the clock in the title block, the section links, the layer
// photos, the layers picture, the NCR table and AITCO's figures at the foot of the garden. main.js adds the 3D
// views on top of this; if the 3D library cannot load, everything here still works.
// On a phone the page behaves like an app: the screens of deck.js, no page zoom (the 3D views and the photos zoom
// on their own), text size from the A buttons, the back button closing what is open, and the last screen, planter
// and text size remembered on the device.
import { t, getLang, setLang, onLang, apply } from './i18n.js?v=560248f2fa';
import { makePhoto, makeLayers } from './layers.js?v=560248f2fa';
import { renderNcr } from './ncr.js?v=560248f2fa';
import { renderDocs, DOCS } from './docs.js?v=560248f2fa';
import { openPhoto } from './lightbox.js?v=560248f2fa';
import { readState, saveState, onOutside, SIZES } from './store.js?v=560248f2fa';
import { opened, closed } from './back.js?v=560248f2fa';
import { deckQ, showScreen, onScreen, SCREEN_IDS } from './deck.js?v=560248f2fa';

const $ = (s) => document.querySelector(s);
export const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

apply();
document.documentElement.removeAttribute('data-pending');

// no page zoom on a phone: Safari ignores user-scalable=no, so its pinch is refused here; the 3D views and the
// large photo still take two fingers, through their own pointer handling
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });

// text size, from the A buttons in the title bar (shown on touch screens)
const tzDn = $('#tz-dn'), tzUp = $('#tz-up');
let tz = readState().tz ?? 1;
function setTz(v, save) {
  tz = SIZES.includes(v) ? v : 1;
  document.documentElement.style.setProperty('--tz', String(tz));
  tzDn.disabled = tz === SIZES[0]; tzUp.disabled = tz === SIZES[SIZES.length - 1];
  if (save) saveState({ tz });
}
setTz(tz, false);
tzDn.addEventListener('click', () => setTz(SIZES[Math.max(0, SIZES.indexOf(tz) - 1)], true));
tzUp.addEventListener('click', () => setTz(SIZES[Math.min(SIZES.length - 1, SIZES.indexOf(tz) + 1)], true));
onOutside((s) => setTz(s.tz ?? 1, false));

// the language button names the other language, in that language
const langBtn = $('#lang');
function langLabel() { langBtn.textContent = t('langBtn'); langBtn.lang = t('langOf'); langBtn.setAttribute('aria-label', t('langAria')); }
langLabel();
langBtn.addEventListener('click', () => setLang(getLang() === 'ar' ? 'en' : 'ar'));
onLang(langLabel);

// today's date (Gregorian and Hijri) and the time, in Riyadh whatever the viewer's own time zone
const TZ = 'Asia/Riyadh';
const mk = (loc, o) => { try { return new Intl.DateTimeFormat(loc, Object.assign({ timeZone: TZ }, o)); } catch (e) { return null; } };
let F = null, timer = 0;
function formats() {
  const ar = getLang() === 'ar';
  F = {
    day: mk(ar ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    hij: mk(ar ? 'ar-SA-u-ca-islamic-umalqura-nu-latn' : 'en-GB-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }),
    clk: mk(ar ? 'ar-SA-u-nu-latn' : 'en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
  };
}
function tick() {
  const now = new Date();
  for (const [id, f] of [['date', F.day], ['hijri', F.hij], ['time', F.clk]]) { const e = document.getElementById(id); if (e && f) e.textContent = f.format(now); }
  $('#time').setAttribute('datetime', now.toISOString());
  clearTimeout(timer);
  timer = setTimeout(tick, 60500 - (now.getSeconds() * 1000 + now.getMilliseconds()));
}
formats(); tick();
onLang(() => { formats(); tick(); });

// section links: scroll the sheet (on a phone, show that screen), and mark the section in view
const sheet = $('#sheet'), links = [...document.querySelectorAll('.jump a')];
const OLD = { planter: 's-planter', layers: 's-layers', water: 's-water', ncr: 's-ncr' };   // anchors of the previous version
export function go(id, smooth) {
  id = OLD[id] || id;
  if (!SCREEN_IDS.includes(id)) return;
  if (deckQ.matches) showScreen(id, smooth);
  else if (id === 's-cover' || id === 's-map') sheet.scrollTo({ top: 0 });   // both sit beside the sheet here
  else document.getElementById(id).scrollIntoView({ behavior: smooth && !still ? 'smooth' : 'auto', block: 'start' });
  try { history.replaceState(history.state, '', location.pathname + location.search + '#' + id); } catch (e) { /* a sandboxed frame may refuse */ }
}
for (const a of [...links, ...document.querySelectorAll('.cv-pf a')]) a.addEventListener('click', (e) => { e.preventDefault(); go(a.getAttribute('href').slice(1), true); });
{
  const seen = new Map();
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) seen.set(en.target.id, en.isIntersecting);
    const cur = links.map((a) => a.getAttribute('href').slice(1)).find((id) => seen.get(id));
    for (const a of links) { if (a.getAttribute('href').slice(1) === cur) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }
    if (cur && !deckQ.matches) saveState({ screen: cur });
  }, { root: sheet, rootMargin: '-30% 0px -60% 0px' });
  for (const a of links) { const s = document.getElementById(a.getAttribute('href').slice(1)); if (s) io.observe(s); }
}
onScreen((id) => saveState({ screen: id }));
// open where the link points, or where this reader left off
const asked = location.hash.slice(1), back = readState().screen;
if (asked || back) requestAnimationFrame(() => go(asked || back, false));

// layer photos beside the 3D cut and beside the layers picture
export const photo1 = makePhoto($('#ph1'), 'wall');
export const photo2 = makePhoto($('#ph2'), 'liner');
export const layers2 = makeLayers({ figure: $('#persp'), img: $('#persp-img'), mask: $('#persp-mask'), marks: $('#marks'), photo: photo2, list: $('#lylist') });

// the photo of watering on site, shown large when pressed
const field = $('#field-open');
field.addEventListener('click', () => { const im = field.querySelector('img'); openPhoto({ src: im.getAttribute('src'), w: 760, h: 844, alt: t('fieldAlt'), cap: t('fieldCap') }, field); });
const fieldLabel = () => field.setAttribute('aria-label', t('photoOpen', { name: t('fieldCap') }));
fieldLabel(); onLang(fieldLabel);

// the planter buttons above the sheet (main.js makes them work once the 3D scene is ready)
const chipLabels = () => { for (const b of document.querySelectorAll('#chips .chip')) b.setAttribute('aria-label', t('tagAria', { id: b.dataset.id })); };
chipLabels(); onLang(chipLabels);

// the closed reports
const ncrBox = $('#ncr');
renderNcr(ncrBox); onLang(() => renderNcr(ncrBox));

// AITCO's figures at the foot of the garden, and the consultant's documents behind them
const dash = $('#dash'), dashBtn = $('#dash-more'), dashList = $('#dash-list'), garden = $('.garden');
renderDocs(dashList); onLang(() => renderDocs(dashList));
$('#doc-count').textContent = `(${DOCS.length})`;
let docsEntry = 0;
function openDocs(open, fromBack) {
  if (open === !dashList.hidden) return;
  dashList.hidden = !open; dashBtn.setAttribute('aria-expanded', open ? 'true' : 'false'); dash.classList.toggle('open', open);
  if (open) docsEntry = opened(() => openDocs(false, true));
  else { if (!fromBack && docsEntry) closed(docsEntry); docsEntry = 0; }
}
dashBtn.addEventListener('click', () => openDocs(dashList.hidden));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !dashList.hidden) { openDocs(false); dashBtn.focus({ preventScroll: true }); } });
new ResizeObserver(() => garden.style.setProperty('--dash-h', dash.offsetHeight + 'px')).observe(dash);

// installed on the home screen, the page opens from the phone's copy when there is no connection (sw.js); never
// inside the Claude viewer's frame, and on a test server only when asked (?sw=1)
if ('serviceWorker' in navigator && window.isSecureContext && window.top === window &&
    (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || /[?&]sw=1\b/.test(location.search))) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* the page works without it */ }); });
}
