import assert from 'node:assert/strict';
import { simulate, simulateBound, at, defaultDuration, wetDepthCm, DEFAULTS } from '../site/js/sim.js';
// P03 with a 17-minute watering (the earlier default), checked by hand below
const A = 110.6, T = 17, Q = 60, f = 25, d = 3;
const P = { area: A, minutes: T, flow: Q, intake: f, retention: d };
const r = simulate(P);
const applied = Q * T;                                   // 1020 L
// independent hand calculation of the two bounds
// rim: soaked = f*A*T/2 = (25/60)*110.6*17/2 = 391.7 L (never water-limited); the rest spills except what is held
const soakRim = (f / 60) * A * T / 2;
// tub: whole surface takes (25/60)*110.6 = 46.08 L/min < 60, surplus 13.92 L/min for 17 min = 236.6 L < retention 3*110.6 = 331.8 -> no spill
const surplusTub = (Q - (f / 60) * A) * T;
console.log('applied', applied, '| mean soaked', r.end.soaked.toFixed(1), 'held', r.end.held.toFixed(1), 'over', r.end.over.toFixed(1), 'range', r.end.overLow.toFixed(1), r.end.overHigh.toFixed(1), '| first spill', r.firstSpill, '| depth mm', r.depthApplied.toFixed(2), '| capacity L/min', r.intakeCapacity.toFixed(1));
for (const b of [r.hi, r.lo]) for (let i = 0; i < b.t.length; i++) assert.ok(Math.abs(b.applied[i] - b.soaked[i] - b.held[i] - b.over[i]) < 1e-6, 'mass balance');
for (let i = 0; i < r.t.length; i++) assert.ok(Math.abs(r.applied[i] - r.soaked[i] - r.held[i] - r.over[i]) < 1e-6, 'mean mass balance');
assert.ok(Math.abs(r.hi.soaked[r.iStop] - soakRim) < 3, 'rim bound soaked = f*A*T/2');
assert.ok(surplusTub < d * A && r.end.overLow === 0, 'tub bound: no spill for P03 defaults');
assert.ok(Math.abs(r.lo.held[r.iStop] - surplusTub) < 1, 'tub bound: surplus held on the surface');
assert.ok(r.end.overHigh > 250 && r.end.overHigh < 330);
assert.ok(Math.abs(r.end.over - (r.end.overLow + r.end.overHigh) / 2) < 1e-9);
assert.ok(Math.abs(r.t[r.iStop] - T) < 1e-9);
// after the hose stops nothing new spills and the held water soaks in
assert.equal(r.over[r.over.length - 1], r.end.over);
assert.ok(r.held[r.held.length - 1] < r.end.held);
// a very permeable soil: no spill in either bound
const r2 = simulate({ ...P, intake: 600 });
assert.equal(r2.end.overLow, 0);
assert.ok(r2.end.overHigh < 0.02 * r2.end.applied, 'rim bound nearly dry on very open soil: ' + r2.end.overHigh);
// small planter: both bounds spill (hand calc for tub: 60*6 - (25/60)*39.4*6 - 3*39.4 = 360 - 98.5 - 118.2 = 143.3 L)
const s = simulate({ area: 39.4, minutes: 6, flow: 60, intake: 25, retention: 3 });
assert.ok(Math.abs(s.end.overLow - 143.3) < 1.5, 'tub bound small planter ' + s.end.overLow);
// stopping early applies less water
const r3 = simulate({ ...P, stopAt: 5 });
assert.ok(Math.abs(r3.end.applied - 300) < 1e-6);
assert.ok(Math.abs(at(r, 'applied', 8.5) - 510) < 0.5);
console.log('wet depth cm', wetDepthCm(r.end.soaked, A).toFixed(2));
// the fixed values on the page (AITCO, 20-12-2026): 10 minutes, 40 L/min, 25 mm/h. Hand calculations:
assert.deepEqual([defaultDuration(), DEFAULTS.flow, DEFAULTS.intake, DEFAULTS.retention], [10, 40, 25, 3]);
const fixed = (area) => simulate({ area, minutes: defaultDuration(), flow: DEFAULTS.flow, intake: DEFAULTS.intake, retention: DEFAULTS.retention });
// P02, 39.4 m2: tub = (40 - 25/60*39.4)*10 - 3*39.4 = 235.8 - 118.2 = 117.6 L; rim = 400 - 25/60*39.4*10/2 - 3*39.4 = 400 - 82.1 - 118.2 = 199.7 L
const p02 = fixed(39.4);
assert.equal(p02.end.applied, 400);
assert.ok(Math.abs(p02.end.overLow - 117.6) < 1.5, 'P02 tub bound ' + p02.end.overLow);
assert.ok(Math.abs(p02.end.overHigh - 199.7) < 3, 'P02 rim bound ' + p02.end.overHigh);
// P03, 110.6 m2: the whole surface takes 25/60*110.6 = 46.1 L/min, more than the hose gives, so the tub bound is dry
const p03 = fixed(110.6);
assert.equal(p03.end.overLow, 0, 'P03 tub bound');
assert.ok(p03.end.overHigh < 10, 'P03 rim bound small: ' + p03.end.overHigh);
for (const a of [39.4, 48.5, 110.6, 120.5]) { const q = fixed(a); console.log('A', a, 'applied', q.end.applied, 'over mean', q.end.over.toFixed(0), 'range', q.end.overLow.toFixed(0), '-', q.end.overHigh.toFixed(0), 'soaked', q.end.soaked.toFixed(0), 'held', q.end.held.toFixed(0)); }
console.log('sim tests passed');
