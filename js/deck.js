// On a phone the page is a set of screens, one section on each: the cover, the garden, the planter, the layers,
// the irrigation and the closed reports. The bar at the foot of the screen names the screen in view; its two arrows,
// at the bottom left, go to the previous or next screen. A screen taller than the phone (the reports, or any
// screen with large text) is paged through first, a screenful at a time, before the next screen. A swipe still
// scrolls. On a computer or tablet nothing here runs: the sheet keeps its own scroll.
import { t, onLang } from './i18n.js?v=560248f2fa';

export const DECK = '(max-width: 760px), (max-height: 520px)';
export const deckQ = window.matchMedia(DECK);
export const SCREEN_IDS = ['s-cover', 's-map', 's-planter', 's-layers', 's-water', 's-ncr'];
const TITLES = { 's-cover': 'pgCover', 's-map': 'home', 's-planter': 's1', 's-layers': 's2', 's-water': 's3', 's-ncr': 's4' };

const $ = (s) => document.querySelector(s);
const app = $('.app'), up = $('#pg-up'), dn = $('#pg-dn'), num = $('#pg-i'), title = $('#pg-t');
// the planter's screen starts with the planter buttons above its heading
export const screenEl = (id) => (id === 's-planter' ? $('.sheet > .title') : document.getElementById(id));
const els = SCREEN_IDS.map(screenEl);
const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const subs = new Set();
export const onScreen = (fn) => subs.add(fn);

let cur = -1, goal = null;
const topOf = (el) => el.getBoundingClientRect().top - app.getBoundingClientRect().top;
const atEnd = () => app.scrollTop + app.clientHeight >= app.scrollHeight - 4;
const label = () => { if (cur >= 0) title.textContent = t(TITLES[SCREEN_IDS[cur]]); };
onLang(label);

function measure() {
  if (!deckQ.matches) return;
  const h = app.clientHeight;
  let i = 0;
  els.forEach((el, k) => { if (el && topOf(el) <= h * 0.35) i = k; });
  if (atEnd()) i = els.length - 1;
  if (goal !== null && Math.abs(app.scrollTop - goal) < 2) goal = null;
  up.disabled = app.scrollTop < 4;
  dn.disabled = atEnd();
  if (i !== cur) {
    cur = i;
    num.textContent = String(i + 1);
    label();
    for (const fn of subs) fn(SCREEN_IDS[i]);
  }
}

function scrollToY(y, smooth) {
  const max = app.scrollHeight - app.clientHeight;
  y = Math.round(Math.max(0, Math.min(max, y)));
  if (Math.abs(y - app.scrollTop) < 2) { goal = null; return; }
  goal = y;
  app.scrollTo({ top: y, behavior: smooth && !still ? 'smooth' : 'auto' });
}

export function showScreen(id, smooth) {
  const k = SCREEN_IDS.indexOf(id); if (k < 0) return;
  const el = els[k]; if (!el) return;
  scrollToY(app.scrollTop + topOf(el), smooth);
}

// One press of an arrow. Positions are worked out from where the last press was going, so two quick presses
// move two steps.
function step(d) {
  const h = app.clientHeight, n = els.length, page = Math.max(h * 0.6, h - 90);
  const p = goal ?? app.scrollTop;
  const tops = els.map((el) => app.scrollTop + topOf(el));
  let k = 0;
  tops.forEach((y, j) => { if (y <= p + 2) k = j; });
  let y;
  // a sliver under SLACK px (padding, rounding) does not count as more of a screen to show
  const SLACK = 24;
  if (d > 0) {
    const end = k + 1 < n ? tops[k + 1] : app.scrollHeight, unseen = end - (p + h);
    if (k + 1 >= n) y = p + page;                                   // the last screen: page on to its end
    else if (unseen > SLACK) y = Math.min(p + page, end - h);      // more of this screen below: the next screenful
    else y = tops[k + 1];                                           // the next screen
  } else {
    const above = p - tops[k];
    if (above > SLACK) y = Math.max(tops[k], p - page);            // inside a long screen: back a screenful
    else y = above > 2 ? tops[k] : k > 0 ? tops[k - 1] : 0;        // this screen's start, or the previous screen
  }
  scrollToY(y, true);
}
up.addEventListener('click', () => step(-1));
dn.addEventListener('click', () => step(1));
// a finger or the wheel takes over from the arrows
for (const ev of ['touchstart', 'wheel']) app.addEventListener(ev, () => { goal = null; }, { passive: true });

let frame = 0;
const remeasure = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; measure(); }); };
app.addEventListener('scroll', remeasure, { passive: true });
// the language, the text size or the irrigation results change how long the screens are, with no scroll
{ const ro = new ResizeObserver(remeasure); for (const el of app.children) ro.observe(el); }

// each screen is as tall as the space between the title bar and the bar of arrows; a resize or turning the phone
// keeps the same screen
let shown = 0, tt = 0;
const head = els[SCREEN_IDS.indexOf('s-planter')];
function size() {
  // the planter buttons and the planter's section make one screen together
  const th = head ? head.offsetHeight : 0;
  if (th !== tt) { tt = th; document.documentElement.style.setProperty('--tt', th + 'px'); }
  const h = app.clientHeight; if (!h || h === shown) return;
  const was = cur >= 0 && deckQ.matches ? SCREEN_IDS[cur] : null;
  const aligned = was && Math.abs(topOf(els[cur])) < 2;
  shown = h;
  document.documentElement.style.setProperty('--sh', h + 'px');
  if (aligned) showScreen(was, false);
  measure();
}
{ const ro = new ResizeObserver(size); ro.observe(app); if (head) ro.observe(head); }
size();
deckQ.addEventListener('change', () => { cur = -1; goal = null; measure(); });
measure();
export const currentScreen = () => (cur >= 0 ? SCREEN_IDS[cur] : null);
