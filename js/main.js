// The 3D parts of the page: the garden plan with the numbered points on P01, the cut through the chosen planter
// (first section) and the irrigation scene (third section). The two planter views share one WebGL renderer that draws off screen; each
// picture is copied to the view's own canvas, so the page keeps two WebGL contexts as before. Both planter views
// turn only about a vertical axis at a fixed height: a sideways drag turns them, an up or down swipe scrolls.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeTextures, makeMaterials } from './mat.js?v=560248f2fa';
import { makeKit, buildGarden, makeSky, loadSky, FEATURED, DATA, LOOK, CUT_SKY } from './garden.js?v=560248f2fa';
import { uniqueTrees } from './whole.js?v=560248f2fa';
import { opened, closed } from './back.js?v=560248f2fa';
import { makeDetail } from './detail.js?v=560248f2fa';
import { simulate, at, wetDepthCm, defaultDuration, DEFAULTS } from './sim.js?v=560248f2fa';
import { toW, WALL_H, wx, wz } from './const.js?v=560248f2fa';
import { loadWall } from './wallmodel.js?v=560248f2fa';
import { LAYERS, layerButton } from './layers.js?v=560248f2fa';
import { t, fmt, onLang } from './i18n.js?v=560248f2fa';
import { photo1, still, go as goTo, layers2 } from './page.js?v=560248f2fa';
import { makeTour, placePoints, TOUR_PLANTER, POINTS } from './tour.js?v=560248f2fa';
import { RIDES, STAND_KIND } from './fair.js?v=560248f2fa';
import { readState, saveState } from './store.js?v=560248f2fa';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const RUN_MS = 6000, AFTER_MS = 2600;
const TURN_S = 50;             // one full turn of the irrigation scene while it waits, in seconds
const Y = new THREE.Vector3(0, 1, 0);
const wrap = (a) => a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI));

// P02 opens the page: with the fixed watering values its overflow is clear (AITCO chose it, 20-12-2026)
const state = { sel: 'P02', layer: 'wall' };
const hook = { clock: null };   // automated checks set hook.clock to hold the watering run at one moment

function makeRenderer(canvas, alpha, exposure = 1) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, powerPreference: 'high-performance' });
  r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = exposure;
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  if (alpha) r.setClearColor(0x000000, 0);
  return r;
}

async function start(saved) {
  if (saved && FEATURED.includes(saved.sel)) Object.assign(state, saved);
  window.claude?.hot?.snapshot?.(() => state);
  const loader = $('#loader'), pause = () => new Promise((r) => setTimeout(r, 0));
  const gCanvas = $('#g'), gardenEl = $('.garden');
  let gR, dR;
  try { gR = makeRenderer(gCanvas, false, LOOK.exposure); dR = makeRenderer(document.createElement('canvas'), true); }
  catch (e) { loader.textContent = t('glFail'); }
  if (dR) { dR.localClippingEnabled = true; dR.setPixelRatio(1); }
  const small = Math.min(screen.width, screen.height) < 700 || (navigator.deviceMemory && navigator.deviceMemory <= 4);

  await pause();
  const T = makeTextures();
  await pause();
  const M = makeMaterials(T);
  const kits = [];
  for (const id of FEATURED) { kits.push(makeKit(id)); await pause(); }
  loadWall(() => hook.setDirty && hook.setDirty());
  loadSky(small, () => hook.setDirty && hook.setDirty());
  const garden = buildGarden(kits, M, { shadow: small ? 2048 : 4096, small });
  await pause();
  const detail = makeDetail(kits, T);
  for (const [r, sc] of [[gR, garden.scene], [dR, detail.scene]]) {
    if (!r) continue;
    const pm = new THREE.PMREMGenerator(r), es = new THREE.Scene(); es.add(makeSky(sc === garden.scene ? LOOK : CUT_SKY));
    sc.environment = pm.fromScene(es, 0, 1, 2500).texture; sc.environmentIntensity = sc === garden.scene ? LOOK.env : 0.85; pm.dispose();
  }

  // ---------------- the garden ----------------
  const gCam = new THREE.PerspectiveCamera(38, 1, 0.3, 2600);
  // The opening view looks in from the entrance side, from the distance that fits the four planters in the pane.
  const HOME = { pos: new THREE.Vector3(23, 13.5, 31), target: new THREE.Vector3(0, 0.9, -0.5), dir: new THREE.Vector3(23, 12.6, 32.5).normalize() };
  const fitPts = [], probe = new THREE.PerspectiveCamera(), fv = new THREE.Vector3();
  for (const k of kits) { const b = k.pl.bb || [Math.min(...k.pl.outer.map((p) => p[0])), Math.min(...k.pl.outer.map((p) => p[1])), Math.max(...k.pl.outer.map((p) => p[0])), Math.max(...k.pl.outer.map((p) => p[1]))]; for (const x of [b[0], b[2]]) for (const y of [b[1], b[3]]) for (const h of [0, 4.6]) fitPts.push(toW([x, y], h)); }
  // The whole drawing: every planter, up to the height of the trees.
  const WHOLE = { pos: new THREE.Vector3(), target: new THREE.Vector3(), dir: HOME.dir.clone() }, wholePts = [], SITE = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of DATA.planters) {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const q of p.outer) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }
    for (let i = 0; i < 4; i++) SITE[i] = i < 2 ? Math.min(SITE[i], b[i]) : Math.max(SITE[i], b[i]);
    for (const x of [b[0], b[2]]) for (const y of [b[1], b[3]]) for (const h of [0, 6]) wholePts.push(toW([x, y], h));
  }
  // ... and the rides (their boxes, up to 25 m high: the drop tower and 2 Extreme rise above the frame), kiosks
  // and game booths, so the whole project is in it
  const key = (n) => n.replace(/\s+/g, '').toLowerCase(), rideH = (n) => (RIDES.find((r) => key(r.name) === key(n)) || { h: 6 }).h;
  for (const r of DATA.rides) for (const x of [r.bb[0], r.bb[2]]) for (const y of [r.bb[1], r.bb[3]]) for (const h of [0, Math.min(25, rideH(r.name))]) wholePts.push(toW([x, y], h));
  for (const k of [...DATA.kiosks, ...DATA.games]) for (const q of k.fp) wholePts.push(toW(q, 4));
  const SITE_C = toW([(SITE[0] + SITE[2]) / 2, (SITE[1] + SITE[3]) / 2], 0.5);
  WHOLE.target.copy(SITE_C);
  // Of the views from the entrance side, take the one that fits pts into the pane at the shortest distance.
  // o.elev: the height of the eye (radians), else by the shape of the pane; o.az: [from, to, step] in degrees;
  // o.centre: slide the target over the ground so pts sit in the middle of the free part of the pane.
  function fitTo(V, pts, lo0, hi0, o = {}) {
    probe.fov = gCam.fov; probe.aspect = gCam.aspect; probe.near = 0.3; probe.far = gCam.far; probe.updateProjectionMatrix();
    // a tall pane looks down more steeply
    const elev = o.elev ?? THREE.MathUtils.clamp(0.56 - 0.2 * (gCam.aspect - 0.8) / 0.6, 0.36, 0.56), dir = new THREE.Vector3();
    const dashRow = $('#dash-row'), low = -0.8 + 2 * (dashRow ? dashRow.offsetHeight : 0) / Math.max(1, gardenEl.clientHeight);   // clear of the footer
    const T = V.target.clone(), base = V.target.clone(), bestT = V.target.clone(), th = Math.tan(THREE.MathUtils.degToRad(gCam.fov) / 2);
    const aim = (d) => { probe.position.copy(T).addScaledVector(dir, d); probe.lookAt(T); probe.updateMatrixWorld(); };
    const fits = (d) => { aim(d); for (const p of pts) { fv.copy(p).project(probe); if (Math.abs(fv.x) > 0.95 || fv.y > 0.76 || fv.y < low) return false; } return true; };
    const dist = () => { let lo = lo0, hi = hi0; for (let i = 0; i < 12; i++) { const d = (lo + hi) / 2; if (fits(d)) hi = d; else lo = d; } return hi; };
    const right = new THREE.Vector3(), fwd = new THREE.Vector3();
    let best = Infinity;
    const [a0, a1, as] = o.az || [-60, 60, 10];
    for (let az = a0; az <= a1; az += as) {
      const a = az * Math.PI / 180; dir.set(Math.sin(a) * Math.cos(elev), Math.sin(elev), Math.cos(a) * Math.cos(elev));
      T.copy(base);
      let d = dist();
      if (o.centre) {
        right.set(dir.z, 0, -dir.x).normalize(); fwd.set(-dir.x, 0, -dir.z).normalize();
        for (let k = 0; k < 3; k++) {
          aim(d);
          let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
          for (const p of pts) { fv.copy(p).project(probe); x0 = Math.min(x0, fv.x); x1 = Math.max(x1, fv.x); y0 = Math.min(y0, fv.y); y1 = Math.max(y1, fv.y); }
          T.addScaledVector(right, (x0 + x1) / 2 * d * th * gCam.aspect).addScaledVector(fwd, ((y0 + y1) / 2 - (0.76 + low) / 2) * d * th / Math.sin(elev));
          d = dist();
        }
      }
      if (d < best - 0.4) { best = d; V.dir.copy(dir); bestT.copy(T); }
    }
    V.target.copy(bestT);
    V.pos.copy(V.target).addScaledVector(V.dir, best);
  }
  const fitHome = () => fitTo(HOME, fitPts, 12, 88);
  // the whole drawing from higher up, turned to fit the pane, its planters in the middle
  const fitWhole = () => { WHOLE.target.copy(SITE_C); fitTo(WHOLE, wholePts, 60, 900, { elev: THREE.MathUtils.clamp(1.15 - 0.25 * (gCam.aspect - 0.6), 0.9, 1.15), az: [-90, 90, 10], centre: true }); };
  let atHome = true, atWhole = false;
  gCam.position.copy(HOME.pos);
  const gCtl = new OrbitControls(gCam, gCanvas);
  gCtl.target.copy(HOME.target);
  // Every movement has one centre, the controls' target in the middle of the pane (see keepOnProject). Turning goes
  // round it; zooming out (wheel or pinch) moves straight away from it, so the project stays in the frame; zooming
  // in heads for the pointer or the fingers while the view looks down more than 22 degrees, and the centre follows
  // to the middle of the pane (looking flatter, three.js would turn the view instead, so it goes in to the centre).
  gCtl.enableDamping = !still; gCtl.dampingFactor = 0.1; gCtl.zoomToCursor = false;
  gCtl.minDistance = 3; gCtl.maxDistance = 460; gCtl.maxPolarAngle = Math.PI * 0.49; gCtl.screenSpacePanning = false;
  // moving the map: hold the wheel (middle button) down and drag; the right button and Shift + drag still work
  gCtl.mouseButtons.MIDDLE = THREE.MOUSE.PAN;
  gCanvas.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });   // no autoscroll on Windows
  gCanvas.addEventListener('auxclick', (e) => { if (e.button === 1) e.preventDefault(); });
  let gDirty = true, fly = null, dragging = false, lastMove = 0, lodPending = true, lodHold = 0;
  // The garden in use (life.js): people walk and the rides run while the 3D view is on screen, at a modest frame
  // rate, slower again or stopped on a device that cannot keep up. Not with reduced motion, nor in automated
  // browsers unless ?life=1 (they step it themselves); ?life=0 turns it off.
  const q = location.search;
  const lifeAuto = !still && !/[?&]life=0\b/.test(q) && (!navigator.webdriver || /[?&]life=1\b/.test(q));
  let gShown = true, lifeFps = small ? 24 : 30, lifeAcc = 0, lifeEma = 16, lifeRun = 0, lifeStop = false;
  // once the rides move, their parts stop casting the sun's shadow: draw the shadow map again once
  const lifeShadow = () => { if (garden.life && garden.life.shadowDirty) { garden.life.shadowDirty = false; garden.lights.sun.shadow.needsUpdate = true; } };
  // The project: a point every 3 m along the outlines of what stands on it (planters, rides, kiosks, game booths;
  // not the painted line work), in world metres, x and z interleaved.
  const PROJ = (() => {
    const out = [];
    const walk = (pts, closed) => {
      const n = pts.length;
      if (n === 1) out.push(wx(pts[0][0]), wz(pts[0][1]));
      for (let i = 0; i < (closed ? n : n - 1); i++) {
        const a = pts[i], b = pts[(i + 1) % n], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3));
        for (let j = 0; j < k; j++) out.push(wx(a[0] + (b[0] - a[0]) * j / k), wz(a[1] + (b[1] - a[1]) * j / k));
      }
    };
    for (const p of DATA.planters) walk(p.outer, true);
    for (const r of DATA.rides) for (const pl of r.pls) walk(pl, false);
    for (const k of [...DATA.kiosks, ...DATA.games]) walk(k.fp, true);
    const seen = new Set(), kept = [];   // one point in each 3 m square is enough
    for (let i = 0; i < out.length; i += 2) { const key = Math.round(out[i] / 3) * 4096 + Math.round(out[i + 1] / 3); if (!seen.has(key)) { seen.add(key); kept.push(out[i], out[i + 1]); } }
    return Float32Array.from(kept);
  })();
  // The centre of every movement is the point of the ground in the middle of the pane (the controls' target):
  // turning goes round it, the wheel and pinching go towards it, dragging the map moves it. It stays on the
  // project: close up within NEAR metres of a planter, ride, kiosk or booth, so the middle of the pane never shows
  // empty asphalt; farther out the project is drawn in towards the middle of the whole-project view, which the
  // centre reaches at that view's distance, so the whole project stays in the frame. The camera moves with the
  // centre, so at the edge the view stops instead of turning; from afar it cannot look flatter than FAR_TILT.
  const NEAR = 18, FAR_TILT = THREE.MathUtils.degToRad(70), kept = new THREE.Vector3();
  function keepOnProject() {
    const tg = gCtl.target, C = WHOLE.target, d = gCam.position.distanceTo(tg);
    const dW = WHOLE.pos.distanceTo(C), d0 = Math.min(dW * 0.8, Math.max(dW * 0.3, HOME.pos.distanceTo(HOME.target) * 1.3));
    const s = THREE.MathUtils.clamp((dW - d) / Math.max(1, dW - d0), 0, 1);
    // the nearest point of the project, drawn in towards C by s (C itself always counts)
    let best = (tg.x - C.x) ** 2 + (tg.z - C.z) ** 2, bx = C.x, bz = C.z;
    for (let i = 0; i < PROJ.length; i += 2) {
      const x = C.x + (PROJ[i] - C.x) * s, z = C.z + (PROJ[i + 1] - C.z) * s, q = (tg.x - x) ** 2 + (tg.z - z) ** 2;
      if (q < best) { best = q; bx = x; bz = z; }
    }
    const r = NEAR * s, dd = Math.sqrt(best);
    kept.set(tg.x, THREE.MathUtils.clamp(tg.y, 0, 4), tg.z);
    if (dd > r) { const f = r / dd; kept.x = bx + (tg.x - bx) * f; kept.z = bz + (tg.z - bz) * f; }
    if (kept.distanceToSquared(tg) > 1e-8) { gCam.position.add(kept).sub(tg); tg.copy(kept); }
    gCtl.maxPolarAngle = FAR_TILT + (Math.PI * 0.49 - FAR_TILT) * s;
  }
  // Fog, the near plane and the sun's shadow box follow the view: close up the shadows are sharp, from afar they
  // cover the whole drawing.
  const shadowBox = { x: 0, z: 0, E: 0 }, look = new THREE.Vector3();
  // At the opening distance or closer, fog and shadows are as they were with the four planters alone; farther
  // out both grow with the distance.
  function viewChanged() {
    const d = gCam.position.distanceTo(gCtl.target), fog = garden.scene.fog;
    const k = Math.max(1, d / Math.max(20, HOME.pos.distanceTo(HOME.target)));
    fog.density = LOOK.haze / k;
    const np = THREE.MathUtils.clamp(d * 0.004, 0.3, 3);
    if (Math.abs(np - gCam.near) > 0.02) { gCam.near = np; gCam.updateProjectionMatrix(); }
    const E = Math.min(230, 31 * k);
    look.copy(gCtl.target).sub(gCam.position); look.y = 0; if (look.lengthSq() > 1e-6) look.normalize();
    const cx = gCtl.target.x + look.x * (E - 31) * 0.3, cz = gCtl.target.z + look.z * (E - 31) * 0.3;
    if (!shadowBox.E || Math.abs(E - shadowBox.E) > shadowBox.E * 0.2 || Math.hypot(cx - shadowBox.x, cz - shadowBox.z) > E / 6) {
      shadowBox.E = E; shadowBox.x = cx; shadowBox.z = cz; garden.lights.follow(cx, cz, E);
    }
  }
  // a ring on the ground at the centre of the pane shows the centre while the view moves under the hand
  const pivot = $('#pivot'), dirV = new THREE.Vector3();
  let pivotOff = 0, wheelAt = -1e9;
  const showPivot = () => {
    if (!pivot) return;
    dirV.copy(gCam.position).sub(gCtl.target).normalize();
    pivot.style.setProperty('--tilt', Math.max(0.22, dirV.y).toFixed(3));
    pivot.classList.add('on'); clearTimeout(pivotOff); pivotOff = setTimeout(() => pivot.classList.remove('on'), 700);
  };
  gCtl.addEventListener('change', () => {
    gCtl.zoomToCursor = false;   // used up (the controls zoom at once, inside the event)
    if (!fly) keepOnProject();
    if (dragging || performance.now() - wheelAt < 400) showPivot();
    lastMove = performance.now(); viewChanged(); gDirty = true;
  });
  // Before the controls read the wheel or a finger (listeners of the capture phase run first on the canvas itself):
  // going in heads for the pointer, or for the point between two spreading fingers.
  const steep = () => { dirV.copy(gCtl.target).sub(gCam.position).normalize(); return -dirV.y > Math.sin(THREE.MathUtils.degToRad(22)); };
  gCanvas.addEventListener('wheel', (e) => { wheelAt = performance.now(); gCtl.zoomToCursor = e.deltaY < 0 && steep(); }, { passive: true, capture: true });
  // Two fingers moving the map change their spacing at every step (each finger's step is read against the other's
  // last place): only once they are 25% farther apart than they started does going in head for them, or the view
  // would creep towards them while it is dragged.
  const fingers = new Map(), gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let gap0 = 0;
  gCanvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) { const [a, b] = [...fingers.values()]; gap0 = gap(a, b); }
  }, { capture: true });
  gCanvas.addEventListener('pointermove', (e) => {
    const was = fingers.get(e.pointerId); if (!was) return;
    const now = [e.clientX, e.clientY];
    if (fingers.size === 2) {
      const o = [...fingers].find(([id]) => id !== e.pointerId)[1], g = gap(now, o);
      gCtl.zoomToCursor = g > gap(was, o) && g > gap0 * 1.25 && steep();
    }
    fingers.set(e.pointerId, now);
  }, { capture: true });
  for (const t of ['pointerup', 'pointercancel']) gCanvas.addEventListener(t, (e) => fingers.delete(e.pointerId), { capture: true });
  gCtl.addEventListener('start', () => { fly = null; atHome = false; atWhole = false; dragging = true; });
  gCtl.addEventListener('end', () => { dragging = false; });
  function resizeGarden() {
    const w = gardenEl.clientWidth, h = gardenEl.clientHeight; if (!gR || !w || !h) return;
    gR.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); gR.setSize(w, h, false);
    gCam.aspect = w / h; gCam.updateProjectionMatrix();
    fitHome(); fitWhole();
    gCtl.maxDistance = WHOLE.pos.distanceTo(WHOLE.target) * 1.1;   // a little past the whole project
    if (atHome && !fly) { gCam.position.copy(HOME.pos); gCtl.target.copy(HOME.target); gCtl.update(); }
    else if (atWhole && !fly) { gCam.position.copy(WHOLE.pos); gCtl.target.copy(WHOLE.target); gCtl.update(); }
    gDirty = true;
  }
  new ResizeObserver(resizeGarden).observe(gardenEl);
  new IntersectionObserver((en) => { gShown = en[en.length - 1].isIntersecting; if (gShown) gDirty = true; }).observe(gardenEl);
  new ResizeObserver(resizeGarden).observe($('#dash-row'));

  // ---------------- the two planter views ----------------
  const mkView = (box, canvas, el0, water) => ({ box, canvas, ctx: canvas.getContext('2d'), cam: new THREE.PerspectiveCamera(30, 1, 0.2, 500), el0, water, az: 0, azGoal: 0, dist: 12, target: new THREE.Vector3(), user: false, auto: false, dirty: true, shown: true, w: 0, h: 0, pw: 0, ph: 0, sgn: 1 });
  const VC = mkView($('#cut'), $('#d'), 0.3, false), VW = mkView($('#wview'), $('#w'), 0.36, true);
  VW.auto = !still;
  const VIEWS = [VC, VW];
  const tmpDir = new THREE.Vector3(), P0 = new THREE.Vector3(), box3 = new THREE.Box3();
  const dirOf = (c, az, elv, out) => out.copy(c.N).multiplyScalar(-Math.cos(az)).addScaledVector(c.D, Math.sin(az)).multiplyScalar(Math.cos(elv)).addScaledVector(Y, Math.sin(elv));
  const homeAz = () => 0.42 * ((detail.current && detail.current.side) || 1);

  // What each view must keep in its frame: the sample block; on the watering view also the worker and the
  // tree trunks; on the section view the room the three heights need beside the dimension line.
  function framePts(V) {
    const c = detail.current, sm = c.sm, pts = [], top = V.water ? 2.05 : 1.75;
    for (const x of [0, sm.w]) for (const z of [0, sm.depth]) for (const y of [-0.3, top]) pts.push(c.P(x, z, y));
    if (V.water) {
      box3.setFromObject(c.worker);
      if (!box3.isEmpty()) for (const x of [box3.min.x, box3.max.x]) for (const z of [box3.min.z, box3.max.z]) pts.push(new THREE.Vector3(x, box3.max.y, z), new THREE.Vector3(x, 0, z));
    }
    V.pts = pts; V.dimPts = [];
    const A = c.anchors;
    if (!V.water && A.dimQ) { const s = A.dimX < sm.w / 2 ? -1 : 1; for (const y of [0, 1.3]) V.dimPts.push(A.dimQ(A.dimX + s * 1.6, y)); }
  }
  // the nearest distance at which everything above stays inside the frame, looking from azimuth az
  function distFor(V, az) {
    const c = detail.current;
    dirOf(c, az, V.el0, tmpDir);
    const pts = V.dimPts.length && tmpDir.dot(c.N) < -0.45 ? V.pts.concat(V.dimPts) : V.pts;
    probe.fov = V.cam.fov; probe.aspect = V.w / V.h; probe.near = 0.2; probe.far = 500; probe.updateProjectionMatrix();
    let lo = 2, hi = 80;
    for (let i = 0; i < 14; i++) {
      const d = (lo + hi) / 2; probe.position.copy(V.target).addScaledVector(tmpDir, d); probe.lookAt(V.target); probe.updateMatrixWorld();
      let ok = true; for (const p of pts) { P0.copy(p).project(probe); if (Math.abs(P0.x) > 0.94 || P0.y > 0.9 || P0.y < -0.9) { ok = false; break; } }
      if (ok) hi = d; else lo = d;
    }
    return hi;
  }
  // The watering view turns by itself, so it keeps one distance that suits every side. The section view
  // turns only by hand; it re-frames at each angle so the sample always fills it.
  function fitView(V) {
    const c = detail.current; if (!c || !V.w || !V.h) return;
    framePts(V);
    V.target.copy(c.centre); V.target.y = V.water ? 0.88 : 0.72;
    if (V.water) { let worst = 0; for (let a = 0; a < 24; a++) worst = Math.max(worst, distFor(V, a * Math.PI / 12)); V.dist = worst; }
    else V.dist = distFor(V, V.az);
    // which way a drag to the right turns the view: the picture follows the finger
    const right = new THREE.Vector3().crossVectors(c.N, Y);
    V.sgn = c.D.dot(right) > 0 ? -1 : 1;
    V.dirty = true;
  }
  function pose(V) {
    const c = detail.current; if (!c) return;
    if (!V.water && V.pts && V.w && V.h) V.dist = distFor(V, V.az);
    dirOf(c, V.az, V.el0, tmpDir);
    V.cam.position.copy(V.target).addScaledVector(tmpDir, V.dist); V.cam.lookAt(V.target); V.cam.updateMatrixWorld();
  }
  function turntable(V) {
    const cv = V.canvas; cv.style.touchAction = 'pan-y';
    let drag = null;
    cv.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      drag = { id: e.pointerId, x: e.clientX }; V.user = true;
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* capture is a nicety */ }
      cv.classList.add('drag');
    });
    cv.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x; drag.x = e.clientX;
      V.azGoal += V.sgn * dx * 2 * Math.PI / Math.max(360, cv.clientWidth * 1.3);
    });
    const end = (e) => { if (drag && e.pointerId === drag.id) { drag = null; cv.classList.remove('drag'); } };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(ev, end);
    cv.addEventListener('keydown', (e) => {
      const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!s) return;
      e.preventDefault(); V.user = true; V.azGoal += V.sgn * s * Math.PI / 12;
    });
  }
  VIEWS.forEach(turntable);

  let RW = 0, RH = 0;
  function sizeView(V) {
    const w = V.box.clientWidth, h = V.box.clientHeight; V.w = w; V.h = h;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    V.pw = Math.max(1, Math.round(w * dpr)); V.ph = Math.max(1, Math.round(h * dpr));
    if (V.canvas.width !== V.pw || V.canvas.height !== V.ph) { V.canvas.width = V.pw; V.canvas.height = V.ph; }
    V.cam.aspect = w / h; V.cam.updateProjectionMatrix();
    fitView(V);
  }
  function sizeAll() {
    VIEWS.forEach(sizeView);
    const w = Math.max(VC.pw, VW.pw, 1), h = Math.max(VC.ph, VW.ph, 1);
    if (dR && (w !== RW || h !== RH)) { RW = w; RH = h; dR.setSize(w, h, false); }
  }
  for (const V of VIEWS) new ResizeObserver(sizeAll).observe(V.box);
  const seen = new IntersectionObserver((entries) => { for (const en of entries) { const V = VIEWS.find((x) => x.box === en.target); V.shown = en.isIntersecting; if (V.shown) V.dirty = true; } });
  for (const V of VIEWS) seen.observe(V.box);

  function renderView(V) {
    if (!dR || !V.pw || !detail.current) return;
    pose(V);
    detail.waterVisible(V.water);
    detail.current.worker.visible = V.water;
    dR.setViewport(0, 0, V.pw, V.ph); dR.setScissor(0, 0, V.pw, V.ph); dR.setScissorTest(true);
    dR.render(detail.scene, V.cam);
    V.ctx.clearRect(0, 0, V.pw, V.ph);
    V.ctx.drawImage(dR.domElement, 0, RH - V.ph, V.pw, V.ph, 0, 0, V.pw, V.ph);
  }
  function stepView(V, dt) {
    if (V.auto && !V.user && V.shown && sim.phase === 'idle' && !still) V.azGoal += dt * 2 * Math.PI / TURN_S;
    const d = V.azGoal - V.az;
    if (Math.abs(d) > 1e-5) { V.az = still ? V.azGoal : V.az + d * (1 - Math.exp(-dt * 12)); V.dirty = true; }
  }
  function homeViews() { for (const V of VIEWS) { V.az = V.azGoal = homeAz(); V.dirty = true; } }

  // numbers on the cut: buttons that show the layer's photo beside the view
  const keysEl = $('#keys'), keyEls = {}, leadEls = {};
  const SVG = 'http://www.w3.org/2000/svg', svgEl = (n, cls) => { const e = document.createElementNS(SVG, n); if (cls) e.setAttribute('class', cls); return e; };
  const leadSvg = svgEl('svg', 'leads'); leadSvg.setAttribute('aria-hidden', 'true'); keysEl.append(leadSvg);
  for (const L of LAYERS) {
    const b = layerButton(L.key, 'key num');
    b.addEventListener('click', () => pickLayer(L.key));
    keysEl.append(b); keyEls[L.key] = b;
    const g = svgEl('g'), lead = { g, halo: svgEl('line', 'halo'), ln: svgEl('line', 'ln'), dot: svgEl('circle') };
    lead.dot.setAttribute('r', '3.5'); g.append(lead.halo, lead.ln, lead.dot); g.style.display = 'none'; leadSvg.append(g); leadEls[L.key] = lead;
  }
  const dimSize = {};   // label sizes, measured once per language
  const dimEls = { dGravel: el('span', 'dim num'), dSoil: el('span', 'dim num'), dTotal: el('span', 'dim num') };
  const dimText = () => { for (const k of Object.keys(dimSize)) delete dimSize[k]; dimEls.dGravel.textContent = '70 ' + t('cm'); dimEls.dSoil.textContent = '40 ' + t('cm'); dimEls.dTotal.textContent = '110 ' + t('cm'); };
  dimText(); keysEl.append(dimEls.dGravel, dimEls.dSoil, dimEls.dTotal);
  function pickLayer(key) {
    state.layer = key;
    for (const k of Object.keys(keyEls)) keyEls[k].setAttribute('aria-pressed', k === key ? 'true' : 'false');
    photo1.show(key);
  }
  pickLayer(LAYERS.some((L) => L.key === state.layer) ? state.layer : 'wall');

  // ---------------- planter choice ----------------
  // the buttons above the sheet and the names over the garden both choose the planter
  const chips = {}; for (const b of document.querySelectorAll('#chips .chip')) { chips[b.dataset.id] = b; b.addEventListener('click', () => select(b.dataset.id, true)); }
  const tags = {}; const tagBox = $('#tags');
  for (const k of kits) {
    const b = el('button', 'tagbtn', k.id); b.type = 'button'; b.addEventListener('click', () => select(k.id, true)); tagBox.append(b); tags[k.id] = b;
  }
  // the number of every other planter over the garden, as on the drawing. It stands inside the planter's picking shape
  // (about 1 m up, under its 1.24 m top), so a tap on the number reaches the planter under it.
  const numBox = el('div', 'tags nums'); numBox.setAttribute('aria-hidden', 'true'); tagBox.before(numBox);
  const nums = DATA.planters.filter((p) => !FEATURED.includes(p.id)).map((p) => {
    const n = el('span', 'pnum', p.id); numBox.append(n);
    return { id: p.id, n, at: toW(p.rep, WALL_H + 0.3), w: 0, h: 0, shown: false };
  });
  const kitOf = (id) => kits.find((k) => k.id === id);
  const params = (id = state.sel) => ({ area: kitOf(id).pl.soilA, minutes: defaultDuration(), flow: DEFAULTS.flow, intake: DEFAULTS.intake, retention: DEFAULTS.retention });
  const wtag = $('#wtag');
  function fillPlanter() {
    const id = state.sel;
    for (const k of Object.keys(chips)) chips[k].setAttribute('aria-pressed', k === id ? 'true' : 'false');
    for (const k of Object.keys(tags)) tags[k].setAttribute('aria-pressed', k === id ? 'true' : 'false');
    for (const k of Object.keys(garden.items)) garden.items[k].ring.visible = k === id;
    wtag.textContent = t('wTag', { id });
  }
  function labelChoices() { for (const id of Object.keys(tags)) tags[id].setAttribute('aria-label', t('tagAria', { id })); }

  // ---------------- the watering run ----------------
  // The button runs one watering with the fixed values: the values and the site photo appear on the first press,
  // the minutes run on a thin bar, and the scene shows the surface flooding and the water going over the rim.
  const sim = { phase: 'idle', t0: 0, run: null, p: null, xStop: 0, x: 0 };
  const go = $('#go'), clock = $('#clock'), clockBox = $('#clock-box'), prog = $('#prog'), wres = $('#wres');
  const setGo = (on) => { go.dataset.on = on ? '1' : '0'; go.textContent = t(on ? 'stop' : 'go'); };
  const one = (x, of) => fmt(x, of < 10 ? 1 : 0);
  function clockLine() {
    const p = sim.p; if (!p) return;
    if (sim.phase === 'idle') clock.textContent = '';
    else if (sim.phase === 'run') clock.textContent = t('clkRun', { x: one(sim.x, p.minutes), min: fmt(p.minutes) });
    else if (sim.xStop < p.minutes - 1e-6) clock.textContent = t('clkAfter', { x: one(sim.xStop, sim.xStop) });
    else clock.textContent = t('clkDone');
  }
  const valuesAt = (run, p, x) => {
    const xa = Math.min(x, run.tStop), wetArea = Math.max(DEFAULTS.footprint, at(run, 'wetArea', xa));
    const soaked = at(run, 'soaked', x), held = at(run, 'held', x), over = at(run, 'over', x);
    return { applied: p.flow * xa, soaked, held, over, wetArea, wetDepth: wetDepthCm(soaked, wetArea), overRate: x <= run.tStop ? at(run, 'overRate', x) : 0 };
  };
  function drawWater(v, p, on, time) {
    detail.water({ on, eye: VW.cam.position, wetFrac: v.applied > 0 ? v.wetArea / p.area : 0, heldK: Math.min(1, v.held / (DEFAULTS.retention * v.wetArea)), spillK: on ? Math.pow(Math.min(1, v.overRate / (0.3 * p.flow)), 0.6) : 0, over: v.over, wetDepth: v.applied > 0 ? v.wetDepth : 0, time });
    VW.dirty = true;
  }
  function rest() {     // nothing wet in the picture
    const p = params(), run = simulate(p);
    sim.phase = 'idle'; sim.run = run; sim.p = p;
    setGo(false); prog.style.width = '0'; prog.className = '';
    clockLine();
    drawWater({ applied: 0, soaked: 0, held: 0, over: 0, wetArea: 1, wetDepth: 0, overRate: 0 }, p, false, 0);
  }
  function begin(now) {
    const p = params(), run = simulate(p);
    Object.assign(sim, { phase: 'run', t0: now, run, p, xStop: p.minutes, x: 0 });
    setGo(true); prog.className = '';
    wres.hidden = false; clockBox.hidden = false;
    // on a laptop screen the values may sit just under the fold: bring them up when that hides little of the scene
    requestAnimationFrame(() => {
      // the sheet scrolls on a computer; on a phone the whole page of screens does
      let sh = $('#sheet'); const vals = wres.querySelector('.vals'); if (!sh || !vals) return;
      if (getComputedStyle(sh).overflowY === 'visible') sh = sh.closest('.app'); if (!sh) return;
      const need = vals.getBoundingClientRect().bottom - sh.getBoundingClientRect().bottom + 12;
      if (need > 0 && need < $('#wview').clientHeight * 0.3) sh.scrollBy({ top: need, behavior: still ? 'auto' : 'smooth' });
    });
    // turn the scene to face the side the water goes over, unless the viewer has turned it themselves
    if (!VW.user) VW.azGoal = VW.az + wrap(homeAz() - VW.az);
    if (still) finish();
  }
  function stopNow(now) {      // the hose is shut at the current minute
    const x = sim.x, p = sim.p, run = simulate(Object.assign({}, p, { stopAt: Math.max(0.05, x) }));
    Object.assign(sim, { phase: 'after', t0: now, run, xStop: run.tStop });
    setGo(false); clockLine();
  }
  function finish() {
    const { run, p } = sim; sim.phase = 'done';
    const v = valuesAt(run, p, run.tStop + p.minutes * 0.5);
    drawWater(v, p, false, 0);
    setGo(false); prog.style.width = '100%'; prog.className = 'after';
    clockLine();
  }
  function tick(now) {
    if (sim.phase === 'run') {
      const u = Math.min(1, (now - sim.t0) / RUN_MS), x = u * sim.p.minutes; sim.x = x;
      drawWater(valuesAt(sim.run, sim.p, x), sim.p, true, (now - sim.t0) / 1000);
      prog.style.width = (u * 100) + '%'; clockLine();
      if (u >= 1) { Object.assign(sim, { phase: 'after', t0: now }); setGo(false); }
    } else if (sim.phase === 'after') {
      const u = Math.min(1, (now - sim.t0) / AFTER_MS), x = sim.xStop + u * sim.p.minutes * 0.5;
      drawWater(valuesAt(sim.run, sim.p, x), sim.p, false, (now - sim.t0) / 1000);
      prog.className = 'after'; clockLine();
      if (u >= 1) finish();
    }
  }
  go.addEventListener('click', () => { const now = performance.now(); if (sim.phase === 'run') stopNow(now); else begin(now); });

  function select(id, move) {
    if (!FEATURED.includes(id)) return;
    state.sel = id;
    saveState({ planter: id });
    detail.show(id);
    if (dR) detail.sun.shadow.needsUpdate = true;
    for (const V of VIEWS) fitView(V);
    homeViews();
    fillPlanter(); rest();
    if (move) {
      const k = kitOf(id), to = toW(k.pl.cen, 0.9), off = gCam.position.clone().sub(gCtl.target);
      off.setLength(Math.max(16, Math.min(off.length(), 30)));
      atHome = false; atWhole = false;
      if (still) { gCtl.target.copy(to); gCam.position.copy(to).add(off); gCtl.update(); }
      else fly = { t0: performance.now(), a: gCtl.target.clone(), b: to, pa: gCam.position.clone(), pb: to.clone().add(off) };
    }
    gDirty = true;
  }
  function goView(V) {
    atHome = V === HOME; atWhole = V === WHOLE;
    if (still) { gCtl.target.copy(V.target); gCam.position.copy(V.pos); gCtl.update(); gDirty = true; }
    else fly = { t0: performance.now(), a: gCtl.target.clone(), b: V.target.clone(), pa: gCam.position.clone(), pb: V.pos.clone() };
  }
  $('#home').addEventListener('click', () => goView(HOME));
  $('#whole').addEventListener('click', () => goView(WHOLE));

  // ---------------- a planter that is not one of the four: its number and its figures from the drawing ----------------
  const pcard = $('#pcard');
  let pcardId = null, pcardEntry = 0;
  const RIDE_KIND = { tilt: 'rk_tilt', spin: 'rk_spin', family: 'rk_family', round: 'rk_round', crosses: 'rk_crosses', drop: 'rk_drop', cars: 'rk_cars', arms: 'rk_arms', loops: 'rk_loops', coaster: 'rk_coaster', boats: 'rk_boats', arm: 'rk_arm', kids: 'rk_kids' };
  const STAND_TYPE = { retail: 'k_retail', fb: 'k_fb', ticket: 'k_ticket', game: 'k_game' };
  const fairItem = (id) => (id && id.includes(':') && garden.fair ? garden.fair.items.find((i) => i.id === id) : null);
  // a ride, kiosk or game booth of the drawing: what it is, its size on the drawing, its height and where that comes from
  function fillFair(it) {
    pcard.textContent = '';
    const x = el('button', 'pc-x', '×'); x.type = 'button'; x.setAttribute('aria-label', t('pcClose')); x.addEventListener('click', () => closeCard());
    const ride = it.id.startsWith('ride:') ? RIDES.find((r) => 'ride:' + r.id === it.id) : null;
    const title = t(ride ? 'fcRide' : it.kind === 'game' ? 'fcGame' : 'fcKiosk', { name: it.name });
    const h = el('h3', '', title); pcard.setAttribute('aria-label', title);
    const dl = el('dl');
    const row = (k, v, note) => { const d = el('div'), dd = el('dd'); if (typeof v === 'string') dd.className = 'pc-txt'; dd.append(v); if (note) dd.append(el('small', 'pc-from', note)); d.append(el('dt', '', t(k)), dd); dl.append(d); };
    const metres = (v) => { const s = el('span'); s.append(el('span', 'num', v), ' ', t('mU')); return s; };
    if (ride) {
      row('fcShown', t(RIDE_KIND[ride.kind]));
      row('fcSize', metres(ride.size));
      row('fcH', metres(fmt(ride.h, ride.h % 1 ? 1 : 0)), t(ride.src === 'dwg' ? 'fcFromDwg' : 'fcEst'));
    } else {
      const f = it.fp, side = (a, b) => fmt(Math.hypot(b[0] - a[0], b[1] - a[1]), 1).replace(/\.0$/, '');
      row('fcType', t(STAND_TYPE[it.kind]));
      if (it.code && it.code !== 'SG') row('fcCode', el('span', 'num', it.code));
      row('fcSize', metres(side(f[0], f[1]) + ' × ' + side(f[1], f[2])));
      row('fcH', metres(fmt(STAND_KIND[it.kind].h, 1)), t('fcEst'));
    }
    pcard.append(x, h, dl, el('p', 'pc-src', t(ride ? 'fcSrcRide' : 'fcSrcStand')));
  }
  function fillCard() {
    const fi = fairItem(pcardId); if (fi) { fillFair(fi); return; }
    const pl = DATA.planters.find((p) => p.id === pcardId); if (!pl) return;
    pcard.textContent = '';
    const x = el('button', 'pc-x', '×'); x.type = 'button'; x.setAttribute('aria-label', t('pcClose')); x.addEventListener('click', () => closeCard());
    const h = el('h3', '', t('pcT', { id: pl.id })); pcard.setAttribute('aria-label', t('pcT', { id: pl.id }));
    const dl = el('dl');
    // the number in its own run, the unit after it in the page's direction
    const row = (k, v, unit) => { const d = el('div'), dd = el('dd'); dd.append(el('span', 'num', v)); if (unit) dd.append(' ', t(unit)); d.append(el('dt', '', t(k)), dd); dl.append(d); };
    row('pcSoil', fmt(pl.soilA, pl.soilA < 10 ? 1 : 0), 'm2');
    row('pcWall', fmt(pl.perim, 0), 'mU');
    row('pcTrees', fmt(uniqueTrees(pl).length));
    row('pcBask', fmt(pl.nbask || 0));
    pcard.append(x, h, dl, el('p', 'pc-src', t('pcSrc')));
  }
  function showCard(id, move) {
    const fi = fairItem(id);
    if (!fi && !DATA.planters.some((p) => p.id === id)) return;
    if (tour) tour.close();
    pcardId = id; fillCard();
    const fresh = pcard.hidden; pcard.hidden = false;
    if (fresh) pcardEntry = opened(() => closeCard(true));
    garden.markOther(id); gDirty = true;
    const it = move && (fi || (garden.whole && garden.whole.items.find((i) => i.id === id)));
    if (it) {
      // from afar: fly in from the same side, about 35 degrees up, near enough to see it built in full
      // (a tall ride: far enough back for its height, aiming a third of the way up)
      const tall = fi && !fi.kind ? Math.min(fi.top || 0, 60) : 0;
      const D = Math.max(26, it.r * 2.6, tall * 1.5), off = gCam.position.clone().sub(gCtl.target);
      if (gCam.position.distanceTo(it.c) > D * 1.3) {
        off.y = 0; if (off.lengthSq() < 1e-6) off.set(0, 0, 1);
        off.setLength(D * Math.cos(0.6)); off.y = D * Math.sin(0.6);
        const to = it.c.clone(); to.y = Math.max(0.9, tall / 3);
        atHome = false; atWhole = false;
        if (still) { gCtl.target.copy(to); gCam.position.copy(to).add(off); gCtl.update(); }
        else fly = { t0: performance.now(), a: gCtl.target.clone(), b: to, pa: gCam.position.clone(), pb: to.clone().add(off) };
      }
    }
  }
  function closeCard(fromBack) {
    if (pcard.hidden) return;
    if (fromBack !== true && pcardEntry) closed(pcardEntry);
    pcardEntry = 0; pcard.hidden = true; pcardId = null; garden.markOther(null); gDirty = true;
  }
  pcard.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCard(); });
  onLang(() => { if (pcardId) fillCard(); });

  // ---------------- numbered points on P01: a star from afar, five numbers near its front wall ----------------
  const tourKit = kitOf(TOUR_PLANTER), mobileQ = window.matchMedia('(max-aspect-ratio: 1/1), (max-width: 760px), (max-height: 520px)');
  const tp = tourKit ? placePoints(tourKit.pl, new THREE.Vector3(23, 0, 32.5)) : null;
  const nearWall = () => !!tp && gCam.position.distanceTo(tp.mid) < 19;
  function flyToWall() {
    if (!tp) return;
    const tg = tp.mid.clone(); tg.y = 0.7;
    const pos = tg.clone().addScaledVector(tp.normal, 7.2).addScaledVector(tp.tangent, 1.4); pos.y = 3.2;
    atHome = false; atWhole = false;
    if (still) { gCtl.target.copy(tg); gCam.position.copy(pos); gCtl.update(); gDirty = true; }
    else fly = { t0: performance.now(), a: gCtl.target.clone(), b: tg, pa: gCam.position.clone(), pb: pos };
  }
  const tour = tp ? makeTour({
    box: $('#hots'), card: $('#hcard'),
    onOpen: () => { closeCard(); if (!nearWall()) flyToWall(); gDirty = true; },
    onAct: (m) => {
      if (mobileQ.matches) tour.close();
      if (m.act === 'water') { goTo('s-water', true); begin(performance.now()); }
      else { layers2.pick(m.layer); goTo('s-layers', true); }
    },
  }) : null;
  if (tour) tour.star.addEventListener('click', flyToWall);
  const hintEl = $('#hint');

  // picking in the garden (left button only: the middle button moves the map)
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  // a number moved off its planter (crowded) still answers for its planter
  const numAt = (cx, cy) => { for (const q of nums) { if (!q.shown) continue; const r = q.n.getBoundingClientRect(); if (cx >= r.left - 3 && cx <= r.right + 3 && cy >= r.top - 3 && cy <= r.bottom + 3) return q.id; } return null; };
  const hit = (cx, cy) => { const r = gCanvas.getBoundingClientRect(); ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, gCam); const h = ray.intersectObjects(garden.pick, false); return h.length ? h[0].object.userData.id : null; };
  let down = null, lastHover = 0;
  gCanvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), b: e.button }; });
  gCanvas.addEventListener('pointerup', (e) => { if (!down) return; const m = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t, b = down.b; down = null; if (b === 0 && m < 8 && dt < 700) { const id = numAt(e.clientX, e.clientY) || hit(e.clientX, e.clientY); if (id && FEATURED.includes(id)) { closeCard(); select(id, false); } else if (id) showCard(id, true); else closeCard(); } });
  gCanvas.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || e.buttons) return; const now = performance.now(); if (now - lastHover < 60) return; lastHover = now; gCanvas.style.cursor = numAt(e.clientX, e.clientY) || hit(e.clientX, e.clientY) ? 'pointer' : 'grab'; });

  const v3 = new THREE.Vector3();
  // keepIn: a label (a planter's name, the star) slides along the edge to stay whole inside the picture
  const place = (node, p, cam, box, show = true, keepIn = false) => {
    v3.copy(p).project(cam);
    const ok = show && v3.z < 1 && v3.z > -1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05;
    node.style.display = ok ? '' : 'none';
    if (!ok) return;
    let x = (v3.x * 0.5 + 0.5) * box.clientWidth;
    if (keepIn) { const half = node.offsetWidth / 2 + 8; x = Math.min(Math.max(x, half), box.clientWidth - half); }
    node.style.transform = `translate(${x}px, ${(-v3.y * 0.5 + 0.5) * box.clientHeight}px) translate(-50%, -50%)`;
  };
  const tagAt = {}; for (const k of kits) tagAt[k.id] = toW(k.pl.rep, WALL_H + 2.6);
  // the four names: kept whole inside the picture, moved apart up and down when they would cover one another,
  // and moved up off the star
  function placeTags(star) {
    const W = gardenEl.clientWidth, H = gardenEl.clientHeight, L = [];
    for (const k of kits) {
      const n = tags[k.id]; v3.copy(tagAt[k.id]).project(gCam);
      const ok = v3.z < 1 && v3.z > -1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05;
      n.style.display = ok ? '' : 'none'; if (!ok) continue;
      const w = n.offsetWidth, h = n.offsetHeight, half = w / 2 + 8;
      L.push({ n, w, h, x: Math.min(Math.max((v3.x * 0.5 + 0.5) * W, half), W - half), y: (-v3.y * 0.5 + 0.5) * H });
    }
    for (let it = 0; it < 12; it++) {
      let moved = false;
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
        const a = L[i], b = L[j], ox = (a.w + b.w) / 2 + 4 - Math.abs(a.x - b.x), oy = (a.h + b.h) / 2 + 3 - Math.abs(a.y - b.y);
        if (ox <= 0 || oy <= 0) continue;
        const s = a.y <= b.y ? -1 : 1; a.y += s * oy / 2; b.y -= s * oy / 2; moved = true;
      }
      if (star) for (const a of L) { const ox = (a.w + star.w) / 2 + 4 - Math.abs(a.x - star.x), oy = (a.h + star.h) / 2 + 3 - Math.abs(a.y - star.y); if (ox > 0 && oy > 0) { a.y = star.y - (a.h + star.h) / 2 - 3; moved = true; } }
      if (!moved) break;
    }
    for (const l of L) l.n.style.transform = `translate(${l.x}px, ${l.y}px) translate(-50%, -50%)`;
    return L;
  }
  // The other numbers: where two would cover each other the nearer one stays (the open card's first), and none covers
  // the four names or the star. Zooming in brings the rest out.
  function placeNums(taken) {
    const W = gardenEl.clientWidth, H = gardenEl.clientHeight;
    const show = (q, on) => { if (q.shown !== on) { q.shown = on; q.n.style.display = on ? 'block' : ''; } };
    if (!garden.whole || !W) { for (const q of nums) show(q, false); return; }
    if (!nums[0].w) {   // measured once, all together
      for (const q of nums) q.n.style.display = 'block';
      for (const q of nums) { q.w = q.n.offsetWidth; q.h = q.n.offsetHeight; }
      for (const q of nums) { q.n.style.display = ''; q.shown = false; }
      if (!nums[0].w) return;
    }
    const cand = [];
    for (const q of nums) {
      v3.copy(q.at).project(gCam);
      if (v3.z >= 1 || v3.z <= -1 || Math.abs(v3.x) > 1 || Math.abs(v3.y) > 1) { show(q, false); continue; }
      cand.push({ q, x: (v3.x * 0.5 + 0.5) * W, y: (-v3.y * 0.5 + 0.5) * H, d: q.id === pcardId ? -1 : gCam.position.distanceToSquared(q.at) });
    }
    cand.sort((a, b) => a.d - b.d);
    const box = taken.map((l) => [l.x - l.w / 2 - 3, l.y - l.h / 2 - 3, l.x + l.w / 2 + 3, l.y + l.h / 2 + 3]);
    // seen from afar (the whole plan) the numbers are smaller, so more of them fit
    const k = gCam.position.distanceTo(gCtl.target) > 140 ? 0.8 : 1;
    // on its planter if there is room, else just above, below or beside it
    const free = (x0, y0, x1, y1) => x0 >= 0 && y0 >= 0 && x1 <= W && y1 <= H && !box.some((b) => x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1]);
    const spot = (c, f) => {
      const { q } = c, hw = q.w * f / 2 + 2, hh = q.h * f / 2 + 2;
      const d = [[0, 0], [0, -2 * hh], [0, 2 * hh], [-2 * hw, 0], [2 * hw, 0], [-2 * hw, -2 * hh], [2 * hw, -2 * hh], [-2 * hw, 2 * hh], [2 * hw, 2 * hh]].find(([dx, dy]) => free(c.x + dx - hw, c.y + dy - hh, c.x + dx + hw, c.y + dy + hh));
      if (!d) return false;
      const x = c.x + d[0], y = c.y + d[1];
      box.push([x - hw, y - hh, x + hw, y + hh]);
      q.n.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)${f < 1 ? ` scale(${f})` : ''}`;
      q.n.classList.toggle('on', q.id === pcardId);
      return true;
    };
    const left = cand.filter((c) => !spot(c, k));
    for (const c of left) show(c.q, spot(c, k * 0.8));   // a crowded number a size smaller rather than none
    for (const c of cand) if (!left.includes(c)) show(c.q, true);
  }
  function drawGarden() {
    if (!gR) return;
    gR.render(garden.scene, gCam);
    let star = null;
    if (tour) {
      const near = nearWall(), front = v3.copy(gCam.position).sub(tp.mid).dot(tp.normal) > 0;
      place(tour.star, tp.star, gCam, gardenEl, !near && gCam.position.distanceTo(tp.mid) < 150, true);
      if (tour.star.style.display !== 'none') { const r = tour.star.getBoundingClientRect(), g = gardenEl.getBoundingClientRect(); star = { x: r.left - g.left + r.width / 2, y: r.top - g.top + r.height / 2, w: r.width, h: r.height }; }
      for (const P of POINTS) place(tour.btns[P.key], tp.pos[P.key], gCam, gardenEl, near && (front || P.key === 'top'));
      hintEl.textContent = t(near ? 'hintNear' : 'hint');
    }
    const taken = placeTags(star);
    if (star) taken.push(star);
    placeNums(taken);
  }
  // The three heights sit in a column beside the dimension line, on its outer side. The numbers start on
  // their layers and are pushed apart, and clear of the heights, so none covers another; a number that had
  // to move keeps a thin line to the point on its layer.
  function placeKeys() {
    const c = detail.current; if (!c) return;
    const A = c.anchors, front = v3.copy(VC.cam.position).sub(c.centre).normalize().dot(c.N) < -0.45;   // the cut face is in view
    const W = VC.box.clientWidth, H = VC.box.clientHeight;
    const scr = (p) => { if (!p || !front) return null; v3.copy(p).project(VC.cam); return v3.z < 1 && v3.z > -1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05 ? [(v3.x * 0.5 + 0.5) * W, (-v3.y * 0.5 + 0.5) * H] : null; };
    const ds = [];
    for (const key of ['dTotal', 'dSoil', 'dGravel']) {
      const n = dimEls[key], s = scr(A[key]);
      n.style.display = s ? '' : 'none';
      if (!s) continue;
      if (!dimSize[key]) dimSize[key] = [n.offsetWidth, n.offsetHeight];
      ds.push({ n, x: s[0], y: s[1], w: dimSize[key][0], h: dimSize[key][1] });
    }
    const obst = [];
    if (ds.length) {
      const mid = scr(c.centre), out = mid && ds[0].x < mid[0] ? -1 : 1;
      ds.sort((a, b) => a.y - b.y);
      for (let i = 1; i < ds.length; i++) ds[i].y = Math.max(ds[i].y, ds[i - 1].y + (ds[i - 1].h + ds[i].h) / 2 + 2);
      for (const d of ds) {
        const x0 = Math.min(W - d.w - 2, Math.max(2, out > 0 ? d.x + 8 : d.x - 8 - d.w)), y0 = d.y - d.h / 2;
        d.n.style.transform = `translate(${x0}px, ${y0}px)`;
        obst.push([x0 - 3, y0 - 3, x0 + d.w + 3, y0 + d.h + 3]);
      }
    }
    const ks = [];
    for (const key of Object.keys(keyEls)) {
      const s = scr(A[key]);
      keyEls[key].style.display = s ? '' : 'none'; leadEls[key].g.style.display = 'none';
      if (s) ks.push({ key, ax: s[0], ay: s[1], x: s[0], y: s[1] });
    }
    const R = 37, r = 18;
    for (let it = 0; it < 70; it++) {
      const pull = it < 50 ? 0.08 : 0;
      for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
        const p = ks[i], q = ks[j]; let dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
        if (d >= R) continue;
        if (d < 0.01) { dx = j - i; dy = 0.6; d = Math.hypot(dx, dy); }
        const m = (R - d) / 2 / d; p.x -= dx * m; p.y -= dy * m; q.x += dx * m; q.y += dy * m;
      }
      for (const k of ks) {
        for (const o of obst) {
          const cx = Math.max(o[0], Math.min(k.x, o[2])), cy = Math.max(o[1], Math.min(k.y, o[3]));
          const dx = k.x - cx, dy = k.y - cy, d = Math.hypot(dx, dy);
          if (d >= r) continue;
          if (d < 0.01) {
            const e = [k.x - o[0], o[2] - k.x, k.y - o[1], o[3] - k.y], mn = Math.min(...e);
            if (mn === e[0]) k.x = o[0] - r; else if (mn === e[1]) k.x = o[2] + r; else if (mn === e[2]) k.y = o[1] - r; else k.y = o[3] + r;
          } else { k.x += dx / d * (r - d); k.y += dy / d * (r - d); }
        }
        k.x += (k.ax - k.x) * pull; k.y += (k.ay - k.y) * pull;
        k.x = Math.min(W - r, Math.max(r, k.x)); k.y = Math.min(H - r, Math.max(r, k.y));
      }
    }
    for (const k of ks) {
      keyEls[k.key].style.transform = `translate(${k.x}px, ${k.y}px) translate(-50%, -50%)`;
      const dx = k.x - k.ax, dy = k.y - k.ay, d = Math.hypot(dx, dy), L = leadEls[k.key];
      if (d < 9) continue;
      const ex = k.x - dx / d * 15, ey = k.y - dy / d * 15;
      for (const ln of [L.halo, L.ln]) { ln.setAttribute('x1', k.ax.toFixed(1)); ln.setAttribute('y1', k.ay.toFixed(1)); ln.setAttribute('x2', ex.toFixed(1)); ln.setAttribute('y2', ey.toFixed(1)); }
      L.dot.setAttribute('cx', k.ax.toFixed(1)); L.dot.setAttribute('cy', k.ay.toFixed(1));
      L.g.style.display = '';
    }
  }
  const ease = (x) => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  let last = performance.now(), lifeLast = last;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
    if (document.hidden) return;
    if (fly) { const u = Math.min(1, (now - fly.t0) / 800), k = ease(u); gCtl.target.lerpVectors(fly.a, fly.b, k); gCam.position.lerpVectors(fly.pa, fly.pb, k); gDirty = true; if (u >= 1) fly = null; }
    gCtl.update();
    // the planters near the camera are built in full while the view rests, one at a time
    if (garden.whole && (gDirty || lodPending)) {
      const calm = !dragging && !fly && now - lastMove > 160 && now > lodHold;
      const r = garden.whole.update(gCam.position, calm);
      lodPending = r.pending;
      if (r.changed) { gDirty = true; garden.lights.sun.shadow.needsUpdate = true; lodHold = performance.now() + 60; }
    }
    tick(hook.clock ?? now);
    for (const V of VIEWS) stepView(V, dt);
    let lifeDraw = false;
    if (garden.life && lifeAuto && gShown && !lifeStop) {
      lifeAcc += dt; lifeRun += dt;
      lifeEma += (Math.min(500, now - lifeLast) - lifeEma) * 0.05; lifeLast = now;
      if (lifeRun > 4) { if (lifeEma > 160) lifeStop = true; else if (lifeEma > 85) lifeFps = 12; }
      if (lifeAcc >= 1 / lifeFps) { garden.life.step(lifeAcc); lifeAcc = 0; lifeDraw = true; lifeShadow(); }
    } else lifeLast = now;
    if (gDirty) { gDirty = false; drawGarden(); }
    else if (lifeDraw) gR.render(garden.scene, gCam);
    for (const V of VIEWS) if (V.dirty && V.shown && V.pw) { V.dirty = false; renderView(V); if (V === VC) placeKeys(); }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { gDirty = true; for (const V of VIEWS) V.dirty = true; } });
  gCanvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  gCanvas.addEventListener('webglcontextrestored', () => { gDirty = true; garden.lights.sun.shadow.needsUpdate = true; });
  if (dR) {
    dR.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());
    dR.domElement.addEventListener('webglcontextrestored', () => { detail.sun.shadow.needsUpdate = true; for (const V of VIEWS) V.dirty = true; });
  }

  function relabel() {
    labelChoices(); dimText(); setGo(sim.phase === 'run'); fillPlanter(); clockLine();
    for (const V of VIEWS) V.dirty = true;
    gDirty = true;
  }
  onLang(relabel);
  labelChoices();

  resizeGarden(); sizeAll(); viewChanged();
  select(state.sel, false);
  if (gR) { drawGarden(); for (const V of VIEWS) { if (V.pw) { renderView(V); V.dirty = false; } } placeKeys(); loader.hidden = true; }
  requestAnimationFrame(frame);
  // the other planters arrive a moment after the first picture
  if (gR) setTimeout(() => garden.buildRest().then(() => { lodPending = true; gDirty = true; garden.lights.sun.shadow.needsUpdate = true; }, (e) => console.error('whole plan', e)), 0);
  // hooks for automated checks
  Object.assign(hook, { gR, state, sim, select, begin, stopNow, tick, rest, finish, pickLayer, tour, tp, flyToWall, views: { cut: VC, water: VW }, gCam, gCtl, detail, garden, kits, HOME, WHOLE, goView, showCard, closeCard, viewChanged, hit, numAt, lifeStep: (dt) => { if (garden.life) { garden.life.step(dt); lifeShadow(); } }, setDirty: () => { gDirty = true; for (const V of VIEWS) V.dirty = true; }, draw: () => { drawGarden(); for (const V of VIEWS) renderView(V); placeKeys(); } });
  window.__app = hook;
}

const boot = (d) => start(d).catch((e) => {
  console.error(e);
  const l = document.querySelector('#loader'), say = () => { l.textContent = t('sceneFail', { msg: e.message }); };
  l.hidden = false; say(); onLang(say);
});
// the planter this reader looked at last opens again (P02 on a first visit)
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(Object.assign({ sel: readState().planter }, window.claude?.hot?.data ?? {}));
