// My progress: weekly summary, subject-group map, numbers now vs 4 weeks ago,
// milestones tied to real ability, study group (no ranking), reminders, exam dates.
// No "chance of passing" number and no streaks: rest days never count as missed.
import { icon } from './icons.js';
import { renderJa, escapeHtml as esc } from './furigana.js';
import { t, pick } from './i18n.js';
import * as store from './storage.js';
import { loadContent } from './content.js';
import * as trainer from './trainer.js';
import { lastStudyGap } from './today.js';

let X = null; // { exam, term, toNe, formatDate, weekCard }
export function initProgress(ctx) { X = ctx; }
const st = () => store.getState();
const ja = (x) => renderJa(x, st().settings.furigana);
const N = (n) => X.toNe(n);

// ---------- Dates ----------
const dayKey = (d) => store.dayKey(d);
function daysAgo(n) { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d; }
function range(from, to) { const out = []; for (let i = from; i <= to; i++) out.push(dayKey(daysAgo(i))); return out; }
function sumLog(days) {
  const log = st().progress.log || {};
  return days.reduce((a, d) => { const r = log[d] || {}; a.sec += r.sec || 0; a.c += r.c || 0; a.n += r.n || 0; return a; }, { sec: 0, c: 0, n: 0 });
}
// Last word snapshot on or before a day.
function wordsAt(day) {
  const log = st().progress.log || {};
  const keys = Object.keys(log).filter((d) => d <= day && log[d].words != null).sort();
  return keys.length ? log[keys[keys.length - 1]].words : null;
}

// ---------- What the learner can do ----------
async function abilities() {
  const items = st().progress.items;
  const words = await trainer.allWords();
  const wordIds = new Set(words.map((w) => w.id));
  let remembered = 0, read = 0;
  for (const [id, r] of Object.entries(items)) {
    if (!wordIds.has(id) || !r.srs) continue;
    if (r.srs.reps >= 2) remembered++;
    if ((r.readOk || 0) >= 1) read++;
  }
  const { questions, work } = await loadContent();
  const qSubject = Object.fromEntries(questions.map((q) => [q.id, q.subject]));
  const groups = X.exam.passRules.groups.map((g) => {
    let c = 0, w = 0;
    for (const [id, r] of Object.entries(items)) {
      const subj = qSubject[id] || r.subject;
      if (subj && g.includes(subj) && (r.correct || r.wrong) && !wordIds.has(id)) { c += r.correct || 0; w += r.wrong || 0; }
    }
    const n = c + w;
    return { ids: g, c, n, state: !n ? 'ns' : n >= 10 && c / n >= 0.8 ? 'strong' : 'learning' };
  });
  const workUsed = (work || []).reduce((a, s) => a + ((items[s.id]?.used || []).length), 0);
  const mocks = st().mocks || [];
  const tgt = X.exam.practiceTarget;
  const mockTarget = mocks.some((m) => m.total >= 10 && m.right / m.total >= tgt.score / tgt.outOf);
  return { remembered, read, groups, groupsStarted: groups.filter((g) => g.n).length, workUsed, mocks: mocks.length, mockTarget: mockTarget ? 1 : 0, weeks: weeksGoalMet() };
}

// Weeks (Sunday to Saturday, before this week) where the weekly goal was reached.
function weeksGoalMet() {
  const p = st().progress;
  if (!p.studyDays.length) return 0;
  const goalDays = st().settings.weeklyGoal || 4;
  const start = new Date(); start.setHours(12, 0, 0, 0); start.setDate(start.getDate() - start.getDay() - 7);
  const first = p.studyDays[0];
  let met = 0;
  for (let w = 0; w < 104; w++) {
    const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() - 7 * w + i); return dayKey(d); });
    if (days[6] < first) break;
    const studied = days.filter((d) => p.studyDays.includes(d)).length;
    const rests = days.filter((d) => p.restDays.includes(d)).length;
    if (studied >= Math.max(1, Math.min(goalDays, 7 - rests))) met++;
  }
  return met;
}

const MILESTONES = [
  { id: 'words10', kind: 'remembered', n: 10 }, { id: 'words50', kind: 'remembered', n: 50 }, { id: 'words100', kind: 'remembered', n: 100 },
  { id: 'read10', kind: 'read', n: 10 }, { id: 'read50', kind: 'read', n: 50 }, { id: 'read100', kind: 'read', n: 100 },
  { id: 'groups11', kind: 'groupsStarted', n: 11 },
  { id: 'mock1', kind: 'mocks', n: 1 }, { id: 'mockTarget', kind: 'mockTarget', n: 1 },
  { id: 'work1', kind: 'workUsed', n: 1 }, { id: 'work5', kind: 'workUsed', n: 5 },
  { id: 'weeks4', kind: 'weeks', n: 4 }
];

function updateMilestones(ab) {
  const got = { ...(st().milestones || {}) };
  let changed = false;
  for (const m of MILESTONES) if (!got[m.id] && ab[m.kind] >= m.n) { got[m.id] = store.today(); changed = true; }
  if (changed) store.setPart('milestones', got);
  return got;
}

// ---------- Weekly summary: one thing that improved, one thing to do ----------
function weeklySummary(ab) {
  const week = sumLog(range(0, 6)), before = sumLog(range(7, 13));
  const accW = week.n >= 3 ? week.c / week.n : null, accB = before.n >= 3 ? before.c / before.n : null;
  const wNow = ab.remembered, wWeekAgo = wordsAt(dayKey(daysAgo(7)));
  let good;
  if (wWeekAgo != null && wNow > wWeekAgo) good = t('sum.words', { n: N(wNow - wWeekAgo) });
  else if (accW !== null && accB !== null && accW > accB) good = t('sum.acc', { a: N(Math.round(accB * 100)), b: N(Math.round(accW * 100)) });
  else if (week.sec > before.sec && week.sec >= 60) good = t('sum.minutes', { n: N(Math.round(week.sec / 60)) });
  else if (week.n) good = t('sum.answered', { n: N(week.n) });
  else good = t('sum.start');
  // One thing to do: a group still at zero, else the weakest group, else word reviews.
  const zero = ab.groups.findIndex((g) => !g.n);
  const focus = st().plan?.focus || [];
  let todo, href;
  const groupName = (i) => ab.groups[i].ids.map((id) => ja(X.term(id)?.ja || id)).join(' ＋ ');
  const firstFocusZero = focus.find((i) => ab.groups[i] && !ab.groups[i].n);
  const target = firstFocusZero ?? (zero >= 0 ? zero : null);
  if (target !== null && target !== undefined) { todo = t('sum.tryGroup', { g: groupName(target) }); href = '#/practice/run/' + ab.groups[target].ids[0]; }
  else {
    const weakest = ab.groups.map((g, i) => ({ i, acc: g.c / g.n })).sort((a, b) => a.acc - b.acc)[0];
    if (weakest && weakest.acc < 0.8) { todo = t('sum.tryGroup', { g: groupName(weakest.i) }); href = '#/practice/run/' + ab.groups[weakest.i].ids[0]; }
    else { todo = t('sum.reviewWords'); href = '#/review'; }
  }
  return `<section class="card summary">
      <h2 class="h-small">${t('sum.title')}</h2>
      <p>${icon('sprout')} <b>${t('sum.improved')}</b> ${good}</p>
      <p>${icon('todo')} <b>${t('sum.todo')}</b> ${todo}</p>
      <a class="btn secondary" href="${href}" data-act="startpractice">${t('sum.go')}</a>
    </section>`;
}

// ---------- Numbers now vs 4 weeks ago ----------
function numbers(ab) {
  const now = sumLog(range(0, 13)), then = sumLog(range(28, 41));
  const min = (s) => N(Math.round(s / 60));
  const acc = (x) => x.n >= 5 ? N(Math.round(100 * x.c / x.n)) + '%' : '—';
  const w4 = wordsAt(dayKey(daysAgo(28)));
  const row = (label, a, b) => `<tr><th scope="row">${label}</th><td>${a}</td><td>${b}</td></tr>`;
  const hasThen = then.n || then.sec || w4 != null;
  return `<section class="card">
      <h2 class="h-small">${t('prog.numbers')}</h2>
      <table class="cmp"><thead><tr><th><span class="vh">${t('prog.measure')}</span></th><th>${t('prog.now')}</th><th>${t('prog.then')}</th></tr></thead><tbody>
        ${row(t('prog.minutes'), min(now.sec), hasThen ? min(then.sec) : '—')}
        ${row(t('prog.words'), N(ab.remembered), w4 != null ? N(w4) : '—')}
        ${row(t('prog.acc'), acc(now), acc(then))}
      </tbody></table>
      <p class="small muted">${hasThen ? t('prog.numbersHint') : t('prog.noThen')}</p>
    </section>`;
}

function milestonesHtml(ab, got) {
  const label = (m) => t('ms.' + m.kind, { n: N(m.n) });
  const earned = MILESTONES.filter((m) => got[m.id]);
  const ratio = (m) => Math.min(1, ab[m.kind] / m.n);
  const next = MILESTONES.filter((m) => !got[m.id]).sort((a, b) => ratio(b) - ratio(a)).slice(0, 2);
  return `<section class="card">
      <h2 class="h-small">${t('ms.title')}</h2>
      ${earned.length ? `<p class="kind">${t('ms.gotPrefix')}</p><ul class="ms">${earned.map((m) => `<li class="got">${icon('flower')} ${label(m)} ✓</li>`).join('')}</ul>` : `<p class="muted small">${t('ms.none')}</p>`}
      ${next.length ? `<p class="kind">${t('ms.next')}</p><ul class="ms">${next.map((m) => {
        const v = Math.min(ab[m.kind], m.n);
        return `<li>${label(m)}<div class="bar"><i style="width:${Math.round(100 * v / m.n)}%"></i></div>
          <span class="small muted">${N(v)} / ${N(m.n)}</span></li>`;
      }).join('')}</ul>` : ''}
    </section>`;
}

function mapHtml(ab) {
  const label = { ns: t('progress.ns'), learning: t('progress.learning'), strong: t('progress.strong') };
  return `<h2>${t('progress.map')}</h2>
    <p class="muted small">${t('progress.mapHint')}</p>
    <ol class="map">${ab.groups.map((g, i) => `<li class="group ${g.state}"><span class="gnum">${N(i + 1)}</span>
        <span class="gname">${g.ids.map((id) => ja(X.term(id)?.ja || id)).join(' ＋ ')}</span>
        <span class="gstate">${label[g.state]}</span></li>`).join('')}</ol>
    <p class="small muted">${t('progress.mapRule')}</p>`;
}

function datesHtml() {
  const e = X.exam;
  return `<h2>${t('progress.dates')}</h2>
    ${e.exams.map((x) => `<section class="card small">
      <p><b>${ja(e.examNameJa)}（${N(x.number)}）</b></p>
      ${x.applicationOpened || x.applicationClosed ? `<p>${t('progress.appPeriod')}: ${x.applicationOpened ? X.formatDate(x.applicationOpened) + ' – ' : ''}${X.formatDate(x.applicationClosed)}</p>` : ''}
      <p>${t('exam.date')}: ${X.formatDate(x.examDate)}</p>
      <p>${t('exam.results')}: ${X.formatDate(x.resultsDate)}</p>
      ${x.officialUrl ? `<p><a class="tap" href="${esc(x.officialUrl)}" target="_blank" rel="noopener">${t('progress.official')} ${icon('out')}</a></p>` : ''}
    </section>`).join('')}
    ${e.examCentreUrl ? `<p><a class="row" href="${esc(e.examCentreUrl)}" target="_blank" rel="noopener"><span class="row-main">${t('progress.centre')}</span><span class="row-side">${icon('out')}</span></a></p>` : ''}`;
}

// ---------- Screen ----------
export async function progressScreen() {
  const ab = await abilities();
  store.snapshotWords(ab.remembered);
  const got = updateMilestones(ab);
  const p = st().progress;
  const gap = lastStudyGap();
  const started = p.studyDays.length > 0;
  const welcome = gap !== null && gap >= 3 ? `<section class="card welcome">
      <h2 class="h-small">${t('prog.welcomeTitle')}</h2>
      <p>${t('prog.welcomeText')}</p>
      <button class="btn" data-act="startSession" data-min="5">${t('prog.welcomeBtn')}</button>
    </section>` : '';
  return `
    <h1>${t('progress.title')}</h1>
    ${welcome}
    ${started ? weeklySummary(ab) : `<section class="card"><p>${t('progress.none')}</p><a class="btn" href="#/home">${t('home.startFirst')}</a></section>`}
    ${X.weekCard()}
    ${st().plan ? `<a class="row" href="#/plan"><span class="row-main">${t('plan.title')}</span><span class="row-side">${icon('next')}</span></a>` : ''}
    ${mapHtml(ab)}
    ${numbers(ab)}
    ${milestonesHtml(ab, got)}
    <div class="list"><a class="row" href="#/group"><span class="row-main">${icon('group')} ${t('group.title')}<br><span class="small muted">${st().group ? esc(st().group.name) : t('group.rowSub')}</span></span><span class="row-side">${icon('next')}</span></a>
    <a class="row" href="#/settings/reminders"><span class="row-main">${icon('alarm')} ${t('rem.title')}<br><span class="small muted">${st().settings.reminder ? t('rem.at', { t: esc(st().settings.reminder.time) }) : t('rem.rowSub')}</span></span><span class="row-side">${icon('next')}</span></a></div>
    ${datesHtml()}`;
}

// ---------- Study group (up to 5, one shared weekly goal, no ranking) ----------
const MAX = 5;
function myWeekDays() {
  const p = st().progress;
  const start = new Date(); start.setHours(12, 0, 0, 0); start.setDate(start.getDate() - start.getDay());
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return dayKey(d); })
    .filter((d) => p.studyDays.includes(d)).length;
}
export function joinLink(g) {
  return location.origin + location.pathname + '#/group/join/' + encodeURIComponent(JSON.stringify({ n: g.name, g: g.goal }));
}

export function groupScreen(arg, arg2) {
  if (arg === 'join' && arg2) {
    let inv = null; try { inv = JSON.parse(arg2); } catch { /* bad link */ }
    if (!inv?.n) return `<p class="card">${t('group.badLink')}</p><a class="btn" href="#/group">${t('lesson.back')}</a>`;
    return `<a class="back" href="#/progress">${icon('back')}${t('lesson.back')}</a><h1>${t('group.title')}</h1>
      <section class="card"><p>${t('group.invited', { n: esc(inv.n), g: N(inv.g) })}</p>
      <form class="groupform" onsubmit="return false">
        <label for="gnick">${t('group.nick')}</label><input id="gnick" name="nick" maxlength="20" autocomplete="off">
        <p class="small muted">${t('group.nickHint')}</p>
        <button class="btn" data-act="groupJoin" data-name="${esc(inv.n)}" data-goal="${Number(inv.g) || 10}">${t('group.join')}</button>
      </form></section>`;
  }
  const g = st().group;
  if (!g) {
    return `<a class="back" href="#/progress">${icon('back')}${t('lesson.back')}</a><h1>${t('group.title')}</h1>
      <p class="muted">${t('group.sub')}</p>
      <section class="card"><form class="groupform" onsubmit="return false">
        <label for="gname">${t('group.name')}</label><input id="gname" name="name" maxlength="30" autocomplete="off">
        <label for="gnick">${t('group.nick')}</label><input id="gnick" name="nick" maxlength="20" autocomplete="off">
        <p class="small muted">${t('group.nickHint')}</p>
        <p>${t('group.goal')}</p>
        <div class="choices">${[10, 15, 20].map((n) => `<label class="choice radio-choice"><input type="radio" name="goal" value="${n}" ${n === 15 ? 'checked' : ''}> ${t('group.goalN', { n: N(n) })}</label>`).join('')}</div>
        <button class="btn" data-act="groupCreate">${t('group.create')}</button>
      </form></section>
      <p class="small muted">${t('group.noRank')}</p>`;
  }
  const mine = myWeekDays();
  return `<a class="back" href="#/progress">${icon('back')}${t('lesson.back')}</a><h1>${icon('group')} ${esc(g.name)}</h1>
    <section class="card">
      <p>${t('group.goalLine', { g: N(g.goal) })}</p>
      <p>${t('group.myWeek', { n: N(mine) })}</p>
      <p class="small muted">${t('group.together')}</p>
      <button class="btn" data-act="groupShare">${icon('share')} ${t('group.share')}</button>
      ${g.copied ? `<p class="small ok">${t('group.copied')}</p>` : ''}
    </section>
    <section class="card">
      <h2 class="h-small">${t('group.members', { n: N(g.members.length), max: N(MAX) })}</h2>
      <ul class="bullets">${g.members.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>
      ${g.members.length < MAX ? `<form class="groupform" onsubmit="return false">
        <label for="gfriend">${t('group.addFriend')}</label><input id="gfriend" name="friend" maxlength="20" autocomplete="off">
        <button class="btn secondary" data-act="groupAdd">${t('group.add')}</button></form>
        <button class="btn ghost" data-act="groupInvite">${icon('link')} ${t('group.invite')}</button>` : `<p class="small muted">${t('group.full')}</p>`}
    </section>
    <p class="small muted">${t('group.later')}</p>
    <p class="small muted">${t('group.noRank')}</p>
    ${g.confirmLeave
      ? `<section class="card confirm"><p>${t('group.leaveSure')}</p><div class="mocknav">
          <button class="btn secondary" data-act="groupLeaveNo">${t('group.stay')}</button>
          <button class="btn" data-act="groupLeave" data-sure="1">${t('group.leave')}</button></div></section>`
      : `<button class="linkbtn" data-act="groupLeave">${t('group.leave')}</button>`}`;
}

async function share(text) {
  try {
    if (navigator.share) { await navigator.share({ text }); return false; }
  } catch { /* cancelled */ }
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

export async function onGroupAct(b) {
  const act = b.dataset.act;
  const form = b.closest('form');
  const val = (n) => (form?.elements[n]?.value || '').trim().slice(0, 30);
  const g = st().group;
  if (act === 'groupCreate') {
    const name = val('name') || t('group.defaultName');
    const nick = val('nick') || t('group.me');
    const goal = Number(form.querySelector('input[name=goal]:checked')?.value || 15);
    store.setPart('group', { name, goal, members: [nick], me: nick });
  } else if (act === 'groupJoin') {
    const nick = val('nick') || t('group.me');
    store.setPart('group', { name: b.dataset.name.slice(0, 30), goal: Number(b.dataset.goal) || 15, members: [nick], me: nick });
    location.hash = '#/group'; return 'none';
  } else if (act === 'groupAdd' && g) {
    const f = val('friend');
    if (f && g.members.length < MAX && !g.members.includes(f)) store.setPart('group', { ...g, members: [...g.members, f] });
  } else if (act === 'groupShare' && g) {
    const text = t('group.shareText', { me: g.me || '', n: N(myWeekDays()), name: g.name, g: N(g.goal) });
    const copied = await share(text);
    store.setPart('group', { ...g, copied });
  } else if (act === 'groupInvite' && g) {
    const copied = await share(t('group.inviteText', { name: g.name }) + '\n' + joinLink(g));
    store.setPart('group', { ...g, copied });
  } else if (act === 'groupLeave' && g) {
    if (b.dataset.sure === '1') store.setPart('group', null);
    else store.setPart('group', { ...g, confirmLeave: true });
  } else if (act === 'groupLeaveNo' && g) {
    store.setPart('group', { ...g, confirmLeave: false });
  }
  return '';
}

// ---------- Reminders: a repeating event in the phone's own calendar ----------
// Works offline and costs nothing. Real push reminders can come with accounts.
export function reminderIcs({ time, days }) {
  const [h, m] = time.split(':').map(Number);
  const by = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const start = new Date(); start.setHours(h, m, 0, 0);
  if (start < new Date()) start.setDate(start.getDate() + 1);
  const p2 = (n) => String(n).padStart(2, '0');
  const local = `${start.getFullYear()}${p2(start.getMonth() + 1)}${p2(start.getDate())}T${p2(h)}${p2(m)}00`;
  const end = `${start.getFullYear()}${p2(start.getMonth() + 1)}${p2(start.getDate())}T${p2(h)}${p2(Math.min(59, m + 15))}00`;
  const url = location.origin + location.pathname;
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Learn Jap//Reminder//EN', 'BEGIN:VEVENT',
    `UID:learnjap-reminder-${Date.now()}@learnjap`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART:${local}`, `DTEND:${end}`, `RRULE:FREQ=WEEKLY;BYDAY=${days.map((d) => by[d]).join(',')}`,
    `SUMMARY:${t('rem.eventTitle')}`, `DESCRIPTION:${t('rem.eventText')} ${url}`, `URL:${url}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${t('rem.eventTitle')}`, 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}

export function reminderCard() {
  const r = st().settings.reminder || { time: '20:00', days: [0, 1, 2, 3, 4, 5, 6] };
  const on = !!st().settings.reminder;
  return `<section class="card" id="reminders">
      <h2>${icon('alarm')} ${t('rem.title')}</h2>
      <p class="small muted">${t('rem.sub')}</p>
      <form class="remform" onsubmit="return false">
        <label for="remtime">${t('rem.time')}</label>
        <input type="time" id="remtime" name="time" value="${esc(r.time)}">
        <p>${t('rem.days')}</p>
        <div class="week remdays">${[0, 1, 2, 3, 4, 5, 6].map((d) => `<label class="day"><input type="checkbox" name="d" value="${d}" ${r.days.includes(d) ? 'checked' : ''}><span>${t('day.' + d)}</span></label>`).join('')}</div>
        <button class="btn" data-act="remSave">${icon('calendar')} ${t('rem.add')}</button>
        ${on ? `<p class="small ok">${t('rem.saved', { t: esc(r.time) })}</p><button class="btn ghost" data-act="remOff">${t('rem.off')}</button>` : ''}
      </form>
      <p class="small muted">${t('rem.how')}</p>
    </section>`;
}

export function onReminderAct(b) {
  if (b.dataset.act === 'remOff') { store.setSetting('reminder', null); return ''; }
  const form = b.closest('form');
  const time = form.elements.time.value || '20:00';
  const days = [...form.querySelectorAll('input[name=d]:checked')].map((x) => Number(x.value));
  if (!days.length) return 'none';
  store.setSetting('reminder', { time, days });
  const blob = new Blob([reminderIcs({ time, days })], { type: 'text/calendar' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'learn-jap-reminder.ics' });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return '';
}
