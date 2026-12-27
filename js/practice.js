// Exam practice: by subject, by Part, or "my weak areas".
import { icon } from './icons.js';
import { renderJa, escapeHtml as esc } from './furigana.js';
import { t, pick } from './i18n.js';
import * as store from './storage.js';
import { isPassedSubject, passedParts } from './parts.js';
import { loadContent } from './content.js';
import { mistakesDue, newQuestions, mixQuestions } from './picker.js';
import { questionHtml, recordAnswer, UI, termsIn, addWordToReviews, recordTap, saveReport } from './question.js';

let X = null; // { exam, term, toNe }
const st = () => store.getState();
let run = null; // { mode, list, idx, answers }
export function initPractice(ctx) { X = ctx; }
const ja = (x) => renderJa(x, store.getState().settings.furigana);
const rec = (id) => store.getItemProgress(id);

function subjectAccuracy(questions, subj) {
  let c = 0, n = 0, facts = 0;
  for (const q of questions.filter((x) => x.subject === subj)) {
    const r = rec(q.id); if (!r) continue;
    c += r.correct || 0; n += (r.correct || 0) + (r.wrong || 0); if (r.reason === 'fact') facts++;
  }
  return { acc: n ? c / n : null, n, facts };
}

async function buildList(mode) {
  const { questions } = await loadContent();
  const groups = X.exam.passRules.groups;
  const groupOf = (s) => groups.findIndex((g) => g.includes(s));
  let pool;
  if (mode === 'sample') {
    // Free sample for a first visit: one question from each Part, no setup needed.
    return X.exam.parts.map((pt) => questions.find((q) => pt.subjects.some((x) => x.id === q.subject) && q.origin !== 'word'))
      .filter(Boolean).map((q) => q.id);
  }
  if (mode === 'weak') pool = questions.filter((q) => !isPassedSubject(q.subject));
  else if (mode.startsWith('part-')) {
    const part = X.exam.parts.find((p) => p.id === mode.slice(5));
    const ids = part ? part.subjects.map((s) => s.id) : [];
    pool = questions.filter((q) => ids.includes(q.subject));
  } else pool = questions.filter((q) => q.subject === mode);
  let fresh = pool.filter((q) => !rec(q.id));
  if (mode === 'weak') {
    const focus = store.getState().plan?.focus || [];
    const weakScore = (q) => {
      const a = subjectAccuracy(questions, q.subject);
      const f = focus.indexOf(groupOf(q.subject));
      return (a.acc === null ? 0.5 : a.acc) - a.facts * 0.1 + (f < 0 ? 0.5 : f * 0.03);
    };
    fresh.sort((a, b) => weakScore(a) - weakScore(b));
  } else if (mode.startsWith('part-')) {
    // Every subject group of the Part, not only the first one in the list.
    const size = Object.fromEntries(X.exam.parts.flatMap((p) => p.subjects).map((s) => [s.id, s.questions]));
    fresh = newQuestions({ questions: pool, rec, groups, focus: store.getState().plan?.focus || [], sizes: groups.map((g) => g.reduce((n, id) => n + size[id], 0)) });
  }
  return mixQuestions({ questions: pool, rec, today: store.today(), count: 10, fresh }).map((q) => q.id);
}

export async function practiceHome() {
  const { questions } = await loadContent();
  const count = (ids) => questions.filter((q) => ids.includes(q.subject)).length;
  const mistakes = mistakesDue(questions, rec, store.today()).length;
  return `
    <h1>${t('practice.title')}</h1>
    <p class="muted">${t('practice.sub')}</p>
    ${questions.length ? `<a class="start small-start" href="#/practice/run/weak" data-act="startpractice">${t('practice.weak')}
      <small>${mistakes ? t('practice.mistakesBack', { n: X.toNe(mistakes) }) : t('practice.weakSub')}</small></a>
    <a class="row mockrow" href="#/mock"><span class="row-main"><b>${icon('mock')} ${t('mock.title')}</b><br><span class="muted small">${t('mock.rowSub')}</span></span><span class="row-side">${icon('next')}</span></a>
    <div class="choices parts">${X.exam.parts.map((p) => {
      const n = count(p.subjects.map((s) => s.id));
      const done = passedParts().includes(p.id);
      return `<a class="choice${done ? ' passed' : ''}" href="#/practice/run/part-${p.id}" data-act="startpractice">${t('exam.part', { id: p.id })}<span class="small">${done ? t('parts.passedTag') : n ? t('practice.count', { n: X.toNe(n) }) : '—'}</span></a>`;
    }).join('')}</div>` : `<p class="card muted">${t('practice.none')}</p>`}
    ${X.exam.parts.map((p) => `<section class="part">
      <h2>${t('exam.part', { id: p.id })} · ${t('exam.qs', { n: X.toNe(p.questions) })}${passedParts().includes(p.id) ? ` <span class="tag ok">${t('parts.passedTag')}</span>` : ''}</h2>
      <ul class="list">${p.subjects.map((s) => {
        const n = count([s.id]);
        return `<li><a class="row" href="#/practice/run/${s.id}" data-act="startpractice">
          <span class="row-main">${ja(X.term(s.id).ja)}<br><span class="muted small">${esc(pick(X.term(s.id)))}</span></span>
          <span class="row-side small">${n ? t('practice.count', { n: X.toNe(n) }) : t('practice.soon')}</span></a></li>`;
      }).join('')}</ul></section>`).join('')}
    <a class="row" href="#/exam"><span class="row-main">${t('practice.aboutExam')}</span><span class="row-side">${icon('next')}</span></a>`;
}

// The run is saved, so closing the app mid-way picks up at the same question.
const saveRun = () => store.setPart('practiceRun', run ? { mode: run.mode, list: run.list, idx: run.idx, answers: run.answers, day: run.day } : null);
// Only today's run is picked up again; a new day builds a new list (mistakes come back first).
function loadRun() {
  if (!run && st().practiceRun) run = { ...st().practiceRun };
  if (run && run.day !== store.today()) run = null;
}
// Opening a practice from the list keeps an unfinished run of the same kind;
// "Practise again" (fresh) always starts over.
export function resetRun(fresh = false, mode = null) {
  loadRun();
  if (fresh || !run || run.idx >= run.list.length || (mode && run.mode !== mode)) { run = null; saveRun(); }
}

export async function runScreen(mode) {
  loadRun();
  if (!run || run.mode !== mode) { run = { mode, list: await buildList(mode), idx: 0, answers: {}, day: store.today() }; saveRun(); }
  const title = mode === 'sample' ? t('sample.title') : mode === 'weak' ? t('practice.weak') : mode.startsWith('part-') ? t('exam.part', { id: mode.slice(5) }) : ja(X.term(mode)?.ja || mode);
  const back = `<a class="back" href="#/practice">${icon('back')}${t('lesson.back')}</a>`;
  const { questions } = await loadContent();
  run.qs = Object.fromEntries(questions.map((q) => [q.id, q]));
  // A question taken back by the reviewer since this run started is skipped.
  while (run.idx < run.list.length && !run.qs[run.list[run.idx]]) run.list.splice(run.idx, 1);
  if (!run.list.length) return `${back}<h1>${title}</h1><p class="card muted">${t('practice.none')}</p>`;
  if (run.idx >= run.list.length) {
    const right = Object.entries(run.answers).filter(([id, i]) => { const q = run.qs?.[id]; return q && q.answer === i; }).length;
    return `${back}<section class="card finish center"><p class="big-emoji">${icon('sprout')}</p>
      <h1>${t('practice.doneTitle')}</h1>
      <p>${t('today.questionsRight', { n: X.toNe(right), of: X.toNe(Object.keys(run.answers).length) })}</p>
      <p class="muted">${t('practice.doneSub')}</p>
      ${mode === 'sample' ? `<p>${t('sample.next')}</p><a class="btn" href="#/setup">${t('sample.start')}</a>` : `<a class="btn" href="#/practice/run/${mode}" data-act="startpractice" data-fresh="1">${t('practice.again')}</a>`}
      <a class="btn secondary" href="#/practice">${t('lesson.back')}</a></section>`;
  }
  const q = run.qs[run.list[run.idx]];
  const last = run.idx === run.list.length - 1;
  return `${back}<h1 class="h-small">${title}</h1>
    <p class="muted small">${t('today.qN', { n: X.toNe(run.idx + 1), of: X.toNe(run.list.length) })}</p>
    <div class="bar"><i style="width:${Math.round(100 * run.idx / run.list.length)}%"></i></div>
    ${questionHtml(q, { answered: run.answers[q.id], ctx: 'practice', nextLabel: last ? t('today.seeResult') : t('words.next') })}`;
}

export async function onAnswer(qid, i) {
  if (!run || run.answers[qid] !== undefined) return;
  const q = run.qs[qid];
  run.answers[qid] = i; saveRun();
  recordAnswer(q, i);
}

export function onNext() { if (run) { run.idx += 1; saveRun(); } }

// Shared handlers for all contexts (practice / today).
export async function getQ(qid) {
  const { questions } = await loadContent();
  return questions.find((q) => q.id === qid);
}

export async function onTapWord(el) {
  const card = el.closest('.question');
  const q = await getQ(card.dataset.qid); if (!q) return;
  UI[q.id] = { ...(UI[q.id] || {}), popup: { base: el.dataset.base, reading: el.dataset.reading } };
  recordTap(q, el.dataset.base);
}

export async function onReason(qid, r) {
  const q = await getQ(qid); if (!q) return;
  store.setItemProgress(qid, { reason: r });
  let message;
  if (r === 'japanese') {
    const added = termsIn(q).filter((g) => addWordToReviews(g.id));
    message = added.length
      ? t('practice.jaAdded', { w: added.map((g) => g.ja.replace(/\[([^\]|]+)\|[^\]]+\]/g, '$1')).join('、') })
      : t('practice.jaTip');
  } else {
    message = t('practice.factMore', { s: (X.term(q.subject)?.ja || '').replace(/\[([^\]|]+)\|[^\]]+\]/g, '$1') });
    // Next practice: one more question from the same subject, if there is one.
    if (run) {
      const { questions } = await loadContent();
      const more = questions.find((x) => x.subject === q.subject && !run.list.includes(x.id));
      if (more) { run.list.splice(run.idx + 1, 0, more.id); saveRun(); }
    }
  }
  UI[qid] = { ...(UI[qid] || {}), reason: r, message };
}

export function onReport(qid) { UI[qid] = { ...(UI[qid] || {}), report: true }; }
export function onSendReport(form) {
  const qid = form.dataset.qid;
  const r = saveReport(qid, form.querySelector('input[name=kind]:checked')?.value || 'other', form.querySelector('textarea').value);
  UI[qid] = { ...(UI[qid] || {}), report: false, reported: r === 'ok' ? true : r };
}
