// Mock exam following the rules in data/exam-settings.json.
// Saved after every tap; the timer only runs while the page is open.
import { icon, doneMark } from './icons.js';
import { renderJa, escapeHtml as esc } from './furigana.js';
import { t, pick } from './i18n.js';
import * as store from './storage.js';
import { loadContent } from './content.js';
import { questionHtml, recordAnswer, hiddenReadings } from './question.js';
import { passedParts, neededParts } from './parts.js';

let X = null; // { exam, term, toNe }
let confirming = null; // 'end' | 'replace:<mode>' — in-page confirm, no pop-up dialogs
export function initMock(ctx) { X = ctx; }
const st = () => store.getState();
const M = () => st().mock;
const save = (m) => store.setPart('mock', m);

const allSubjects = () => X.exam.parts.flatMap((p) => p.subjects.map((s) => ({ ...s, part: p.id })));
const groupOf = (subj) => X.exam.passRules.groups.findIndex((g) => g.includes(subj));
const partOf = (subj) => allSubjects().find((s) => s.id === subj)?.part;
const fmtTime = (sec) => { sec = Math.max(0, Math.round(sec)); const m = Math.floor(sec / 60), s = sec % 60; return `${X.toNe(m)}:${X.toNe(String(s).padStart(2, '0'))}`; };
const jaFg = (x, force, opts) => renderJa(x, force || st().settings.furigana, opts);

// How many questions to take per subject.
function allocation(mode) {
  const subs = allSubjects();
  if (mode !== 'short') return Object.fromEntries(subs.map((s) => [s.id, s.questions]));
  // 25 questions: at least 1 per subject group, the rest by size.
  const total = 25; const groups = X.exam.passRules.groups;
  const alloc = Object.fromEntries(subs.map((s) => [s.id, 0]));
  groups.forEach((g) => { const big = g.map((id) => subs.find((s) => s.id === id)).sort((a, b) => b.questions - a.questions)[0]; alloc[big.id] = 1; });
  let left = total - groups.length;
  const sum = subs.reduce((n, s) => n + s.questions, 0);
  const extra = subs.map((s) => ({ id: s.id, want: (s.questions / sum) * total - alloc[s.id] })).sort((a, b) => b.want - a.want);
  for (const e of extra) { if (left <= 0) break; if (e.want > 0.5) { alloc[e.id] += 1; left--; } }
  for (const e of extra) { if (left <= 0) break; alloc[e.id] += 1; left--; }
  return alloc;
}

function pickQuestions(questions, subjects, alloc) {
  const out = [];
  for (const s of subjects) {
    // Never answered first, then the ones answered longest ago, so each mock is different.
    const last = (q) => { const r = st().progress.items[q.id]; return r ? r.lastDay || '0' : ''; };
    const pool = questions.filter((q) => q.subject === s.id && q.origin !== 'word')
      .sort((a, b) => (last(a) < last(b) ? -1 : last(a) > last(b) ? 1 : 0));
    out.push(...pool.slice(0, alloc[s.id] || 0).map((q) => q.id));
  }
  return out;
}

async function create(mode, timing) {
  const { questions } = await loadContent();
  const subs = allSubjects();
  const alloc = allocation(mode);
  const tm = X.exam.timeMinutes[timing === 'extended' ? 'foreignOnRequest' : 'standard'];
  const fullAm = X.exam.parts.find((p) => p.id === 'A').questions;
  const fullPm = X.exam.parts.filter((p) => p.id !== 'A').reduce((n, p) => n + p.questions, 0);
  const sessions = [];
  const mk = (name, partIds) => {
    const sSubs = subs.filter((s) => partIds.includes(s.part));
    const qids = pickQuestions(questions, sSubs, alloc);
    const full = sSubs.reduce((n, s) => n + (alloc[s.id] || 0), 0);
    // Minutes per question. Taking one Part alone has its own official time (exam-settings timeMinutes.partOnly).
    const key = partIds.join('');
    const only = mode !== 'full' && mode !== 'short' && X.exam.timeMinutes.partOnly?.[key];
    const mult = timing === 'extended' ? (X.exam.timeMinutes.foreignOnRequest.multiplier || 1) : 1;
    const partQs = X.exam.parts.filter((p) => partIds.includes(p.id)).reduce((n, p) => n + p.questions, 0);
    // Extended A and B+C use the official clock times; B or C alone: the guide only says 1.5x.
    const ext = timing === 'extended' && { A: tm.morning, BC: tm.afternoon }[key];
    const base = only ? (ext || only * mult) / partQs : name === 'am' ? tm.morning / fullAm : tm.afternoon / fullPm;
    sessions.push({ name, parts: partIds, qids, planned: full, limitSec: Math.round(base * full * 60), elapsed: 0, done: false });
  };
  if (mode === 'full' || mode === 'short') {
    // Parts the learner already passed are left out, like in the real exam.
    const need = neededParts();
    if (need.includes('A')) mk('am', ['A']);
    const pm = ['B', 'C'].filter((p) => need.includes(p));
    if (pm.length) mk('pm', pm);
  } else if (mode === 'BC') mk('pm', ['B', 'C']);
  else mk(mode === 'A' ? 'am' : 'pm', [mode]);
  const m = { id: Date.now(), mode, timing, sessions, cur: 0, idx: 0, answers: {}, flags: {}, started: store.today(), finished: false };
  save(m);
  return m;
}

// ---------- screens ----------

export async function mockHome() {
  const { questions } = await loadContent();
  const real = questions.filter((q) => q.origin !== 'word');
  const m = M();
  const resume = m && !m.finished;
  const choice = (mode, title, sub) => `<button class="choice big-choice mockmode" data-act="mockMode" data-mode="${mode}">${title}<span class="small">${sub}</span></button>`;
  const tm = X.exam.timeMinutes;
  return `<a class="back" href="#/practice">${icon('back')}${t('lesson.back')}</a>
    <h1>${t('mock.title')}</h1>
    <p class="muted">${t('mock.sub')}</p>
    ${resume ? `<a class="start small-start" href="#/mock/run">${t('mock.resume')}<small>${t('mock.resumeSub', { n: X.toNe(Object.keys(m.answers).length) })}</small></a>` : ''}
    ${!real.length ? `<p class="card muted">${t('practice.none')}</p>` : `
    ${real.length < X.exam.format.totalQuestions ? `<p class="card note small">${t('mock.smallBank', { n: X.toNe(real.length), of: X.toNe(X.exam.format.totalQuestions) })}</p>` : ''}
    <h2>${t('mock.chooseTime')}</h2>
    <div class="choices col">
      <button class="choice big-choice${(st().mockTiming || 'extended') === 'standard' ? ' on' : ''}" data-act="mockTiming" data-v="standard">${t('mock.standard')}<span class="small">${t('mock.minutes', { a: X.toNe(tm.standard.morning), p: X.toNe(tm.standard.afternoon) })}</span></button>
      <button class="choice big-choice${(st().mockTiming || 'extended') === 'extended' ? ' on' : ''}" data-act="mockTiming" data-v="extended">${t('mock.extended')}<span class="small">${t('mock.minutes', { a: X.toNe(tm.foreignOnRequest.morning), p: X.toNe(tm.foreignOnRequest.afternoon) })} · ${t('mock.fullFurigana')}</span></button>
    </div>
    <h2>${t('mock.chooseType')}</h2>
    <div class="choices col">
      ${choice('full', t('mock.full'), t('mock.fullSub'))}
      ${choice('short', t('mock.short'), t('mock.shortSub'))}
      ${passedParts().length ? `<p class="small ok">${doneMark()} ${t('mock.passedLeftOut', { p: passedParts().join('・') })}</p>` : ''}
      ${choice('BC', t('mock.mode.BC'), t('exam.qs', { n: X.toNe(X.exam.parts.filter((x) => x.id !== 'A').reduce((n, x) => n + x.questions, 0)) }))}
      ${['A', 'B', 'C'].map((p) => choice(p, t('mock.partOnly', { p }), t('exam.qs', { n: X.toNe(X.exam.parts.find((x) => x.id === p).questions) }) + (passedParts().includes(p) ? ' · ' + t('parts.passedTag') : ''))).join('')}
    </div>`}
    ${confirming?.startsWith('replace:') ? `<div class="card confirm"><p>${t('mock.replace')}</p>
      <button class="btn" data-act="mockMode" data-mode="${confirming.slice(8)}" data-sure="1">${t('mock.yesNew')}</button>
      <button class="btn secondary" data-act="mockCancel">${t('mock.keep')}</button></div>` : ''}
    ${(st().mocks || []).length ? `<h2>${t('mock.history')}</h2><ul class="list">${st().mocks.slice(-5).reverse().map((h) => `<li class="row"><span class="row-main">${esc(h.date)} · ${t('mock.mode.' + h.mode)}</span><span class="row-side">${X.toNe(h.right)}/${X.toNe(h.total)}</span></li>`).join('')}</ul>` : ''}`;
}

export async function onMode(mode, sure = false) {
  const m = M();
  if (m && !m.finished && !sure) { confirming = 'replace:' + mode; return false; }
  confirming = null;
  await create(mode, st().mockTiming || 'extended');
  return true;
}
export function cancelConfirm() { confirming = null; }
export function onTiming(v) { store.setPart('mockTiming', v); }

function curSession(m) { return m.sessions[m.cur]; }
export function timeLeft(m = M()) { const s = curSession(m); return s.limitSec - s.elapsed; }

export async function runScreen() {
  const m = M();
  if (!m) { location.hash = '#/mock'; return ''; }
  if (m.finished) { location.hash = '#/mock/result'; return ''; }
  const s = curSession(m);
  if (s.done) return breakScreen(m);
  const { questions } = await loadContent();
  const byId = Object.fromEntries(questions.map((q) => [q.id, q]));
  // Questions taken back by the reviewer since this mock started are left out.
  if (s.qids.some((id) => !byId[id])) { s.qids = s.qids.filter((id) => byId[id]); m.idx = Math.max(0, Math.min(m.idx, s.qids.length - 1)); save(m); }
  if (!s.qids.length) { endSession(m); save(m); return runScreen(); }
  const qid = s.qids[m.idx];
  const q = byId[qid];
  const force = m.timing === 'extended' ? 'all' : null;
  const answered = s.qids.filter((id) => m.answers[id] !== undefined).length;
  const offset = m.sessions.slice(0, m.cur).reduce((n, x) => n + x.qids.length, 0);
  return `<div class="mockbar" role="timer">
      <span>${t(s.name === 'am' ? 'mock.morning' : 'mock.afternoon')} · ${s.parts.map((p) => t('exam.part', { id: p })).join('・')}</span>
      <b id="mocktime" class="${timeLeft(m) < 300 ? 'low' : ''}">${t('mock.left')} ${fmtTime(timeLeft(m))}</b>
    </div>
    <p class="muted small">${t('mock.qOf', { n: X.toNe(offset + m.idx + 1), of: X.toNe(offset + s.qids.length) })} · ${t('mock.answered', { n: X.toNe(answered), of: X.toNe(s.qids.length) })}</p>
    <article class="card question mockq" data-qid="${esc(qid)}">
      ${q.status === 'draft' ? '<span class="tag">DRAFT</span>' : ''}
      ${q.origin === 'practice' ? `<p class="tag-line">${t('practice.label')}</p>` : ''}
      <p class="ja stem"><b>${t('mock.q')}${X.toNe(offset + m.idx + 1)}</b>　${jaFg(q.stem, force, { hide: hiddenReadings(q) })}</p>
      <ol class="options">${q.options.map((o, i) => `<li><button class="option${m.answers[qid] === i ? ' chosen' : ''}" data-act="mockAnswer" data-i="${i}" aria-pressed="${m.answers[qid] === i}">
        <span class="num">${X.toNe(i + 1)}</span><span class="ja">${jaFg(o, force)}</span></button></li>`).join('')}</ol>
    </article>
    <button class="btn ghost flag${m.flags[qid] ? ' on' : ''}" data-act="mockFlag" aria-pressed="${!!m.flags[qid]}">${m.flags[qid] ? icon('flag') + ' ' + t('mock.flagged') : icon('flag') + ' ' + t('mock.flag')}</button>
    <div class="mocknav">
      <button class="btn secondary" data-act="mockGo" data-d="-1" ${m.idx === 0 ? 'disabled' : ''}>${icon('back')}${t('mock.prev')}</button>
      <button class="btn" data-act="mockGo" data-d="1" ${m.idx === s.qids.length - 1 ? 'disabled' : ''}>${t('mock.next')} ${icon('next')}</button>
    </div>
    <details class="card grid-wrap"><summary>${t('mock.all')}</summary>
      <div class="qgrid">${s.qids.map((id, i) => `<button class="qcell${m.answers[id] !== undefined ? ' a' : ''}${m.flags[id] ? ' f' : ''}${i === m.idx ? ' cur' : ''}" data-act="mockJump" data-i="${i}">${X.toNe(offset + i + 1)}${m.flags[id] ? ' ' + icon('flag') : ''}</button>`).join('')}</div>
      <p class="muted small">${t('mock.legend').replace('⚑', icon('flag'))}</p>
    </details>
    ${confirming === 'end' ? `<div class="card confirm"><p>${(() => { const blank = s.qids.filter((id) => m.answers[id] === undefined).length; return blank ? t('mock.confirmBlank', { n: X.toNe(blank) }) : t('mock.confirmEnd'); })()}</p>
      <button class="btn" data-act="mockEnd" data-sure="1">${t('mock.yesEnd')}</button>
      <button class="btn secondary" data-act="mockCancel">${t('mock.keepGoing')}</button></div>`
      : `<button class="btn secondary" data-act="mockEnd">${t(m.cur < m.sessions.length - 1 ? 'mock.endSession' : 'mock.finish')}</button>`}`;
}

function breakScreen(m) {
  const next = m.sessions[m.cur + 1];
  return `<section class="card center finish"><p class="big-emoji">${icon('tea')}</p>
    <h1>${t('mock.breakTitle')}</h1><p>${t('mock.breakText')}</p>
    <button class="btn" data-act="mockNextSession">${t('mock.startAfternoon', { n: X.toNe(Math.round(next.limitSec / 60)) })}</button>
    <button class="btn ghost" data-act="mockStopHere">${t('mock.stopHere')}</button></section>`;
}

export function tick(sec) {
  const m = M(); if (!m || m.finished) return null;
  const s = curSession(m); if (s.done) return null;
  s.elapsed += sec;
  const timeUp = s.elapsed >= s.limitSec;
  if (timeUp) { s.done = true; s.timeUp = true; endSession(m); }
  save(m);
  return { left: timeLeft(m), timeUp, text: `${t('mock.left')} ${fmtTime(timeLeft(m))}` };
}

function endSession(m) {
  const s = curSession(m); s.done = true;
  if (m.cur >= m.sessions.length - 1) finish(m);
}

export function onAnswer(i) { const m = M(); const q = curSession(m).qids[m.idx]; m.answers[q] = Number(i); save(m); }
export function onFlag() { const m = M(); const q = curSession(m).qids[m.idx]; m.flags[q] = !m.flags[q]; save(m); }
export function onGo(d) { const m = M(); const n = curSession(m).qids.length; m.idx = Math.max(0, Math.min(n - 1, m.idx + Number(d))); save(m); }
export function onJump(i) { const m = M(); m.idx = Number(i); save(m); }
export function onEnd(sure = false) {
  const m = M();
  if (!sure) { confirming = 'end'; return; }
  confirming = null;
  endSession(m); save(m);
}
export function onNextSession() { const m = M(); m.cur += 1; m.idx = 0; save(m); }
export function onStopHere() { const m = M(); finish(m); save(m); }

async function finish(m) {
  m.finished = true;
  const { questions } = await loadContent();
  const byId = Object.fromEntries(questions.map((q) => [q.id, q]));
  const all = m.sessions.filter((s) => s.done || s.elapsed > 0).flatMap((s) => s.qids);
  const right = all.filter((id) => byId[id] && m.answers[id] === byId[id].answer).length;
  const hist = [...(st().mocks || []), { date: store.today(), mode: m.mode, timing: m.timing, right, total: all.length }].slice(-20);
  store.setPart('mocks', hist);
  // Answers count like any other practice: mistakes come back in the daily study. Blanks are not recorded.
  for (const id of all) if (byId[id] && m.answers[id] !== undefined) recordAnswer(byId[id], m.answers[id]);
  save(m);
}

export async function resultScreen() {
  const m = M();
  if (!m) { location.hash = '#/mock'; return ''; }
  if (!m.finished) { location.hash = '#/mock/run'; return ''; }
  const { questions } = await loadContent();
  const byId = Object.fromEntries(questions.map((q) => [q.id, q]));
  // A session counts once it was started, even if the learner stopped early; blanks count as wrong (like the real exam).
  const takenSessions = m.sessions.filter((s) => s.done || s.elapsed > 0);
  const taken = takenSessions.flatMap((s) => s.qids).filter((id) => byId[id]);
  const isRight = (id) => m.answers[id] === byId[id].answer;
  const right = taken.filter(isRight).length;
  const total = taken.length;
  const blank = taken.filter((id) => m.answers[id] === undefined).length;
  const fullSet = total === X.exam.format.totalQuestions;
  const groups = X.exam.passRules.groups.map((g, i) => {
    const ids = taken.filter((id) => groupOf(byId[id].subject) === i);
    return { i, g, n: ids.length, c: ids.filter(isRight).length };
  });
  const zeroGroups = groups.filter((g) => g.n && g.c === 0);
  const target = X.exam.practiceTarget; const past = X.exam.pastResults?.[0];
  const pct = total ? right / total : 0;
  const targetPct = target.score / target.outOf;
  // Each Part on its own: compared with the last exam's Part pass mark (as a share of that Part), and no zero group in it.
  const parts = X.exam.parts.map((p) => {
    const ids = taken.filter((id) => partOf(byId[id].subject) === p.id);
    const c = ids.filter(isRight).length;
    const mark = past?.partPassMarks?.[p.id];
    const markPct = mark != null ? mark / p.questions : null;
    const zero = zeroGroups.some((g) => g.g.every((sid) => partOf(sid) === p.id));
    const ok = ids.length && markPct != null ? c / ids.length >= markPct && !zero : null;
    return { id: p.id, n: ids.length, c, markPct, zero, ok };
  }).filter((p) => p.n);
  const allParts = parts.length === X.exam.parts.length;
  let headline, headCls = '';
  if (!allParts) { headline = t('mock.headParts', { p: parts.map((p) => p.id).join('・') }); }
  else if (zeroGroups.length) { headline = t('mock.headZero', { n: X.toNe(zeroGroups.length) }); headCls = 'warnbox'; }
  else headline = pct >= targetPct ? t('mock.aboveTarget', { s: X.toNe(target.score), o: X.toNe(target.outOf) }) : t('mock.belowTarget', { s: X.toNe(target.score), o: X.toNe(target.outOf) });
  // Next steps: zero groups first, then lowest share, bigger exam groups first.
  const weight = (g) => g.g.reduce((n, id) => n + (allSubjects().find((s) => s.id === id)?.questions || 0), 0);
  const next = groups.filter((g) => g.n).sort((a, b) => (a.c / a.n) - (b.c / b.n) || weight(b) - weight(a)).slice(0, 3);
  const gName = (g) => g.g.map((id) => jaFg(X.term(id).ja)).join(' ＋ ');
  const timeUps = m.sessions.filter((s) => s.timeUp).length;
  const pctTxt = (x) => X.toNe(Math.round(x * 100)) + '%';
  return `<a class="back" href="#/practice">${icon('back')}${t('lesson.back')}</a>
    <h1>${t('mock.resultTitle')}</h1>
    <p class="muted small">${t('mock.mode.' + m.mode)} · ${t(m.timing === 'extended' ? 'mock.extended' : 'mock.standard')}${timeUps ? ' · ' + t('mock.timeUp') : ''}</p>
    <section class="card score">
      <p class="bigscore">${X.toNe(right)}<span> / ${X.toNe(fullSet ? X.exam.format.totalQuestions : total)}</span></p>
      ${!fullSet ? `<p class="muted small">${t('mock.partialNote', { n: X.toNe(total), of: X.toNe(X.exam.format.totalQuestions), p: X.toNe(Math.round(pct * 100)) })}</p>` : ''}
      ${blank ? `<p class="small">${t('mock.blankNote', { n: X.toNe(blank) })}</p>` : ''}
      ${total < 40 ? `<p class="small needs">${t('mock.fewNote', { n: X.toNe(total) })}</p>` : ''}
    </section>
    <section class="card ${headCls}" id="mockhead">
      <h2>${t('mock.target')}</h2>
      ${allParts ? `<div class="meter"><i style="width:${Math.round(pct * 100)}%"></i><b style="left:${Math.round(targetPct * 100)}%"></b></div>` : ''}
      <p><b>${headline}</b></p>
      <p class="muted small">${t('mock.notPrediction', { m: X.toNe(past?.passMark ?? '?'), e: X.toNe(past?.exam ?? '?') })}</p>
    </section>
    <section class="card" id="mockparts">
      <h2>${t('mock.partsTitle')}</h2>
      <ul class="list">${parts.map((p) => `<li class="partrow ${p.ok === true ? 'okp' : p.ok === false ? 'nop' : ''}">
        <span><b>${t('exam.part', { id: p.id })}</b> ${X.toNe(p.c)}/${X.toNe(p.n)} (${pctTxt(p.c / p.n)})</span>
        <span class="small">${p.ok === null ? '' : p.zero ? t('mock.partZero') : p.ok ? t('mock.partAbove', { m: pctTxt(p.markPct), e: X.toNe(past.exam) }) : t('mock.partBelow', { m: pctTxt(p.markPct), e: X.toNe(past.exam) })}</span></li>`).join('')}</ul>
      <p class="muted small">${t('mock.partNote')}</p>
    </section>
    <h2>${t('mock.groups')}</h2>
    <p class="muted small">${t('progress.mapHint')}</p>
    <ol class="map">${groups.map((g) => {
      const cls = !g.n ? '' : g.c === 0 ? 'zero' : g.c / g.n < 0.3 || (g.c === 1 && g.n >= 4) ? 'near' : 'okg';
      return `<li class="group ${cls}"><span class="gnum">${X.toNe(g.i + 1)}</span><span class="gname">${gName(g)}
        ${cls === 'zero' ? `<br><b class="warn">${icon('warn')} ${t('mock.zeroWarn')}</b>` : cls === 'near' ? `<br><span class="warn2">${t('mock.nearWarn')}</span>` : ''}</span>
        <span class="gstate">${g.n ? `${X.toNe(g.c)}/${X.toNe(g.n)}` : t('mock.notAsked')}</span></li>`;
    }).join('')}</ol>
    <h2>${t('mock.next3')}</h2>
    ${next.map((g, k) => `<a class="row" href="#/practice/run/${g.g[0]}" data-act="startpractice"><span class="row-main">${X.toNe(k + 1)}. ${gName(g)}<br><span class="muted small">${X.toNe(g.c)}/${X.toNe(g.n)}</span></span><span class="row-side">${t('mock.study')} ${icon('next')}</span></a>`).join('')}
    <details class="card"><summary><b>${t('mock.review')}</b></summary>
      ${taken.map((id) => questionHtml(byId[id], { answered: m.answers[id] ?? -1, ctx: 'mockreview', noReason: true })).join('')}
    </details>
    <a class="btn secondary" href="#/mock">${t('mock.another')}</a>`;
}
