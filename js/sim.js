// Surface water balance for one hand-watering of a planter. A simple bucket model that drives the irrigation
// animation (how fast the surface floods and how much runs over the rim). Units: litres, minutes, m2, mm (1 mm over 1 m2 = 1 litre).
//
//   applied      = hose flow x time
//   intake       = soil intake rate x wetted area (never more than the water available)
//   held on top  = retention depth x wetted area (soil is flush with the cap, so this is only what the
//                  foliage and surface roughness hold)
//   over the rim = whatever is left
//   through the liner = 0 : the single scenario the page presents (liner intact)
//
// How far the water spreads before it reaches the rim is not known, so two bounds are run:
//   'rim' : the hose covers the planter once at an even pace and the surplus of the strip being watered
//           goes straight over the rim (upper bound on the overflow)
//   'tub' : the water spreads over the whole surface before any of it spills (lower bound)
// The animation follows the mean of the two.

// Watering time, hose flow and intake rate are the fixed values AITCO set for the page (20-12-2026, 11:18 pm);
// the page shows them and nothing else of the calculation.
export const DEFAULTS = {
  flow: 40,        // hose flow, L/min (AITCO)
  intake: 25,      // soil intake rate, mm/h (AITCO; within FAO's sandy loam range of 20-30 mm/h)
  retention: 3,    // water held on the surface before it runs, mm (assumed; freeboard is 0 as built)
  minutes: 10,     // watering time of one planter, minutes (AITCO)
  porosity: 0.25,  // air-filled pore space the water front fills, fraction (assumed, for the wet depth only)
  footprint: 1,    // area the shower head wets at once, m2 (assumed)
};

// The same watering time for every planter until each is measured on site.
export function defaultDuration() {
  return DEFAULTS.minutes;
}

const N = 600;

// One bound. params: {area, minutes, flow, intake, retention, stopAt?}; stopAt in minutes (<= minutes).
// Samples are taken on a fixed grid of N steps over `minutes`, then N more steps of soaking after the stop.
export function simulateBound(params, mode) {
  const A = params.area, T = params.minutes, Q = params.flow;
  const f = params.intake / 60;             // mm/min
  const d = params.retention;
  const tStop = Math.min(T, params.stopAt ?? T);
  const dt = T / N;
  const t = [], applied = [], soaked = [], held = [], over = [], overRate = [], wetArea = [];
  let Vs = 0, Vi = 0, Vo = 0, Aw = 0;
  const push = (time, rate) => { t.push(time); applied.push(Q * Math.min(time, tStop)); soaked.push(Vi); held.push(Vs); over.push(Vo); overRate.push(rate); wetArea.push(Aw); };
  push(0, 0);
  for (let i = 1; i <= 2 * N; i++) {
    const time = i * dt;
    const on = time <= tStop + 1e-9;
    if (on) {
      Aw = mode === 'tub' ? A : Math.min(A, Math.max(DEFAULTS.footprint, A * time / T));
      Vs += Q * dt;
    }
    const inf = Math.min(Vs, f * Aw * dt);
    Vs -= inf; Vi += inf;
    let spill = 0;
    if (on) { const cap = d * Aw; if (Vs > cap) { spill = Vs - cap; Vo += spill; Vs = cap; } }
    push(time, spill / dt);
  }
  return { t, applied, soaked, held, over, overRate, wetArea, tStop };
}

// Both bounds and their mean, on the same time grid.
export function simulate(params) {
  const hi = simulateBound(params, 'rim'), lo = simulateBound(params, 'tub');
  const mean = (k) => hi[k].map((v, i) => (v + lo[k][i]) / 2);
  const run = { t: hi.t, tStop: hi.tStop, applied: hi.applied, soaked: mean('soaked'), held: mean('held'), over: mean('over'), overRate: mean('overRate'), wetArea: hi.wetArea, hi, lo };
  let iStop = 0;
  while (iStop < run.t.length - 1 && run.t[iStop + 1] <= run.tStop + 1e-9) iStop++;
  run.iStop = iStop;
  run.total = params.flow * run.tStop;
  run.end = { applied: run.total, soaked: run.soaked[iStop], held: run.held[iStop], over: run.over[iStop], overLow: lo.over[iStop], overHigh: hi.over[iStop] };
  run.depthApplied = params.area > 0 ? run.total / params.area : 0;   // mm over the whole planter
  run.intakeCapacity = (params.intake / 60) * params.area;             // L/min if the whole surface were taking water
  const k = run.over.findIndex((v) => v > 0.5);
  run.firstSpill = k < 0 ? null : run.t[k];
  return run;
}

// Linear interpolation of a series at time x (minutes).
export function at(run, key, x) {
  const t = run.t, v = run[key];
  if (x <= 0) return v[0];
  if (x >= t[t.length - 1]) return v[v.length - 1];
  let lo = 0, hi = t.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m] <= x) lo = m; else hi = m; }
  const k = (x - t[lo]) / (t[hi] - t[lo] || 1);
  return v[lo] + (v[hi] - v[lo]) * k;
}

// Depth of the wet front below the soil surface, cm, for a soaked volume over a wetted area.
export function wetDepthCm(soakedL, wetAreaM2) {
  if (wetAreaM2 <= 0) return 0;
  return (soakedL / wetAreaM2 / DEFAULTS.porosity) / 10;
}
