// The mistakes a hurried reader makes on a phone, one test each: the back button with a photo or a list open,
// reopening the page, a damaged saved state, a wrong link, two quick presses of an arrow, two tabs, and no
// connection. Run: node test/mobile/scenarios.test.mjs [name ...]   (see harness.mjs for SITE and THREE_DIR)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium, serve, PHONE, offline, settle, holds, openPhone, sleep, ROOT, THREE_DIR } from './harness.mjs';

const only = process.argv.slice(2);
const results = [];
const browser = await chromium.launch();
const srv = await serve();

async function run(name, fn, opts = {}) {
  if (only.length && !only.includes(name)) return;
  const context = await browser.newContext(Object.assign({}, PHONE, opts.context || {}));
  await offline(context, !!opts.with3d);
  try {
    await fn(context);
    results.push([name, 'pass']);
  } catch (e) {
    results.push([name, 'FAIL: ' + String(e.message || e).split('\n')[0]]);
  } finally {
    await context.close();
  }
}
const expect = (ok, what) => { if (!ok) throw new Error(what); };
const press = (page, id) => page.evaluate((id) => document.getElementById(id).click(), id);
const screenNo = (page) => page.evaluate(() => +document.getElementById('pg-i').textContent);
const at = (page, sel) => page.evaluate((sel) => { const a = document.querySelector('.app'), e = document.querySelector(sel); return Math.round(e.getBoundingClientRect().top - a.getBoundingClientRect().top); }, sel);

// the arrows go through every screen and back, a screenful at a time inside a long one
await run('arrows', async (context) => {
  const { page, errors } = await openPhone(context, srv.url);
  let last = 0, n = 0;
  while (!(await page.evaluate(() => document.getElementById('pg-dn').disabled)) && n++ < 30) {
    await press(page, 'pg-dn'); const y = await settle(page);
    expect(y > last, `down did not move (at ${y})`); last = y;
    const bad = await holds(page, errors); expect(!bad.length, bad.join('; '));
  }
  expect(await screenNo(page) === 6, 'did not reach the last screen');
  n = 0;
  while (!(await page.evaluate(() => document.getElementById('pg-up').disabled)) && n++ < 30) {
    await press(page, 'pg-up'); const y = await settle(page);
    expect(y < last, `up did not move (at ${y})`); last = y;
  }
  expect(await screenNo(page) === 1 && last === 0, 'did not come back to the first screen');
}, { context: { reducedMotion: 'reduce' } });

// the cover is one full screen in both languages: nothing cut off, and one press leaves it
await run('cover-fits', async (context) => {
  const { page } = await openPhone(context, srv.url);
  for (const lang of ['ar', 'en']) {
    if (lang === 'en') { await page.evaluate(() => document.getElementById('lang').click()); await sleep(400); }
    const [cover, screen] = await page.evaluate(() => [document.getElementById('s-cover').offsetHeight, document.querySelector('.app').clientHeight]);
    expect(cover <= screen, `${lang}: the cover is ${cover} px on a screen of ${screen} px`);
  }
});

// two quick presses go two screens, and land on the start of the second
await run('double-press', async (context) => {
  const { page, errors } = await openPhone(context, srv.url);
  await page.evaluate(() => { const b = document.getElementById('pg-dn'); b.click(); b.click(); });
  await sleep(1500); await settle(page);
  expect(await screenNo(page) === 3, 'two presses did not reach screen 3');
  expect(Math.abs(await at(page, '.sheet > .title')) <= 2, 'screen 3 is not at the top');
  const bad = await holds(page, errors); expect(!bad.length, bad.join('; '));
});

// The back button closes the photo and stays on the page (works on the older version too: it then fails).
await run('back-closes-photo', async (context) => {
  const page = await context.newPage();
  await page.goto('about:blank');
  await page.goto(srv.url, { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelector('#ph2 .frame'));
  await sleep(400);
  await page.evaluate(() => document.querySelector('#ph2 .frame').click());
  await page.waitForFunction(() => { const l = document.querySelector('.lb'); return l && !l.hidden; });
  await page.goBack({ waitUntil: 'commit' }).catch(() => {});
  await sleep(600);
  expect(page.url().startsWith(srv.url), 'back left the page: ' + page.url());
  expect(await page.evaluate(() => document.querySelector('.lb').hidden), 'the photo is still open');
  // and the photo's own close button leaves no extra history step behind
  await page.evaluate(() => document.querySelector('#ph2 .frame').click());
  await page.waitForFunction(() => !document.querySelector('.lb').hidden);
  await page.evaluate(() => document.querySelector('.lb-x').click());
  await sleep(400);
  await page.goBack({ waitUntil: 'commit' }).catch(() => {});
  await sleep(600);
  expect(!page.url().startsWith(srv.url), 'a closed photo left a history step behind');
});

// the back button closes the documents list too
await run('back-closes-docs', async (context) => {
  const page = await context.newPage();
  await page.goto('about:blank');
  await page.goto(srv.url, { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('dash-more'));
  await sleep(300);
  await page.evaluate(() => document.getElementById('dash-more').click());
  expect(!(await page.evaluate(() => document.getElementById('dash-list').hidden)), 'the list did not open');
  await page.goBack({ waitUntil: 'commit' }).catch(() => {});
  await sleep(600);
  expect(page.url().startsWith(srv.url), 'back left the page');
  expect(await page.evaluate(() => document.getElementById('dash-list').hidden), 'the list is still open');
});

// Reopening the page shows the section the reader was on, at the text size they chose (also run on the older
// version, where it fails).
await run('resume', async (context) => {
  const { page } = await openPhone(context, srv.url);
  const deck = await page.evaluate(() => !!document.getElementById('pg-dn'));
  if (deck) {
    for (let i = 0; i < 3; i++) { await press(page, 'pg-dn'); await sleep(900); }
    await page.evaluate(() => { document.getElementById('tz-up').click(); document.getElementById('tz-up').click(); });
  } else {
    await page.evaluate(() => (document.getElementById('s-layers') || document.getElementById('layers')).scrollIntoView());
  }
  await sleep(1200);
  await page.reload({ waitUntil: 'load' });
  await sleep(1500); await settle(page);
  const top = await page.evaluate(() => {
    const e = document.getElementById('s-layers') || document.getElementById('layers');
    const box = getComputedStyle(document.querySelector('.sheet')).overflowY === 'visible' ? document.querySelector('.app') : document.querySelector('.sheet');
    return Math.round(e.getBoundingClientRect().top - box.getBoundingClientRect().top);
  });
  expect(Math.abs(top) <= 70, 'reopened away from the layers (' + top + ' px)');
  if (deck) {
    expect(await screenNo(page) === 4, 'counter is not 4');
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--tz').trim()) === '1.3', 'text size not kept');
  }
}, { context: { reducedMotion: 'reduce' } });

// a damaged or impossible saved state is dropped, and the page opens as for a first visit
await run('damaged-state', async (context) => {
  for (const v of ['{bad json', '{"v":1,"screen":"s-zzz","tz":99,"planter":"P99","lang":"fr","x":1}', '{"v":7,"screen":"s-ncr"}', '[]', 'null']) {
    const { page, errors } = await openPhone(context, srv.url);
    await page.evaluate((v) => localStorage.setItem('wg-state', v), v);
    await page.reload({ waitUntil: 'load' }); await sleep(800);
    expect(await screenNo(page) === 1, 'did not open on the first screen with ' + v);
    await page.evaluate(() => document.getElementById('tz-up').click()); await sleep(600);
    const bad = await holds(page, errors); expect(!bad.length, v + ': ' + bad.join('; '));
    await page.close();
  }
});

// a wrong or old link opens the page anyway; an old section link still finds its section
await run('links', async (context) => {
  for (const [hash, want] of [['#nothing', 1], ['#s-', 1], ['#layers', 4], ['#s-ncr', 6], ['#%E2%80%AE', 1]]) {
    const { page, errors } = await openPhone(context, srv.url + hash);
    await sleep(700); await settle(page);
    expect(await screenNo(page) === want, `${hash} opened screen ${await screenNo(page)}, not ${want}`);
    const bad = await holds(page, errors); expect(!bad.length, hash + ': ' + bad.join('; '));
    await page.close();
  }
}, { context: { reducedMotion: 'reduce' } });

// two tabs: a text size chosen in one reaches the other, which does not write its old one back
await run('two-tabs', async (context) => {
  const a = await openPhone(context, srv.url), b = await openPhone(context, srv.url);
  await a.page.evaluate(() => document.getElementById('tz-up').click()); await sleep(900);
  expect(await b.page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--tz').trim()) === '1.15', 'the other tab did not follow');
  await b.page.evaluate(() => document.getElementById('lang').click()); await sleep(900);
  const saved = await a.page.evaluate(() => JSON.parse(localStorage.getItem('wg-state')));
  expect(saved.tz === 1.15 && saved.lang === 'en', 'one tab wrote over the other: ' + JSON.stringify(saved));
});

// The phone's copy: after one visit the page opens with no connection, and a first visit with no copy says so.
await run('offline', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wg-sw-'));
  fs.cpSync(ROOT, dir, { recursive: true });
  execFileSync(process.execPath, [path.join(path.dirname(ROOT), 'tools/stamp.mjs'), dir, 'test000001', '--csp']);
  const s2 = await serve(dir);
  const context = await browser.newContext(Object.assign({}, PHONE, { serviceWorkers: 'allow' }));
  await offline(context, false);
  try {
    const page = await context.newPage();
    await page.goto(s2.url + '?sw=1', { waitUntil: 'load' });
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {});
    if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) { await page.reload({ waitUntil: 'load' }); await sleep(800); }
    expect(await page.evaluate(() => !!navigator.serviceWorker.controller), 'the copy was not set up');
    const n = await page.evaluate(async () => (await (await caches.open('wg-test000001')).keys()).length);
    expect(n > 40, 'only ' + n + ' files copied ahead');
    await context.setOffline(true);
    await page.reload({ waitUntil: 'load' });
    await sleep(800);
    expect(await page.evaluate(() => !!document.getElementById('pg-t') && document.querySelector('.app').scrollHeight > 1500), 'the page did not open offline');
    await page.goto(s2.url + '?from=home', { waitUntil: 'load' });
    expect(await page.evaluate(() => !!document.getElementById('pg-t')), 'another address of the page did not open offline');
  } finally {
    await context.close(); await s2.close(); fs.rmSync(dir, { recursive: true, force: true });
  }
});

// With the 3D views: the back button closes the card of a numbered point, and the planter chosen is kept.
if (THREE_DIR) {
  await run('3d-card-and-planter', async (context) => {
    const page = await context.newPage();
    await page.goto('about:blank');
    await page.goto(srv.url, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__app && window.__app.tour, null, { timeout: 120000 });
    await page.evaluate(() => window.__app.select('P03'));
    await sleep(900);
    await page.evaluate(() => { const a = window.__app; a.flyToWall(); });
    await sleep(2500);
    await page.evaluate(() => { const b = Object.values(window.__app.tour.btns)[0]; b.click(); });
    await page.waitForFunction(() => !document.getElementById('hcard').hidden, null, { timeout: 5000 });
    await page.goBack({ waitUntil: 'commit' }).catch(() => {});
    await sleep(700);
    expect(page.url().startsWith(srv.url), 'back left the page');
    expect(await page.evaluate(() => document.getElementById('hcard').hidden), 'the card is still open');
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__app && window.__app.state, null, { timeout: 120000 });
    await sleep(800);
    expect(await page.evaluate(() => document.querySelector('#chips .chip[data-id="P03"]').getAttribute('aria-pressed')) === 'true', 'P03 was not kept');
  }, { with3d: true });
}

await srv.close();
await browser.close();
const width = Math.max(...results.map((r) => r[0].length));
for (const [n, r] of results) console.log(n.padEnd(width), r);
const failed = results.filter((r) => r[1] !== 'pass').length;
console.log(failed ? `${failed} of ${results.length} failed` : `all ${results.length} passed`);
process.exit(failed ? 1 : 0);
