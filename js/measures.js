// The 4 launch measures, worked out from what is already saved on the phone.
// Only counts and dates leave the phone (no answers, no names, no email):
//   1. finished a first session   2. came back 7+ days after the first study day
//   3. sessions per week          4. accuracy by subject group, first 2 weeks vs last 2 weeks
const dayNum = (key) => { const [y, m, d] = key.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };

export function measuresOf(state, todayKey) {
  const log = state.progress?.log || {};
  const days = [...(state.progress?.studyDays || [])].sort();
  const sessions = Object.values(log).reduce((n, r) => n + (r.s || 0), 0);
  if (!days.length) return { first: null, sessions, back7: false, perWeek: 0, acc: {} };
  const first = days[0], f = dayNum(first), now = dayNum(todayKey);
  const weeks = Math.max(1, Math.ceil((now - f + 1) / 7));
  const acc = {};
  const add = (slot, g) => { for (const [gi, [c, n]] of Object.entries(g || {})) { const a = acc[gi] || (acc[gi] = { early: [0, 0], recent: [0, 0] }); a[slot][0] += c; a[slot][1] += n; } };
  for (const [d, r] of Object.entries(log)) {
    const k = dayNum(d);
    if (k - f < 14) add('early', r.g);
    if (now - k < 14 && now - f >= 28) add('recent', r.g); // "recent" only once there are 4 weeks to compare
  }
  return {
    first, sessions, firstSession: sessions > 0,
    back7: days.some((d) => dayNum(d) - f >= 7),
    perWeek: Math.round((sessions / weeks) * 10) / 10,
    weeks, acc
  };
}

// Admin page: add up the measures of all signed-in learners.
export function summarise(list) {
  const n = list.length;
  const started = list.filter((m) => m.first).length;
  const firstSession = list.filter((m) => m.firstSession).length;
  const old = list.filter((m) => m.weeks >= 2); // only learners who started 7+ days ago can come back after 7 days
  const back7 = old.filter((m) => m.back7).length;
  const perWeek = started ? Math.round((list.reduce((x, m) => x + (m.perWeek || 0), 0) / started) * 10) / 10 : 0;
  const groups = {};
  for (const m of list) for (const [gi, a] of Object.entries(m.acc || {})) {
    const g = groups[gi] || (groups[gi] = { early: [0, 0], recent: [0, 0] });
    g.early[0] += a.early[0]; g.early[1] += a.early[1]; g.recent[0] += a.recent[0]; g.recent[1] += a.recent[1];
  }
  return { n, started, firstSession, old: old.length, back7, perWeek, groups };
}
