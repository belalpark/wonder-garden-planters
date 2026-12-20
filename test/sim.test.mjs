import assert from 'node:assert/strict';
import { simulate, simulateBound, at, defaultDuration, wetDepthCm } from '../site/js/sim.js';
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
// the default is now 35 minutes for every planter (AITCO, 20-12-2026); hand calculation for P03:
assert.equal(defaultDuration(), 35);
const R35 = simulate({ area: A, minutes: defaultDuration(), flow: Q, intake: f, retention: d });
const tub35 = (Q - (f / 60) * A) * 35 - d * A;          // 487.1 - 331.8 = 155.3 L
const rim35 = Q * 35 - (f / 60) * A * 35 / 2 - d * A;   // 2100 - 806.5 - 331.8 = 961.7 L
assert.equal(R35.end.applied, 2100);
assert.ok(Math.abs(R35.end.overLow - tub35) < 1.5, 'tub bound at 35 min ' + R35.end.overLow);
assert.ok(Math.abs(R35.end.overHigh - rim35) < 3, 'rim bound at 35 min ' + R35.end.overHigh);
console.log('P03, 35 min: over', R35.end.over.toFixed(1), 'range', R35.end.overLow.toFixed(1), '-', R35.end.overHigh.toFixed(1), '| hand', tub35.toFixed(1), '-', rim35.toFixed(1));
for (const a of [39.4, 48.5, 110.6, 120.5]) { const TT = defaultDuration(a); const q = simulate({ area: a, minutes: TT, flow: Q, intake: f, retention: d }); console.log('A', a, 'T', TT, 'applied', q.end.applied, 'over mean', q.end.over.toFixed(0), 'range', q.end.overLow.toFixed(0), '-', q.end.overHigh.toFixed(0), 'soaked', q.end.soaked.toFixed(0), 'held', q.end.held.toFixed(0)); }
console.log('sim tests passed');
