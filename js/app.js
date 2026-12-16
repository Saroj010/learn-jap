import { renderJa, escapeHtml as esc } from './furigana.js';
import { loadLang, t, pick, currentLang } from './i18n.js';
import * as store from './storage.js';
import { loadContent, loadJSON, PREVIEW } from './content.js';

const $app = document.getElementById('app');
let exam = null;
let glossary = null;

const ja = (text) => renderJa(text, store.getState().settings.furigana);
const term = (id) => glossary.terms.find((x) => x.id === id);

function applySettings() {
  const s = store.getState().settings;
  document.documentElement.dataset.size = s.textSize;
}

function greeting() {
  const h = new Date().getHours();
  if (h >= 22 || h < 5) return t('greet.night');
  if (h < 11) return t('greet.morning');
  if (h < 17) return t('greet.day');
  return t('greet.evening');
}

function daysUntil(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date(); now.setHours(0, 0, 0, 0);
  return Math.round((target - now) / 86400000);
}

function formatDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(currentLang() === 'ne' ? 'ne-NP' : 'en-GB',
    { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' });
}

const draftBanner = (item) => item.status === 'draft'
  ? `<p class="banner draft">${t('draft.banner')}</p>` : '';

// ---------- Screens ----------

async function home() {
  const { lessons } = await loadContent();
  const p = store.getState().progress;
  const done = Object.values(p.items).filter((x) => x.status === 'done').length;
  const days = p.studyDays.length;
  const left = daysUntil(exam.examDate);

  return `
    <section class="hello">
      <h1>${greeting()}</h1>
      <p>${t('home.sub')}</p>
    </section>
    <section class="card countdown">
      <p class="big">${left >= 0 ? t('home.countdown', { n: left }) : t('home.countdownPast')}</p>
      <p class="muted">${ja(exam.examNameJa)} · ${formatDate(exam.examDate)}</p>
    </section>
    <section class="card">
      <h2>${t('home.progress')}</h2>
      <p>${done || days ? t('home.progressText', { done, days }) : t('home.progressNone')}</p>
    </section>
    <section>
      <h2>${t('home.lessons')}</h2>
      ${lessons.length ? `<ul class="list">${lessons.map((l) => {
        const isDone = store.getItemProgress(l.id)?.status === 'done';
        return `<li><a class="row" href="#/lesson/${encodeURIComponent(l.id)}">
          <span class="row-main">${esc(pick(l.title))}${l.status === 'draft' ? ' <span class="tag">DRAFT</span>' : ''}</span>
          <span class="row-side">${isDone ? '✓' : t('lesson.min', { n: l.minutes || 5 })}</span>
        </a></li>`;
      }).join('')}</ul>` : `<p class="card muted">${t('home.noLessons')}</p>`}
    </section>`;
}

async function lesson(id) {
  const { lessons } = await loadContent();
  const l = lessons.find((x) => x.id === id);
  if (!l) return `<p class="card">${t('lesson.notFound')}</p><a class="btn" href="#/home">${t('lesson.back')}</a>`;
  const isDone = store.getItemProgress(l.id)?.status === 'done';
  if (!store.getItemProgress(l.id)) store.setItemProgress(l.id, { status: 'seen' });
  return `
    ${draftBanner(l)}
    <a class="back" href="#/home">‹ ${t('lesson.back')}</a>
    <h1>${esc(pick(l.title))}</h1>
    <p class="muted">${esc(l.level)} · ${ja(term(l.subject)?.ja || l.subject)}</p>
    <ol class="phrases">
      ${l.items.map((it) => `<li class="card">
        <p class="ja">${ja(it.ja)}</p>
        <p>${esc(pick(it))}</p>
      </li>`).join('')}
    </ol>
    ${l.ourNote ? `<aside class="card note"><h2>${t('lesson.ourNote')}</h2><p>${esc(pick(l.ourNote))}</p></aside>` : ''}
    <p class="muted small">${esc(l.source)}</p>
    ${isDone
      ? `<p class="done-msg">✓ ${t('lesson.done')}</p><button class="btn secondary" data-act="undo" data-id="${esc(l.id)}">${t('lesson.undo')}</button>`
      : `<button class="btn" data-act="done" data-id="${esc(l.id)}">${t('lesson.markDone')}</button>`}`;
}

function examScreen() {
  const f = exam.format;
  const subj = (s) => {
    const g = term(s.id);
    return `<li class="row"><span class="row-main">${ja(g.ja)}<br><span class="muted small">${esc(pick(g))}</span></span>
      <span class="row-side">${s.questions}</span></li>`;
  };
  return `
    <h1>${t('exam.title')}</h1>
    <section class="card">
      <p class="big">${ja(exam.examNameJa)}（${exam.examNumber}）</p>
      <p>${t('exam.date')}: <strong>${formatDate(exam.examDate)}</strong></p>
      <p>${t('exam.results')}: ${formatDate(exam.resultsDate)}</p>
      <p>${t('exam.format', { q: f.totalQuestions, o: f.optionsPerQuestion, p: f.pointsPerQuestion })}</p>
    </section>
    ${exam.parts.map((p) => `
      <section>
        <h2>${t('exam.part', { id: p.id })} · ${t('exam.qs', { n: p.questions })}</h2>
        <ul class="list">${p.subjects.map(subj).join('')}</ul>
      </section>`).join('')}
    <section class="card">
      <h2>${t('exam.pass')}</h2>
      <ul class="bullets">
        <li>${t('exam.pass1', { pct: exam.passRules.approxPassPercent })}</li>
        <li>${t('exam.pass2', { n: exam.passRules.groups.length, m: exam.passRules.minPointsPerGroup })}
          <ol class="groups">${exam.passRules.groups.map((g) =>
            `<li>${g.map((id) => ja(term(id).ja)).join(' ＋ ')}</li>`).join('')}</ol></li>
        ${exam.passRules.partsCanPassSeparately ? `<li>${t('exam.pass3')}</li>` : ''}
      </ul>
    </section>
    <section class="card">
      <h2>${t('exam.time')}</h2>
      <p>${t('exam.timeStd', { m: exam.timeMinutes.standard.morning, a: exam.timeMinutes.standard.afternoon })}</p>
      <p>${t('exam.timeForeign', { m: exam.timeMinutes.foreignOnRequest.morning, a: exam.timeMinutes.foreignOnRequest.afternoon })}</p>
    </section>
    <section class="small muted">
      <h2>${t('exam.sources')}</h2>
      <ul class="bullets">${exam.sources.map((s) => `<li>${s.url
        ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>` : esc(s.title)} (${esc(s.checked)})</li>`).join('')}</ul>
    </section>`;
}

function words() {
  const list = glossary.terms.filter((x) => x.status === 'reviewed' || PREVIEW);
  return `
    <h1>${t('words.title')}</h1>
    ${list.length ? `<ul class="list">${list.map((g) => `<li class="row">
      <span class="row-main"><span class="ja">${ja(g.ja)}</span><br>${esc(pick(g))}
      ${g.status === 'draft' ? ' <span class="tag">DRAFT</span>' : ''}</span></li>`).join('')}</ul>`
      : `<p class="card muted">${t('words.empty')}</p>`}`;
}

function settings() {
  const s = store.getState().settings;
  const choice = (key, value, label) => `
    <button class="choice${s[key] === value ? ' on' : ''}" data-set="${key}" data-value="${value}"
      aria-pressed="${s[key] === value}">${label}</button>`;
  return `
    <h1>${t('settings.title')}</h1>
    <section class="card">
      <h2>${t('settings.lang')}</h2>
      <div class="choices">${choice('lang', 'ne', 'नेपाली')}${choice('lang', 'en', 'English')}</div>
    </section>
    <section class="card">
      <h2>${t('settings.furigana')}</h2>
      <div class="choices">${choice('furigana', 'all', t('settings.fg.all'))}${choice('furigana', 'hard', t('settings.fg.hard'))}${choice('furigana', 'off', t('settings.fg.off'))}</div>
      <p class="sample"><span class="muted small">${t('settings.sample')}:</span><br>
        <span class="ja">${ja('[認知症|にんちしょう|h]の[利用者|りようしゃ]さんに[声|こえ]をかけます。')}</span></p>
    </section>
    <section class="card">
      <h2>${t('settings.size')}</h2>
      <div class="choices">${choice('textSize', 'normal', t('settings.size.normal'))}${choice('textSize', 'large', t('settings.size.large'))}${choice('textSize', 'xl', t('settings.size.xl'))}</div>
    </section>
    <section class="card">
      <p>${t('settings.saved')}</p>
      <p class="muted">${t('settings.account')}</p>
      <button class="btn secondary" data-act="backup">${t('settings.backup')}</button>
    </section>
    <p class="muted small center">v<span id="ver"></span></p>`;
}

// ---------- Router ----------

async function render() {
  const [, screen = 'home', arg] = location.hash.replace(/^#\/?/, '#/').split('/');
  let html;
  if (screen === 'lesson') html = await lesson(decodeURIComponent(arg || ''));
  else if (screen === 'exam') html = examScreen();
  else if (screen === 'words') html = words();
  else if (screen === 'settings') html = settings();
  else html = await home();
  $app.innerHTML = html;
  document.querySelectorAll('.tabbar a').forEach((a) => {
    const on = a.dataset.tab === (screen === 'lesson' ? 'home' : screen);
    a.classList.toggle('on', on);
    a.querySelector('.lbl').textContent = t(`nav.${a.dataset.tab}`);
    on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  });
  const ver = document.getElementById('ver');
  if (ver) ver.textContent = window.APP_VERSION || '';
}

$app.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.set) {
    store.setSetting(b.dataset.set, b.dataset.value);
    if (b.dataset.set === 'lang') await loadLang(b.dataset.value);
    applySettings();
    render();
  } else if (b.dataset.act === 'done') {
    store.setItemProgress(b.dataset.id, { status: 'done' });
    render();
  } else if (b.dataset.act === 'undo') {
    store.setItemProgress(b.dataset.id, { status: 'seen' });
    render();
  } else if (b.dataset.act === 'backup') {
    const blob = new Blob([store.exportBackup()], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(blob), download: `learn-jap-backup-${store.today()}.json`
    });
    a.click();
    URL.revokeObjectURL(a.href);
  }
});

window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

// ---------- Online / offline ----------

const $status = document.getElementById('status');
function showStatus(text, onClick) {
  $status.textContent = text;
  $status.hidden = !text;
  $status.onclick = onClick || null;
  $status.classList.toggle('tappable', !!onClick);
}
function updateOnline() { showStatus(navigator.onLine ? '' : t('status.offline')); }
window.addEventListener('online', updateOnline);
window.addEventListener('offline', updateOnline);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then((reg) => {
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state !== 'installed') return;
        if (navigator.serviceWorker.controller) {
          showStatus(t('status.update'), () => { w.postMessage('skipWaiting'); });
        } else {
          showStatus(t('status.ready'));
          setTimeout(updateOnline, 4000);
        }
      });
    });
  });
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!reloaded) { reloaded = true; location.reload(); }
  });
}

// ---------- Start ----------

(async function start() {
  applySettings();
  [exam, glossary] = await Promise.all([loadJSON('data/exam-settings.json'), loadJSON('data/glossary.json')]);
  await loadLang(store.getState().settings.lang);
  if (!location.hash) history.replaceState(null, '', '#/home');
  await render();
  updateOnline();
})();
