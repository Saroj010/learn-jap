import { icon, doneMark } from './icons.js';
import { initParts, passedParts, togglePart } from './parts.js';
import { renderJa, plainJa, escapeHtml as esc } from './furigana.js';
import { loadLang, t, pick, currentLang } from './i18n.js';
import * as store from './storage.js';
import { loadContent, loadJSON, resetContentCache, saveForOffline, PREVIEW } from './content.js';
import { speak, canSpeak } from './audio.js';
import * as trainer from './trainer.js';
import * as today from './today.js';
import { initQuestion } from './question.js';
import * as practice from './practice.js';
import * as feedback from './feedback.js';
import * as mock from './mock.js';
import * as work from './work.js';
import * as prog from './progress.js';
import * as account from './account.js';
import * as keys from './keys.js';
import * as cloud from './cloud.js';
import { initWelcome, welcomeHtml, nextWord } from './welcome.js';

const $app = document.getElementById('app');
let exam = null;
let glossary = null;
let scene = null;  // js/sakura.js, the trees and the falling petals
let glass = null;  // js/glass.js, the liquid glass look
let paper = null;  // js/paper.js, the background that answers touch and scrolling
let motion = null; // js/motion.js once it has loaded; the site works the same without it

const S = () => store.getState().settings;
const ja = (text) => renderJa(text, S().furigana);
const term = (id) => glossary.terms.find((x) => x.id === id);

// ---------- Helpers ----------

function applySettings() {
  const s = S();
  const root = document.documentElement;
  root.dataset.size = s.textSize;
  root.dataset.motion = s.motion;
  const dark = s.theme === 'dark' || (s.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]').content = dark ? '#1d151a' : '#fdf1f4';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applySettings);

const toNe = (n) => currentLang() === 'ne' ? String(n).replace(/\d/g, (d) => '०१२३४५६७८९'[d]) : String(n);

function greeting() {
  const h = new Date().getHours();
  if (h >= 22 || h < 5) return t('greet.night');
  if (h < 11) return t('greet.morning');
  if (h < 17) return t('greet.day');
  return t('greet.evening');
}

function parseDate(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }

function daysUntil(dateStr) {
  const now = new Date(); now.setHours(0, 0, 0, 0);
  return Math.round((parseDate(dateStr) - now) / 86400000);
}

function formatDate(dateStr) {
  if (!dateStr) return t('progress.notAnnounced');
  const d = parseDate(dateStr);
  // Many phones have no Nepali dates built in and would show English, so write them here.
  if (currentLang() === 'ne') return `${toNe(d.getFullYear())} ${t('month.' + d.getMonth())} ${toNe(d.getDate())} (${t('day.' + d.getDay())})`;
  return d.toLocaleDateString('en-GB',
    { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' });
}

function myExam() {
  const n = S().examNumber ?? exam.defaultExam;
  return exam.exams.find((e) => e.number === n) || exam.exams[0];
}

const draftBanner = (item) => item.status === 'draft' ? `<p class="banner draft">${t('draft.banner')}</p>` : '';
const draftTag = (item) => item.status === 'draft' ? ' <span class="tag">DRAFT</span>' : '';
const allSubjects = () => exam.parts.flatMap((p) => p.subjects.map((s) => ({ ...s, part: p.id })));

function weekDays() {
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const start = new Date(now); start.setDate(now.getDate() - now.getDay()); // Sunday
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
}

// ---------- Screens ----------

function startButton() {
  const mins = S().sessionMinutes || 10;
  if (today.needsSetup()) return `<a class="start" href="#/setup">${t('home.startFirst')}<small>${t('home.startFirstSub')}</small></a>`;
  const st = today.sessionStatus();
  if (st === 'running') return `<a class="start" href="#/today">${t('home.continue')}<small>${t('home.continueSub')}</small></a>`;
  if (st === 'done') return `<a class="start done" href="#/today"><span class="start-line">${doneMark()} ${t('home.doneToday')}</span><small>${t('home.doneSub')}</small></a>`;
  return `<a class="start" href="#/today">${t('home.start')}<small>${t('home.startSub', { n: toNe(mins) })}</small></a>`;
}

function weekCard() {
  const p = store.getState().progress;
  const todayKey = store.today();
  const days = weekDays();
  const studied = days.filter((d) => p.studyDays.includes(store.dayKey(d))).length;
  const rests = days.filter((d) => p.restDays.includes(store.dayKey(d))).length;
  const goal = Math.max(1, Math.min(S().weeklyGoal, 7 - rests));
  return `
      <section class="card">
        <p>${studied >= goal ? `<b>${t('home.goalMet')}</b>` : `<b>${t('home.goal')}</b> ${t('home.goalText', { g: toNe(goal), d: toNe(studied) })}`}</p>
        <div class="week" role="group" aria-label="${t('home.goal')}">
          ${days.map((d) => {
            const k = store.dayKey(d);
            const cls = p.studyDays.includes(k) ? 'ok' : p.restDays.includes(k) ? 'rest' : '';
            const mark = cls === 'ok' ? doneMark() : cls === 'rest' ? icon('rest') : '';
            const future = k > todayKey;
            return `<button class="day ${cls}${k === todayKey ? ' today' : ''}" data-act="rest" data-day="${k}"
              ${cls === 'ok' || future ? 'disabled' : ''} aria-label="${t('day.' + d.getDay())}${cls === 'ok' ? ' ✓' : cls === 'rest' ? ' ☾' : ''}">
              <b>${mark}</b><span>${t('day.' + d.getDay())}</span></button>`;
          }).join('')}
        </div>
        <p class="muted small">${t('home.restHint').replace('☾', icon('rest'))}</p>
      </section>`;
}

function home() {
  const S0 = store.getState();
  if (today.needsSetup() && !S0.progress.studyDays.length && !S0.setup) return welcomeHtml(startButton()); // first visit
  const e = myExam();
  let chip;
  if (!e.examDate) chip = t('home.chipNoDate', { n: toNe(e.number) });
  else {
    const left = daysUntil(e.examDate);
    chip = left > 0 ? t('home.chip', { n: `<b>${toNe(left)}</b>` }) : left === 0 ? t('home.chipToday') : t('home.chipNoDate', { n: toNe(e.number + 1) });
  }

  return `
    <section class="home">
      <h1>${greeting()}</h1>
      <p class="muted">${(today.lastStudyGap() ?? 0) >= 3 ? t('home.welcomeBack') : t('home.sub')}</p>
      <p class="chip${chip.includes('<b>') ? ' count' : ''}">${chip}</p>
      ${weekCard()}
      ${S0.progress.studyDays.length ? account.installCard() : ''}
      <div class="spacer"></div>
      ${startButton()}
    </section>`;
}

async function words() {
  // A term is also reviewed when it belongs to a reviewed word set (same word and meaning).
  const { wordsets } = await loadContent();
  const inSets = new Set(wordsets.filter((ws) => ws.status === 'reviewed').flatMap((ws) => ws.words.map((w) => w.term)));
  const reviewed = (x) => x.status === 'reviewed' || inSets.has(x.id);
  const list = glossary.terms.filter((x) => x.kind !== 'subject' && (reviewed(x) || PREVIEW));
  return `
    <a class="back" href="#/learn">${icon('back')}${t('lesson.back')}</a>
    <h1>${t('words.title')}</h1>
    ${list.length ? `<ul class="list">${list.map((g) => `<li class="row">
      <span class="row-main"><span class="ja">${ja(g.ja)}</span><br>${esc(pick(g))}${reviewed(g) ? '' : draftTag(g)}</span></li>`).join('')}</ul>`
      : `<p class="card muted">${t('words.empty')}</p>`}`;
}

function examInfo() {
  const f = exam.format;
  const e = myExam();
  const subj = (s) => `<li class="row"><span class="row-main">${ja(term(s.id).ja)}<br><span class="muted small">${esc(pick(term(s.id)))}</span></span>
      <span class="row-side">${toNe(s.questions)}</span></li>`;
  return `
    <a class="back" href="#/practice">${icon('back')}${t('lesson.back')}</a>
    <h1>${t('exam.title')}</h1>
    <section class="card">
      <p class="big">${ja(exam.examNameJa)}（${toNe(e.number)}）</p>
      <p>${t('exam.date')}: <strong>${formatDate(e.examDate)}</strong></p>
      <p>${t('exam.results')}: ${formatDate(e.resultsDate)}</p>
      <p>${t('exam.format', { q: toNe(f.totalQuestions), o: toNe(f.optionsPerQuestion), p: toNe(f.pointsPerQuestion) })}</p>
    </section>
    ${exam.parts.map((p) => `<section class="part">
      <h2>${t('exam.part', { id: p.id })} · ${t('exam.qs', { n: toNe(p.questions) })}</h2>
      <ul class="list">${p.subjects.map(subj).join('')}</ul></section>`).join('')}
    <section class="card">
      <h2>${t('exam.pass')}</h2>
      <ul class="bullets">
        <li>${t('exam.pass1', { pct: toNe(exam.passRules.approxPassPercent) })}</li>
        <li>${t('exam.pass2', { n: toNe(exam.passRules.groups.length), m: toNe(exam.passRules.minPointsPerGroup) })}
          <ol class="groups">${exam.passRules.groups.map((g) => `<li>${g.map((id) => ja(term(id).ja)).join(' ＋ ')}</li>`).join('')}</ol></li>
        ${exam.passRules.partsCanPassSeparately ? `<li>${t('exam.pass3')}</li>` : ''}
      </ul>
    </section>
    <section class="card">
      <h2>${t('exam.time')}</h2>
      <p>${t('exam.timeStd', { m: toNe(exam.timeMinutes.standard.morning), a: toNe(exam.timeMinutes.standard.afternoon) })}</p>
      <p>${t('exam.timeForeign', { m: toNe(exam.timeMinutes.foreignOnRequest.morning), a: toNe(exam.timeMinutes.foreignOnRequest.afternoon) })}</p>
    </section>
    <section class="small muted">
      <h2>${t('exam.sources')}</h2>
      <ul class="bullets">${exam.sources.map((s) => `<li>${s.url
        ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>` : esc(s.title)} (${esc(s.checked)})</li>`).join('')}</ul>
    </section>`;
}

async function lesson(id) {
  const { lessons } = await loadContent();
  const l = lessons.find((x) => x.id === id);
  const back = l?.track === 'work' ? '#/work' : '#/home';
  if (!l) return `<h1 class="h-small">${t('lesson.notFound')}</h1><a class="btn" href="#/home">${t('lesson.back')}</a>`;
  const isDone = store.getItemProgress(l.id)?.status === 'done';
  if (!store.getItemProgress(l.id)) store.setItemProgress(l.id, { status: 'seen' });
  return `
    ${draftBanner(l)}
    <a class="back" href="${back}">${icon('back')}${t('lesson.back')}</a>
    <h1>${esc(pick(l.title))}</h1>
    <p class="muted">${esc(l.level)} · ${ja(term(l.subject)?.ja || l.subject)}</p>
    <ol class="phrases">
      ${l.items.map((it) => `<li class="card">
        <p class="ja">${ja(it.ja)}</p>
        <p>${esc(pick(it))}</p>
        ${canSpeak() ? `<button class="btn ghost" data-act="speak" data-text="${esc(plainJa(it.ja))}">${icon('sound')} ${t('learn.listen')}</button>` : ''}
      </li>`).join('')}
    </ol>
    ${l.ourNote ? `<aside class="card note"><h2>${t('lesson.ourNote')}</h2><p>${esc(pick(l.ourNote))}</p></aside>` : ''}
    <p class="muted small">${esc(l.source)}</p>
    ${isDone
      ? `<p class="done-msg">${doneMark()} ${t('lesson.done')}</p><button class="btn secondary" data-act="undo" data-id="${esc(l.id)}">${t('lesson.undo')}</button>`
      : `<button class="btn" data-act="done" data-id="${esc(l.id)}">${t('lesson.markDone')}</button>`}`;
}

function settings() {
  const s = S();
  const choice = (key, value, label) => {
    const on = String(s[key] ?? '') === String(value);
    return `<button class="choice${on ? ' on' : ''}" data-set="${key}" data-value="${value}" aria-pressed="${on}">${label}</button>`;
  };
  const currentExam = s.examNumber ?? exam.defaultExam;
  return `
    <h1>${t('settings.title')}</h1>
    ${PREVIEW ? `<p class="banner draft">${t('settings.preview')}</p>` : ''}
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
      <h2>${t('settings.theme')}</h2>
      <div class="choices">${choice('theme', 'auto', t('settings.theme.auto'))}${choice('theme', 'light', t('settings.theme.light'))}${choice('theme', 'dark', t('settings.theme.dark'))}</div>
    </section>
    <section class="card">
      <h2>${t('settings.motion')}</h2>
      <div class="choices">${choice('motion', 'on', t('settings.motion.on'))}${choice('motion', 'off', t('settings.motion.off'))}</div>
      <p class="muted small">${t('settings.motionSub')}</p>
    </section>
    <section class="card">
      <h2>${t('settings.exam')}</h2>
      <div class="choices">${exam.exams.map((e) => {
        const on = e.number === currentExam;
        return `<button class="choice${on ? ' on' : ''}" data-set="examNumber" data-value="${e.number}" data-num="1" aria-pressed="${on}">${t('settings.examN', { n: toNe(e.number) })}<br><span class="small">${e.examDate ? toNe(e.examDate.slice(0, 4)) : '?'}</span></button>`;
      }).join('')}</div>
    </section>
    <section class="card">
      <h2>${t('settings.parts')}</h2>
      <p class="muted small">${t('settings.partsSub')}</p>
      <div class="choices">${exam.parts.map((p) => {
        const on = passedParts().includes(p.id);
        return `<button class="choice${on ? ' on' : ''}" data-act="partToggle" data-part="${p.id}" aria-pressed="${on}">${t('exam.part', { id: p.id })}${on ? ' ✓' : ''}</button>`;
      }).join('')}</div>
      ${passedParts().length >= exam.parts.length - 1 ? `<p class="muted small">${t('settings.partsAllNote')}</p>` : ''}
    </section>
    <section class="card">
      <h2>${t('settings.goal')}</h2>
      <div class="choices">${[3, 4, 5, 6].map((n) => {
        const on = s.weeklyGoal === n;
        return `<button class="choice${on ? ' on' : ''}" data-set="weeklyGoal" data-value="${n}" data-num="1" aria-pressed="${on}">${t('settings.goalN', { n: toNe(n) })}</button>`;
      }).join('')}</div>
    </section>
    <section class="card">
      <h2>${t('setup.minutes')}</h2>
      <div class="choices">${[5, 10, 20].map((n) => {
        const on = (s.sessionMinutes || 10) === n;
        return `<button class="choice${on ? ' on' : ''}" data-set="sessionMinutes" data-value="${n}" data-num="1" aria-pressed="${on}">${t('setup.minN', { n: toNe(n) })}</button>`;
      }).join('')}</div>
    </section>
    <section class="card">
      <h2>${t('settings.newPerDay')}</h2>
      <div class="choices">${[5, 8, 10, 15].map((n) => {
        const on = (s.newPerDay || 8) === n;
        return `<button class="choice${on ? ' on' : ''}" data-set="newPerDay" data-value="${n}" data-num="1" aria-pressed="${on}">${toNe(n)}</button>`;
      }).join('')}</div>
    </section>
    ${prog.reminderCard()}
    ${account.offlineCard()}
    <section class="card">
      <p>${t('settings.saved')}</p>
      <a class="row" href="#/account"><span class="row-main">${icon('user')} ${t('acct.title')}<br><span class="small muted">${cloud.status().user ? esc(cloud.status().user.email || '') : t('acct.rowSub')}</span></span><span class="row-side">${icon('next')}</span></a>
      <a class="row" href="#/privacy"><span class="row-main">${icon('lock')} ${t('priv.title')}</span><span class="row-side">${icon('next')}</span></a>
      <button class="btn secondary" data-act="backup">${t('settings.backup')}</button>
      ${(store.getState().reports || []).length ? `<p class="muted small">${t('report.saved', { n: toNe(store.getState().reports.length) })}</p>
      <button class="btn ghost" data-act="reports">${t('report.download')}</button>` : ''}
    </section>
    <p class="muted small center">v<span id="ver"></span></p>`;
}

// ---------- Router ----------

const ROUTES = {
  practice: (a) => practice.practiceHome(), home, setup: () => today.setupScreen(), today: () => today.todayScreen(), plan: async () => (await today.planScreen()) || home(), learn: () => trainer.learnHome(), review: () => trainer.reviewScreen(), wordset: (a) => trainer.wordsetScreen(a), words, exam: examInfo, work: (a, b) => work.route(a, b), progress: () => prog.progressScreen(), group: (a, b) => prog.groupScreen(a, b), settings, account: () => account.accountScreen(), privacy: () => account.privacyScreen(), admin: () => account.adminScreen(),
  lesson: (a) => lesson(a),
  mock: (a) => (a === 'run' ? mock.runScreen() : a === 'result' ? mock.resultScreen() : mock.mockHome())
};
const TAB_OF = { home: 'home', setup: 'home', today: 'home', plan: 'progress', learn: 'learn', words: 'learn', review: 'learn', wordset: 'learn', practice: 'practice', exam: 'practice', mock: 'practice', work: 'work', lesson: 'work', progress: 'progress', group: 'progress', settings: 'settings', account: 'settings', privacy: 'settings', admin: 'settings' };

// These screens show before (or without) the lessons and questions.
let contentReady = null;
let contentState = 'loading'; // 'loading' | 'ready' | 'failed'
const NO_CONTENT = ['home', 'settings', 'exam', 'account', 'privacy', 'admin'];
const SETUP_QUESTIONS = ['exam', 'parts', 'level', 'days', 'minutes'];
const needsContent = (screen) => !NO_CONTENT.includes(screen)
  && !(screen === 'setup' && SETUP_QUESTIONS.includes(store.getState().setup?.step || 'exam'));

function startContent() {
  contentState = 'loading';
  contentReady = Promise.all([loadJSON('data/exam-words.json'), loadContent()]).then(([examWords, content]) => {
    const wordIdsByTerm = Object.fromEntries(content.wordsets.flatMap((ws) => ws.words.map((w) => [w.term, w.id])));
    initQuestion({ glossary, examWords, wordIdsByTerm, toNe, groupOf: (subj) => exam.passRules.groups.findIndex((g) => g.includes(subj)) });
    contentState = 'ready';
  }).catch((e) => { console.warn('[content]', e); resetContentCache(); contentState = 'failed'; });
  return contentReady;
}
function retryContent() { if (contentState === 'failed') { startContent(); render(); } }

const loadingCard = () => `<section class="card center" role="status"><p>${t('load.wait')}</p></section>`;
const failedCard = () => `<section class="card center" role="alert"><p><b>${t('load.failed')}</b></p>
  <p class="muted">${t('load.failedSub')}</p><button class="btn" data-act="retryContent">${t('load.retry')}</button></section>`;

// Pages to choose from or look things up in: two columns on a computer. Pages to read and answer stay one column.
const WIDE = ['learn', 'words', 'wordset', 'practice', 'exam', 'mock', 'work', 'progress', 'settings'];

let renderNo = 0;
async function render() {
  let [, screen = 'home', arg, arg2] = location.hash.replace(/^#\/?/, '#/').split('/');
  if (!ROUTES[screen]) screen = 'home';
  const my = ++renderNo;
  if (needsContent(screen)) {
    if (contentState === 'loading') { $app.innerHTML = loadingCard(); markTab(screen); await contentReady; }
    if (my !== renderNo) return; // the learner has moved on to another screen
    if (contentState === 'failed') { $app.innerHTML = failedCard(); markTab(screen); return; }
  }
  if (screen === 'practice' && arg && arg !== 'run') { location.replace('#/practice/run/' + arg); return; }
  const html = screen === 'practice' && arg === 'run'
    ? await practice.runScreen(decodeURIComponent(arg2 || 'weak'))
    : await ROUTES[screen](decodeURIComponent(arg || ''), decodeURIComponent(arg2 || ''));
  if (my !== renderNo) return;
  const was = motion?.before($app);
  $app.innerHTML = html;
  markTab(screen);
  $app.toggleAttribute('data-wide', WIDE.includes(screen) && (!arg || screen === 'wordset' || screen === 'settings'));
  keys.hint($app);
  motion?.after($app, was, screen, inExam());
  paper?.rest(inExam());
  showScene();
  const ver = document.getElementById('ver');
  if (ver) ver.textContent = window.APP_VERSION || '';
  if (screen === 'review') trainer.autoplay();
  startMockTimer(screen === 'mock' && arg === 'run');
  if (screen === 'settings' && ['reminders', 'offline'].includes(arg)) document.getElementById(arg)?.scrollIntoView();
}

// ---------- Motion (GSAP) ----------

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const motionAllowed = () => S().motion !== 'off' && !calm.matches;
const inExam = () => location.hash.startsWith('#/mock/run'); // nothing moves during a timed exam
calm.addEventListener?.('change', () => { if (calm.matches) stopMotion(); else startMotion(); });
function stopMotion() { motion?.stop(); paper?.stop(); scene?.stop(); }

// The trees are a still picture for everyone; only its movement needs GSAP. It is drawn when the
// lessons are ready, so it never slows the start.
function showScene() { glass?.show($app); scene?.show($app, inExam()); }
async function startScene() {
  await contentReady;
  await new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 2000 }) : setTimeout(r, 300)));
  try { const g = await import('./glass.js'); g.draw(); glass = g; } catch (e) { console.warn('[glass]', e); }
  try { const m = await import('./sakura.js'); m.draw(glass?.plain); scene = m; showScene(); } catch (e) { console.warn('[sakura]', e); }
}

// Fetched last, when the page and the lessons are ready, so it never slows the start.
// On very slow internet or data saver, wait until the offline copy has it.
let sceneReady = null;
function moveScene() { if (!motionAllowed()) return; scene?.start(window.gsap); showScene(); }
let motionLoading = false;
async function startMotion() {
  if (motionLoading || !motionAllowed()) return;
  if (motion) { paper?.start(document.querySelector('.paper')); moveScene(); return; }
  const net = navigator.connection;
  if (!navigator.serviceWorker?.controller && (net?.saveData || /2g/.test(net?.effectiveType || ''))) return;
  motionLoading = true;
  try {
    await contentReady;
    await new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 2000 }) : setTimeout(r, 300)));
    const m = await import('./motion.js');
    await m.load(motionAllowed);
    motion = m;
    paper ||= await import('./paper.js');
    paper.start(document.querySelector('.paper')); paper.rest(inExam());
    motion.firstScreen($app, $app.dataset.screen, inExam());
    await sceneReady;
    moveScene();
  } catch (e) { console.warn('[motion]', e); }
  motionLoading = false;
}

function markTab(screen) {
  $app.dataset.screen = screen;
  document.querySelectorAll('[data-tab]').forEach((a) => {
    const on = a.dataset.tab === TAB_OF[screen];
    a.classList.toggle('on', on);
    const lbl = a.querySelector('.lbl'); if (lbl) lbl.textContent = t(`nav.${a.dataset.tab}`);
    on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  });
  const skip = document.querySelector('.skip'); if (skip) skip.textContent = t('nav.skip');
  document.querySelector('.gear')?.setAttribute('aria-label', t('nav.settings'));
}

// After an answer, bring "right / wrong" onto the screen if it is below the options.
function showVerdict() {
  const p = $app.querySelector('.feedback p');
  if (p && p.getBoundingClientRect().bottom > innerHeight - 90) p.scrollIntoView({ block: 'center' });
}

let mockTimer = null;
function startMockTimer(on) {
  clearInterval(mockTimer); mockTimer = null;
  if (!on) return;
  mockTimer = setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    const r = mock.tick(1);
    if (!r) return;
    const el = document.getElementById('mocktime');
    if (el) { el.textContent = r.text; el.classList.toggle('low', r.left < 300); }
    if (r.timeUp) render();
  }, 1000);
}

keys.listen($app);
account.onInstallable(() => { if ($app.dataset.screen === 'home') render(); });

document.body.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-act=tapword]')) { e.preventDefault(); e.target.click(); }
});

document.body.addEventListener('click', async (e) => {
  if (e.target.closest('.skip')) { e.preventDefault(); $app.focus(); return; } // a plain #link would change the screen
  if (e.target.closest('[data-act=startreview]')) trainer.resetSession();
  const sp = e.target.closest('[data-act=startpractice]');
  if (sp) practice.resetRun(!!sp.dataset.fresh, (sp.getAttribute('href') || '').split('/')[3] || null);
  const w = e.target.closest('[data-act=tapword]');
  if (w && $app.contains(w)) { await practice.onTapWord(w); render(); return; }
  const b = e.target.closest('button');
  if (!b || !$app.contains(b)) return;
  const act = b.dataset.act;
  if (act === 'retryContent') {
    retryContent();
  } else if (b.dataset.set) {
    const v = b.dataset.num ? Number(b.dataset.value) : b.dataset.value;
    store.setSetting(b.dataset.set, v);
    if (b.dataset.set === 'lang') await loadLang(v);
    applySettings();
    if (b.dataset.set === 'motion') { if (motionAllowed()) startMotion(); else stopMotion(); }
    render();
  } else if (act === 'nextWord') {
    if (motion) motion.turnWord(b, () => nextWord(b)); else nextWord(b);
  } else if (act === 'rest') {
    store.toggleRestDay(b.dataset.day); render();
  } else if (act === 'done' || act === 'undo') {
    store.setItemProgress(b.dataset.id, { status: act === 'done' ? 'done' : 'seen' }); render();
  } else if (act === 'rate') {
    if (b.closest('[data-ctx=today]')) today.onRate(b.dataset.r); else trainer.rate(b.dataset.r);
    render(); window.scrollTo(0, 0);
  } else if (act?.startsWith('fb')) {
    if (await feedback.onFeedback(b)) { await render(); document.getElementById('feedback')?.scrollIntoView({ block: 'nearest' }); }
  } else if (act === 'partToggle') {
    togglePart(b.dataset.part); render();
  } else if (act === 'setup') {
    await today.onSetup(b); render(); window.scrollTo(0, 0);
  } else if (act === 'startSession') {
    await today.onStart(b.dataset.min); if (location.hash !== '#/today') location.hash = '#/today'; else render(); window.scrollTo(0, 0);
  } else if (act === 'lessonNext') {
    today.onLessonNext(); render(); window.scrollTo(0, 0);
  } else if (act === 'qnext') {
    if (b.dataset.ctx === 'today') today.onQNext(); else practice.onNext();
    render(); window.scrollTo(0, 0);
  } else if (act === 'mockTiming') {
    mock.onTiming(b.dataset.v); render();
  } else if (act === 'mockMode') {
    if (await mock.onMode(b.dataset.mode, b.dataset.sure === '1')) location.hash = '#/mock/run'; else render();
  } else if (act === 'mockCancel') {
    mock.cancelConfirm(); render();
  } else if (act === 'mockAnswer') {
    mock.onAnswer(b.dataset.i); render();
  } else if (act === 'mockFlag') {
    mock.onFlag(); render();
  } else if (act === 'mockGo') {
    mock.onGo(b.dataset.d); render(); window.scrollTo(0, 0);
  } else if (act === 'mockJump') {
    mock.onJump(b.dataset.i); render(); window.scrollTo(0, 0);
  } else if (act === 'mockEnd') {
    mock.onEnd(b.dataset.sure === '1'); render(); window.scrollTo(0, 0);
  } else if (act === 'mockNextSession') {
    mock.onNextSession(); render(); window.scrollTo(0, 0);
  } else if (act === 'mockStopHere') {
    mock.onStopHere(); location.hash = '#/mock/result';
  } else if (act?.startsWith('acct') || act?.startsWith('priv') || act?.startsWith('admin') || act?.startsWith('off')) {
    b.disabled = true;
    if (act.startsWith('acct')) await account.onAccountAct(b);
    else if (act.startsWith('priv')) await account.onPrivacyAct(b);
    else if (act.startsWith('admin')) await account.onAdminAct(b);
    else await account.onOfflineAct(b, render);
    await render();
  } else if (act?.startsWith('group') || act?.startsWith('rem')) {
    const r = act.startsWith('group') ? await prog.onGroupAct(b) : prog.onReminderAct(b);
    if (r !== 'none') render();
  } else if (act?.startsWith('work')) {
    const r = await work.onAct(b);
    if (r !== 'none') { render(); if (r === 'top') window.scrollTo(0, 0); }
  } else if (act === 'reason') {
    await practice.onReason(b.dataset.qid, b.dataset.r); render();
  } else if (act === 'report') {
    practice.onReport(b.dataset.qid); render();
  } else if (act === 'sendReport') {
    practice.onSendReport(b.closest('form')); render();
  } else if (act === 'reports') {
    const blob = new Blob([JSON.stringify(store.getState().reports || [], null, 2)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `learn-jap-reports-${store.today()}.json` });
    a.click(); URL.revokeObjectURL(a.href);
  } else if (act === 'speakScene') {
    today.speakScene();
  } else if (act === 'redoSetup') {
    today.redoSetup(); location.hash = '#/setup';
  } else if (act === 'reveal') {
    trainer.onReveal(b); motion?.reveal($app);
  } else if (act === 'pickword') {
    trainer.onPickWord(b); motion?.reveal($app);
  } else if (act === 'answer') {
    const c = b.dataset.ctx;
    if (c === 'check') { await today.onCheckAnswer(b); render(); }
    else {
      if (c === 'today') await today.onAnswer(b); else await practice.onAnswer(b.dataset.qid, Number(b.dataset.i));
      await render(); showVerdict();
    }
  } else if (act === 'speak') {
    speak(b.dataset.text);
  } else if (act === 'backup') {
    const blob = new Blob([store.exportBackup()], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `learn-jap-backup-${store.today()}.json` });
    a.click(); URL.revokeObjectURL(a.href);
  }
});

window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

// ---------- Online / offline ----------

const $status = document.getElementById('status');
function showStatus(text, onClick) {
  $status.textContent = text; $status.hidden = !text;
  $status.onclick = onClick || null; $status.classList.toggle('tappable', !!onClick);
}
function updateOnline() { showStatus(navigator.onLine ? '' : t('status.offline')); }
window.addEventListener('online', () => { updateOnline(); retryContent(); });
window.addEventListener('offline', updateOnline);

if (navigator.serviceWorker) {
  navigator.serviceWorker.register('sw.js').then((reg) => {
    reg?.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state !== 'installed') return;
        if (navigator.serviceWorker.controller) showStatus(t('status.update'), () => w.postMessage('skipWaiting'));
      });
    });
  });
  let reloaded = false;
  let firstVisit = !navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // First visit: nothing old to replace, so do not reload under the learner's fingers.
    if (firstVisit) {
      firstVisit = false;
      loadContent().then(saveForOffline, () => saveForOffline().then(() => Promise.reject())).then(() => { showStatus(t('status.ready')); setTimeout(updateOnline, 4000); }).catch(() => {});
      return;
    }
    if (!reloaded) { reloaded = true; location.reload(); }
  });
}

// ---------- Start ----------

(async function start() {
  applySettings();
  // Start every download at once; on slow phone internet the waiting adds up.
  const langP = loadLang(S().lang);
  loadContent().catch(() => {}); // startContent() below reports a failure
  [exam, glossary] = await Promise.all([loadJSON('data/exam-settings.json'), loadJSON('data/glossary.json')]);
  trainer.initTrainer({ glossary, toNe });
  initWelcome({ glossary, toNe, furigana: () => S().furigana });
  initParts(exam);
  today.initToday({ exam, glossary, toNe, myExam, daysUntil, term });
  practice.initPractice({ exam, term, toNe });
  mock.initMock({ exam, term, toNe });
  work.initWork({ term, toNe });
  prog.initProgress({ exam, term, toNe, formatDate, weekCard });
  account.initAccount({ toNe, render });
  cloud.onChange(() => { if (['account', 'admin'].includes($app.dataset.screen)) render(); });
  if (cloud.available() && cloud.wasSignedIn()) cloud.init();
  startContent();
  await langP;
  $app.classList.add('opening'); setTimeout(() => $app.classList.remove('opening'), 1200);
  if (!location.hash) history.replaceState(null, '', '#/home');
  await render();
  updateOnline();
  sceneReady = startScene();
  startMotion();
})();
