// Word and kanji trainer: daily queue, 4 practice types, Again/Hard/Good/Easy.
import { icon } from './icons.js';
import { schedule, buildQueue, pickType, whenLabel, newCard, MIN } from './srs.js';
import { renderJa, plainJa, escapeHtml as esc } from './furigana.js';
import { t, pick } from './i18n.js';
import * as store from './storage.js';
import { loadContent } from './content.js';
import { speak, canSpeak } from './audio.js';

const TOKEN = /\[([^\[\]|]+)\|([^\[\]|]+)(\|h)?\]/g;
export const readingOf = (ja) => String(ja).replace(TOKEN, '$2');
const hasKanji = (ja) => /[一-鿿]/.test(plainJa(ja));

let ctx = null;        // { glossary, toNe }
const toNe = (n) => (ctx?.toNe ? ctx.toNe(n) : String(n));
let session = null;    // { list: [ids], done: n, again: n, startedWith: n }

export function initTrainer(c) { ctx = c; }

const fg = () => store.getState().settings.furigana;
const ja = (text, mode) => renderJa(text, mode || fg());

async function allWords() {
  const { wordsets } = await loadContent();
  return wordsets.flatMap((ws) => ws.words.map((w) => {
    const g = ctx.glossary.terms.find((x) => x.id === w.term) || {};
    return { ...w, g, set: ws };
  }));
}

const cardsState = () => Object.fromEntries(Object.entries(store.getState().progress.items)
  .filter(([, v]) => v.srs).map(([k, v]) => [k, { ...v.srs, introduced: v.introduced }]));

function newPerDay() { return store.getState().settings.newPerDay || 8; }

export async function todayCounts() {
  const words = await allWords();
  const q = buildQueue({ cards: cardsState(), allIds: words.map((w) => w.id), newPerDay: newPerDay(), today: store.today() });
  return { reviews: q.reviews.length, fresh: q.fresh.length, backlog: q.backlog, total: words.length };
}

async function startSession() {
  const words = await allWords();
  const q = buildQueue({ cards: cardsState(), allIds: words.map((w) => w.id), newPerDay: newPerDay(), today: store.today() });
  // Mix: a review, then a new word, so new words are spread out.
  const list = [];
  const r = [...q.reviews], f = [...q.fresh];
  while (r.length || f.length) { if (r.length) list.push(r.shift()); if (r.length) list.push(r.shift()); if (f.length) list.push(f.shift()); }
  session = { list, done: 0, again: 0, startedWith: list.length, newIds: new Set(q.fresh) };
}

function shuffle(arr, seed) {
  const a = [...arr]; let s = seed;
  for (let i = a.length - 1; i > 0; i--) { s = (s * 9301 + 49297) % 233280; const j = Math.floor((s / 233280) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function options(word, words) {
  const others = words.filter((w) => w.id !== word.id);
  const same = others.filter((w) => w.set.id === word.set.id);
  const pool = (same.length >= 3 ? same : others);
  const seed = [...word.id].reduce((n, ch) => n + ch.charCodeAt(0), 0) + Date.now() % 997;
  return shuffle([word, ...shuffle(pool, seed).slice(0, 3)], seed + 1);
}

function rateButtons(state, only) {
  const rs = only || ['again', 'hard', 'good', 'easy'];
  return `<div class="rates">${rs.map((r) => {
    const w = whenLabel(state, r);
    const when = w.unit === 'min' ? t('words.inMin', { n: toNe(w.n) }) : t('words.inDays', { n: toNe(w.n) });
    return `<button class="rate ${r}" data-act="rate" data-r="${r}"><b>${t('words.r.' + r)}</b><small>${when}</small></button>`;
  }).join('')}</div>`;
}

export async function reviewScreen() {
  if (!session) await startSession();
  if (!session.list.length) return finishedScreen();
  const html = await cardHtml(session.list[0], { left: session.list.length, done: session.done, back: '#/learn' });
  if (html) return html;
  session.list.shift();
  return reviewScreen();
}

// One practice card. Used by Learn and by today's session.
export async function cardHtml(id, { left, done, back, mode = 'learn' }) {
  const words = await allWords();
  const w = words.find((x) => x.id === id);
  if (!w) return null;
  const rec = store.getItemProgress(id);
  const state = rec?.srs || newCard();
  const isNew = !rec?.srs || (rec.srs.fromTap && !rec.introduced);
  const type = isNew ? 'new' : pickType(state, { hasKanji: hasKanji(w.g.ja), canListen: canSpeak(), seed: [...id].reduce((n, ch) => n + ch.charCodeAt(0), 0) });
  shownType[id] = type;
  const head = `<div class="trainer-top"><a class="back" href="${back}">${icon('back')}${t('lesson.back')}</a>
    <span class="muted small">${t('words.left', { n: toNe(left) })}</span></div>
    <div class="bar"><i style="width:${Math.round(100 * done / Math.max(1, done + left))}%"></i></div>
    ${w.set.status === 'draft' ? '<span class="tag">DRAFT</span>' : ''}`;
  const listenBtn = canSpeak() ? `<button class="btn ghost" data-act="speak" data-text="${esc(plainJa(w.g.ja))}">${icon('sound')} ${t('learn.listen')}</button>` : '';
  const answer = `
    <p class="meaning"><b>${esc(pick(w.g))}</b></p>
    <p class="ja">${ja(w.example.ja)}</p>
    <p class="muted">${esc(pick(w.example))}</p>
    ${canSpeak() ? `<button class="btn ghost" data-act="speak" data-text="${esc(plainJa(w.example.ja))}">${icon('sound')} ${t('words.listenSentence')}</button>` : ''}
    <p class="muted small">${ja(ctx.glossary.terms.find((x) => x.id === w.set.subject)?.ja || '')}</p>`;

  let body = '';
  if (type === 'new') {
    body = `<p class="kind">${t('words.t.new')}</p>
      <p class="ja big-ja">${ja(w.g.ja, 'all')}</p>${listenBtn}${answer}
      ${rateButtons(state)}`;
  } else if (type === 'meaning' || type === 'reading') {
    body = `<p class="kind">${t('words.t.' + type)}</p>
      <p class="ja big-ja">${ja(w.g.ja, type === 'reading' ? 'off' : undefined)}</p>
      <div class="reveal" hidden>
        ${type === 'reading' ? `<p class="reading ja">${esc(readingOf(w.g.ja))}</p>` : ''}
        ${listenBtn}${answer}${rateButtons(state)}
      </div>
      <button class="btn" data-act="reveal">${t(type === 'reading' ? 'words.showReading' : 'learn.show')}</button>`;
  } else {
    const opts = options(w, words);
    body = `<p class="kind">${t('words.t.' + type)}</p>
      ${type === 'choose' ? `<p class="prompt"><b>${esc(pick(w.g))}</b></p>`
        : `<button class="btn listen-big" data-act="speak" data-text="${esc(plainJa(w.g.ja))}" data-autoplay="1">${icon('sound')} ${t('words.playAgain')}</button>`}
      <ol class="options">${opts.map((o, i) => `<li><button class="option" data-act="pickword" data-ok="${o.id === w.id ? 1 : 0}">
        <span class="num">${toNe(i + 1)}</span><span class="ja">${ja(o.g.ja)}</span></button></li>`).join('')}</ol>
      <div class="reveal" hidden>${answer}
        <div class="if-right">${rateButtons(state, ['hard', 'good', 'easy'])}</div>
        <div class="if-wrong"><p class="soft">${t('words.wrongBack')}</p>
          <button class="btn" data-act="rate" data-r="again">${t('words.next')}</button></div>
      </div>`;
  }
  return `${head}<article class="card trainer" data-id="${esc(id)}" data-type="${type}" data-ctx="${mode}">${body}</article>`;
}

function finishedScreen() {
  const s = session;
  session = null;
  return `<section class="card center finish">
    <p class="big-emoji">${icon('sprout')}</p>
    <h1>${t('words.doneTitle')}</h1>
    <p>${s && s.done ? t('words.doneText', { n: toNe(s.done) }) : t('words.nothingDue')}</p>
    <p class="muted">${t('words.doneTomorrow')}</p>
    <a class="btn" href="#/learn">${t('lesson.back')}</a></section>`;
}

// Save a rating at once. Returns true if the card should come back in this session.
const shownType = {}; // card id -> type last shown

export function applyRating(id, rating) {
  const rec = store.getItemProgress(id);
  const prev = rec?.srs || newCard();
  const next = schedule(prev, rating);
  const patch = { srs: next, correct: (rec?.correct || 0) + (rating === 'again' ? 0 : 1), wrong: (rec?.wrong || 0) + (rating === 'again' ? 1 : 0) };
  if (!rec?.introduced) patch.introduced = store.today();
  // Read correctly with furigana hidden: counts for the "read without furigana" milestone.
  if (shownType[id] === 'reading' && rating !== 'again') patch.readOk = (rec?.readOk || 0) + 1;
  if (next.fromTap) delete next.fromTap;
  store.setItemProgress(id, patch); // saved straight away
  return next.due - Date.now() <= 10 * MIN;
}

export function rate(rating) {
  if (!session || !session.list.length) return;
  const id = session.list.shift();
  session.done += 1;
  // A card that comes back soon is shown again after a few other cards.
  if (applyRating(id, rating)) session.list.splice(Math.min(3, session.list.length), 0, id);
}

export { allWords, cardsState };

export function resetSession() { session = null; }

export async function learnHome() {
  const c = await todayCounts();
  const { wordsets } = await loadContent();
  const pendingNow = c.reviews + c.fresh;
  return `
    <h1>${t('learn.title')}</h1>
    <p class="muted">${t('learn.sub')}</p>
    ${c.total ? `<section class="card today">
      <p class="big">${pendingNow ? t('words.today', { r: toNe(c.reviews), n: toNe(c.fresh) }) : t('words.nothingDue')}</p>
      ${c.backlog ? `<p class="muted small">${t('words.backlog')}</p>` : ''}
      ${pendingNow ? `<a class="btn" href="#/review" data-act="startreview">${t('words.start')}</a>` : ''}
    </section>` : `<p class="card muted">${t('learn.empty')}</p>`}
    <div class="list">${wordsets.map((ws) => `<a class="row" href="#/wordset/${encodeURIComponent(ws.id)}">
      <span class="row-main">${esc(pick(ws.title))}${ws.status === 'draft' ? ' <span class="tag">DRAFT</span>' : ''}<br>
      <span class="muted small">${ja(ctx.glossary.terms.find((x) => x.id === ws.subject)?.ja || '')}</span></span>
      <span class="row-side">${toNe(ws.words.length)}</span></a>`).join('')}</div>
    <a class="row" href="#/words"><span class="row-main">${t('learn.glossary')}</span><span class="row-side">${icon('next')}</span></a>`;
}

export async function wordsetScreen(id) {
  const { wordsets } = await loadContent();
  const ws = wordsets.find((x) => x.id === id);
  if (!ws) return `<h1 class="h-small">${t('lesson.notFound')}</h1>`;
  const words = (await allWords()).filter((w) => w.set.id === id);
  return `<a class="back" href="#/learn">${icon('back')}${t('lesson.back')}</a>
    <h1>${esc(pick(ws.title))}</h1>
    ${ws.status === 'draft' ? `<p class="banner draft">${t('draft.banner')}</p>` : ''}
    ${words.map((w) => `<article class="card word">
      <p class="ja big-ja">${ja(w.g.ja)}</p>
      <p><b>${esc(pick(w.g))}</b></p>
      <p class="ja">${ja(w.example.ja)}</p>
      <p class="muted">${esc(pick(w.example))}</p>
      ${canSpeak() ? `<button class="btn ghost" data-act="speak" data-text="${esc(plainJa(w.example.ja))}">${icon('sound')} ${t('learn.listen')}</button>` : ''}
      ${ws.status === 'draft' && ((w.needsCheck || []).length || w.g.note) ? `<p class="small needs">NEEDS CHECK: ${esc([...(w.needsCheck || []), w.g.note].filter(Boolean).join('; '))}</p>` : ''}
    </article>`).join('')}
    <p class="muted small">${esc(ws.source)}</p>`;
}

export function onReveal(btn) {
  const card = btn.closest('.trainer');
  card.querySelector('.reveal').hidden = false;
  btn.remove();
}

export function onPickWord(btn) {
  const card = btn.closest('.trainer');
  if (card.dataset.answered) return;
  card.dataset.answered = '1';
  const right = btn.dataset.ok === '1';
  card.querySelectorAll('.option').forEach((b) => {
    b.disabled = true;
    if (b.dataset.ok === '1') b.classList.add('right');
  });
  if (!right) btn.classList.add('wrong');
  card.querySelector('.reveal').hidden = false;
  card.querySelector(right ? '.if-wrong' : '.if-right').remove();
}

export function autoplay() {
  const b = document.querySelector('[data-autoplay]');
  if (b) speak(b.dataset.text);
}
