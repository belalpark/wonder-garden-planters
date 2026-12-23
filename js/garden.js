// The garden view: the four planters in full; the other planters of the drawing in 3D through whole.js,
// built in full when the camera comes close; the rides, kiosks and game booths in 3D through fair.js, and the
// rest of the line work as paint on the asphalt.
import * as THREE from 'three';
import G from '../data/garden.js?v=560248f2fa';
import { SOIL_TOP, ORIGIN, WALL_H, SUN, wx, wz, offsetRing, lin } from './const.js?v=560248f2fa';
import { planterField, makeNoise, bbox, pointInPoly, distToRing, polyArea } from './geo.js?v=560248f2fa';
import { MeshBatch, QuadBatch } from './batch.js?v=560248f2fa';
import { buildPlanterGeometry, planterMeshes, maskTexture, hullGeom } from './planter.js?v=560248f2fa';
import { makeDesign, plantPlanter } from './flora.js?v=560248f2fa';
import { addTree } from './tree.js?v=560248f2fa';
import { addSupport, addBench, addPole } from './props.js?v=560248f2fa';
import { buildSculptures, sculptureKeepOut } from './sculptures.js?v=560248f2fa';
import { buildWhole } from './whole.js?v=560248f2fa';
import { buildFair } from './fair.js?v=560248f2fa';
import { buildSite, zoneMask, zoneGround } from './site.js?v=560248f2fa';
import { buildLife } from './life.js?v=560248f2fa';

export const DATA = G;
export const FEATURED = G.featured;

const near = (a, b, d) => Math.hypot(a[0] - b[0], a[1] - b[1]) < d;

// Per-planter data and geometry shared by both views.
export function makeKit(id) {
  const idx = G.planters.findIndex((p) => p.id === id), pl = G.planters[idx];
  const field = planterField(pl.outer, pl.inners, 3, 16);
  // the drawing has two tree symbols on the same spot in P01 (Ficus M and Cassia): one tree is shown
  const trees = [], notes = [];
  for (const ti of pl.trees) {
    const t = G.trees[ti], dup = trees.findIndex((o) => near(G.trees[o].p, t.p, 0.4));
    if (dup >= 0) { if (t.cr > G.trees[trees[dup]].cr) trees[dup] = ti; notes.push('رمزا شجرتين متطابقان في المخطط، رُسمت شجرة واحدة'); } else trees.push(ti);
  }
  const supports = G.supports.map((s, i) => ({ s, i })).filter((o) => o.s.pl === idx);
  const poles = G.poles.filter((p) => pointInPoly(p.p[0], p.p[1], pl.outer));
  const keepOut = trees.map((ti) => ({ p: G.trees[ti].p, r: 0.3 })).concat(supports.map((o) => ({ p: o.s.p, r: 0.15 })), poles.map((p) => ({ p: p.p, r: 0.15 })));
  keepOut.push(...sculptureKeepOut(id));
  const design = makeDesign(pl, field, trees.map((ti) => G.trees[ti]), keepOut);
  const geo = buildPlanterGeometry(pl, field);
  const mulchMask = maskTexture(field, (x, y) => 1 - design.lawnK(x, y));
  const q = new QuadBatch();
  plantPlanter(pl, design, q);
  return { id, idx, pl, field, design, geo, mulchMask, flora: q.build(), trees, supports, poles, notes };
}

export function buildTrees(indices) {
  const B = { wood: new MeshBatch(), birch: new MeshBatch(), metal: new MeshBatch(), leaves: new QuadBatch() }, info = [];
  for (const ti of indices) info.push(Object.assign({ idx: ti }, addTree(G.trees[ti], ti, B)));
  return { wood: B.wood.empty() ? null : B.wood.build(), birch: B.birch.empty() ? null : B.birch.build(), metal: B.metal.empty() ? null : B.metal.build(), leaves: B.leaves.empty() ? null : B.leaves.build(), info };
}

export function buildSupports(list, poles = []) {
  const B = { metal: new MeshBatch(), clay: new MeshBatch(), leaves: new QuadBatch() };
  for (const o of list) addSupport(o.s, o.i, B);
  for (const p of poles) addPole(p, B.metal);
  return { metal: B.metal.empty() ? null : B.metal.build(), clay: B.clay.empty() ? null : B.clay.build(), leaves: B.leaves.empty() ? null : B.leaves.build() };
}

function shadowed(m, cast = true) { m.castShadow = cast; m.receiveShadow = true; return m; }

// Per-view extras for a kit: the two materials that carry a per-planter texture.
export function kitMaterials(kit, M) {
  const T = M.T;
  const mulch = new THREE.MeshStandardMaterial({ map: T.mulch.map, alphaMap: kit.mulchMask, transparent: true, roughness: 1, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, clippingPlanes: M.wall.clippingPlanes });
  const contact = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: contactRamp(), transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, clippingPlanes: M.wall.clippingPlanes });
  return { mulch, contact };
}
let _ramp = null;
function contactRamp() {
  if (_ramp) return _ramp;
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 4;
  const g = cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 64, 0);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, '#8a8a8a'); gr.addColorStop(0.6, '#2a2a2a'); gr.addColorStop(1, '#000');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 4);
  _ramp = new THREE.CanvasTexture(cv); _ramp.colorSpace = THREE.NoColorSpace;
  return _ramp;
}

class Ribbons {
  constructor() { this.pos = []; this.idx = []; this.n = 0; }
  line(pts, closed, w, y) {
    const m = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < m; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
      if (l < 1e-4) continue;
      const nx = (-dy / l) * w / 2, ny = (dx / l) * w / 2, ex = (dx / l) * w / 2, ey = (dy / l) * w / 2;
      const P = [[a[0] - ex + nx, a[1] - ey + ny], [a[0] - ex - nx, a[1] - ey - ny], [b[0] + ex - nx, b[1] + ey - ny], [b[0] + ex + nx, b[1] + ey + ny]];
      for (const p of P) this.pos.push(wx(p[0]), y, wz(p[1]));
      const o = this.n * 4; this.idx.push(o, o + 1, o + 2, o, o + 2, o + 3); this.n++;
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    const nor = new Float32Array(this.pos.length); for (let i = 1; i < nor.length; i += 3) nor[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setIndex(this.idx);
    return g;
  }
}

function flatShape(ring, y) {
  const s = new THREE.Shape();
  ring.forEach((p, i) => { const x = p[0] - ORIGIN[0], yy = p[1] - ORIGIN[1]; if (i) s.lineTo(x, yy); else s.moveTo(x, yy); });
  const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); g.translate(0, y, 0);
  return g;
}

/* ---- baked sky light (Blender, Cycles) ----
   img/sky.webp is a top-down bake of how much of the sky each point of the ground and of the planter tops can
   see, with the planting, trees, posts and basket in place (tools/bake_sky.py). It covers a 60 m square centred
   on the scene origin; 1.0 is open sky, stored at half value. It dims the ambient light only: the sun still comes
   from the shadow map. Until the picture has loaded, a white pixel stands in for it.
   img/sky_site.webp is the same bake over the whole site, 292 x 216 m centred on x 104, z -82, at 11 cm a pixel
   (tools/export_site_sky_glb.mjs, then bake_sky.py with that frame); the rides, kiosks, booths, art and the
   zone's edge are seen from above in it, so their own low faces are not darkened. Inside the 60 m square the finer
   bake is used, blended over its last 2 m. */
const SKY_BOX = new THREE.Vector3(-30, -30, 1 / 60);
const SITE_BOX = new THREE.Vector4(104 - 146, -82 - 108, 1 / 292, 1 / 216);
export const SKY = { value: null }, SKY_SITE = { value: null };
export function loadSky(small, onLoad) {
  const px = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); px.needsUpdate = true; SKY.value = px; SKY_SITE.value = px;
  const L = new THREE.TextureLoader();
  L.load(small ? 'img/sky_s.webp?v=560248f2fa' : 'img/sky.webp?v=560248f2fa', (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; SKY.value = t; if (onLoad) onLoad(); });
  L.load(small ? 'img/sky_site_s.webp?v=560248f2fa' : 'img/sky_site.webp?v=560248f2fa', (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; SKY_SITE.value = t; if (onLoad) onLoad(); });
}
// strength 0..1; the effect fades out between heights y0 and y1, because the bake describes ground level
export function withSky(mat, strength = 1, y0 = 1.3, y1 = 2.4) {
  if (!mat || !mat.isMeshStandardMaterial || mat.userData.sky) return mat;
  mat.userData.sky = true;
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.uSky = SKY; sh.uniforms.uSkyBox = { value: SKY_BOX }; sh.uniforms.uSkySite = SKY_SITE; sh.uniforms.uSiteBox = { value: SITE_BOX }; sh.uniforms.uSkyK = { value: new THREE.Vector3(strength, y0, y1) };
    sh.vertexShader = 'varying vec3 vSkyP;\nvarying vec3 vSkyN;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 skyP = vec4( transformed, 1.0 ); vec3 skyN = objectNormal;
      #ifdef USE_INSTANCING
        skyP = instanceMatrix * skyP; skyN = mat3( instanceMatrix ) * skyN;
      #endif
      vSkyP = ( modelMatrix * skyP ).xyz; vSkyN = normalize( mat3( modelMatrix ) * skyN ); }`);
    sh.fragmentShader = 'uniform sampler2D uSky;\nuniform vec3 uSkyBox;\nuniform sampler2D uSkySite;\nuniform vec4 uSiteBox;\nuniform vec3 uSkyK;\nvarying vec3 vSkyP;\nvarying vec3 vSkyN;\n' + sh.fragmentShader.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      { vec3 skyN = normalize( vSkyN );
        // an upright face reads the ground just in front of it
        vec2 skyQ = vSkyP.xz + skyN.xz * ( 0.22 * ( 1.0 - abs( skyN.y ) ) );
        vec2 skyUv = vec2( ( skyQ.x - uSkyBox.x ) * uSkyBox.z, 1.0 - ( skyQ.y - uSkyBox.y ) * uSkyBox.z );
        float skyIn = smoothstep( 0.0, 2.0 / 60.0, min( min( skyUv.x, 1.0 - skyUv.x ), min( skyUv.y, 1.0 - skyUv.y ) ) );
        vec2 siteUv = vec2( ( skyQ.x - uSiteBox.x ) * uSiteBox.z, 1.0 - ( skyQ.y - uSiteBox.y ) * uSiteBox.w );
        float siteIn = step( 0.0, siteUv.x ) * step( siteUv.x, 1.0 ) * step( 0.0, siteUv.y ) * step( siteUv.y, 1.0 );
        float skyVis = mix( min( 1.0, texture2D( uSkySite, siteUv ).r * 2.0 ), min( 1.0, texture2D( uSky, skyUv ).r * 2.0 ), skyIn );
        skyVis = mix( 1.0, skyVis, max( skyIn, siteIn ) * uSkyK.x * ( 1.0 - smoothstep( uSkyK.y, uSkyK.z, vSkyP.y ) ) );
        irradiance *= skyVis; iblIrradiance *= skyVis; radiance *= mix( 1.0, skyVis, 0.6 ); }`);
  };
  mat.customProgramCacheKey = () => 'sky|' + prevKey;
  mat.needsUpdate = true;
  return mat;
}
// planting cards are darkened at their feet only; everything else up to head height
export const skyFor = (m) => (m && m.alphaTest > 0 ? withSky(m, 0.6, SOIL_TOP + 0.035, SOIL_TOP + 0.665) : withSky(m));

/* ---- daylight: early morning, as in the site photos of 20 Dec 2026 (07:34 and 07:52) ----
   A low sun (SUN, const.js) in warm light, long shadows, and a pale hazy sky. At 15 degrees the sun reaches flat
   ground at a quarter of its strength, so the sky does much of the lighting: flat ground in the sun comes out at
   about two and a half times flat ground in shade (measured on the opening view; a clear sky at this sun height
   gives 2.4 to 2.7), faces turned to the sun stand out bright, and white walls in shade stay light grey, as the
   tent and the banded building do in the photos, though still darker than there. The sky is paler than at noon and
   whitish well up from the horizon (grad), with a warm glow on the sun's side. Haze grows with the square of the
   distance and is a little thicker than in the afternoon look: clear across a planter, a veil at 150 m. */
export const LOOK = {
  sun: 5.4, sunColor: 0xffe0bc, hemi: 0.42, hemiSky: 0xc8daf0, hemiGround: 0x5e5a53, env: 0.62, exposure: 1.18,
  zenith: 0x3f7ccb, horizon: 0xdde6ec, below: 0x5b5852, haze: 0.0034, grad: 0.75, warm: 0.07,
};
// the cut and irrigation views keep the sky they were tuned under, and the high sun it had
export const CUT_SKY = { zenith: 0x2f6fc0, horizon: 0xc4d9ec, below: 0x8d8a84, sunDir: new THREE.Vector3(-0.52, 0.66, 0.54).normalize() };
// The colour the sky shows at the horizon after the page's tone mapping (Khronos PBR Neutral, as three.js r170),
// so the haze meets the sky without a seam.
export function hazeColor() {
  const c = new THREE.Color(LOOK.horizon), v = [c.r, c.g, c.b].map((x) => x * LOOK.exposure);
  const lo = Math.min(...v), off = lo < 0.08 ? lo - 6.25 * lo * lo : 0.04, w = v.map((x) => x - off), peak = Math.max(...w);
  const start = 0.8 - 0.04, D = 1 - start;
  let o = w;
  if (peak >= start) {
    const np = 1 - D * D / (peak + D - start), g = 1 - 1 / (0.15 * (peak - np) + 1);
    o = w.map((x) => x * np / peak).map((x) => x * (1 - g) + np * g);
  }
  return new THREE.Color().setRGB(o[0], o[1], o[2], THREE.LinearSRGBColorSpace);
}

export function makeSky(look = LOOK) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: (look.sunDir || SUN).clone() }, zen: { value: new THREE.Color(look.zenith) }, hor: { value: new THREE.Color(look.horizon) }, gnd: { value: new THREE.Color(look.below) }, grad: { value: look.grad || 0.5 }, warm: { value: look.warm || 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vDir; uniform vec3 sun, zen, hor, gnd; uniform float grad, warm;
      void main(){ vec3 d = normalize(vDir); float h = d.y;
        vec3 c = mix(hor, zen, pow(clamp(h, 0.0, 1.0), grad));
        c = mix(c, gnd, smoothstep(0.0, -0.06, h));
        float s = max(dot(d, sun), 0.0);
        c += vec3(1.0, 0.93, 0.8) * (pow(s, 900.0) * 8.0 + pow(s, 14.0) * 0.16);
        // a low sun warms the hazy band of sky on its own side
        vec2 dh = normalize(d.xz + 1e-5), sh = normalize(sun.xz + 1e-5);
        c += vec3(1.0, 0.82, 0.62) * pow(max(dot(dh, sh), 0.0), 3.0) * (1.0 - smoothstep(0.0, 0.32, h)) * step(0.0, h) * warm;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), mat);
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}
export const HORIZON = LOOK.horizon;

export function makeLights(extent = 30, mapSize = 4096) {
  const sun = new THREE.DirectionalLight(LOOK.sunColor, LOOK.sun);
  // the low morning sun throws shadows four times as long as things are high, so the shadow camera stands far off
  // towards the sun: a ride or kiosk up to 200 m away on the sun's side still shades the view
  sun.position.copy(SUN).multiplyScalar(220);
  sun.castShadow = true;
  const c = sun.shadow.camera; c.left = -extent; c.right = extent; c.top = extent; c.bottom = -extent; c.near = 20; c.far = 460; c.updateProjectionMatrix();
  sun.shadow.mapSize.set(mapSize, mapSize); sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2.2;
  sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true;
  const hemi = new THREE.HemisphereLight(LOOK.hemiSky, LOOK.hemiGround, LOOK.hemi);
  // the shadow box follows the view: centred on (cx, cz), E metres each way; at E = extent it is the box above
  const follow = (cx, cz, E) => {
    const s = Math.max(1, E / extent);
    sun.target.position.set(cx, 0, cz); sun.target.updateMatrixWorld();
    sun.position.copy(SUN).multiplyScalar(220 * s).add(sun.target.position);
    c.left = -E; c.right = E; c.top = E; c.bottom = -E; c.near = 20 * s; c.far = 460 * s; c.updateProjectionMatrix();
    sun.shadow.normalBias = 0.03 * s;
    sun.shadow.needsUpdate = true;
  };
  follow(0, 0, extent);
  return { sun, hemi, follow };
}

// Ground with broad tone variation so the tiling does not show: asphalt inside the Wonder Garden zone, light
// paving outside it (site.js).
function ground(M, small) {
  const g = new THREE.PlaneGeometry(1400, 1400, 70, 70); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, uv = g.attributes.uv, col = new Float32Array(p.count * 3), n = makeNoise(909), n2 = makeNoise(910);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    uv.setXY(i, x / 3.3, z / 3.3);
    const v = 0.9 + n(x * 0.03, z * 0.03) * 0.16 + n2(x * 0.011, z * 0.011) * 0.06;
    col[i * 3] = v * 1.01; col[i * 3 + 1] = v; col[i * 3 + 2] = v * 0.985;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // the low sun rakes across the ground and makes three times as much of every bump as the afternoon sun did, so
  // the garden's own ground takes less of the asphalt's relief (the cut views keep theirs)
  const mat = M.asphalt.clone(); mat.normalScale.set(0.22, 0.22);
  const m = new THREE.Mesh(g, zoneGround(mat, zoneMask(small ? 1024 : 2048))); m.receiveShadow = true;
  return m;
}

// Rides, games, kiosks and the other line work of the drawing, as paint on the asphalt. The lines of the rides,
// kiosks and game booths are a mesh of their own (userData.fairLines), hidden once fair.js has built them in 3D.
function planUnderlay() {
  const thin = new Ribbons(), fl = new Ribbons(), grp = new THREE.Group();
  // a line that only traces the foot of a planter would read as a painted kerb
  const rings = G.planters.map((p) => ({ o: p.outer, b: bbox(p.outer) }));
  const nearRing = (q) => rings.some((r) => q[0] > r.b[0] - 1 && q[0] < r.b[2] + 1 && q[1] > r.b[1] - 1 && q[1] < r.b[3] + 1 && distToRing(q[0], q[1], r.o) < 0.7);
  const hugs = (pts) => { let n = 0; for (const q of pts) if (nearRing(q)) n++; return n > pts.length * 0.6; };
  for (const r of G.rides) for (const pl of r.pls) fl.line(pl, false, 0.05, 0.012);
  for (const l of G.lines) if (!hugs(l.pts)) thin.line(l.pts, !!l.closed, 0.07, 0.012);
  for (const g of G.games) fl.line(g.fp, true, 0.07, 0.012);
  for (const k of G.kiosks) fl.line(k.fp, true, 0.07, 0.012);
  const paint = (op, c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, metalness: 0, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
  const lineMat = paint(0.3, 0xf2f4f1);
  const a = new THREE.Mesh(thin.build(), lineMat); a.receiveShadow = true; grp.add(a);
  const f = new THREE.Mesh(fl.build(), lineMat); f.receiveShadow = true; grp.add(f); grp.userData.fairLines = f;
  const shapes = G.fills.filter((f) => f.pts.length >= 3).map((f) => { const sh = new THREE.Shape(); f.pts.forEach((p, i) => { const x = p[0] - ORIGIN[0], y = p[1] - ORIGIN[1]; if (i) sh.lineTo(x, y); else sh.moveTo(x, y); }); return sh; });
  if (shapes.length) { const g = new THREE.ShapeGeometry(shapes); g.rotateX(-Math.PI / 2); g.translate(0, 0.008, 0); const m = new THREE.Mesh(g, paint(0.045, 0xffffff)); m.receiveShadow = true; grp.add(m); }
  return grp;
}

// Teal shapes painted on the asphalt, as in the site photos. Where they lie here is approximate; none is
// drawn close to a wall, and none appears in the detail view, so paint is not mistaken for water.
const PAINT = [[-102.3, -90.6, 2.7, 1.9, 0.3], [-110.6, -75, 2.2, 3.3, 1.1], [-95.2, -68.4, 1.9, 2.9, 2.2], [-117, -82, 3.1, 2.1, 3.0], [-98, -55, 3.4, 2.2, 4.1], [-112, -108, 3.6, 2.0, 5.2]];
function paintShapes() {
  const grp = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0x17a2a7, roughness: 0.82, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, side: THREE.DoubleSide });
  for (const [cx, cy, rx, ry, ph] of PAINT) {
    const ring = [];
    for (let i = 0; i < 56; i++) { const a = i / 56 * Math.PI * 2, r = 1 + 0.2 * Math.sin(2 * a + ph) + 0.13 * Math.sin(3 * a + ph * 2.3) + 0.06 * Math.sin(5 * a + ph * 0.7); ring.push([cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]); }
    const m = new THREE.Mesh(flatShape(ring, 0.006), mat); m.receiveShadow = true; grp.add(m);
  }
  return grp;
}

// Build the garden scene. kits: featured planter kits. M: material library (no clipping).
export function buildGarden(kits, M, opts = {}) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(hazeColor().getHex(), LOOK.haze);
  const underlay = planUnderlay();
  scene.add(makeSky(), ground(M, !!opts.small), paintShapes(), underlay);
  const lights = makeLights(31, opts.shadow || 4096); scene.add(lights.sun, lights.sun.target, lights.hemi);

  const pick = [], items = {};
  for (const kit of kits) {
    const extra = kitMaterials(kit, M), grp = new THREE.Group();
    const pm = planterMeshes(kit.geo, M, extra, opts.small ? 3 : 2); grp.add(pm.grp);
    grp.add(shadowed(new THREE.Mesh(kit.flora, M.floraFree)));
    const tr = buildTrees(kit.trees);
    if (tr.wood) grp.add(shadowed(new THREE.Mesh(tr.wood, M.bark)));
    if (tr.birch) grp.add(shadowed(new THREE.Mesh(tr.birch, M.birch)));
    if (tr.metal) grp.add(shadowed(new THREE.Mesh(tr.metal, M.metal)));
    if (tr.leaves) grp.add(shadowed(new THREE.Mesh(tr.leaves, M.floraFree)));
    const su = buildSupports(kit.supports, kit.poles);
    if (su.metal) grp.add(shadowed(new THREE.Mesh(su.metal, M.metal)));
    if (su.clay) grp.add(shadowed(new THREE.Mesh(su.clay, M.matte)));
    if (su.leaves) grp.add(shadowed(new THREE.Mesh(su.leaves, M.floraFree)));
    scene.add(grp);
    // picking: the solid outline and the crowns
    const hull = new THREE.Mesh(hullGeom(kit.pl, WALL_H + 0.5), new THREE.MeshBasicMaterial()); hull.userData.id = kit.id; pick.push(hull);
    for (const t of tr.info) { const s = new THREE.Mesh(new THREE.SphereGeometry(t.r * 0.9, 10, 8), hull.material); s.position.copy(t.c); s.updateMatrixWorld(); s.userData.id = kit.id; pick.push(s); }
    // selection ring on the ground
    const rb = new Ribbons(); rb.line(offsetRing(kit.pl.outer, 0.34), true, 0.13, 0.02);
    const ring = new THREE.Mesh(rb.build(), new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide, toneMapped: false }));
    ring.visible = false; scene.add(ring);
    items[kit.id] = { grp, ring, trees: tr.info };
  }
  // the benches of the drawing. Eight of its sixty symbols lie inside the turning circle of Endeavor, Turbine or
  // Breakdance (centre x, y, radius), where no bench can stand, and are left out.
  const bb = new MeshBatch(), SWEEP = [[-104.7, -40.2, 9.6], [-129.9, 18.2, 6.6], [35.39, 31.46, 11.6]];
  for (const b of G.benches) if (!SWEEP.some(([x, y, r]) => Math.hypot(b.p[0] - x, b.p[1] - y) < r)) addBench(b, bb);
  if (!bb.empty()) scene.add(shadowed(new THREE.Mesh(bb.build(), M.matte)));
  scene.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) skyFor(m); });
  // a ring on the ground around a planter that is not one of the four, while its card is open
  const others = {}, otherMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide, toneMapped: false });
  function markOther(id) {
    for (const k of Object.keys(others)) others[k].visible = k === id;
    if (!id || others[id] || items[id]) return;
    let ring, w = 0.13;
    const it = id.includes(':') && garden.fair && garden.fair.items.find((i) => i.id === id);
    if (it) {   // a ride, kiosk or game booth: just outside its fence or its walls
      if (!it.fp) return;
      ring = offsetRing(polyArea(it.fp) < 0 ? it.fp.slice().reverse() : it.fp, it.kind ? 0.45 : 0.8); w = it.kind ? 0.13 : 0.24;
    } else {
      const pl = G.planters.find((p) => p.id === id); if (!pl) return;
      ring = offsetRing(pl.outer, 0.34);
    }
    const rb = new Ribbons(); rb.line(ring, true, w, 0.02);
    const m = new THREE.Mesh(rb.build(), otherMat); scene.add(m); others[id] = m;
  }
  const garden = { scene, lights, pick, items, whole: null, fair: null, site: null, life: null, markOther, ready: null };
  // The other 38 planters, their trees, posts and poles: built when asked (after the first picture), a few at a
  // time, so the page opens as fast as it did with the four alone. Resolves when they are in the scene.
  garden.buildRest = () => garden.ready || (garden.ready = (async () => {
    const whole = await buildWhole({ M, makeKit, kitMaterials, buildSupports, small: !!opts.small, contactRamp: contactRamp() });
    whole.group.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) skyFor(m); });
    scene.add(whole.group); pick.push(...whole.pick); garden.whole = whole;
    // the art installations that a photo shows
    const art = await buildSculptures(M, !!opts.small);
    art.group.traverse((o) => { if (o.isMesh) skyFor(o.material); });
    scene.add(art.group); pick.push(...art.pick);
    // the rides, kiosks and game booths of the drawing
    const fair = await buildFair({ small: !!opts.small });
    fair.group.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) skyFor(m); });
    scene.add(fair.group); pick.push(...fair.pick); garden.fair = fair;
    underlay.userData.fairLines.visible = false;
    // the zone's edge and what lies around it
    const site = buildSite(M, { small: !!opts.small });
    site.group.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) skyFor(m); });
    scene.add(site.group); garden.site = site;
    // people, and the clock that runs them and the rides
    fair.blocks.push(...art.blocks);
    const life = await buildLife(fair, { small: !!opts.small });
    life.group.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) skyFor(m); });
    scene.add(life.group); garden.life = life;
    const size = new THREE.Vector2();
    scene.onBeforeRender = (r, sc, cam) => { r.getDrawingBufferSize(size); life.view(cam, size.x, size.y); };
    return whole;
  })());
  return garden;
}
