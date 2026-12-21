// The phone's copy of the page, so that it still opens with no connection (from the home screen, or a later
// visit). The server always comes first: the copy is used only when the server cannot be reached, so an update
// shows as soon as the phone is online. tools/stamp.mjs writes the version and the list of files when the site
// is published; each version keeps its files under its own name and removes the older ones.
const VERSION = /*WG_VERSION*/'dev';
const CORE = [/*WG_CORE*/];
const CACHE = 'wg-' + VERSION;
// the 3D library, at a fixed version: its copy is as good as the network
const CDN = ['https://cdn.jsdelivr.net/npm/three@0.170.0/', 'https://unpkg.com/three@0.170.0/'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(CORE.map((u) => c.add(u).catch(() => { /* fetched on first use instead */ })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('wg-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  if (CDN.some((p) => r.url.startsWith(p))) e.respondWith(library(r));
  else if (new URL(r.url).origin === self.location.origin) e.respondWith(page(r));
});

async function library(r) {
  const c = await caches.open(CACHE);
  const hit = await c.match(r);
  if (hit) return hit;
  const res = await fetch(r);
  if (res.ok) c.put(r, res.clone());
  return res;
}

async function page(r) {
  const c = await caches.open(CACHE);
  try {
    const res = await fetch(r);
    if (res.ok && res.type === 'basic') c.put(r, res.clone());
    return res;
  } catch (err) {
    const nav = r.mode === 'navigate';
    const hit = (await c.match(r)) || (await c.match(nav ? './' : r, { ignoreSearch: true }));
    if (hit) return hit;
    if (nav) return offline();
    throw err;
  }
}

// opened for the first time with no connection: say so, with a button to try again
function offline() {
  const html = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Softscape Works - Wonder Garden 2026 - Boulevard City</title>' +
    '<style>body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#0e2b24;color:#fff;' +
    'font-family:"Times New Roman",Times,serif;text-align:center;font-size:18px;line-height:1.6}' +
    'b{display:block;font-size:24px;margin-bottom:6px}p{margin:0 0 6px}' +
    'button{margin-top:18px;padding:10px 26px 11px;border:0;border-radius:999px;background:#f2b230;color:#14201b;font:inherit;font-weight:700}</style>' +
    '</head><body><div><b>لا يوجد اتصال بالإنترنت</b><p>افتح الصفحة مرة وأنت متصل، وبعدها تفتح بلا اتصال.</p>' +
    '<p lang="en" dir="ltr">No connection. Open the page once while online; after that it opens offline too.</p>' +
    '<button type="button" onclick="location.reload()">إعادة المحاولة</button></div></body></html>';
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
