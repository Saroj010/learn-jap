// One exam-style question card (five options, Japanese), used by Exam practice,
// the placement check and today's session.
import { icon, doneMark } from './icons.js';
import { renderJa, plainJa, escapeHtml as esc } from './furigana.js';
import { t, pick } from './i18n.js';
import * as store from './storage.js';
import { newCard } from './srs.js';

// Temporary screen state per question (word popup, report form, chosen reason).
export const UI = {};

let Q = { glossary: { terms: [] }, examWords: { stem: [], absolute: [] }, wordIdsByTerm: {}, toNe: String };
export function initQuestion(ctx) { Q = { ...Q, ...ctx }; }

const fg = () => store.getState().settings.furigana;
const ja = (x, opts) => renderJa(x, fg(), opts);

// "How is this word read?": the furigana would give the answer away, so it is left off until answered.
export function hiddenReadings(q) {
  const options = q.options.map(plainJa);
  return new Set([...String(q.stem).matchAll(/\[[^\[\]|]+\|([^\[\]|]+)/g)].map((m) => m[1]).filter((r) => options.includes(r)));
}

function stemTips(q) {
  const text = plainJa(q.stem);
  return Q.examWords.stem.filter((w) => text.includes(w.ja));
}
function absoluteIn(q) {
  return q.options.map((o, i) => ({ i, words: Q.examWords.absolute.filter((w) => plainJa(o).includes(w.ja)) }))
    .filter((x) => x.words.length);
}
// Glossary terms that appear in the question (for "add to word reviews").
export function termsIn(q) {
  const text = plainJa(q.stem) + q.options.map(plainJa).join(' ');
  return Q.glossary.terms.filter((g) => g.kind !== 'subject' && text.includes(plainJa(g.ja)));
}

function originLabel(q) {
  if (q.origin === 'practice') return `<p class="tag-line">${t('practice.label')}</p>`;
  if (q.origin === 'word') return `<p class="tag-line">${t('check.wordq')}</p>`;
  if (q.origin === 'official') return `<p class="tag-line official">${t('practice.official', { e: Q.toNe(q.examNumber || '?'), n: Q.toNe(q.questionNumber || '?') })}</p>`;
  return '';
}

// state: { answered: index|undefined, reason, popup: {base, reading}, report: bool, reported: bool, message }
export function questionHtml(q, { answered, ctx = 'practice', toNe = Q.toNe, nextLabel, check = false, noReason = false } = {}) {
  const ui = UI[q.id] || {};
  const done = answered !== undefined && answered !== null;
  const right = done && answered === q.answer;
  const tips = check ? [] : stemTips(q);
  const pop = ui.popup;
  let popHtml = '';
  if (pop) {
    const g = Q.glossary.terms.find((x) => plainJa(x.ja).includes(pop.base) && (plainJa(q.stem) + q.options.map(plainJa).join('')).includes(plainJa(x.ja)));
    popHtml = `<div class="wordpop" role="status"><p class="ja big">${esc(g ? plainJa(g.ja) : pop.base)}</p>
      <p class="reading">${esc(g ? g.ja.replace(/\[([^\]|]+)\|([^\]|]+)(\|h)?\]/g, '$2') : pop.reading)}</p>
      <p>${g ? `<b>${esc(pick(g))}</b>${g.status === 'draft' && !Q.wordIdsByTerm[g.id] ? ' <span class="tag">' + t('draft.tag') + '</span>' : ''}` : `<span class="muted">${t('practice.noMeaning')}</span>`}</p>
      <p class="muted small">${t('practice.tapAdded')}</p></div>`;
  }
  const abs = done ? absoluteIn(q) : [];
  return `<article class="card question" data-qid="${esc(q.id)}" data-ctx="${ctx}" ${done ? 'data-answered="1"' : ''}>
    ${q.status === 'draft' ? `<p class="banner draft">${t('draft.banner')}</p>` : ''}
    ${originLabel(q)}
    <p class="ja stem">${ja(q.stem, { tappable: !check && !done, hide: done ? null : hiddenReadings(q) })}</p>
    ${!check && !done ? `<p class="muted small tapnote">${t('practice.tapHint')}</p>` : ''}
    ${popHtml}
    ${tips.length ? `<div class="tips">${tips.map((w) => `<p><span class="ja hl">${esc(w.ja)}</span> ${esc(pick(w))}</p>`).join('')}</div>` : ''}
    <ol class="options">${q.options.map((o, i) => {
      const cls = done ? (i === q.answer ? ' right' : i === answered ? ' wrong' : '') : '';
      return `<li><button class="option${cls}" data-act="answer" data-ctx="${ctx}" data-qid="${esc(q.id)}" data-i="${i}" ${done ? 'disabled' : ''}>
        <span class="num">${toNe(i + 1)}</span><span class="${q.origin === 'word' ? '' : 'ja'}">${q.origin === 'word' ? esc(o) : ja(o)}</span></button></li>`;
    }).join('')}</ol>
    ${done ? `<div class="feedback">
      <p class="${right ? 'ok' : 'soft'}"><b>${right ? t('practice.correct') : t('practice.wrong') + toNe(q.answer + 1)}</b></p>
      ${!right && !check && !noReason && q.origin !== 'word' ? (ui.reason
        ? `<p class="card note small">${esc(ui.message || '')}</p>`
        : `<div class="reason"><p><b>${t('practice.why')}</b></p>
          <button class="btn secondary" data-act="reason" data-r="fact" data-ctx="${ctx}" data-qid="${esc(q.id)}">${t('practice.whyFact')}</button>
          <button class="btn secondary" data-act="reason" data-r="japanese" data-ctx="${ctx}" data-qid="${esc(q.id)}">${t('practice.whyJa')}</button></div>`) : ''}
      ${q.explanation ? `<p class="note-label small">${t('lesson.ourNote')}</p><p>${esc(pick(q.explanation))}</p>` : ''}
      ${q.optionNotes ? `<ol class="why">${q.optionNotes.map((n, i) => `<li class="${i === q.answer ? 'ok' : ''}"><span class="num">${toNe(i + 1)}</span> ${esc(pick(n))}</li>`).join('')}</ol>` : ''}
      ${q.keyPhrase ? `<p class="key"><span class="muted small">${t('today.keyPhrase')}</span><br><span class="ja">${ja(q.keyPhrase)}</span></p>` : ''}
      ${abs.length ? `<div class="tips">${abs.map((x) => x.words.map((w) => `<p>${t('practice.absIn', { n: toNe(x.i + 1) })} <span class="ja hl">${esc(w.ja)}</span>: ${esc(pick(w))}</p>`).join('')).join('')}</div>` : ''}
      ${nextLabel ? `<button class="btn" data-act="qnext" data-ctx="${ctx}">${nextLabel}</button>` : ''}
    </div>` : ''}
    ${!check && q.origin !== 'word' ? reportHtml(q, ui, ctx) : ''}
    ${q.source && (q.origin !== 'practice' || q.status === 'draft') ? `<p class="muted small">${esc(q.source)}</p>` : ''}
  </article>`;
}

function reportHtml(q, ui, ctx) {
  if (ui.reported) return `<p class="muted small">${doneMark()} ${t(ui.reported === 'limit' ? 'report.limit' : ui.reported === 'dup' ? 'report.dup' : 'report.thanks')}</p>`;
  if (!ui.report) return `<button class="linkbtn" data-act="report" data-ctx="${ctx}" data-qid="${esc(q.id)}">${icon('flag')} ${t('report.button')}</button>`;
  return `<form class="report card" data-qid="${esc(q.id)}">
    <p><b>${t('report.title')}</b></p>
    ${['answer', 'japanese', 'nepali', 'other'].map((k, i) => `<label class="radio"><input type="radio" name="kind" value="${k}" ${i === 0 ? 'checked' : ''}> ${t('report.k.' + k)}</label>`).join('')}
    <textarea name="text" rows="3" placeholder="${t('report.placeholder')}"></textarea>
    <p class="muted small">${t('report.privacy')}</p>
    <button class="btn" type="button" data-act="sendReport" data-ctx="${ctx}" data-qid="${esc(q.id)}">${t('report.send')}</button>
  </form>`;
}

// Record an answer. Wrong answers stay "open" until answered right on 2 different days.
export function recordAnswer(q, i) {
  const prev = store.getItemProgress(q.id) || { correct: 0, wrong: 0 };
  const right = i === q.answer;
  const day = store.today();
  let { wrongOpen = false, rightDays = [] } = prev;
  if (!right) { wrongOpen = true; rightDays = []; }
  else if (wrongOpen && !rightDays.includes(day)) {
    rightDays = [...rightDays, day];
    if (rightDays.length >= 2) wrongOpen = false;
  }
  store.setItemProgress(q.id, {
    correct: prev.correct + (right ? 1 : 0), wrong: prev.wrong + (right ? 0 : 1),
    lastRight: right, lastDay: day, subject: q.subject, wrongOpen, rightDays
  });
  store.logAnswer(right, Q.groupOf ? Q.groupOf(q.subject) : -1);
  return right;
}

// Put a word card into today's reviews (used for tapped words and "I didn't understand the Japanese").
export function addWordToReviews(termId) {
  const wid = Q.wordIdsByTerm[termId];
  if (!wid) return false;
  const rec = store.getItemProgress(wid);
  const srs = rec?.srs ? { ...rec.srs, due: Math.min(rec.srs.due, Date.now()) } : { ...newCard(), due: Date.now(), fromTap: true };
  store.setItemProgress(wid, { srs });
  return true;
}

export function recordTap(q, base) {
  const p = store.getState().progress;
  const tapped = { ...(p.tapped || {}) };
  tapped[base] = (tapped[base] || 0) + 1;
  store.setPart('progress', { ...p, tapped });
  const text = plainJa(q.stem) + q.options.map(plainJa).join('');
  const g = Q.glossary.terms.find((x) => plainJa(x.ja).includes(base) && text.includes(plainJa(x.ja)));
  if (g) addWordToReviews(g.id);
}

// Up to 10 reports a day from one phone, and one per question and kind a day:
// enough for real mistakes, and it keeps the owner's list free of repeats.
export const REPORTS_PER_DAY = 10;
export function saveReport(qid, kind, text) {
  const day = new Date().toISOString().slice(0, 10);
  const todays = (store.getState().reports || []).filter((r) => String(r.at || '').slice(0, 10) === day);
  if (todays.length >= REPORTS_PER_DAY) return 'limit';
  if (todays.some((r) => r.qid === qid && r.kind === kind)) return 'dup';
  const reports = [...(store.getState().reports || []), { qid, kind, text: String(text || '').slice(0, 500), at: new Date().toISOString(), app: window.APP_VERSION }];
  store.setPart('reports', reports);
  // Also send it to the owner when online (no account needed). It stays on the phone either way.
  import('./cloud.js').then((c) => c.sendReport({ qid, kind, text, lang: store.getState().settings.lang })).catch(() => {});
  return 'ok';
}
