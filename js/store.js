// What the page remembers on this device, in one versioned entry: the language, the screen or section last in
// view, the planter and the text size. Anything unreadable or out of range is dropped, and the page then opens as
// it does for a first visit. Writes wait 0.4 s so a fast reader does not write on every move, and go out at once
// when the page is hidden or closed.
const KEY = 'wg-state', V = 1;
export const SCREENS = ['s-cover', 's-map', 's-planter', 's-layers', 's-water', 's-ncr'];
export const PLANTERS = ['P01', 'P02', 'P03', 'P06'];
export const SIZES = [0.9, 1, 1.15, 1.3, 1.45];

export function sanitize(o) {
  const s = { v: V };
  if (!o || typeof o !== 'object' || o.v !== V) return s;
  if (o.lang === 'ar' || o.lang === 'en') s.lang = o.lang;
  if (SCREENS.includes(o.screen)) s.screen = o.screen;
  if (PLANTERS.includes(o.planter)) s.planter = o.planter;
  if (SIZES.includes(o.tz)) s.tz = o.tz;
  return s;
}

let cache = null, timer = 0;
const subs = new Set();
export function readState() {
  if (cache) return cache;
  let raw = null, text = null;
  try { text = localStorage.getItem(KEY); raw = JSON.parse(text || 'null'); } catch (e) { raw = null; /* storage off, or a damaged entry */ }
  cache = sanitize(raw);
  // a damaged or outdated entry is replaced at once by what was kept of it
  if (text !== null && text !== JSON.stringify(cache)) write();
  return cache;
}
function write() {
  clearTimeout(timer); timer = 0;
  try { localStorage.setItem(KEY, JSON.stringify(readState())); } catch (e) { /* storage may be off */ }
}
export function saveState(patch, now) {
  cache = sanitize(Object.assign({}, readState(), patch));
  if (now) write(); else { clearTimeout(timer); timer = setTimeout(write, 400); }
}
// another tab of the page saved: take its choices instead of writing over them later
export const onOutside = (fn) => subs.add(fn);

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { if (timer) write(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && timer) write(); });
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    clearTimeout(timer); timer = 0; cache = null;
    const s = readState();
    for (const fn of subs) fn(s);
  });
}
