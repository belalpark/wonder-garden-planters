// The 3D parts of the page: the garden plan with the numbered points on P01, the cut through the chosen planter
// (first section) and the irrigation scene (third section). The two planter views share one WebGL renderer that draws off screen; each
// picture is copied to the view's own canvas, so the page keeps two WebGL contexts as before. Both planter views
// turn only about a vertical axis at a fixed height: a sideways drag turns them, an up or down swipe scrolls.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeTextures, makeMaterials } from './mat.js';
import { makeKit, buildGarden, makeSky, loadSky, FEATURED } from './garden.js';
import { makeDetail } from './detail.js';
import { simulate, at, wetDepthCm, defaultDuration, DEFAULTS } from './sim.js';
import { toW, WALL_H } from './const.js';
import { LAYERS, layerButton } from './layers.js';
import { t, fmt, onLang } from './i18n.js';
import { photo1, still, go as goTo, layers2 } from './page.js';
import { makeTour, placePoints, TOUR_PLANTER, POINTS } from './tour.js';
import { readState, saveState } from './store.js';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const RUN_MS = 6000, AFTER_MS = 2600;
const TURN_S = 50;             // one full turn of the irrigation scene while it waits, in seconds
const Y = new THREE.Vector3(0, 1, 0);
const wrap = (a) => a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI));

// P02 opens the page: with the fixed watering values its overflow is clear (AITCO chose it, 20-12-2026)
const state = { sel: 'P02', layer: 'wall' };
const hook = { clock: null };   // automated checks set hook.clock to hold the watering run at one moment

function makeRenderer(canvas, alpha) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, powerPreference: 'high-performance' });
  r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.0;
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
  try { gR = makeRenderer(gCanvas, false); dR = makeRenderer(document.createElement('canvas'), true); }
  catch (e) { loader.textContent = t('glFail'); }
  if (dR) { dR.localClippingEnabled = true; dR.setPixelRatio(1); }
  const small = Math.min(screen.width, screen.height) < 700 || (navigator.deviceMemory && navigator.deviceMemory <= 4);

  await pause();
  const T = makeTextures();
  await pause();
  const M = makeMaterials(T);
  const kits = [];
  for (const id of FEATURED) { kits.push(makeKit(id)); await pause(); }
  loadSky(small, () => hook.setDirty && hook.setDirty());
  const garden = buildGarden(kits, M, { shadow: small ? 2048 : 4096 });
  await pause();
  const detail = makeDetail(kits, T);
  for (const [r, sc] of [[gR, garden.scene], [dR, detail.scene]]) {
    if (!r) continue;
    const pm = new THREE.PMREMGenerator(r), es = new THREE.Scene(); es.add(makeSky());
    sc.environment = pm.fromScene(es, 0, 1, 2500).texture; sc.environmentIntensity = sc === garden.scene ? 0.7 : 0.85; pm.dispose();
  }

  // ---------------- the garden ----------------
  const gCam = new THREE.PerspectiveCamera(38, 1, 0.3, 2600);
  // The opening view looks in from the entrance side, from the distance that fits the four planters in the pane.
  const HOME = { pos: new THREE.Vector3(23, 13.5, 31), target: new THREE.Vector3(0, 0.9, -0.5), dir: new THREE.Vector3(23, 12.6, 32.5).normalize() };
  const fitPts = [], probe = new THREE.PerspectiveCamera(), fv = new THREE.Vector3();
  for (const k of kits) { const b = k.pl.bb || [Math.min(...k.pl.outer.map((p) => p[0])), Math.min(...k.pl.outer.map((p) => p[1])), Math.max(...k.pl.outer.map((p) => p[0])), Math.max(...k.pl.outer.map((p) => p[1]))]; for (const x of [b[0], b[2]]) for (const y of [b[1], b[3]]) for (const h of [0, 4.6]) fitPts.push(toW([x, y], h)); }
  function fitHome() {
    probe.fov = gCam.fov; probe.aspect = gCam.aspect; probe.near = gCam.near; probe.far = gCam.far; probe.updateProjectionMatrix();
    // a tall pane looks down more steeply; of the views from the entrance side, take the one that fills the pane best
    const elev = THREE.MathUtils.clamp(0.56 - 0.2 * (gCam.aspect - 0.8) / 0.6, 0.36, 0.56), dir = new THREE.Vector3();
    const dashRow = $('#dash-row'), low = -0.8 + 2 * (dashRow ? dashRow.offsetHeight : 0) / Math.max(1, gardenEl.clientHeight);   // clear of the footer
    let best = Infinity;
    for (let az = -60; az <= 60; az += 10) {
      const a = az * Math.PI / 180; dir.set(Math.sin(a) * Math.cos(elev), Math.sin(elev), Math.cos(a) * Math.cos(elev));
      let lo = 12, hi = 88;
      for (let i = 0; i < 12; i++) {
        const d = (lo + hi) / 2; probe.position.copy(HOME.target).addScaledVector(dir, d); probe.lookAt(HOME.target); probe.updateMatrixWorld();
        let ok = true; for (const p of fitPts) { fv.copy(p).project(probe); if (Math.abs(fv.x) > 0.95 || fv.y > 0.76 || fv.y < low) { ok = false; break; } }
        if (ok) hi = d; else lo = d;
      }
      if (hi < best - 0.4) { best = hi; HOME.dir.copy(dir); }
    }
    HOME.pos.copy(HOME.target).addScaledVector(HOME.dir, best);
  }
  let atHome = true;
  gCam.position.copy(HOME.pos);
  const gCtl = new OrbitControls(gCam, gCanvas);
  gCtl.target.copy(HOME.target);
  gCtl.enableDamping = !still; gCtl.dampingFactor = 0.1; gCtl.zoomToCursor = true;
  gCtl.minDistance = 3; gCtl.maxDistance = 90; gCtl.maxPolarAngle = Math.PI * 0.49; gCtl.screenSpacePanning = false;
  // moving the map: hold the wheel (middle button) down and drag; the right button and Shift + drag still work
  gCtl.mouseButtons.MIDDLE = THREE.MOUSE.PAN;
  gCanvas.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });   // no autoscroll on Windows
  gCanvas.addEventListener('auxclick', (e) => { if (e.button === 1) e.preventDefault(); });
  let gDirty = true, fly = null;
  gCtl.addEventListener('change', () => { const tg = gCtl.target; if (tg.length() > 60) tg.setLength(60); tg.y = Math.max(0, Math.min(4, tg.y)); gDirty = true; });
  gCtl.addEventListener('start', () => { fly = null; atHome = false; });
  function resizeGarden() {
    const w = gardenEl.clientWidth, h = gardenEl.clientHeight; if (!gR || !w || !h) return;
    gR.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); gR.setSize(w, h, false);
    gCam.aspect = w / h; gCam.updateProjectionMatrix();
    fitHome();
    if (atHome && !fly) { gCam.position.copy(HOME.pos); gCtl.target.copy(HOME.target); gCtl.update(); }
    gDirty = true;
  }
  new ResizeObserver(resizeGarden).observe(gardenEl);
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
      atHome = false;
      if (still) { gCtl.target.copy(to); gCam.position.copy(to).add(off); gCtl.update(); }
      else fly = { t0: performance.now(), a: gCtl.target.clone(), b: to, pa: gCam.position.clone(), pb: to.clone().add(off) };
    }
    gDirty = true;
  }
  $('#home').addEventListener('click', () => {
    atHome = true;
    if (still) { gCtl.target.copy(HOME.target); gCam.position.copy(HOME.pos); gCtl.update(); gDirty = true; }
    else fly = { t0: performance.now(), a: gCtl.target.clone(), b: HOME.target.clone(), pa: gCam.position.clone(), pb: HOME.pos.clone() };
  });

  // ---------------- numbered points on P01: a star from afar, five numbers near its front wall ----------------
  const tourKit = kitOf(TOUR_PLANTER), mobileQ = window.matchMedia('(max-aspect-ratio: 1/1), (max-width: 760px), (max-height: 520px)');
  const tp = tourKit ? placePoints(tourKit.pl, new THREE.Vector3(23, 0, 32.5)) : null;
  const nearWall = () => !!tp && gCam.position.distanceTo(tp.mid) < 19;
  function flyToWall() {
    if (!tp) return;
    const tg = tp.mid.clone(); tg.y = 0.7;
    const pos = tg.clone().addScaledVector(tp.normal, 7.2).addScaledVector(tp.tangent, 1.4); pos.y = 3.2;
    atHome = false;
    if (still) { gCtl.target.copy(tg); gCam.position.copy(pos); gCtl.update(); gDirty = true; }
    else fly = { t0: performance.now(), a: gCtl.target.clone(), b: tg, pa: gCam.position.clone(), pb: pos };
  }
  const tour = tp ? makeTour({
    box: $('#hots'), card: $('#hcard'),
    onOpen: () => { if (!nearWall()) flyToWall(); gDirty = true; },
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
  const hit = (cx, cy) => { const r = gCanvas.getBoundingClientRect(); ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, gCam); const h = ray.intersectObjects(garden.pick, false); return h.length ? h[0].object.userData.id : null; };
  let down = null, lastHover = 0;
  gCanvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), b: e.button }; });
  gCanvas.addEventListener('pointerup', (e) => { if (!down) return; const m = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t, b = down.b; down = null; if (b === 0 && m < 8 && dt < 700) { const id = hit(e.clientX, e.clientY); if (id) select(id, false); } });
  gCanvas.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || e.buttons) return; const now = performance.now(); if (now - lastHover < 60) return; lastHover = now; gCanvas.style.cursor = hit(e.clientX, e.clientY) ? 'pointer' : 'grab'; });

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
  function drawGarden() {
    if (!gR) return;
    gR.render(garden.scene, gCam);
    for (const k of kits) place(tags[k.id], tagAt[k.id], gCam, gardenEl, true, true);
    if (tour) {
      const near = nearWall(), front = v3.copy(gCam.position).sub(tp.mid).dot(tp.normal) > 0;
      place(tour.star, tp.star, gCam, gardenEl, !near, true);
      for (const P of POINTS) place(tour.btns[P.key], tp.pos[P.key], gCam, gardenEl, near && (front || P.key === 'top'));
      hintEl.textContent = t(near ? 'hintNear' : 'hint');
    }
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
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
    if (document.hidden) return;
    if (fly) { const u = Math.min(1, (now - fly.t0) / 800), k = ease(u); gCtl.target.lerpVectors(fly.a, fly.b, k); gCam.position.lerpVectors(fly.pa, fly.pb, k); gDirty = true; if (u >= 1) fly = null; }
    gCtl.update();
    tick(hook.clock ?? now);
    for (const V of VIEWS) stepView(V, dt);
    if (gDirty) { gDirty = false; drawGarden(); }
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

  resizeGarden(); sizeAll();
  select(state.sel, false);
  if (gR) { drawGarden(); for (const V of VIEWS) { if (V.pw) { renderView(V); V.dirty = false; } } placeKeys(); loader.hidden = true; }
  requestAnimationFrame(frame);
  // hooks for automated checks
  Object.assign(hook, { state, sim, select, begin, stopNow, tick, rest, finish, pickLayer, tour, tp, flyToWall, views: { cut: VC, water: VW }, gCam, gCtl, detail, garden, kits, setDirty: () => { gDirty = true; for (const V of VIEWS) V.dirty = true; }, draw: () => { drawGarden(); for (const V of VIEWS) renderView(V); placeKeys(); } });
  window.__app = hook;
}

const boot = (d) => start(d).catch((e) => {
  console.error(e);
  const l = document.querySelector('#loader'), say = () => { l.textContent = t('sceneFail', { msg: e.message }); };
  l.hidden = false; say(); onLang(say);
});
// the planter this reader looked at last opens again (P02 on a first visit)
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(Object.assign({ sel: readState().planter }, window.claude?.hot?.data ?? {}));
