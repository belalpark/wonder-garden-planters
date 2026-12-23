// Saves the garden scene with its materials as a GLB for tools/render/render_stills.py (still pictures in Cycles):
// every planter built in full, the trees, rides, kiosks, booths, art and the zone's edge, with their colours and
// pictures. Left out: the people (they move), the sky (Blender makes its own), selection rings, the soft contact
// shade under the planters (Cycles makes its own), and the drawing's faint line work on the ground, which the site
// photos do not show as paint. Two things glTF cannot carry go by name to render_stills.py: the mulch's mask
// (three.js alphaMap, sent as the emissive picture of materials named wg_mulch) and the ground's zone mask
// (light paving outside the zone, written beside the GLB as OUT.zone.png with OUT.zone.json).
// usage: THREE_DIR=<three@0.170.0> node tools/render/export_render_glb.mjs out.glb
import { writeFileSync } from 'node:fs';
import { serve, offline, chromium } from '../../test/mobile/harness.mjs';
const s = await serve(), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ viewport: { width: 600, height: 500 }, acceptDownloads: true }); await offline(c, true); const p = await c.newPage();
p.on('pageerror', (e) => { console.log('PE', e.message); process.exit(1); });
await p.goto(s.url + '?life=0'); await p.waitForFunction(() => window.__app?.garden?.life, null, { timeout: 180000 });
await p.waitForTimeout(4000);
const dl = p.waitForEvent('download', { timeout: 900000 });
const info = await p.evaluate(async () => {
  const T = await import('three'), { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  window.requestAnimationFrame = () => 0;
  const g = __app.garden, W = g.whole, out = new T.Scene();
  let n = 0, tris = 0;
  const shown = (m) => { for (let o = m; o; o = o.parent) if (!o.visible) return false; return true; };
  const swap = new Map();
  const forGltf = (x) => {
    if (!x.alphaMap || !x.map) return x;
    if (!swap.has(x)) {   // the mulch: its mask goes out as the emissive picture, render_stills.py turns it back into alpha
      const y = x.clone(); y.name = 'wg_mulch'; y.emissive.setRGB(1, 1, 1); y.emissiveMap = x.alphaMap; y.alphaMap = null; swap.set(x, y);
    }
    return swap.get(x);
  };
  const put = (m) => {
    if (!m.isMesh || m.isInstancedMesh || !shown(m)) return;
    const mats = [].concat(m.material);
    if (mats.some((x) => !x.isMeshStandardMaterial)) return;
    if (mats.some((x) => x.opacity < 0.05 || (x.transparent && !x.map))) return;   // hidden water, the drawing's faint lines
    m.updateWorldMatrix(true, false);
    if (!Array.isArray(m.material) && m.material.customProgramCacheKey && m.material.customProgramCacheKey().split('|').includes('zone')) m.material.name = 'wg_zone_ground';   // key 'sky|zone'
    const o = new T.Mesh(m.geometry, Array.isArray(m.material) ? m.material.map(forGltf) : forGltf(m.material)); o.applyMatrix4(m.matrixWorld); o.name = (m.name || 'm') + '_' + n++;
    out.add(o); tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
  };
  const all = (G) => G.traverse(put);
  for (const k in g.items) all(g.items[k].grp);
  for (const it of W.items) {
    for (let k = 0; k < 3; k++) W.update(it.c, true);
    if (it.near) { it.near.grp.visible = true; all(it.near.grp.clone()); }
  }
  W.group.children.forEach((m) => { if (m.isMesh && !m.geometry.attributes.aPl) put(m); });
  g.scene.children.forEach((ch) => { if (ch !== W.group && ch !== g.life?.group && !Object.values(g.items).some((i) => i.grp === ch)) ch.traverse(put); });
  const { zoneMask } = await import(new URL('js/site.js', location.href).href);
  const zm = zoneMask(2048), zd = zm.tex.image, cv = document.createElement('canvas'); cv.width = zd.width; cv.height = zd.height;
  const ctx = cv.getContext('2d'), id = ctx.createImageData(zd.width, zd.height);
  for (let i = 0; i < zd.data.length; i++) { id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = zd.data[i]; id.data[i * 4 + 3] = 255; }
  ctx.putImageData(id, 0, 0);   // row 0 of the mask on top, as the page's DataTexture reads it at v = 0
  const zone = { png: cv.toDataURL('image/png').split(',')[1], box: zm.box.toArray(), paving: '#a8a297' };
  const buf = await new GLTFExporter().parseAsync(out, { binary: true, maxTextureSize: 2048 });
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf])); a.download = 'x.glb'; a.click();
  return { objects: out.children.length, tris: Math.round(tris), bytes: buf.byteLength, mulch: swap.size, zone };
});
const { zone } = info; delete info.zone;
writeFileSync(process.argv[2] + '.zone.png', Buffer.from(zone.png, 'base64'));
writeFileSync(process.argv[2] + '.zone.json', JSON.stringify({ box: zone.box, paving: zone.paving }));
console.log(JSON.stringify(info)); await (await dl).saveAs(process.argv[2]); await b.close(); await s.close();
