// "Start today": first-visit setup, 15-question check, study plan, and the daily session.
// Everything is saved after every tap, so closing the page loses nothing.
import { icon, doneMark } from './icons.js';
import { renderJa, plainJa, escapeHtml as esc } from './furigana.js';
import { t, pick } from './i18n.js';
import * as store from './storage.js';
import { feedbackCard, thanksCard } from './feedback.js';
import { passedParts, togglePart, isPassedSubject, isPassedGroup } from './parts.js';
import { loadContent } from './content.js';
import { buildQueue } from './srs.js';
import * as trainer from './trainer.js';
import { questionHtml, recordAnswer } from './question.js';
import { focusOrder, newQuestions, mixQuestions } from './picker.js';
import { speak, canSpeak } from './audio.js';

let X = null; // { exam, glossary, toNe, myExam, daysUntil, term }
export function initToday(ctx) { X = ctx; }

const st = () => store.getState();
const ja = (x) => renderJa(x, st().settings.furigana);
const LENGTHS = {
  5: { reviews: 8, fresh: 2, questions: 3 },
  10: { reviews: 15, fresh: 3, questions: 4 },
  20: { reviews: 30, fresh: 8, questions: 5 }
};
const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1', '?'];

// ---------- helpers ----------

function groupOf(subject) {
  return X.exam.passRules.groups.findIndex((g) => g.includes(subject));
}
function groupName(i) {
  return X.exam.passRules.groups[i].map((id) => ja(X.term(id).ja)).join(' ＋ ');
}
const groupSizes = () => {
  const size = Object.fromEntries(X.exam.parts.flatMap((p) => p.subjects).map((s) => [s.id, s.questions]));
  return X.exam.passRules.groups.map((g) => g.reduce((n, id) => n + (size[id] || 0), 0));
};
// Weakest groups first, from the start check plus every answer since. Passed groups go last.
function currentFocus(questions) {
  const order = focusOrder({ questions, rec: store.getItemProgress, groups: X.exam.passRules.groups, score: st().plan?.score, sizes: groupSizes() });
  return [...order.filter((i) => !isPassedGroup(i)), ...order.filter(isPassedGroup)];
}
function seededShuffle(arr, seed) {
  const a = [...arr]; let s = seed || 1;
  for (let i = a.length - 1; i > 0; i--) { s = (s * 9301 + 49297) % 233280; const j = Math.floor((s / 233280) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const hash = (str) => [...str].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 100003, 7);

// A simple vocabulary question made from a word card (no new facts: meaning only).
async function wordQuestion(wordId) {
  const words = await trainer.allWords();
  const w = words.find((x) => x.id === wordId);
  if (!w) return null;
  const others = seededShuffle(words.filter((x) => x.id !== w.id), hash(wordId)).slice(0, 4);
  const opts = seededShuffle([w, ...others], hash(wordId) + 3);
  return {
    id: 'wq:' + wordId, origin: 'word', subject: w.set.subject, status: w.set.status,
    stem: `「${w.g.ja}」の[意味|いみ]はどれですか。`,
    options: opts.map((o) => pick(o.g)), answer: opts.indexOf(w)
  };
}

async function getQuestion(id) {
  if (id.startsWith('wq:')) return wordQuestion(id.slice(3));
  const { questions } = await loadContent();
  return questions.find((q) => q.id === id) || null;
}

// ---------- first visit ----------

export function needsSetup() {
  return !st().plan;
}

function setup() { return st().setup || { step: 'exam', check: { ids: [], answers: {} } }; }
function saveSetup(s) { store.setPart('setup', s); }

async function buildCheck() {
  const { questions, wordsets } = await loadContent();
  const groups = X.exam.passRules.groups;
  const ids = [];
  // One real question per group first, then word questions per group, until 15.
  const byGroup = groups.map((_, gi) => isPassedGroup(gi) ? { q: [], w: [] } : ({
    q: seededShuffle(questions.filter((q) => groupOf(q.subject) === gi), gi + 1).map((q) => q.id),
    w: seededShuffle(wordsets.filter((ws) => groupOf(ws.subject) === gi).flatMap((ws) => ws.words.map((w) => 'wq:' + w.id)), gi + 7)
  }));
  for (let round = 0; ids.length < 15 && round < 10; round++) {
    for (const g of byGroup) {
      if (ids.length >= 15) break;
      const next = g.q.shift() || g.w.shift();
      if (next) ids.push(next);
    }
  }
  return ids;
}

export async function setupScreen() {
  const s = setup();
  const S = st().settings;
  const choice = (key, value, label, on) =>
    `<button class="choice big-choice${on ? ' on' : ''}" data-act="setup" data-key="${key}" data-value="${value}">${label}</button>`;
  const head = (n, title, sub = '') => `<p class="muted small">${t('setup.step', { n: X.toNe(n), of: X.toNe(6) })}</p>
    <h1>${title}</h1>${sub ? `<p class="muted">${sub}</p>` : ''}`;
  if (s.step === 'exam') {
    const cur = S.examNumber ?? X.exam.defaultExam;
    return head(1, t('setup.exam'), t('setup.examSub')) + `<div class="choices col">${X.exam.exams.map((e) =>
      choice('examNumber', e.number, `${t('settings.examN', { n: X.toNe(e.number) })} · ${e.examDate ? X.toNe(e.examDate.slice(0, 4)) + ' ' + t('setup.jan') : t('progress.notAnnounced')}`, e.number === cur)).join('')}</div>`;
  }
  if (s.step === 'parts') {
    const pp = passedParts();
    return head(2, t('setup.parts'), t('setup.partsSub')) + `<div class="choices">${X.exam.parts.map((pt) =>
      `<button class="choice big-choice${pp.includes(pt.id) ? ' on' : ''}" data-act="setup" data-key="partToggle" data-value="${pt.id}" aria-pressed="${pp.includes(pt.id)}">${t('exam.part', { id: pt.id })}${pp.includes(pt.id) ? ' ✓' : ''}</button>`).join('')}</div>
      <button class="btn" data-act="setup" data-key="partsNext">${pp.length ? t('setup.partsNext') : t('setup.partsNone')}</button>`;
  }
  if (s.step === 'level') {
    return head(3, t('setup.level'), t('setup.levelSub')) + `<div class="choices">${LEVELS.map((l) =>
      choice('level', l, l === '?' ? t('setup.levelUnknown') : l, S.level === l)).join('')}</div>`;
  }
  if (s.step === 'days') {
    return head(4, t('setup.days'), t('setup.daysSub')) + `<div class="choices">${[2, 3, 4, 5, 6, 7].map((n) =>
      choice('weeklyGoal', n, t('settings.goalN', { n: X.toNe(n) }), S.weeklyGoal === n)).join('')}</div>`;
  }
  if (s.step === 'minutes') {
    return head(5, t('setup.minutes'), t('setup.minutesSub')) + `<div class="choices col">${[5, 10, 20].map((n) =>
      choice('sessionMinutes', n, t('setup.minN', { n: X.toNe(n) }), (S.sessionMinutes || 10) === n)).join('')}</div>`;
  }
  if (s.step === 'checkIntro') {
    return head(6, t('setup.check'), t('setup.checkSub')) + `
      <button class="btn" data-act="setup" data-key="startCheck">${t('setup.checkStart')}</button>
      <button class="btn secondary" data-act="setup" data-key="skipCheck">${t('setup.checkSkip')}</button>`;
  }
  if (s.step === 'check') {
    const ids = s.check.ids;
    const idx = ids.findIndex((id) => s.check.answers[id] === undefined);
    if (idx === -1) { await finishCheck(); return setupScreen(); }
    const q = await getQuestion(ids[idx]);
    if (!q) { s.check.answers[ids[idx]] = -1; saveSetup(s); return setupScreen(); }
    return `<p class="muted small">${t('setup.checkN', { n: X.toNe(idx + 1), of: X.toNe(ids.length) })}</p>
      <div class="bar"><i style="width:${Math.round(100 * idx / ids.length)}%"></i></div>
      <p class="muted small">${t('setup.checkHint')}</p>
      ${questionHtml(q, { ctx: 'check', toNe: X.toNe, check: true })}
      <button class="btn ghost" data-act="setup" data-key="dontKnow" data-qid="${esc(q.id)}">${t('setup.dontKnow')}</button>`;
  }
  return planScreen();
}

export async function onSetup(b) {
  const s = setup();
  const k = b.dataset.key;
  const order = ['exam', 'parts', 'level', 'days', 'minutes', 'checkIntro'];
  if (k === 'partToggle') { togglePart(b.dataset.value); return; }
  if (['examNumber', 'weeklyGoal', 'sessionMinutes'].includes(k)) store.setSetting(k, Number(b.dataset.value));
  if (k === 'level') store.setSetting('level', b.dataset.value);
  if (order.includes(s.step) && s.step !== 'checkIntro' && (s.step !== 'parts' || k === 'partsNext')) s.step = order[order.indexOf(s.step) + 1];
  if (k === 'sessionMinutes') store.setSetting('newPerDay', { 5: 5, 10: 8, 20: 12 }[Number(b.dataset.value)]);
  if (k === 'startCheck') { s.check = { ids: await buildCheck(), answers: {} }; s.step = 'check'; }
  if (k === 'skipCheck') { s.check = { ids: [], answers: {} }; saveSetup(s); await finishCheck(); return; }
  if (k === 'dontKnow') s.check.answers[b.dataset.qid] = -1;
  saveSetup(s);
}

export async function onCheckAnswer(b) {
  const s = setup();
  const q = await getQuestion(b.dataset.qid);
  const i = Number(b.dataset.i);
  s.check.answers[q.id] = i === q.answer ? 1 : 0;
  saveSetup(s);
}

async function finishCheck() {
  const s = setup();
  const groups = X.exam.passRules.groups;
  const score = groups.map(() => ({ n: 0, c: 0 }));
  for (const id of s.check.ids) {
    const q = await getQuestion(id);
    const gi = q ? groupOf(q.subject) : -1;
    if (gi < 0) continue;
    score[gi].n += 1;
    if (s.check.answers[id] === 1) score[gi].c += 1;
  }
  const weight = groupSizes();
  // Weakest first; untested groups count as "to learn"; bigger groups first when equal.
  const focus = groups.map((_, i) => i).sort((a, b) => {
    if (isPassedGroup(a) !== isPassedGroup(b)) return isPassedGroup(a) ? 1 : -1;
    const ra = score[a].n ? score[a].c / score[a].n : 0.4, rb = score[b].n ? score[b].c / score[b].n : 0.4;
    return ra - rb || weight[b] - weight[a];
  });
  const e = X.myExam();
  const left = e.examDate ? X.daysUntil(e.examDate) : null;
  store.setPart('plan', {
    made: store.today(), examNumber: e.number, focus, score,
    weeks: left !== null && left > 0 ? Math.ceil(left / 7) : null
  });
  s.step = 'done'; saveSetup(s);
  // The check is real study: it counts for this week's goal and the progress page.
  if (s.check.ids.length) store.markStudiedToday();
}

export async function planScreen() {
  const p = st().plan;
  if (!p) return '';
  const S = st().settings;
  const e = X.myExam();
  const focus = currentFocus((await loadContent()).questions);
  const tested = p.score.reduce((n, g) => n + g.n, 0);
  return `<h1>${t('plan.title')}</h1>
    <section class="card">
      <p class="big">${p.weeks ? t('plan.weeks', { n: X.toNe(p.weeks), e: X.toNe(e.number) }) : t('plan.noDate', { e: X.toNe(e.number) })}</p>
      <p>${t('plan.rhythm', { d: X.toNe(S.weeklyGoal), m: X.toNe(S.sessionMinutes || 10) })}</p>
      <p class="muted small">${t('plan.quiet')}</p>
      ${passedParts().length ? `<p class="ok small">${doneMark()} ${t('plan.passed', { p: passedParts().join('・') })}</p>` : ''}
    </section>
    ${tested ? `<h2>${t('plan.check')}</h2>
    <ol class="map">${p.score.map((g, i) => g.n ? `<li class="group ${g.c === g.n ? 'strong' : 'learning'}">
      <span class="gnum">${X.toNe(i + 1)}</span><span class="gname">${groupName(i)}</span>
      <span class="gstate">${X.toNe(g.c)}/${X.toNe(g.n)}</span></li>` : '').join('')}</ol>
    <p class="muted small">${t('plan.checkNote')}</p>` : ''}
    <h2>${t('plan.focus')}</h2>
    <ol class="focus">${focus.filter((i) => !isPassedGroup(i)).slice(0, 3).map((i) => `<li>${groupName(i)}</li>`).join('')}</ol>
    <a class="btn" href="#/today">${t('plan.go')}</a>
    <button class="btn ghost" data-act="redoSetup">${t('plan.redo')}</button>`;
}

export function redoSetup() {
  store.setPart('setup', { step: 'exam', check: { ids: [], answers: {} } });
  store.setPart('plan', null);
}

// ---------- daily session ----------

function sess() { const s = st().session; return s && s.date === store.today() ? s : null; }
function saveSess(s) { store.setPart('session', s); }

export function sessionStatus() {
  const s = sess();
  if (!s) return 'none';
  return s.step === 'result' ? 'done' : 'running';
}

export function lastStudyGap() {
  const days = st().progress.studyDays;
  if (!days.length) return null;
  const last = days[days.length - 1];
  const [y, m, d] = last.split('-').map(Number);
  const [ty, tm, td] = store.today().split('-').map(Number);
  return Math.round((new Date(ty, tm - 1, td) - new Date(y, m - 1, d)) / 86400000);
}

async function newSession(minutes) {
  const L = LENGTHS[minutes] || LENGTHS[10];
  const { scenes, questions } = await loadContent();
  const words = await trainer.allWords();
  const cards = trainer.cardsState();
  const gap = lastStudyGap();
  const q = buildQueue({ cards, allIds: words.map((w) => w.id), now: Date.now(), newPerDay: 15, maxReviewsPerDay: L.reviews, today: store.today() });
  const welcomeBack = gap !== null && gap >= 3;
  const fresh = welcomeBack ? [] : q.fresh.slice(0, Math.min(L.fresh, st().settings.newPerDay || 8));
  // Lesson: next unfinished scene, in the order of the plan's focus groups.
  const focus = currentFocus(questions);
  const rank = (sc) => { const i = focus.indexOf(groupOf(sc.subject)); return i < 0 ? 99 : i; };
  const notDone = scenes.filter((sc) => store.getItemProgress(sc.id)?.status !== 'done' && !isPassedSubject(sc.subject)).sort((a, b) => rank(a) - rank(b));
  const lesson = notDone[0] || null;
  // Questions: today's idea first, then a mix of mistakes and new questions (see picker.js).
  const qs = [];
  const add = (id) => { if (id && !qs.includes(id) && qs.length < L.questions) qs.push(id); };
  if (lesson) questions.filter((x) => x.lesson === lesson.id && !isPassedSubject(x.subject)).slice(0, 2).forEach((x) => add(x.id));
  const needed = questions.filter((x) => !isPassedSubject(x.subject));
  const rec = store.getItemProgress;
  const others = needed.filter((x) => !qs.includes(x.id));
  const newOnes = newQuestions({ questions: others, rec, groups: X.exam.passRules.groups, sizes: groupSizes(), focus, count: L.questions });
  mixQuestions({ questions: others, rec, today: store.today(), count: L.questions - qs.length, fresh: newOnes }).forEach((x) => add(x.id));
  const known = words.filter((w) => cards[w.id]).map((w) => 'wq:' + w.id);
  seededShuffle(known, hash(store.today())).forEach(add);
  const reviewList = [];
  const r = [...q.reviews], f = [...fresh];
  while (r.length || f.length) { if (r.length) reviewList.push(r.shift()); if (r.length) reviewList.push(r.shift()); if (f.length) reviewList.push(f.shift()); }
  const s = {
    date: store.today(), minutes, welcomeBack, step: reviewList.length ? 'reviews' : lesson ? 'lesson' : 'questions',
    reviews: reviewList, reviewsDone: 0, ratings: {}, lessonId: lesson?.id || null, lessonPart: 'scene',
    questions: qs, qIdx: 0, qResults: {}, startedAt: Date.now()
  };
  if (!qs.length && s.step === 'questions') s.step = 'result';
  saveSess(s);
  return s;
}

const STEPS = ['reviews', 'lesson', 'questions', 'result'];
function stepper(s) {
  return `<ol class="stepper">${STEPS.map((k, i) => `<li class="${k === s.step ? 'on' : STEPS.indexOf(s.step) > i ? 'done' : ''}">
    <span>${STEPS.indexOf(s.step) > i ? doneMark() : X.toNe(i + 1)}</span>${t('today.step.' + k)}</li>`).join('')}</ol>`;
}

function advance(s) {
  const i = STEPS.indexOf(s.step);
  let next = STEPS[i + 1];
  if (next === 'lesson' && !s.lessonId) next = 'questions';
  if (next === 'questions' && !s.questions.length) next = 'result';
  s.step = next;
  saveSess(s);
}

export async function todayScreen() {
  if (needsSetup()) { location.hash = '#/setup'; return ''; }
  let s = sess();
  if (!s) {
    const def = st().settings.sessionMinutes || 10;
    const gap = lastStudyGap();
    return `<a class="back" href="#/home">${icon('back')}${t('lesson.back')}</a>
      ${gap !== null && gap >= 3 ? `<p class="card welcome">${t('today.welcomeBack')}</p>` : ''}
      <h1>${t('today.howLong')}</h1>
      <div class="choices col">${[def, ...[5, 10, 20].filter((n) => n !== def)].map((n) => `<button class="choice big-choice${n === def ? ' on' : ''}" data-act="startSession" data-min="${n}">
        ${t('setup.minN', { n: X.toNe(n) })}<span class="small">${t('today.len.' + n)}</span></button>`).join('')}</div>`;
  }
  if (s.step === 'reviews') {
    if (s.reviewsDone >= s.reviews.length) { advance(s); return todayScreen(); }
    const id = s.reviews[s.reviewsDone];
    const html = await trainer.cardHtml(id, { left: s.reviews.length - s.reviewsDone, done: s.reviewsDone, back: '#/home', mode: 'today' });
    if (!html) { s.reviewsDone += 1; saveSess(s); return todayScreen(); }
    return stepper(s) + html;
  }
  if (s.step === 'lesson') return stepper(s) + await lessonPart(s);
  if (s.step === 'questions') {
    if (s.qIdx >= s.questions.length) { advance(s); return todayScreen(); }
    const q = await getQuestion(s.questions[s.qIdx]);
    if (!q) { s.qIdx += 1; saveSess(s); return todayScreen(); }
    const last = s.qIdx === s.questions.length - 1;
    return stepper(s) + `<p class="muted small">${t('today.qN', { n: X.toNe(s.qIdx + 1), of: X.toNe(s.questions.length) })}</p>
      ${questionHtml(q, { answered: s.qResults[q.id]?.i, ctx: 'today', toNe: X.toNe, nextLabel: last ? t('today.seeResult') : t('words.next') })}`;
  }
  return resultScreen(s);
}

async function lessonPart(s) {
  const { scenes } = await loadContent();
  const sc = scenes.find((x) => x.id === s.lessonId);
  if (!sc) { advance(s); return todayScreen(); }
  const draft = sc.status === 'draft' ? `<p class="banner draft">${t('draft.banner')}</p>` : '';
  if (s.lessonPart === 'scene') {
    return `${draft}<p class="kind">${t('today.scene')}</p><h1>${esc(pick(sc.title))}</h1>
      ${canSpeak() ? `<button class="btn ghost" data-act="speakScene">${icon('sound')} ${t('today.playScene')}</button>` : ''}
      <ol class="scene">${sc.lines.map((l) => {
        const who = sc.cast[l.who] || {};
        return `<li class="line ${l.who === 'suni' ? 'me' : ''}">
          <span class="who">${ja(who.ja || '')}</span>
          <p class="ja">${ja(l.ja)}</p>
          <details><summary>${t('today.translate')}</summary><p>${esc(pick(l))}</p></details></li>`;
      }).join('')}</ol>
      <button class="btn" data-act="lessonNext">${t('today.toIdea')}</button>`;
  }
  return `${draft}<section class="card note idea">
      <h2>${esc(pick(sc.idea.title))}</h2>
      <p class="note-label small">${t('lesson.ourNote')}</p>
      <p>${esc(pick(sc.idea))}</p>
      <p class="key"><span class="muted small">${t('today.keyPhrase')}</span><br><span class="ja">${ja(sc.idea.keyPhrase)}</span></p>
    </section>
    <button class="btn" data-act="lessonNext">${t('today.toQuestions')}</button>`;
}

export function speakScene() {
  // speak each line in order
  loadContent().then(({ scenes }) => {
    const s = sess(); const sc = scenes.find((x) => x.id === s?.lessonId);
    if (!sc) return;
    speak(sc.lines.map((l) => plainJa(l.ja)).join('　'));
  });
}

async function resultScreen(s) {
  if (!s.counted) { s.counted = true; saveSess(s); store.countSession(); }
  const words = await trainer.allWords();
  const cards = trainer.cardsState();
  const tomorrowEnd = (() => { const d = new Date(); d.setDate(d.getDate() + 2); d.setHours(4, 0, 0, 0); return d.getTime(); })();
  const dueTomorrow = words.filter((w) => cards[w.id] && cards[w.id].due < tomorrowEnd).length;
  const remembered = (s.ratings.good || 0) + (s.ratings.easy || 0) + (s.ratings.hard || 0);
  const rightQ = Object.values(s.qResults).filter((r) => r.right).length;
  const wrongQ = Object.values(s.qResults).length - rightQ;
  const { scenes } = await loadContent();
  const sc = scenes.find((x) => x.id === s.lessonId);
  const mins = Math.max(1, Math.round((Date.now() - s.startedAt) / 60000));
  return `${stepper(s)}<section class="card finish center">
    <p class="big-emoji">${icon('sprout')}</p><h1>${t('today.doneTitle')}</h1>
    <p class="muted">${t('today.minutes', { n: X.toNe(mins) })}</p></section>
    <section class="card"><h2>${t('today.improved')}</h2><ul class="bullets">
      ${s.reviews.length ? `<li>${t('today.wordsRemembered', { n: X.toNe(remembered), of: X.toNe(s.reviewsDone) })}</li>` : ''}
      ${sc ? `<li>${t('today.learnedIdea')} ${esc(pick(sc.idea.title).replace(/^[^:：]*[:：]\s*/, ''))}</li>` : ''}
      ${s.questions.length ? `<li>${t('today.questionsRight', { n: X.toNe(rightQ), of: X.toNe(Object.keys(s.qResults).length) })}</li>` : ''}
    </ul></section>
    <section class="card"><h2>${t('today.tomorrow')}</h2><ul class="bullets">
      <li>${t('today.wordsTomorrow', { n: X.toNe(dueTomorrow) })}</li>
      ${wrongQ ? `<li>${t('today.qTomorrow', { n: X.toNe(wrongQ) })}</li>` : ''}
    </ul></section>
    ${feedbackCard()}${thanksCard()}
    <p class="center">${t('today.stop')}</p>
    <a class="btn" href="#/home">${t('today.home')}</a>
    <button class="btn ghost" data-act="startSession" data-min="5">${t('today.more')}</button>`;
}

// ---------- actions ----------

export async function onStart(min) { await newSession(Number(min)); }

export function onRate(rating) {
  const s = sess(); if (!s || s.step !== 'reviews') return;
  const id = s.reviews[s.reviewsDone];
  const again = trainer.applyRating(id, rating);
  s.ratings[rating] = (s.ratings[rating] || 0) + 1;
  s.reviewsDone += 1;
  if (again) s.reviews.splice(Math.min(s.reviewsDone + 3, s.reviews.length), 0, id);
  saveSess(s);
}

export function onLessonNext() {
  const s = sess(); if (!s) return;
  if (s.lessonPart === 'scene') { s.lessonPart = 'idea'; saveSess(s); return; }
  store.setItemProgress(s.lessonId, { status: 'done' });
  advance(s);
}

export async function onAnswer(b) {
  const s = sess(); if (!s) return;
  const q = await getQuestion(b.dataset.qid);
  if (!q || s.qResults[q.id]) return;
  const i = Number(b.dataset.i);
  const right = q.origin === 'word' ? i === q.answer : recordAnswer(q, i);
  s.qResults[q.id] = { i, right };
  saveSess(s);
}

export function onQNext() {
  const s = sess(); if (!s) return;
  s.qIdx += 1;
  if (s.qIdx >= s.questions.length) advance(s); else saveSess(s);
}
