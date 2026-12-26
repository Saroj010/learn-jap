// Chooses which exam questions to show next. Pure functions (no storage, no DOM).
//
// Rules:
//  - open mistakes come back longest-waiting first, but never take every place, so new questions keep coming
//  - new questions spread over the 11 subject groups: a group never tried comes first (one zero group
//    fails the exam), then each group in proportion to its size in the exam, with weak groups a little more
//  - questions answered right come back when nothing newer is waiting, oldest first
//
// rec(id) returns the saved progress of a question ({ correct, wrong, wrongOpen, lastDay }) or null.

const byOldest = (rec) => (a, b) => {
  const x = rec(a.id)?.lastDay || '', y = rec(b.id)?.lastDay || '';
  return x < y ? -1 : x > y ? 1 : 0;
};

export function mistakesDue(questions, rec, today) {
  return questions.filter((q) => { const r = rec(q.id); return r && r.wrongOpen && r.lastDay !== today; }).sort(byOldest(rec));
}

// Group numbers, weakest first. The start check is only 1–2 questions per group, so
// real answers soon count for more than it. score: [{ n, c }] per group from the check.
export function focusOrder({ questions, rec, groups, score = [], sizes }) {
  const share = groups.map((g, i) => {
    let c = 0, n = 0;
    for (const q of questions) {
      if (!g.includes(q.subject)) continue;
      const r = rec(q.id);
      if (r) { c += r.correct || 0; n += (r.correct || 0) + (r.wrong || 0); }
    }
    const start = score[i]?.n ? score[i].c / score[i].n : 0.4;
    return (c + start) / (n + 1);
  });
  return groups.map((_, i) => i).sort((a, b) => share[a] - share[b] || sizes[b] - sizes[a]);
}

// New questions in the order they should be asked.
// sizes: exam questions per group; focus: group numbers, weakest first.
export function newQuestions({ questions, rec, groups, sizes, focus, count = Infinity }) {
  const waiting = groups.map(() => []), seen = groups.map(() => 0);
  for (const q of questions) {
    const i = groups.findIndex((g) => g.includes(q.subject));
    if (i < 0) continue;
    if (rec(q.id)) seen[i] += 1; else waiting[i].push(q);
  }
  const rank = groups.map((_, i) => { const r = focus.indexOf(i); return r < 0 ? groups.length : r; });
  const need = (i) => seen[i] / (sizes[i] * (rank[i] < 3 ? 1.5 : 1));
  const out = [];
  while (out.length < count) {
    const open = waiting.map((w, i) => i).filter((i) => waiting[i].length);
    if (!open.length) break;
    const i = open.sort((a, b) => need(a) - need(b) || rank[a] - rank[b])[0];
    out.push(waiting[i].shift());
    seen[i] += 1;
  }
  return out;
}

// A mixed list: about half mistakes, half new, then older questions already answered right.
export function mixQuestions({ questions, rec, today, count, fresh }) {
  const mistakes = mistakesDue(questions, rec, today);
  const forNew = Math.min(fresh.length, Math.floor(count / 2));
  const first = mistakes.slice(0, count - forNew);
  const second = fresh.slice(0, count - first.length);
  const old = questions.filter((q) => { const r = rec(q.id); return r && !r.wrongOpen && r.lastDay !== today; }).sort(byOldest(rec));
  return [...first, ...second, ...old].slice(0, count);
}
