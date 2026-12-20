// Twenty hurried readers at once, each taking 90 to 120 quick steps on a phone: arrows (often twice), swipes,
// photos opened and closed, the back button, the documents list, the language and text size, reloads, wrong
// links, a damaged saved state, turning the phone. After every step the checks of harness.mjs must hold.
// Run: node test/mobile/stress.test.mjs [readers] [seed]   (the 3D views are left out: see harness.mjs)
import { chromium, serve, PHONE, offline, holds, openPhone, settle, sleep } from './harness.mjs';

const READERS = +(process.argv[2] || 20), SEED = +(process.argv[3] || 20261221), AT_ONCE = 4;
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const browser = await chromium.launch();
const srv = await serve();
const failures = [];
let steps = 0;

async function reader(n) {
  const r = rng(SEED + n * 7919), pick = (a) => a[Math.floor(r() * a.length)];
  const context = await browser.newContext(Object.assign({}, PHONE, n % 2 ? { reducedMotion: 'reduce' } : {}));
  await offline(context, false);
  let { page, errors } = await openPhone(context, srv.url);
  const log = [];
  const state = () => page.evaluate(() => ({
    lb: !!document.querySelector('.lb') && !document.querySelector('.lb').hidden,
    card: !document.getElementById('hcard').hidden,
    docs: !document.getElementById('dash-list').hidden,
    screen: +document.getElementById('pg-i').textContent,
  }));
  const tap = async (sel) => { try { await page.tap(sel, { timeout: 700 }); return true; } catch (e) { return false; } };
  const visible = (sel) => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e, i) => {
    const b = e.getBoundingClientRect(), a = document.querySelector('.app').getBoundingClientRect();
    return b.height > 0 && b.top >= a.top && b.bottom <= a.bottom ? i : -1;
  }).filter((i) => i >= 0), sel);
  const total = 90 + Math.floor(r() * 31);
  let wide = false;
  for (let k = 0; k < total; k++) {
    const s = await state();
    let did = '';
    const roll = r();
    if (s.lb) {
      // a photo is open: zoom, close it one way or another, or press back
      const how = pick(['x', 'escape', 'outside', 'back', 'back', 'dtap', 'pinch-ish']);
      if (how === 'x') await tap('.lb-x');
      else if (how === 'escape') await page.keyboard.press('Escape');
      else if (how === 'outside') await page.touchscreen.tap(8, 440);
      else if (how === 'back') { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await sleep(250); }
      else if (how === 'dtap') { const b = await page.locator('.lb-fig img').boundingBox(); if (b) { await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); } }
      else await page.evaluate(() => document.querySelector('.lb-fig img').dispatchEvent(new WheelEvent('wheel', { deltaY: -200, ctrlKey: true, bubbles: true, cancelable: true })));
      did = 'photo:' + how;
    } else if (s.docs && roll < 0.5) {
      const how = pick(['button', 'back', 'escape']);
      if (how === 'button') await tap('#dash-more');
      else if (how === 'escape') await page.keyboard.press('Escape');
      else { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await sleep(250); }
      did = 'docs-close:' + how;
    } else {
      const act = pick(['down', 'down', 'down', 'down', 'up', 'up', 'down2', 'up2', 'swipe', 'swipe', 'cover', 'layer', 'photo', 'photo', 'docs', 'lang', 'tz', 'tz', 'reload', 'hash', 'corrupt', 'rotate', 'wait', 'irrigate', 'chip']);
      did = act;
      if (act === 'down' || act === 'up') await tap(act === 'down' ? '#pg-dn' : '#pg-up');
      else if (act === 'down2' || act === 'up2') { const id = act === 'down2' ? '#pg-dn' : '#pg-up'; await tap(id); await tap(id); }
      else if (act === 'swipe') { const d = (r() < 0.5 ? -1 : 1) * (100 + Math.floor(r() * 900)); await page.evaluate((d) => document.querySelector('.app').scrollBy(0, d), d); did += ':' + d; }
      else if (act === 'cover') { const v = await visible('.cv-pf a'); if (v.length) await tap(`.cv-pf li:nth-child(${pick(v) + 1}) a`); }
      else if (act === 'layer') { const v = await visible('.ly'); if (v.length) await tap(`.lylist li:nth-child(${pick(v) + 1}) .ly`); }
      else if (act === 'photo') { const v = await visible('.photo .frame'); if (v.length) { const i = pick(v); await page.locator('.photo .frame').nth(i).tap({ timeout: 700 }).catch(() => {}); did += ':' + i; } }
      else if (act === 'docs') { if ((await visible('#dash-more')).length) await tap('#dash-more'); }
      else if (act === 'lang') await tap('#lang');
      else if (act === 'tz') await tap(r() < 0.5 ? '#tz-up' : '#tz-dn');
      else if (act === 'reload') { await page.reload({ waitUntil: 'load' }); await sleep(300); }
      else if (act === 'hash') { const h = pick(['#s-ncr', '#nothing', '#layers', '#s-map', '#', '#s-water?x=1', '#%D9%85']); await page.goto(srv.url + h, { waitUntil: 'load' }); await sleep(300); did += ':' + h; }
      else if (act === 'corrupt') { await page.evaluate((v) => localStorage.setItem('wg-state', v), pick(['{oops', '{"v":1,"tz":"big"}', '{"v":2}', '0'])); await page.reload({ waitUntil: 'load' }); await sleep(300); }
      else if (act === 'rotate') { wide = !wide; await page.setViewportSize(wide ? { width: 844, height: 390 } : { width: 390, height: 844 }); await sleep(250); }
      else if (act === 'wait') await sleep(50 + Math.floor(r() * 350));
      else if (act === 'irrigate') { if ((await visible('#go')).length) await tap('#go'); }
      else if (act === 'chip') { if ((await visible('#chips .chip')).length) await tap(`#chips .chip:nth-child(${1 + Math.floor(r() * 4)})`); }
    }
    log.push(did); steps++;
    // pressing back with nothing open leaves the page, as on any site: come back to it
    if (!page.url().startsWith(srv.url)) {
      const had = s.lb || s.docs;
      if (had) failures.push({ reader: n, step: k, what: ['back left the page with something open'], last: log.slice(-6) });
      await page.goto(srv.url, { waitUntil: 'load' }); await sleep(300);
    }
    const bad = await holds(page, errors);
    if (bad.length) { failures.push({ reader: n, step: k, what: bad, last: log.slice(-6) }); errors.length = 0; }
  }
  await settle(page);
  await context.close();
}

const t0 = Date.now();
for (let i = 0; i < READERS; i += AT_ONCE) await Promise.all(Array.from({ length: Math.min(AT_ONCE, READERS - i) }, (_, j) => reader(i + j)));
await srv.close();
await browser.close();
console.log(`${READERS} readers, ${steps} steps in ${Math.round((Date.now() - t0) / 1000)} s, seed ${SEED}`);
for (const f of failures.slice(0, 25)) console.log(`reader ${f.reader} step ${f.step}: ${f.what.join('; ')}   after ${f.last.join(' > ')}`);
console.log(failures.length ? `${failures.length} failed checks` : 'every check held');
process.exit(failures.length ? 1 : 0);
