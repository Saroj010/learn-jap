// First-visit page: a word card to tap, and a 10-minute session told in four small scenes.
// Everything here is complete and readable without motion. js/motion.js only animates it.
import { icon } from './icons.js';
import { renderJa, escapeHtml as esc } from './furigana.js';
import { t, pick } from './i18n.js';

// All words come from the glossary, so the Nepali is the same as everywhere else.
const TAP_WORDS = ['ijo', 'goen', 'seishiki', 'dassui'];
const REVIEW_WORD = 'nyuyoku';
const NEW_WORDS = ['kokucare', 'taiihenkan', 'seishiki'];
const QUIZ = { answer: 'dassui', options: ['goen', 'dassui', 'enge'] };
// First two lines of data/content/scenes/scene-caremanager.json, word for word.
const TALK = [
  { ja: '[母|はは]に、もう[少|すこ]しデイサービスを[使|つか]わせたいんですが…。' },
  { me: true, ja: 'そうなんですね。サービスの[回数|かいすう]は、ケアプランで[決|き]まっています。' }
];

let X = null; // { glossary, toNe, furigana() }
export function initWelcome(ctx) { X = ctx; }
const word = (id) => X.glossary.terms.find((x) => x.id === id);
const ja = (text) => renderJa(text, X.furigana());

let at = 0; // which word the tap card shows
const faceHtml = () => {
  const w = word(TAP_WORDS[at]);
  return `<span class="ja tw-ja">${renderJa(w.ja, 'all')}</span><span class="tw-rule"></span><span class="tw-ne">${esc(pick(w))}</span>`;
};
export function nextWord(card) {
  at = (at + 1) % TAP_WORDS.length;
  card.querySelector('.tw-face').innerHTML = faceHtml();
}
const tapCard = () => `<button class="tapword-card" data-act="nextWord">
    <span class="tw-face" aria-live="polite">${faceHtml()}</span>
    <span class="tw-hint">${t('welcome.tapWord')}</span></button>`;

const demos = [
  // 1. A word comes back: remember it, then check the meaning
  () => { const w = word(REVIEW_WORD); return `<div class="demo d-review"><p class="ja">${ja(w.ja)}</p><p class="d-meaning"><b>${esc(pick(w))}</b></p>
    <p class="d-rates"><span>${t('words.r.again')}</span><span>${t('words.r.hard')}</span><span class="d-pick">${t('words.r.good')}</span><span>${t('words.r.easy')}</span></p></div>`; },
  // 2. Three new words
  () => `<div class="demo d-new">${NEW_WORDS.map((id) => `<p><span class="ja">${ja(word(id).ja)}</span><span class="small">${esc(pick(word(id)))}</span></p>`).join('')}</div>`,
  // 3. A short talk at the care home
  () => `<div class="demo d-talk">${TALK.map((l) => `<p class="ja${l.me ? ' me' : ''}">${ja(l.ja)}</p>`).join('')}</div>`,
  // 4. A question, with the right answer marked
  () => `<div class="demo d-quiz"><p class="ja">「${ja(word(QUIZ.answer).ja)}」の${ja('[意味|いみ]')}はどれですか。</p>
    ${QUIZ.options.map((id, i) => `<p class="d-opt${id === QUIZ.answer ? ' d-right' : ''}"><b>${X.toNe(i + 1)}</b><span>${esc(pick(word(id)))}</span>${id === QUIZ.answer ? `<i class="d-check">${icon('check')}</i>` : ''}</p>`).join('')}</div>`
];

export function welcomeHtml(startButton) {
  return `
    <section class="home welcome-page">
      <h1>${t('welcome.title')}</h1>
      <p class="lead">${t('welcome.lead')}</p>
      ${tapCard()}
      <ul class="ticks">${['welcome.w1', 'welcome.w2', 'welcome.w3'].map((k) => `<li>${icon('check')}<span>${t(k)}</span></li>`).join('')}</ul>
      <h2>${t('welcome.sessionTitle')}</h2>
      <div class="story-wrap"><span class="s-line" aria-hidden="true"><i></i></span><ol class="steps story">${demos.map((demo, i) => `<li><span class="s-dot" aria-hidden="true">${X.toNe(i + 1)}</span>
        <p class="s-text">${t('welcome.s' + (i + 1))}</p><div aria-hidden="true">${demo()}</div></li>`).join('')}</ol></div>
      <p class="muted small">${t('welcome.honest')}</p>
      <a class="btn secondary" href="#/practice/run/sample" data-act="startpractice" data-fresh="1">${t('welcome.sample')}</a>
      <p class="muted small center">${t('welcome.free')}</p>
      <div class="spacer"></div>
      ${startButton}
    </section>`;
}
