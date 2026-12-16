// One exam-style question card (five options, Japanese), used by Exam practice,
// the placement check and today's session.
import { renderJa, escapeHtml as esc } from './furigana.js';
import { t, pick } from './i18n.js';
import * as store from './storage.js';

const ja = (x) => renderJa(x, store.getState().settings.furigana);

// q: question object. answered: index chosen, or undefined. ctx: string passed back on click.
export function questionHtml(q, { answered, ctx = 'practice', toNe = String, nextLabel } = {}) {
  const done = answered !== undefined && answered !== null;
  const right = done && answered === q.answer;
  return `<article class="card question" data-qid="${esc(q.id)}" ${done ? 'data-answered="1"' : ''}>
    ${q.status === 'draft' ? `<p class="banner draft">${t('draft.banner')}</p>` : ''}
    ${q.origin === 'practice' ? `<p class="tag-line">${t('practice.label')}</p>` : ''}
    ${q.origin === 'word' ? `<p class="tag-line">${t('check.wordq')}</p>` : ''}
    <p class="ja stem">${ja(q.stem)}</p>
    <ol class="options">${q.options.map((o, i) => {
      const cls = done ? (i === q.answer ? ' right' : i === answered ? ' wrong' : '') : '';
      return `<li><button class="option${cls}" data-act="answer" data-ctx="${ctx}" data-qid="${esc(q.id)}" data-i="${i}" ${done ? 'disabled' : ''}>
        <span class="num">${toNe(i + 1)}</span><span class="${q.origin === 'word' ? '' : 'ja'}">${q.origin === 'word' ? esc(o) : ja(o)}</span></button></li>`;
    }).join('')}</ol>
    ${done ? `<div class="feedback">
      <p class="${right ? 'ok' : 'soft'}"><b>${right ? t('practice.correct') : t('practice.wrong') + toNe(q.answer + 1)}</b></p>
      ${q.explanation ? `<p class="note-label small">${t('lesson.ourNote')}</p><p>${esc(pick(q.explanation))}</p>` : ''}
      ${q.optionNotes ? `<ol class="why">${q.optionNotes.map((n, i) => `<li class="${i === q.answer ? 'ok' : ''}"><span class="num">${toNe(i + 1)}</span> ${esc(pick(n))}</li>`).join('')}</ol>` : ''}
      ${nextLabel ? `<button class="btn" data-act="qnext" data-ctx="${ctx}">${nextLabel}</button>` : ''}
    </div>` : ''}
    ${q.source ? `<p class="muted small">${esc(q.source)}</p>` : ''}
  </article>`;
}

// Record an answer in saved progress (for weak-area picks and the subject map).
export function recordAnswer(q, i) {
  const prev = store.getItemProgress(q.id) || { correct: 0, wrong: 0 };
  const right = i === q.answer;
  store.setItemProgress(q.id, {
    correct: prev.correct + (right ? 1 : 0), wrong: prev.wrong + (right ? 0 : 1),
    lastRight: right, lastDay: store.today(), subject: q.subject
  });
  return right;
}
