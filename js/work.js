// Japanese for work: standard-Japanese situations (handover, records, 声かけ,
// reporting, families) plus word packs (older residents' words, regional words,
// Kansai and Kanto). Each situation: listen → key phrases → role-play → produce.
// Learners' own writing is never saved.
import { icon, doneMark } from './icons.js';
import { renderJa, plainJa, escapeHtml as esc } from './furigana.js';
import { t, pick } from './i18n.js';
import * as store from './storage.js';
import { loadContent } from './content.js';
import { speak, canSpeak } from './audio.js';

let X = null; // { term, toNe }
export function initWork(ctx) { X = ctx; }

const ja = (text) => renderJa(text, store.getState().settings.furigana);
// Nepali/English text that may hold Japanese words with furigana markup.
const mx = (text) => ja(text).replace(/^<span lang="ja">/, '').replace(/<\/span>$/, '');
const draftTag = (item) => item.status === 'draft' ? ' <span class="tag">DRAFT</span>' : '';
const draftBanner = (item) => item.status === 'draft' ? `<p class="banner draft">${t('draft.banner')}</p>` : '';
const speakBtn = (text, label = '') => canSpeak()
  ? `<button class="btn ghost speak-sm${label ? '' : ' icon-only'}" data-act="speak" data-text="${esc(plainJa(text))}" aria-label="${t('learn.listen')}">${label || icon('sound')}</button>` : '';
const STEPS = ['listen', 'phrases', 'roleplay', 'produce'];
const rec = (id) => store.getItemProgress(id) || {};
const usedCount = (id) => (rec(id).used || []).length;

// Screen state for the open situation (kept in memory only).
let cur = null;
function curFor(id) {
  if (!cur || cur.id !== id) cur = { id, step: 0, picks: {}, facts: {}, factsChecked: false, usedNow: false };
  return cur;
}

async function getWork() {
  const { work, lessons } = await loadContent();
  const byOrder = (a, b) => (a.order || 99) - (b.order || 99);
  return {
    situations: work.filter((w) => w.type === 'situation').sort(byOrder),
    packs: work.filter((w) => w.type === 'pack').sort(byOrder),
    lessons: lessons.filter((l) => l.track === 'work')
  };
}

// ---------- Work home ----------

export async function workHome() {
  const { situations, packs, lessons } = await getWork();
  const sitRow = (s) => {
    const r = rec(s.id); const n = usedCount(s.id);
    return `<li><a class="row" href="#/work/${encodeURIComponent(s.id)}">
      <span class="row-main">${mx(pick(s.title))}${draftTag(s)}
        ${n ? `<br><span class="small muted">${t('work.usedN', { n: X.toNe(n) })}</span>` : ''}</span>
      <span class="row-side">${r.status === 'done' ? doneMark() : t('lesson.min', { n: X.toNe(s.minutes || 8) })}</span></a></li>`;
  };
  const packRow = (p) => `<li><a class="row" href="#/work/pack/${encodeURIComponent(p.id)}">
      <span class="row-main">${mx(pick(p.title))}${draftTag(p)}</span>
      <span class="row-side">${t('work.nWords', { n: X.toNe(p.groups.reduce((a, g) => a + g.items.length, 0)) })}</span></a></li>`;
  const kinds = (k) => packs.filter((p) => p.packKind === k);
  const empty = !situations.length && !packs.length && !lessons.length;
  return `
    <h1>${t('work.title')}</h1>
    <p class="muted">${t('work.sub')}</p>
    ${empty ? `<p class="card">${t('work.empty')}</p>` : ''}
    ${situations.length || lessons.length ? `<section>
      <h2 class="h-small">${t('work.standard')}</h2>
      <p class="small muted">${t('work.standardSub')}</p>
      <ul class="list">${situations.map(sitRow).join('')}
      ${lessons.map((l) => `<li><a class="row" href="#/lesson/${encodeURIComponent(l.id)}">
        <span class="row-main">${mx(pick(l.title))}${draftTag(l)}</span>
        <span class="row-side">${rec(l.id).status === 'done' ? doneMark() : t('lesson.min', { n: X.toNe(l.minutes || 5) })}</span></a></li>`).join('')}</ul>
    </section>` : ''}
    ${kinds('elders').length || kinds('regional').length ? `<section>
      <h2 class="h-small">${t('work.wordsTitle')}</h2>
      <p class="small muted">${t('work.wordsSub')}</p>
      <ul class="list">${[...kinds('elders'), ...kinds('regional')].map(packRow).join('')}</ul>
    </section>` : ''}
    ${kinds('dialect').length ? `<section>
      <h2 class="h-small">${t('work.dialects')}</h2>
      <p class="small muted">${t('work.dialectsSub')}</p>
      <ul class="list">${kinds('dialect').map(packRow).join('')}</ul>
      <p class="small muted">${t('work.moreRegions')}</p>
    </section>` : ''}`;
}

// ---------- One situation ----------

export async function situationScreen(id) {
  const { situations } = await getWork();
  const s = situations.find((x) => x.id === id);
  if (!s) return `<h1 class="h-small">${t('lesson.notFound')}</h1><a class="btn" href="#/work">${t('lesson.back')}</a>`;
  const c = curFor(id);
  if (!rec(id).status) store.setItemProgress(id, { status: 'seen' });
  const subj = X.term(s.subject);
  const head = `${draftBanner(s)}
    <a class="back" href="#/work">${icon('back')}${t('lesson.back')}</a>
    <h1>${mx(pick(s.title))}</h1>
    <p class="muted small">${esc(s.level)} · ${t('work.examSubject')}: ${ja(subj?.ja || s.subject)}</p>`;
  if (c.step >= STEPS.length) return head + finishView(s, c);
  const stepper = `<ol class="stepper">${STEPS.map((k, i) => `<li class="${i === c.step ? 'on' : i < c.step ? 'done' : ''}">
      <button class="stepbtn" data-act="workStep" data-i="${i}" aria-label="${t('work.step.' + k)}"><span>${i < c.step ? doneMark() : X.toNe(i + 1)}</span></button>${t('work.step.' + k)}</li>`).join('')}</ol>`;
  const body = [listenStep, phrasesStep, roleplayStep, produceStep][c.step](s, c);
  const nav = `<div class="mocknav">
      <button class="btn secondary" data-act="workPrev" ${c.step === 0 ? 'disabled' : ''}>${icon('back')}${t('work.prev')}</button>
      <button class="btn" data-act="workNext">${c.step === STEPS.length - 1 ? t('work.finish') : t('work.next') + ' ' + icon('next')}</button></div>`;
  return head + stepper + body + nav;
}

function listenStep(s, c) {
  const lines = s.listen.lines.map((l) => {
    const who = s.cast[l.who] || {};
    return `<li class="line ${l.who === 'suni' ? 'me' : ''}">
      <span class="who">${ja(who.ja || '')}</span>
      <p class="ja">${ja(l.ja)}</p>
      <details><summary>${t('today.translate')}</summary><p>${mx(pick(l))}</p></details></li>`;
  }).join('');
  let task = '';
  if (s.task) {
    const facts = s.task.facts.map((f, i) => {
      const on = !!c.facts[i];
      const mark = c.factsChecked ? (f.important ? (on ? 'ok' : 'miss') : (on ? 'bad' : '')) : '';
      return `<button class="option fact ${on ? 'chosen' : ''} ${mark}" data-act="workFact" data-i="${i}" aria-pressed="${on}" ${c.factsChecked ? 'disabled' : ''}>
        <span class="opt-body"><span class="ja">${ja(f.ja)}</span><br><span class="small">${mx(pick(f))}</span>
        ${c.factsChecked ? `<br><b class="small">${f.important ? t('work.important') : t('work.notUrgent')}</b>` : ''}</span></button>`;
    }).join('');
    task = `<section class="card task">
      <h2 class="h-small">${mx(pick(s.task.prompt))}</h2>
      ${facts}
      ${c.factsChecked
        ? `<p class="note small">${mx(pick(s.task.note))}</p>`
        : `<button class="btn" data-act="workCheckFacts" ${Object.values(c.facts).some(Boolean) ? '' : 'disabled'}>${t('work.check')}</button>`}
    </section>`;
  }
  const record = s.listen.modelRecord ? `<section class="card">
      <p class="kind">${t('work.betterRecord')}</p><p class="ja">${ja(s.listen.modelRecord)}</p></section>` : '';
  return `<section class="card intro"><p>${mx(pick(s.intro))}</p></section>
    ${canSpeak() ? `<button class="btn ghost" data-act="workSpeakAll">${icon('sound')} ${t('today.playScene')}</button>` : ''}
    <ol class="scene">${lines}</ol>${record}${task}`;
}

function phrasesStep(s) {
  return `<p class="muted">${t('work.phrasesSub').replace('🔊', icon('sound'))}</p>
    <ol class="phrases">${s.keyPhrases.map((p) => `<li class="card">
      <p class="ja big-ja">${ja(p.ja)}</p><p>${mx(pick(p))}</p>${speakBtn(p.ja, icon('sound') + ' ' + t('learn.listen'))}</li>`).join('')}</ol>`;
}

function roleplayStep(s, c) {
  return `<p class="muted">${t('work.roleplaySub')}</p>` + s.roleplay.map((r, ri) => {
    const picked = c.picks[ri];
    const opts = r.options.map((o, oi) => {
      const isPicked = picked === oi;
      const cls = isPicked ? (o.ok ? 'right' : 'wrong') : '';
      return `<button class="option ${cls}" data-act="workPick" data-r="${ri}" data-i="${oi}" aria-pressed="${isPicked}">
        <span class="opt-body"><span class="ja">${ja(o.ja)}</span>
        ${isPicked ? `<br><span class="small">${o.ok ? icon('check') + ' ' : icon('cross') + ' '}${mx(pick(o.why))}</span>` : ''}</span></button>`;
    }).join('');
    return `<section class="card roleplay"><h2 class="h-small">${X.toNe(ri + 1)}. ${mx(pick(r.prompt))}</h2>${opts}
      ${picked !== undefined && !r.options[picked].ok ? `<p class="small muted">${t('work.tryAgain')}</p>` : ''}</section>`;
  }).join('');
}

function produceStep(s) {
  const p = s.produce;
  return `<section class="card">
      <h2 class="h-small">${mx(pick(p.prompt))}</h2>
      <p class="needs small">${t('work.noReal')}</p>
      <label class="small muted" for="worktext">${t('work.writeHere')}</label>
      <textarea id="worktext" class="worktext" rows="4" lang="ja" autocomplete="off"></textarea>
      <p class="small muted">${t('work.notSaved')}</p>
    </section>
    <details class="card model">
      <summary>${t('work.showModel')}</summary>
      <p class="note-label small">${t('work.modelLabel')}</p>
      <p class="ja big-ja">${ja(p.model)}</p>
      ${speakBtn(p.model, icon('sound') + ' ' + t('learn.listen'))}
      <p class="kind">${t('work.checkYours')}</p>
      <ul class="checks">${p.checklist.map((x, i) => `<li><label class="radio"><input type="checkbox" id="chk${i}"> ${mx(pick(x))}</label></li>`).join('')}</ul>
    </details>`;
}

function finishView(s, c) {
  const n = usedCount(s.id);
  return `<section class="card finish center">
      <p class="big-emoji">${icon('flower')}</p>
      <h2>${t('work.doneTitle')}</h2>
      <p>${t('work.doneSub')}</p>
    </section>
    <section class="card center">
      <p>${t('work.usedAsk')}</p>
      <button class="btn ${c.usedNow ? 'secondary' : ''}" data-act="workUsed" ${c.usedNow ? 'disabled' : ''}>${icon('work')} ${c.usedNow ? t('work.usedThanks') : t('work.usedBtn')}</button>
      ${n ? `<p class="small muted">${t('work.usedN', { n: X.toNe(n) })}</p>` : ''}
    </section>
    <a class="row" href="#/practice/run/${encodeURIComponent(s.subject)}" data-act="startpractice">
      <span class="row-main">${t('work.examLink')}<br><span class="small">${ja(X.term(s.subject)?.ja || s.subject)}</span></span><span class="row-side">${icon('next')}</span></a>
    <button class="btn secondary" data-act="workStep" data-i="0">${t('work.again')}</button>
    <a class="btn" href="#/work">${t('work.backList')}</a>`;
}

// ---------- Word pack ----------

export async function packScreen(id) {
  const { packs } = await getWork();
  const p = packs.find((x) => x.id === id);
  if (!p) return `<h1 class="h-small">${t('lesson.notFound')}</h1><a class="btn" href="#/work">${t('lesson.back')}</a>`;
  if (!rec(id).status) store.setItemProgress(id, { status: 'seen' });
  return `${draftBanner(p)}
    <a class="back" href="#/work">${icon('back')}${t('lesson.back')}</a>
    <h1>${mx(pick(p.title))}</h1>
    <section class="card intro"><p>${mx(pick(p.intro))}</p></section>
    ${p.groups.map((g) => `<h2 class="h-small">${mx(pick(g.title))}</h2>
      <ul class="list packlist">${g.items.map((w) => `<li class="card packword">
        <div class="word-top"><p class="ja big-ja">${ja(w.ja)}</p>${speakBtn(w.ja)}</div>
        ${w.region ? `<p><span class="tag-line">${icon('place')} ${mx(pick(w.region))}</span></p>` : ''}
        <p>${mx(pick(w))}</p>
        <p class="small muted">${t('work.standardWord')}: <span class="ja">${ja(w.std)}</span></p>
        ${w.ex ? `<p class="ex"><span class="ja">${ja(w.ex.ja)}</span><br><span class="small">${mx(pick(w.ex))}</span></p>` : ''}
      </li>`).join('')}</ul>`).join('')}
    ${p.tip ? `<aside class="card note"><p class="note-label small">${t('lesson.ourNote')}</p><p>${mx(pick(p.tip))}</p></aside>` : ''}
    <a class="btn" href="#/work">${t('work.backList')}</a>`;
}

// ---------- Router entry and actions ----------

export function route(arg, arg2) {
  if (arg === 'pack' && arg2) return packScreen(arg2);
  if (arg) return situationScreen(arg);
  return workHome();
}

function currentId() { const m = location.hash.match(/^#\/work\/([^/]+)$/); return m ? decodeURIComponent(m[1]) : null; }

// Returns 'top' to scroll to the top after rendering, or 'none' to skip render.
export async function onAct(b) {
  const id = currentId(); if (!id) return 'none';
  const c = curFor(id);
  const act = b.dataset.act;
  if (act === 'workStep') { c.step = Number(b.dataset.i); if (c.step === 0) c.usedNow = false; return 'top'; }
  if (act === 'workNext') {
    c.step++;
    if (c.step >= STEPS.length) store.setItemProgress(id, { status: 'done' });
    return 'top';
  }
  if (act === 'workPrev') { c.step = Math.max(0, c.step - 1); return 'top'; }
  if (act === 'workFact') { c.facts[b.dataset.i] = !c.facts[b.dataset.i]; return ''; }
  if (act === 'workCheckFacts') { c.factsChecked = true; return ''; }
  if (act === 'workPick') { c.picks[b.dataset.r] = Number(b.dataset.i); return ''; }
  if (act === 'workUsed') {
    store.setItemProgress(id, { used: [...(rec(id).used || []), store.today()] });
    c.usedNow = true; return '';
  }
  if (act === 'workSpeakAll') {
    const { situations } = await getWork();
    const s = situations.find((x) => x.id === id);
    if (s) speak(s.listen.lines.map((l) => plainJa(l.ja)).join('　'));
    return 'none';
  }
  return 'none';
}
