// Unit test for spaced review: node tests/srs-test.mjs
import { schedule, buildQueue, newCard, DAY, MIN } from '../js/srs.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const t0 = new Date(2026, 11, 16, 20, 0).getTime(); // 8 pm

let a = schedule(newCard(), 'again', t0);
ok(a.due - t0 === MIN, '"Again" comes back in 1 minute');
let e = schedule(newCard(), 'easy', t0);
ok((e.due - t0) / DAY > 3, '"Easy" on a new word stays away for days');
let g = schedule(newCard(), 'good', t0);
ok(new Date(g.due).getDate() === 17, '"Good" on a new word: tomorrow');
let g2 = schedule(g, 'good', g.due + MIN);
let g3 = schedule(g2, 'good', g2.due + MIN);
ok(g3.interval > g2.interval && g2.interval > g.interval, 'intervals grow with each "Good"');
let lapse = schedule(g3, 'again', g3.due);
ok(lapse.interval === 0 && lapse.lapses === 1, 'forgetting a known word brings it back to learning');
let e2 = schedule(e, 'easy', e.due);
ok(e2.interval >= 10, '"Easy" twice: at least 10 days away');

// Night shift: studying at 2 am counts as the same study day as the evening before
const night = new Date(2026, 11, 17, 2, 0).getTime();
const n = schedule(newCard(), 'good', night);
ok(new Date(n.due).getDate() === 17 && new Date(n.due).getHours() === 4, 'night shift: 2 am "Good" returns after 4 am that day');

// Queue: new word limit and backlog spread
const ids = Array.from({ length: 100 }, (_, i) => 'w' + i);
let q = buildQueue({ cards: {}, allIds: ids, now: t0, newPerDay: 30, today: '2026-12-16' });
ok(q.fresh.length === 15, 'new words capped at 15 a day');
q = buildQueue({ cards: {}, allIds: ids, now: t0, newPerDay: 1, today: '2026-12-16' });
ok(q.fresh.length === 5, 'at least 5 new words a day');
const cards = Object.fromEntries(ids.map((id, i) => [id, { ...newCard(), reps: 1, interval: 1, due: t0 - (i + 1) * DAY }]));
q = buildQueue({ cards, allIds: ids, now: t0, today: '2026-12-16' });
ok(q.reviews.length === 40 && q.backlog === 60, 'after a long break: 40 reviews today, the rest spread over later days');
ok(q.reviews[0] === 'w99', 'most overdue words come first');
ok(q.fresh.length === 0, 'no new words while everything is already learned');
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
