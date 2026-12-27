// Answer with the keyboard on a computer.
//   1-5            choose an answer, or rate a word
//   Enter          the next step (show the answer, next question)
//   Left / Right   the question before or after, in a mock exam
// Every key presses the button that is already on the screen, so nothing works differently from a tap.
import { t } from './i18n.js';

const mouse = matchMedia('(hover: hover) and (pointer: fine)');
const TYPING = 'input, textarea, select, [contenteditable]';
const CHOICES = '.question .option, .trainer .option, .mockq .option';
const seen = (el) => !el.disabled && !!el.offsetParent;
const all = (app, sel) => [...app.querySelectorAll(sel)].filter(seen);

function buttonFor(e, app) {
  const number = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
  if (number) {
    const options = all(app, CHOICES);
    return (options.length ? options : all(app, '.trainer .rate'))[number - 1];
  }
  if (e.key === 'Enter') {
    if (e.target.closest('a, button, summary, [role=button], [data-act]')) return null; // the browser presses the chosen button itself
    const next = all(app, '[data-act=qnext], [data-act=reveal], .if-wrong [data-act=rate], [data-act=mockGo][data-d="1"]');
    return next.length === 1 ? next[0] : null;
  }
  if (e.key === 'ArrowLeft') return all(app, '[data-act=mockGo][data-d="-1"]')[0];
  if (e.key === 'ArrowRight') return all(app, '[data-act=mockGo][data-d="1"]')[0];
  return null;
}

export function listen(app) {
  document.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.target.closest?.(TYPING)) return;
    const b = buttonFor(e, app);
    if (b) { e.preventDefault(); b.click(); }
  });
}

// One quiet line under the answers, only where there is a mouse (so not on phones)
export function hint(app) {
  if (!mouse.matches) return;
  const last = all(app, CHOICES).at(-1);
  last?.closest('.options').insertAdjacentHTML('afterend', `<p class="muted small keyhint">${t(app.querySelector('[data-act=mockGo]') ? 'keys.mock' : 'keys.answer')}</p>`);
}
