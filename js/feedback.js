// Three short questions, asked once after the 5th finished session.
// "Later" asks again after 5 more sessions; a second "Later" stops asking.
import { icon } from './icons.js';
import { t } from './i18n.js';
import * as store from './storage.js';
import { escapeHtml as esc } from './furigana.js';

const ASK_AT = 5;
const HELPED = ['words', 'questions', 'mock', 'work', 'nepali'];
const fbState = () => store.getState().feedback || {};
let draft = {};

export function shouldAsk() {
  const f = fbState();
  if (f.answeredAt || f.stopped) return false;
  return store.sessionsDone() >= (f.askAt || ASK_AT);
}

export function feedbackCard() {
  if (!shouldAsk()) return '';
  const faces = [1, 2, 3, 4, 5].map((n) => icon('face' + n));
  return `<section class="card feedback-card" id="feedback">
    <h2>${t('fb.title')}</h2>
    <p class="muted small">${t('fb.sub')}</p>
    <h3 class="h-small">1. ${t('fb.q1')}</h3>
    <div class="choices faces">${faces.map((f, i) => `<button class="choice${draft.ease === i + 1 ? ' on' : ''}" data-act="fbEase" data-v="${i + 1}" aria-pressed="${draft.ease === i + 1}" aria-label="${t('fb.ease' + (i + 1))}">${f}</button>`).join('')}</div>
    <h3 class="h-small">2. ${t('fb.q2')}</h3>
    <div class="choices col">${HELPED.map((k) => `<button class="choice${draft.helped === k ? ' on' : ''}" data-act="fbHelp" data-v="${k}" aria-pressed="${draft.helped === k}">${t('fb.h.' + k)}</button>`).join('')}</div>
    <h3 class="h-small"><label for="fbbetter">3. ${t('fb.q3')}</label></h3>
    <textarea id="fbbetter" maxlength="500" rows="3">${esc(draft.better || '')}</textarea>
    <button class="btn" data-act="fbSend"${draft.ease ? '' : ' disabled'}>${t('fb.send')}</button>
    <button class="btn ghost" data-act="fbLater">${t('fb.later')}</button>
  </section>`;
}

export function thanksCard() {
  const f = fbState();
  return f.answeredAt && f.answeredAt === store.today() ? `<p class="card ok">${t('fb.thanks')}</p>` : '';
}

// Returns true when the screen should be drawn again.
export async function onFeedback(b) {
  const act = b.dataset.act;
  const ta = document.getElementById('fbbetter');
  if (ta) draft.better = ta.value;
  if (act === 'fbEase') draft.ease = Number(b.dataset.v);
  if (act === 'fbHelp') draft.helped = b.dataset.v;
  if (act === 'fbLater') {
    const f = fbState();
    store.setPart('feedback', f.askAt ? { ...f, stopped: true } : { ...f, askAt: store.sessionsDone() + 5 });
  }
  if (act === 'fbSend' && draft.ease) {
    store.setPart('feedback', { ...fbState(), ...draft, sessions: store.sessionsDone(), answeredAt: store.today(), sent: false });
    draft = {};
    const { sendPendingFeedback } = await import('./cloud.js');
    sendPendingFeedback().catch(() => {}); // sent later if offline
  }
  return true;
}
