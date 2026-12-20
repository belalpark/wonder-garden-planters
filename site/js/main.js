// Page logic: two 3D views, the three views of the sheet, selection, the watering run and the numbers beside it.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeTextures, makeMaterials } from './mat.js';
import { makeKit, buildGarden, makeSky, loadSky, FEATURED, DATA } from './garden.js';
import { makeDetail } from './detail.js';
import { simulate, at, wetDepthCm, defaultDuration, DEFAULTS } from './sim.js';
import { toW, WALL_H } from './const.js';
import { makeLayers, LAYERS } from './layers.js';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const fmt = (v, d = 0) => (Math.abs(v) < 0.5 * Math.pow(10, -d) ? 0 : v).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
const TREES = { ginkgo: 'جنكة', birch: 'بتولا بيضاء', maple: 'قيقب', ficus_s: 'فيكس صغير', ficus_m: 'فيكس متوسط', cassia: 'كاسيا مزهرة', themed: 'شجرة تشكيلية' };
const RUN_MS = 6000, AFTER_MS = 2600;
const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const state = { sel: 'P03', tab: 'planter', layer: 'liner', flow: DEFAULTS.flow, intake: DEFAULTS.intake, minutes: {} };
const TABS = ['planter', 'layers', 'water'];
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
  const asked = location.hash.slice(1);
  if (TABS.includes(asked)) state.tab = asked;
  window.claude?.hot?.snapshot?.(() => state);
  const loader = $('#loader'), pause = () => new Promise((r) => setTimeout(r, 0));
  const gCanvas = $('#g'), dCanvas = $('#d'), gardenEl = $('.garden'), cutEl = $('#cut');
  let gR, dR;
  try { gR = makeRenderer(gCanvas, false); dR = makeRenderer(dCanvas, true); }
  catch (e) { loader.textContent = 'تعذّر تشغيل العرض ثلاثي الأبعاد على هذا المتصفح. الأرقام والطبقات ما زالت متاحة في لوحة التفاصيل.'; }
  dR && (dR.localClippingEnabled = true);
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

  const gCam = new THREE.PerspectiveCamera(38, 1, 0.3, 2600), dCam = new THREE.PerspectiveCamera(30, 1, 0.2, 500);
  // The opening view looks in from the entrance side, from the distance that fits the four planters in the pane.
  const HOME = { pos: new THREE.Vector3(23, 13.5, 31), target: new THREE.Vector3(0, 0.9, -0.5), dir: new THREE.Vector3(23, 12.6, 32.5).normalize() };
  const fitPts = [], probe = new THREE.PerspectiveCamera(), fv = new THREE.Vector3();
  for (const k of kits) { const b = k.pl.bb || [Math.min(...k.pl.outer.map((p) => p[0])), Math.min(...k.pl.outer.map((p) => p[1])), Math.max(...k.pl.outer.map((p) => p[0])), Math.max(...k.pl.outer.map((p) => p[1]))]; for (const x of [b[0], b[2]]) for (const y of [b[1], b[3]]) for (const h of [0, 4.6]) fitPts.push(toW([x, y], h)); }
  function fitHome() {
    probe.fov = gCam.fov; probe.aspect = gCam.aspect; probe.near = gCam.near; probe.far = gCam.far; probe.updateProjectionMatrix();
    // a tall pane looks down more steeply; of the views from the entrance side, take the one that fills the pane best
    const elev = THREE.MathUtils.clamp(0.56 - 0.2 * (gCam.aspect - 0.8) / 0.6, 0.36, 0.56), dir = new THREE.Vector3();
    let best = Infinity;
    for (let az = -60; az <= 60; az += 10) {
      const a = az * Math.PI / 180; dir.set(Math.sin(a) * Math.cos(elev), Math.sin(elev), Math.cos(a) * Math.cos(elev));
      let lo = 12, hi = 88;
      for (let i = 0; i < 12; i++) {
        const d = (lo + hi) / 2; probe.position.copy(HOME.target).addScaledVector(dir, d); probe.lookAt(HOME.target); probe.updateMatrixWorld();
        let ok = true; for (const p of fitPts) { fv.copy(p).project(probe); if (Math.abs(fv.x) > 0.95 || fv.y > 0.76 || fv.y < -0.8) { ok = false; break; } }
        if (ok) hi = d; else lo = d;
      }
      if (hi < best - 0.4) { best = hi; HOME.dir.copy(dir); }
    }
    HOME.pos.copy(HOME.target).addScaledVector(HOME.dir, best);
  }
  let atHome = true;
  gCam.position.copy(HOME.pos);
  const gCtl = new OrbitControls(gCam, gCanvas), dCtl = new OrbitControls(dCam, dCanvas);
  gCtl.target.copy(HOME.target);
  for (const c of [gCtl, dCtl]) { c.enableDamping = !still; c.dampingFactor = 0.1; c.zoomToCursor = true; }
  gCtl.minDistance = 3; gCtl.maxDistance = 90; gCtl.maxPolarAngle = Math.PI * 0.49; gCtl.screenSpacePanning = false;
  dCtl.minPolarAngle = 0.2; dCtl.maxPolarAngle = 1.5; dCtl.screenSpacePanning = true;
  let gDirty = true, dDirty = true, fly = null;
  gCtl.addEventListener('change', () => { const t = gCtl.target; if (t.length() > 60) t.setLength(60); t.y = Math.max(0, Math.min(4, t.y)); gDirty = true; });
  dCtl.addEventListener('change', () => { dDirty = true; });
  gCtl.addEventListener('start', () => { fly = null; atHome = false; });

  function resize() {
    for (const [r, cam, box] of [[gR, gCam, gardenEl], [dR, dCam, cutEl]]) {
      const w = box.clientWidth, h = box.clientHeight; if (!r || !w || !h) continue;
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); r.setSize(w, h, false);
      cam.aspect = w / h; cam.updateProjectionMatrix();
    }
    fitHome();
    if (atHome && !fly) { gCam.position.copy(HOME.pos); gCtl.target.copy(HOME.target); gCtl.update(); }
    gDirty = dDirty = true;
  }
  new ResizeObserver(() => { resize(); homeDetail(false); }).observe(cutEl);
  new ResizeObserver(resize).observe(gardenEl);

  function homeDetail(reset = true) {
    const c = detail.current; if (!c) return;
    const aspect = cutEl.clientWidth / Math.max(1, cutEl.clientHeight), az = 0.42 * (c.side || 1), elv = 0.27, t = Math.tan(dCam.fov * Math.PI / 360);
    const dir = c.N.clone().multiplyScalar(-Math.cos(az)).addScaledVector(c.D, Math.sin(az)).multiplyScalar(Math.cos(elv)).add(new THREE.Vector3(0, Math.sin(elv), 0));
    const halfW = (c.sm.w * Math.cos(az) + c.sm.depth * Math.abs(Math.sin(az))) / 2 + 0.35, halfH = 2.15;
    const dist = Math.max(halfW / (t * aspect), halfH / t);
    dCtl.minDistance = 2.2; dCtl.maxDistance = dist * 1.9;
    if (!reset && c.homed) return;
    c.homed = true;
    const target = c.centre.clone(); target.y = 1.2;
    dCam.position.copy(target).addScaledVector(dir, dist); dCtl.target.copy(target); dCtl.update(); dDirty = true;
  }

  const sel = $('#sel');
  for (const k of kits) { const o = el('option', '', 'الحوض ' + k.id); o.value = k.id; sel.append(o); }
  sel.addEventListener('change', () => select(sel.value, true));
  const tags = {}; const tagBox = $('#tags');
  for (const k of kits) { const b = el('button', 'tagbtn', k.id); b.type = 'button'; b.setAttribute('aria-label', 'اعرض تفاصيل الحوض ' + k.id); b.addEventListener('click', () => select(k.id, true)); tagBox.append(b); tags[k.id] = b; }

  const layers = makeLayers({
    figure: $('#persp'), img: $('#persp-img'), mask: $('#persp-mask'), marks: $('#marks'), picker: $('#picker'),
    ev: { img: $('#ev-img'), title: $('#ev-title'), text: $('#ev-text'), src: $('#ev-src') },
    onPick: (k) => { state.layer = k; },
  });
  layers.pick(LAYERS.some((L) => L.key === state.layer) ? state.layer : 'liner');
  const legendEl = $('#legend'), keysEl = $('#keys'), keyEls = {};
  LAYERS.forEach((L, i) => {
    const b = el('button'); b.type = 'button';
    b.append(el('span', 'k num', String(i + 1)), el('span', '', L.legend), el('span', 'go-photo', 'صورة الموقع'));
    b.setAttribute('aria-label', L.legend + '. اعرض صورتها من الموقع');
    b.addEventListener('click', () => { layers.pick(L.key); showTab('layers', true); });
    const li = el('li'); li.append(b); legendEl.append(li);
    keyEls[L.key] = el('span', 'key num', String(i + 1)); keysEl.append(keyEls[L.key]);
  });
  const dimEls = { dGravel: el('span', 'dim num', '70'), dSoil: el('span', 'dim num', '40'), dTotal: el('span', 'dim num', '110') };
  const callSpill = el('span', 'call over', 'الماء يطفح من فوق الحافة'), callWet = el('span', 'call', '');
  keysEl.append(dimEls.dGravel, dimEls.dSoil, dimEls.dTotal, callSpill, callWet);

  const kitOf = (id) => kits.find((k) => k.id === id);
  const minutesOf = (id) => state.minutes[id] ?? defaultDuration(kitOf(id).pl.soilA);
  const params = (id = state.sel) => ({ area: kitOf(id).pl.soilA, minutes: minutesOf(id), flow: state.flow, intake: state.intake, retention: DEFAULTS.retention });

  function fillPlanter() {
    const k = kitOf(state.sel), pl = k.pl;
    $('#tag').textContent = k.id; sel.value = k.id;
    const byType = {}; for (const ti of k.trees) { const t = DATA.trees[ti].type; byType[t] = (byType[t] || 0) + 1; }
    const trees = Object.entries(byType).map(([t, n]) => `${n} ${TREES[t] || t}`).join('، ');
    const baskets = k.supports.reduce((s, o) => s + (o.s.n | 0), 0);
    const facts = [['مساحة التربة', fmt(pl.soilA, 1) + ' م²'], ['محيط الجدار', fmt(pl.perim, 1) + ' م'], ['الأشجار', `${k.trees.length} (${trees})`], ['السلال المعلقة', `${baskets} على ${k.supports.length} حاملاً`]];
    const f = $('#facts'); f.textContent = '';
    for (const [a, b] of facts) { const d = el('div'); d.append(el('dt', '', a), el('dd', '', b)); f.append(d); }
    $('#foot').textContent = 'المساحة والمحيط وعدد الأشجار والحوامل مقروءة من المخطط التنفيذي WG-ASBUILT-00.' + (k.notes.length ? ' ملاحظة: ' + k.notes[0] + '.' : '');
    for (const id of Object.keys(tags)) tags[id].setAttribute('aria-pressed', id === k.id ? 'true' : 'false');
    for (const id of Object.keys(garden.items)) garden.items[id].ring.visible = id === k.id;
    const sMin = $('#s-min'); sMin.value = minutesOf(k.id);
    syncSliders();
  }
  function syncSliders() {
    $('#s-flow').value = state.flow; $('#s-int').value = state.intake;
    $('#o-min').textContent = fmt(minutesOf(state.sel)) + ' دقيقة'; $('#o-flow').textContent = fmt(state.flow) + ' لتر/دقيقة'; $('#o-int').textContent = fmt(state.intake) + ' مم/ساعة';
  }
  const bar = $('#bar'), rows = $('#rows');
  const SERIES = [['soaked', 'تشرّبته التربة', 'var(--soaked)'], ['over', 'طفح من فوق الحافة', 'var(--over)'], ['held', 'بقي على السطح', 'var(--held)']];
  const segs = {}, cells = {};
  for (const [key, name, col] of SERIES) {
    segs[key] = el('span'); segs[key].style.background = col; bar.append(segs[key]);
    const li = el('li'), sw = el('span', 'sw'), nm = el('div', '', name), sm = el('small'), amt = el('span', 'amt num'), pct = el('span', 'pct num');
    sw.style.background = col; nm.append(sm); li.append(sw, nm, amt, pct); rows.append(li); cells[key] = { amt, pct, sm };
  }
  { const li = el('li'), nm = el('div', '', 'مرّ من المشمع'); nm.append(el('small', '', 'فرضية هذا السيناريو: المشمع سليم')); li.append(el('span', 'sw none'), nm, el('span', 'amt num', '0 لتر'), el('span', 'pct num', '0%')); rows.append(li); }

  function showNumbers(v, run) {
    const tot = Math.max(1e-6, v.applied);
    for (const [key] of SERIES) {
      segs[key].style.flexGrow = String(Math.max(0, v[key]) / tot); segs[key].title = `${fmt(v[key])} لتر`;
      cells[key].amt.textContent = fmt(v[key]) + ' لتر'; cells[key].pct.textContent = fmt(100 * v[key] / tot) + '%';
    }
    cells.over.sm.textContent = run.end.overHigh < 0.5 ? 'لا طفح بهذه الافتراضات' : `المدى عند نهاية الري: ${fmt(run.end.overLow)} إلى ${fmt(run.end.overHigh)} لتر`;
    cells.held.sm.textContent = 'تتشربه التربة بعد إيقاف الري';
    cells.soaked.sm.textContent = `عمق البلل نحو ${fmt(v.wetDepth, 1)} سم`;
  }
  function showLead(run, p) {
    const lead = $('#lead'); lead.textContent = '';
    const N = (t) => el('span', 'num', t);
    lead.append('في رية مدتها ', N(fmt(p.minutes)), ' دقيقة يصب الخرطوم ', N(fmt(run.end.applied)), ' لتراً. ');
    if (run.end.overHigh < 0.5) lead.append('بهذه الافتراضات تتشرب التربة الماء كله ولا يطفح شيء. ');
    else lead.append('بهذه الافتراضات يطفح من فوق الحافة نحو ', N(fmt(run.end.over)), ' لتراً، والباقي تتشربه التربة أو يبقى على سطحها. ');
    lead.append('أقصى ما يتشربه سطح الحوض كله ', N(fmt(run.intakeCapacity)), ' لتر في الدقيقة، والخرطوم يصب ', N(fmt(p.flow)), '.');
  }

  const sim = { phase: 'idle', t0: 0, run: null, p: null, xStop: 0, x: 0 };
  const go = $('#go'), clock = $('#clock'), prog = $('#prog');
  const valuesAt = (run, p, x) => {
    const xa = Math.min(x, run.tStop), wetArea = Math.max(DEFAULTS.footprint, at(run, 'wetArea', xa));
    const soaked = at(run, 'soaked', x), held = at(run, 'held', x), over = at(run, 'over', x);
    return { applied: p.flow * xa, soaked, held, over, wetArea, wetDepth: wetDepthCm(soaked, wetArea), overRate: x <= run.tStop ? at(run, 'overRate', x) : 0 };
  };
  function drawWater(v, p, on, time) {
    detail.water({ on, eye: dCam.position, wetFrac: v.applied > 0 ? v.wetArea / p.area : 0, heldK: Math.min(1, v.held / (DEFAULTS.retention * v.wetArea)), spillK: on ? Math.pow(Math.min(1, v.overRate / (0.3 * p.flow)), 0.6) : 0, over: v.over, wetDepth: v.applied > 0 ? v.wetDepth : 0, time });
    callSpill.classList.toggle('on', v.over > 0.5);
    callWet.textContent = `عمق البلل نحو ${fmt(v.wetDepth, 1)} سم`; callWet.classList.toggle('on', v.applied > 0 && v.wetDepth > 0.05);
    dDirty = true;
  }
  function rest() {     // numbers of the full run, nothing wet in the picture
    const p = params(), run = simulate(p);
    sim.phase = 'idle'; sim.run = run; sim.p = p;
    go.textContent = 'ري'; go.dataset.on = '0'; prog.style.width = '0'; prog.className = '';
    clock.textContent = ''; clock.append('6 ثوانٍ هنا تساوي ', Object.assign(el('strong', 'num', fmt(p.minutes)), {}), ' دقيقة ري، المدة المفترضة لهذا الحوض.');
    showLead(run, p); showNumbers(Object.assign(valuesAt(run, p, run.tStop), {}), run);
    drawWater({ applied: 0, soaked: 0, held: 0, over: 0, wetArea: 1, wetDepth: 0, overRate: 0 }, p, false, 0);
  }
  function begin(now) {
    const p = params(), run = simulate(p);
    Object.assign(sim, { phase: 'run', t0: now, run, p, xStop: p.minutes });
    go.textContent = 'إيقاف الري'; go.dataset.on = '1'; prog.className = '';
    showLead(run, p);
    if (still) { finish(now); }
  }
  function stopNow(now) {      // the hose is shut at the current minute
    const x = sim.x, p = sim.p, run = simulate(Object.assign({}, p, { stopAt: Math.max(0.05, x) }));
    Object.assign(sim, { phase: 'after', t0: now, run, xStop: run.tStop });
    go.textContent = 'ري'; go.dataset.on = '0'; showLead(run, Object.assign({}, p, { minutes: run.tStop }));
  }
  function finish() {
    const { run, p } = sim; sim.phase = 'done';
    const v = valuesAt(run, p, run.tStop + p.minutes * 0.5);
    showNumbers(v, run); drawWater(v, p, false, 0);
    go.textContent = 'ري'; go.dataset.on = '0'; prog.style.width = '100%'; prog.className = 'after';
    clock.textContent = ''; clock.append('انتهت الرية: ', el('strong', 'num', fmt(run.tStop, run.tStop < 10 ? 1 : 0)), ' دقيقة ري، وهذا ما بقي بعدها.');
  }
  function tick(now) {
    if (sim.phase === 'run') {
      const u = Math.min(1, (now - sim.t0) / RUN_MS), x = u * sim.p.minutes; sim.x = x;
      const v = valuesAt(sim.run, sim.p, x); showNumbers(v, sim.run); drawWater(v, sim.p, true, (now - sim.t0) / 1000);
      prog.style.width = (u * 100) + '%';
      clock.textContent = ''; clock.append('الدقيقة ', el('strong', 'num', fmt(x, sim.p.minutes < 10 ? 1 : 0)), ' من ', el('strong', 'num', fmt(sim.p.minutes)), '. الري جارٍ.');
      if (u >= 1) { Object.assign(sim, { phase: 'after', t0: now }); go.textContent = 'ري'; go.dataset.on = '0'; }
    } else if (sim.phase === 'after') {
      const u = Math.min(1, (now - sim.t0) / AFTER_MS), x = sim.xStop + u * sim.p.minutes * 0.5;
      const v = valuesAt(sim.run, sim.p, x); showNumbers(v, sim.run); drawWater(v, sim.p, false, (now - sim.t0) / 1000);
      prog.className = 'after';
      clock.textContent = ''; clock.append('توقف الري عند الدقيقة ', el('strong', 'num', fmt(sim.xStop, sim.xStop < 10 ? 1 : 0)), '. السطح يتشرب ما بقي عليه.');
      if (u >= 1) finish();
    }
  }
  go.addEventListener('click', () => { const now = performance.now(); if (sim.phase === 'run') stopNow(now); else begin(now); });
  $('#s-min').addEventListener('input', (e) => { state.minutes[state.sel] = +e.target.value; syncSliders(); rest(); });
  $('#s-flow').addEventListener('input', (e) => { state.flow = +e.target.value; syncSliders(); rest(); });
  $('#s-int').addEventListener('input', (e) => { state.intake = +e.target.value; syncSliders(); rest(); });

  // The cut sample is one canvas: it moves between the planter view and the watering view.
  const tabBtns = {}, views = {}, sheetEl = $('#sheet'), tabsEl = $('.tabs');
  for (const t of TABS) { tabBtns[t] = $('#t-' + t); views[t] = $('#v-' + t); tabBtns[t].addEventListener('click', () => showTab(t)); }
  function showTab(t, focus) {
    if (!TABS.includes(t)) return;
    state.tab = t;
    for (const x of TABS) { const on = x === t; tabBtns[x].setAttribute('aria-selected', on ? 'true' : 'false'); tabBtns[x].tabIndex = on ? 0 : -1; views[x].hidden = !on; }
    if (t !== 'layers') { const stage = $('#stage-' + t); if (cutEl.parentNode !== stage) stage.append(cutEl); cutEl.dataset.mode = t; }
    if (focus) tabBtns[t].focus({ preventScroll: true });
    if (sheetEl.scrollTop > tabsEl.offsetTop) sheetEl.scrollTop = tabsEl.offsetTop;
    try { history.replaceState(null, '', t === 'planter' ? location.pathname + location.search : '#' + t); } catch (e) { /* a sandboxed frame may refuse; the tab still changes */ }
    dDirty = true; layers.redraw();
  }
  new ResizeObserver(() => sheetEl.style.setProperty('--tabs-h', tabsEl.offsetHeight + 'px')).observe(tabsEl);
  tabsEl.addEventListener('keydown', (e) => {
    const i = TABS.indexOf(state.tab), j = { ArrowLeft: i + 1, ArrowRight: i + 2, Home: 0, End: 2 }[e.key];
    if (j === undefined) return;
    e.preventDefault(); showTab(TABS[j % 3], true);
  });

  function select(id, move) {
    if (!FEATURED.includes(id)) return;
    state.sel = id;
    detail.show(id); homeDetail(true);
    if (dR) detail.sun.shadow.needsUpdate = true;
    fillPlanter(); rest();
    if (move) {
      const k = kitOf(id), to = toW(k.pl.cen, 0.9), off = gCam.position.clone().sub(gCtl.target);
      const want = Math.min(off.length(), 30);
      off.setLength(Math.max(16, want));
      atHome = false;
      if (still) { gCtl.target.copy(to); gCam.position.copy(to).add(off); gCtl.update(); }
      else fly = { t0: performance.now(), a: gCtl.target.clone(), b: to, pa: gCam.position.clone(), pb: to.clone().add(off) };
    }
    gDirty = dDirty = true;
  }
  $('#home').addEventListener('click', () => {
    atHome = true;
    if (still) { gCtl.target.copy(HOME.target); gCam.position.copy(HOME.pos); gCtl.update(); gDirty = true; }
    else fly = { t0: performance.now(), a: gCtl.target.clone(), b: HOME.target.clone(), pa: gCam.position.clone(), pb: HOME.pos.clone() };
  });

  // picking in the garden
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const hit = (cx, cy) => { const r = gCanvas.getBoundingClientRect(); ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, gCam); const h = ray.intersectObjects(garden.pick, false); return h.length ? h[0].object.userData.id : null; };
  let down = null, lastHover = 0;
  gCanvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  gCanvas.addEventListener('pointerup', (e) => { if (!down) return; const m = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t; down = null; if (m < 8 && dt < 700) { const id = hit(e.clientX, e.clientY); if (id) select(id, false); } });
  gCanvas.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || e.buttons) return; const now = performance.now(); if (now - lastHover < 60) return; lastHover = now; gCanvas.style.cursor = hit(e.clientX, e.clientY) ? 'pointer' : 'grab'; });

  const v3 = new THREE.Vector3();
  const place = (node, p, cam, box, show = true) => {
    v3.copy(p).project(cam);
    const ok = show && v3.z < 1 && v3.z > -1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05;
    node.style.display = ok ? '' : 'none';
    if (ok) node.style.transform = `translate(${(v3.x * 0.5 + 0.5) * box.clientWidth}px, ${(-v3.y * 0.5 + 0.5) * box.clientHeight}px) translate(-50%, ${node.classList.contains('call') ? '-125%' : '-50%'})`;
  };
  const tagAt = {}; for (const k of kits) tagAt[k.id] = toW(k.pl.rep, WALL_H + 2.6);
  function drawGarden() {
    if (!gR) return;
    gR.render(garden.scene, gCam);
    for (const k of kits) place(tags[k.id], tagAt[k.id], gCam, gardenEl);
  }
  function drawDetail() {
    const c = detail.current; if (!c) return;
    if (dR) dR.render(detail.scene, dCam);
    const A = c.anchors, front = v3.copy(dCam.position).sub(c.centre).dot(c.N) < -0.4;
    for (const key of Object.keys(keyEls)) { if (A[key]) place(keyEls[key], A[key], dCam, cutEl, front); else keyEls[key].style.display = 'none'; }
    for (const key of Object.keys(dimEls)) { if (A[key]) place(dimEls[key], A[key], dCam, cutEl, front); else dimEls[key].style.display = 'none'; }
    place(callSpill, A.spill, dCam, cutEl); place(callWet, A.wet || A.spill, dCam, cutEl, front);
  }
  const ease = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    if (fly) { const u = Math.min(1, (now - fly.t0) / 800), k = ease(u); gCtl.target.lerpVectors(fly.a, fly.b, k); gCam.position.lerpVectors(fly.pa, fly.pb, k); gDirty = true; if (u >= 1) fly = null; }
    gCtl.update(); dCtl.update();
    tick(hook.clock ?? now);
    if (gDirty) { gDirty = false; drawGarden(); }
    if (dDirty && cutEl.clientWidth) { dDirty = false; drawDetail(); }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) gDirty = dDirty = true; });
  for (const c of [gCanvas, dCanvas]) { c.addEventListener('webglcontextlost', (e) => e.preventDefault()); c.addEventListener('webglcontextrestored', () => { gDirty = dDirty = true; garden.lights.sun.shadow.needsUpdate = true; detail.sun.shadow.needsUpdate = true; }); }

  showTab(state.tab);
  resize();
  select(state.sel, false);
  if (gR) { drawGarden(); drawDetail(); loader.hidden = true; }
  requestAnimationFrame(frame);
  // hooks for automated checks
  Object.assign(hook, { state, sim, select, begin, stopNow, tick, rest, finish, tab: showTab, layers, gCam, dCam, gCtl, dCtl, draw: () => { drawGarden(); drawDetail(); }, detail, garden, kits, setDirty: () => { gDirty = dDirty = true; } });
  window.__app = hook;
}

const boot = (d) => start(d).catch((e) => { console.error(e); const l = document.querySelector('#loader'); l.hidden = false; l.textContent = 'تعذّر تجهيز المشهد: ' + e.message; });
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data ?? {});
