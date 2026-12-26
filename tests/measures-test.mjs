// Launch measures (no browser): node tests/measures-test.mjs
import { measuresOf, summarise } from '../js/measures.js';
const st = { progress: { studyDays: ['2026-11-01', '2026-11-02', '2026-11-12', '2026-12-10'], log: {
  '2026-11-01': { s: 1, g: { 3: [1, 4] } }, '2026-11-12': { s: 2, g: { 3: [2, 4] } }, '2026-12-10': { s: 1, g: { 3: [3, 4] } } } } };
const m = measuresOf(st, "2026-12-12");
let fails = 0;
const ok = (c, t) => { console.log((c ? 'PASS ' : 'FAIL ') + t); if (!c) fails++; };
ok(m.firstSession && m.back7 && m.sessions === 4, 'first session, came back, 4 sessions');
ok(m.acc[3].early.join() === '3,8' && m.acc[3].recent.join() === '3,4', 'accuracy early vs recent');
ok(m.perWeek === 0.7, 'sessions per week ' + m.perWeek);
const sm = summarise([m, measuresOf({ progress: { studyDays: ['2026-12-11'], log: {} } }, '2026-12-12')]);
ok(sm.n === 2 && sm.started === 2 && sm.firstSession === 1 && sm.old === 1 && sm.back7 === 1, 'summary counts ' + JSON.stringify(sm));
console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);
