// Shared parts of the phone tests: a small web server for a copy of the site, a phone-shaped browser, and the
// checks that must hold after every step. These tests drive a real browser, so they are run by hand
// (node test/mobile/scenarios.test.mjs, node test/mobile/stress.test.mjs), not on every publish.
// SITE=<folder> tests another copy of the page (an older version, or a stamped copy); THREE_DIR=<folder> is a
// local copy of three@0.170.0 for the 3D views; without it the page is tested with its 3D views unavailable.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const { chromium } = createRequire(import.meta.url)('playwright');
export const ROOT = path.resolve(process.env.SITE || path.join(path.dirname(fileURLToPath(import.meta.url)), '../../site'));
export const THREE_DIR = process.env.THREE_DIR || '';
export const SCREENS = ['s-cover', 's-map', 's-planter', 's-layers', 's-water', 's-ncr'];

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
export function serve(root = ROOT) {
  return new Promise((ok) => {
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://x');
      let p = path.join(root, decodeURIComponent(u.pathname));
      if (!p.startsWith(root)) { res.writeHead(403); res.end(); return; }
      if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
      fs.readFile(p, (err, buf) => {
        if (err) { res.writeHead(404); res.end('not found'); return; }
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(buf);
      });
    });
    srv.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${srv.address().port}/`, close: () => new Promise((r) => srv.close(r)) }));
  });
}

export const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'ar-SA' };

// Nothing leaves the machine. The 3D library comes from THREE_DIR when the test wants it, or fails as it would
// with no connection.
const CDN = /^https:\/\/(cdn\.jsdelivr\.net\/npm|unpkg\.com)\/three@0\.170\.0\//;
export async function offline(context, with3d) {
  await context.route(/^https?:\/\/(?!127\.0\.0\.1[:/])/, (route) => route.abort());
  await context.route(CDN, (route) => {
    const rel = route.request().url().replace(CDN, '').split('?')[0];
    const f = with3d && THREE_DIR ? path.join(THREE_DIR, rel) : '';
    if (!f || !f.startsWith(THREE_DIR) || !fs.existsSync(f)) return route.abort();
    return route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(f) });
  });
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// wait until the page of screens has stopped scrolling
export async function settle(page) {
  let last = -1;
  for (let i = 0; i < 40; i++) {
    const y = await page.evaluate(() => { const a = document.querySelector('.app'); return a ? a.scrollTop : 0; });
    if (y === last) return y;
    last = y; await sleep(60);
  }
  return last;
}

// What must be true after any step. Returns a list of what is wrong (empty when all is well).
export function check(page) {
  return page.evaluate((SCREENS) => {
    const bad = [];
    const raw = localStorage.getItem('wg-state');
    if (raw !== null) {
      try {
        const o = JSON.parse(raw);
        if (!o || o.v !== 1) bad.push('saved state has no version 1');
        else {
          const keys = Object.keys(o).filter((k) => !['v', 'lang', 'screen', 'planter', 'tz'].includes(k));
          if (keys.length) bad.push('saved state has unknown keys ' + keys);
          if ('screen' in o && !SCREENS.includes(o.screen)) bad.push('saved screen ' + o.screen);
          if ('planter' in o && !['P01', 'P02', 'P03', 'P06'].includes(o.planter)) bad.push('saved planter ' + o.planter);
          if ('tz' in o && ![0.9, 1, 1.15, 1.3, 1.45].includes(o.tz)) bad.push('saved text size ' + o.tz);
          if ('lang' in o && !['ar', 'en'].includes(o.lang)) bad.push('saved language ' + o.lang);
        }
      } catch (e) { bad.push('saved state is not JSON'); }
    }
    const app = document.querySelector('.app');
    if (!app || Math.max(app.scrollHeight, document.querySelector('.sheet').scrollHeight) < 1500) bad.push('the page is empty');
    if (getComputedStyle(document.body).visibility === 'hidden') bad.push('the page is hidden');
    const pi = document.getElementById('pg-i'), i = pi ? +pi.textContent : 0;
    if (pi && !(i >= 1 && i <= 6)) bad.push('counter ' + i);
    if (pi && !document.getElementById('pg-t').textContent.trim()) bad.push('no screen name');
    // the counter names the screen in view: the last one that starts in the top 35% (the last one at the end)
    if (pi && app && getComputedStyle(document.querySelector('.pager')).display !== 'none') {
      const top = app.getBoundingClientRect().top, h = app.clientHeight;
      const els = SCREENS.map((id) => (id === 's-planter' ? document.querySelector('.sheet > .title') : document.getElementById(id)));
      let k = 0; els.forEach((el, j) => { if (el.getBoundingClientRect().top - top <= h * 0.35) k = j; });
      if (app.scrollTop + h >= app.scrollHeight - 4) k = SCREENS.length - 1;
      if (k + 1 !== i) bad.push(`counter ${i} but screen ${k + 1} in view`);
      const up = document.getElementById('pg-up'), dn = document.getElementById('pg-dn');
      if (up.disabled !== (app.scrollTop < 4)) bad.push('up arrow state');
      if (dn.disabled !== (app.scrollTop + h >= app.scrollHeight - 4)) bad.push('down arrow state');
    }
    const lb = document.querySelector('.lb'), lbOpen = !!lb && !lb.hidden;
    const cardOpen = !document.getElementById('hcard').hidden, docsOpen = !document.getElementById('dash-list').hidden;
    if (cardOpen && docsOpen) bad.push('a card and the documents open together');
    if (lbOpen && !lb.querySelector('img').getAttribute('src')) bad.push('an empty photo is open');
    const z = getComputedStyle(document.documentElement).getPropertyValue('--tz').trim();
    if (z && ![0.9, 1, 1.15, 1.3, 1.45].includes(+z)) bad.push('text size ' + z);
    return bad;
  }, SCREENS);
}

// the check, given a short time to come true (a scroll or a history step may still be settling)
export async function holds(page, errors) {
  let bad = [];
  for (let i = 0; i < 4; i++) {
    await settle(page);
    bad = await check(page);
    if (!bad.length) break;
    await sleep(200);
  }
  return errors.length ? bad.concat(errors.map((e) => 'page error: ' + e)) : bad;
}

export async function openPhone(context, url) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e).slice(0, 300)));
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelector('.sheet') && !document.documentElement.hasAttribute('data-pending'));
  await sleep(300);
  return { page, errors };
}
