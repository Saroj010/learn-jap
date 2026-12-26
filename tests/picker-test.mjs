// Which questions come next: node tests/picker-test.mjs
import { readFileSync } from 'fs';
import { mistakesDue, focusOrder, newQuestions, mixQuestions } from '../js/picker.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const exam = JSON.parse(readFileSync(new URL('../data/exam-settings.json', import.meta.url)));
const groups = exam.passRules.groups;
const size = Object.fromEntries(exam.parts.flatMap((p) => p.subjects).map((s) => [s.id, s.questions]));
const sizes = groups.map((g) => g.reduce((n, id) => n + size[id], 0));
// A bank with one full exam of questions, in subject order.
const bank = Object.entries(size).flatMap(([s, n]) => Array.from({ length: n }, (_, i) => ({ id: `${s}-${i}`, subject: s })));
const groupOf = (q) => groups.findIndex((g) => g.includes(q.subject));

const none = () => null;
const focus = focusOrder({ questions: bank, rec: none, groups, sizes });
const first = newQuestions({ questions: bank, rec: none, groups, sizes, focus, count: 11 });
ok(new Set(first.map(groupOf)).size === 11, 'the first 11 new questions touch all 11 groups');
const forty = newQuestions({ questions: bank, rec: none, groups, sizes, focus, count: 60 });
const per = groups.map((_, i) => forty.filter((q) => groupOf(q) === i).length);
ok(per.every((n) => n >= 1) && Math.max(...per) === per[3], 'then in proportion: 生活支援技術 (26 in the exam) gets most: ' + per.join(','));

// A learner who gets half wrong, 4 questions a day, for 30 days.
const run = (pRight, days) => {
  const items = {}; let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const rec = (id) => items[id] || null; const lists = [];
  for (let d = 0; d < days; d++) {
    const today = `2027-${String(1 + Math.floor(d / 28)).padStart(2, '0')}-${String(1 + d % 28).padStart(2, '0')}`;
    const f = focusOrder({ questions: bank, rec, groups, sizes });
    const fresh = newQuestions({ questions: bank, rec, groups, sizes, focus: f, count: 4 });
    const list = mixQuestions({ questions: bank, rec, today, count: 4, fresh });
    lists.push(list.map((q) => q.id));
    for (const q of list) {
      const r = items[q.id] || { correct: 0, wrong: 0, wrongOpen: false, days: 0 };
      const right = rnd() < pRight;
      if (right) { r.correct++; if (r.wrongOpen && ++r.days >= 2) r.wrongOpen = false; } else { r.wrong++; r.wrongOpen = true; r.days = 0; }
      items[q.id] = { ...r, lastDay: today };
    }
  }
  return { items, lists };
};
for (const p of [0, 0.5, 1]) {
  const { items, lists } = run(p, 30);
  const seen = new Set(Object.keys(items).map((id) => groupOf({ subject: id.split('-')[0] })));
  ok(seen.size === 11, `${p * 100}% right for 30 days: all 11 groups practised (${Object.keys(items).length} different questions)`);
  ok(lists.every((l) => l.length === 4), '  every day has 4 questions');
  ok(lists.slice(1).every((l, i) => l.join() !== lists[i].join()), '  never the same 4 two days running');
}
const recs = { a: { wrongOpen: true, lastDay: '2027-01-05' }, b: { wrongOpen: true, lastDay: '2027-01-02' }, c: { wrongOpen: true, lastDay: '2027-01-06' }, d: { wrongOpen: false, correct: 1, lastDay: '2027-01-01' } };
const small = ['a', 'b', 'c', 'd'].map((id) => ({ id, subject: 'iryo' }));
ok(mistakesDue(small, (id) => recs[id], '2027-01-06').map((q) => q.id).join() === 'b,a', 'mistakes: longest waiting first, not the same day again');
ok(mixQuestions({ questions: small, rec: (id) => recs[id], today: '2027-01-06', count: 4, fresh: [] }).map((q) => q.id).join() === 'b,a,d', 'nothing new left: mistakes, then old right answers come back');
ok(focusOrder({ questions: [{ id: 'x', subject: 'iryo' }], rec: () => ({ correct: 0, wrong: 5 }), groups, sizes, score: groups.map(() => ({ n: 1, c: 1 })) })[0] === groups.findIndex((g) => g.includes('iryo')), 'real answers outweigh the start check');
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
