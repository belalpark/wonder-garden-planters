// Saves the whole site as a GLB for bake_sky.py's site-wide bake (img/sky_site.webp). base_* objects are seen by
// the bake's camera: the ground, the planters' own surfaces, and the solid things (rides, kiosks, booths, art,
// benches, the zone's edge), whose low faces would otherwise read the dark ground under themselves. occ_* objects
// are hidden from the camera and still block the sky, so the ground under them darkens: planting, trees, posts
// and poles. Every planter is built in full, one after another. People are left out (they move).
// usage: THREE_DIR=<three@0.170.0> node tools/export_site_sky_glb.mjs out.glb
import { serve, offline, chromium } from '../test/mobile/harness.mjs';
const s = await serve(), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ viewport: { width: 600, height: 500 }, acceptDownloads: true }); await offline(c, true); const p = await c.newPage();
p.on('pageerror', (e) => { console.log('PE', e.message); process.exit(1); });
await p.goto(s.url + '?life=0'); await p.waitForFunction(() => window.__app?.garden?.life, null, { timeout: 180000 });
const dl = p.waitForEvent('download', { timeout: 600000 });
const info = await p.evaluate(async () => {
  const T = await import('three'), { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  window.requestAnimationFrame = () => 0;
  const g = __app.garden, W = g.whole, out = new T.Scene();
  const plain = new T.MeshStandardMaterial({ color: 0x888888, side: 2 }), leafMats = new Map();
  const leafFor = (map) => { if (!leafMats.has(map)) leafMats.set(map, new T.MeshStandardMaterial({ alphaTest: 0.36, side: 2, map })); return leafMats.get(map); };
  let n = 0, tris = 0;
  const shown = (m) => { for (let o = m; o; o = o.parent) if (!o.visible) return false; return true; };
  const put = (m, occ) => {
    if (!m.isMesh || m.isInstancedMesh || !shown(m)) return;
    const mats = [].concat(m.material); if (mats.some((x) => x.transparent)) return;
    const a = m.geometry, ge = new T.BufferGeometry(), alpha = mats[0].alphaTest > 0 && mats[0].map;
    ge.setAttribute('position', a.attributes.position.clone());
    if (alpha && a.attributes.uv) ge.setAttribute('uv', a.attributes.uv.clone());
    if (a.index) ge.setIndex(a.index.clone());
    m.updateWorldMatrix(true, false);
    const o = new T.Mesh(ge, alpha ? leafFor(mats[0].map) : plain); o.applyMatrix4(m.matrixWorld);
    o.name = (occ ? 'occ_' : 'base_') + n++; out.add(o);
    tris += (a.index ? a.index.count : a.attributes.position.count) / 3;
  };
  // a planter group: its first child holds the planter's own surfaces, the rest stands on it
  const planter = (G) => G.children.forEach((ch, i) => ch.traverse((m) => put(m, i > 0)));
  for (const k in g.items) planter(g.items[k].grp);
  const done = [];
  for (const it of W.items) {
    for (let k = 0; k < 3; k++) W.update(it.c, true);
    if (it.near) { it.near.grp.visible = true; planter(it.near.grp); done.push(it.id); }
  }
  // trees, posts and poles of the other planters (their far forms carry aPl and are replaced by the near forms)
  W.group.children.forEach((m) => { if (m.isMesh && !m.geometry.attributes.aPl) put(m, true); });
  for (const G of [g.fair && g.fair.group, g.site && g.site.group]) if (G) G.traverse((m) => put(m, false));
  // everything else that casts a shadow: the art installations, the benches of the drawing
  g.scene.children.forEach((ch) => {
    if (ch === W.group || ch === g.fair?.group || ch === g.site?.group || ch === g.life?.group) return;
    if (Object.values(g.items).some((i) => i.grp === ch)) return;
    ch.traverse((m) => { if (m.isMesh && m.castShadow && m.name !== 'sculpture-art') put(m, false); });
  });
  const gr = new T.Mesh(new T.PlaneGeometry(420, 340).rotateX(-Math.PI / 2), plain); gr.position.set(103, 0, -82); gr.name = 'base_ground'; out.add(gr);
  const buf = await new GLTFExporter().parseAsync(out, { binary: true, maxTextureSize: 1024 });
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf])); a.download = 'x.glb'; a.click();
  return { objects: out.children.length, planters: done.length, tris: Math.round(tris), bytes: buf.byteLength };
});
console.log(JSON.stringify(info)); await (await dl).saveAs(process.argv[2]); await b.close(); await s.close();
