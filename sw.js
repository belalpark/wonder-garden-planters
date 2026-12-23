// The phone's copy of the page, so that it still opens with no connection (from the home screen, or a later
// visit). The server always comes first: the copy is used only when the server cannot be reached, so an update
// shows as soon as the phone is online. tools/stamp.mjs writes the version and the list of files when the site
// is published; each version keeps its files under its own name and removes the older ones.
const VERSION = "560248f2fa";
const CORE = ["./", "css/app.css?v=560248f2fa", "data/birch_tree.js?v=560248f2fa", "data/cassia_tree.js?v=560248f2fa", "data/ficus_tree.js?v=560248f2fa", "data/garden.js?v=560248f2fa", "data/layers-map.js?v=560248f2fa", "data/people.js?v=560248f2fa", "data/red_tree.js?v=560248f2fa", "data/site.js?v=560248f2fa", "data/stands.js?v=560248f2fa", "data/wall.js?v=560248f2fa", "data/yellow_tree.js?v=560248f2fa", "img/aitco.png?v=560248f2fa", "img/layers_1600.webp?v=560248f2fa", "img/layers_960.webp?v=560248f2fa", "img/people.webp?v=560248f2fa", "img/photos/asphalt.webp?v=560248f2fa", "img/photos/gravel.webp?v=560248f2fa", "img/photos/liner.webp?v=560248f2fa", "img/photos/pipe.webp?v=560248f2fa", "img/photos/soil.webp?v=560248f2fa", "img/photos/wall.webp?v=560248f2fa", "img/photos/water.webp?v=560248f2fa", "img/plan-band-phone.webp?v=560248f2fa", "img/plan-band.webp?v=560248f2fa", "img/sky.webp?v=560248f2fa", "img/sky_s.webp?v=560248f2fa", "img/sky_site.webp?v=560248f2fa", "img/sky_site_s.webp?v=560248f2fa", "js/back.js?v=560248f2fa", "js/batch.js?v=560248f2fa", "js/booths.js?v=560248f2fa", "js/coasters.js?v=560248f2fa", "js/const.js?v=560248f2fa", "js/deck.js?v=560248f2fa", "js/detail.js?v=560248f2fa", "js/docs.js?v=560248f2fa", "js/fair.js?v=560248f2fa", "js/flora.js?v=560248f2fa", "js/garden.js?v=560248f2fa", "js/geo.js?v=560248f2fa", "js/i18n.js?v=560248f2fa", "js/installations.js?v=560248f2fa", "js/layers.js?v=560248f2fa", "js/life.js?v=560248f2fa", "js/lightbox.js?v=560248f2fa", "js/main.js?v=560248f2fa", "js/mat.js?v=560248f2fa", "js/ncr.js?v=560248f2fa", "js/page.js?v=560248f2fa", "js/people.js?v=560248f2fa", "js/planter.js?v=560248f2fa", "js/props.js?v=560248f2fa", "js/redtree.js?v=560248f2fa", "js/ride_kit.js?v=560248f2fa", "js/rides.js?v=560248f2fa", "js/sculpt_kit.js?v=560248f2fa", "js/sculptures.js?v=560248f2fa", "js/sim.js?v=560248f2fa", "js/site.js?v=560248f2fa", "js/store.js?v=560248f2fa", "js/tex.js?v=560248f2fa", "js/themed.js?v=560248f2fa", "js/tour.js?v=560248f2fa", "js/tree.js?v=560248f2fa", "js/wallmodel.js?v=560248f2fa", "js/whole.js?v=560248f2fa"];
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
