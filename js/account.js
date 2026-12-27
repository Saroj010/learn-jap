// Screens for the optional account, privacy, offline download and the owner's admin page.
import { icon } from './icons.js';
import { escapeHtml as esc, renderJa } from './furigana.js';
import { t, currentLang } from './i18n.js';
import * as store from './storage.js';
import * as cloud from './cloud.js';
import { summarise } from './measures.js';
import { loadAllContent, resetContentCache } from './content.js';

let X = null; // { toNe }
export function initAccount(ctx) { X = ctx; }
let ui = { mode: 'signup', msg: null, err: null, confirm: null, admin: null, adminMsg: null, offline: null };
const say = (key) => { ui.msg = key; ui.err = null; };
const fail = (code) => { ui.err = code; ui.msg = null; };
const errText = (code) => t('acct.err.' + code) !== 'acct.err.' + code ? t('acct.err.' + code) : t('acct.err.unknown', { c: code });
const when = (ms) => new Date(ms).toLocaleString(currentLang() === 'ne' ? 'ne-NP' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const download = (name, text, type = 'application/json') => {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const notes = () => `${ui.msg ? `<p class="ok small">${t(ui.msg)}</p>` : ''}${ui.err ? `<p class="soft small" role="alert">${esc(errText(ui.err))}</p>` : ''}`;

// ---------- Account ----------
export async function accountScreen() {
  const back = `<a class="back" href="#/settings">${icon('back')}${t('lesson.back')}</a><h1>${t('acct.title')}</h1>`;
  if (!cloud.available()) {
    return `${back}<section class="card"><p>${t('acct.soon')}</p><p class="muted small">${t('acct.soonSub')}</p>
      <button class="btn secondary" data-act="backup">${t('settings.backup')}</button></section>
      <a class="row" href="#/privacy"><span class="row-main">${t('priv.title')}</span><span class="row-side">${icon('next')}</span></a>`;
  }
  if (!(await cloud.init())) {
    return `${back}<section class="card"><p>${t('acct.needNet')}</p><p class="muted small">${t('acct.needNetSub')}</p>
      <button class="btn secondary" data-act="acctRetry">${t('acct.retry')}</button></section>
      <a class="row" href="#/privacy"><span class="row-main">${t('priv.title')}</span><span class="row-side">${icon('next')}</span></a>`;
  }
  const s = cloud.status();
  if (!s.user) {
    const up = ui.mode === 'signup';
    return `${back}
      <section class="card intro"><p>${t('acct.why')}</p><p class="small">${t('acct.keep')}</p></section>
      <button class="btn google" data-act="acctGoogle">G ${t('acct.google')}</button>
      <p class="center muted small">${t('acct.or')}</p>
      <form class="card acctform" onsubmit="return false">
        <h2 class="h-small">${up ? t('acct.signup') : t('acct.signin')}</h2>
        <label for="aemail">${t('acct.email')}</label><input id="aemail" name="email" type="email" autocomplete="email" inputmode="email">
        <label for="apass">${t('acct.password')}</label><input id="apass" name="password" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" minlength="8">
        ${up ? `<p class="small muted">${t('acct.passHint')}</p>` : ''}
        ${notes()}
        <button class="btn" data-act="${up ? 'acctSignup' : 'acctSignin'}">${up ? t('acct.signup') : t('acct.signin')}</button>
        <button class="linkbtn" data-act="acctMode">${up ? t('acct.haveOne') : t('acct.newOne')}</button>
        ${up ? '' : `<button class="linkbtn" data-act="acctReset">${t('acct.forgot')}</button>`}
      </form>
      <p class="small muted">${t('acct.only')}</p>
      <a class="row" href="#/privacy"><span class="row-main">${t('priv.title')}</span><span class="row-side">${icon('next')}</span></a>`;
  }
  const syncLine = s.syncing ? t('acct.syncing') : s.syncError === 'offline' || !navigator.onLine ? t('acct.offlineSaved')
    : s.syncError ? t('acct.syncFail') : s.lastSync ? t('acct.synced', { t: when(s.lastSync) }) : '';
  return `${back}
    <section class="card">
      <p>${t('acct.signedAs')}<br><b>${esc(s.user.email || '')}</b></p>
      <p class="small ${s.syncError && s.syncError !== 'offline' ? 'soft' : 'muted'}" id="syncline">${syncLine}</p>
      ${notes()}
      <button class="btn" data-act="acctSync">${icon('sync')} ${t('acct.syncNow')}</button>
      <button class="btn secondary" data-act="acctSignout">${t('acct.signout')}</button>
    </section>
    <p class="small muted">${t('acct.syncHow')}</p>
    ${s.isAdmin ? `<a class="row mockrow" href="#/admin"><span class="row-main">${icon('admin')} ${t('admin.title')}</span><span class="row-side">${icon('next')}</span></a>` : ''}
    <a class="row" href="#/privacy"><span class="row-main">${t('priv.title')}</span><span class="row-side">${icon('next')}</span></a>`;
}

export async function onAccountAct(b) {
  const f = b.closest('form');
  const email = f?.elements.email?.value.trim() || '';
  const pass = f?.elements.password?.value || '';
  const act = b.dataset.act;
  if (act === 'acctMode') { ui.mode = ui.mode === 'signup' ? 'signin' : 'signup'; ui.err = ui.msg = null; return; }
  if (act === 'acctSignup') {
    if (pass.length < 8) return fail('weak-password');
    const e = await cloud.signUpEmail(email, pass); e ? fail(e) : say('acct.welcome');
  } else if (act === 'acctSignin') {
    const e = await cloud.signInEmail(email, pass); e ? fail(e) : say('acct.welcome');
  } else if (act === 'acctGoogle') {
    const e = await cloud.signInGoogle(); e ? fail(e) : say('acct.welcome');
  } else if (act === 'acctReset') {
    if (!email) return fail('invalid-email');
    const e = await cloud.resetPassword(email); e ? fail(e) : say('acct.resetSent');
  } else if (act === 'acctSync') {
    const ok = await cloud.syncNow(); ok ? say('acct.syncOk') : fail(navigator.onLine ? (cloud.status().syncError || 'unknown') : 'offline');
  } else if (act === 'acctSignout') {
    await cloud.signOutNow(); say('acct.signedOut');
  }
}

// ---------- Privacy (Nepali, Japanese, English) ----------
const PRIV = ['ne', 'ja', 'en'];
export function privacyScreen() {
  const first = currentLang() === 'en' ? ['en', 'ne', 'ja'] : PRIV;
  const signed = cloud.status().user;
  const c = ui.confirm;
  return `<a class="back" href="#/settings">${icon('back')}${t('lesson.back')}</a>
    <h1>${t('priv.title')}</h1>
    <nav class="choices langtabs">${first.map((l) => `<button type="button" class="choice" onclick="document.getElementById('priv-${l}').scrollIntoView({behavior:'smooth'})">${{ ne: 'नेपाली', ja: '日本語', en: 'English' }[l]}</button>`).join('')}</nav>
    ${first.map((l) => `<section class="card priv" id="priv-${l}" lang="${l}">${PRIVACY[l]}</section>`).join('')}
    <section class="card">
      <h2 class="h-small">${t('priv.mine')}</h2>
      <button class="btn secondary" data-act="privDownload">${icon('download')} ${t('priv.download')}</button>
      ${notes()}
      ${c === 'local' || c === 'all' ? `<div class="confirm card"><p>${t(c === 'all' ? 'priv.sureAll' : 'priv.sureLocal')}</p>
        <div class="mocknav"><button class="btn secondary" data-act="privCancel">${t('group.stay')}</button>
        <button class="btn danger" data-act="${c === 'all' ? 'privDeleteAll' : 'privDeleteLocal'}" data-sure="1">${t('priv.deleteYes')}</button></div></div>`
      : `<button class="btn ghost" data-act="privDeleteLocal">${t('priv.deleteLocal')}</button>
        ${signed ? `<button class="btn ghost danger-text" data-act="privDeleteAll">${t('priv.deleteAll')}</button>` : ''}`}
    </section>`;
}

export async function onPrivacyAct(b) {
  const act = b.dataset.act;
  if (act === 'privCancel') { ui.confirm = null; return; }
  if (act === 'privDownload') {
    const data = { onThisPhone: store.getState() };
    try { const cc = await cloud.cloudCopy(); if (cc) data.inMyAccount = cc; } catch { /* offline */ }
    download(`learn-jap-my-data-${store.today()}.json`, JSON.stringify(data, null, 2));
    return;
  }
  if (act === 'privDeleteLocal') {
    if (b.dataset.sure !== '1') { ui.confirm = 'local'; return; }
    ui.confirm = null;
    // Sign out first, or the next sync would bring the data straight back from the account.
    await cloud.signOutNow().catch(() => {});
    store.clearAll(); say('priv.deletedLocal');
  }
  if (act === 'privDeleteAll') {
    if (b.dataset.sure !== '1') { ui.confirm = 'all'; return; }
    ui.confirm = null;
    const e = await cloud.deleteAccount();
    if (e) return fail(e);
    store.clearAll(); say('priv.deletedAll');
  }
}

// ---------- Offline: install + download for the next 7 days ----------
let installEvt = null;
let installable = () => {};
export function onInstallable(fn) { installable = fn; }
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; installable(); });
window.addEventListener('appinstalled', () => { installEvt = null; installable(); });
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

// Home, after the first day of study: how to keep the site as an app. "Later" hides it for good; Settings still has it.
export function installCard() {
  if (standalone() || localStorage.getItem('learnjap.installLater') || !(installEvt || isIos())) return '';
  const label = `<span class="row-main">${icon('phone')} ${t('off.homeTitle')}</span>`;
  return `<div class="install">
      ${installEvt ? `<button class="row" data-act="offInstall">${label}</button>` : `<a class="row" href="#/settings/offline">${label}</a>`}
      <button class="later" data-act="offLater" aria-label="${t('off.homeLater')}">${icon('cross')}</button>
    </div>`;
}

export function offlineCard() {
  const saved = localStorage.getItem('learnjap.offlineAt');
  return `<section class="card" id="offline">
      <h2>${icon('offline')} ${t('off.title')}</h2>
      <p class="small muted">${t('off.sub')}</p>
      ${standalone() ? `<p class="small ok">${t('off.installed')}</p>`
        : installEvt ? `<button class="btn secondary" data-act="offInstall">${icon('phone')} ${t('off.install')}</button>`
        : `<p class="small">${t(isIos() ? 'off.iosHow' : 'off.androidHow')}</p>`}
      <button class="btn" data-act="offDownload" ${ui.offline === 'busy' ? 'disabled' : ''}>${icon('download')} ${ui.offline === 'busy' ? t('off.busy') : t('off.download')}</button>
      ${ui.offline === 'fail' ? `<p class="soft small">${t('off.fail')}</p>` : saved ? `<p class="small ok">${t('off.ready', { t: when(Number(saved)) })}</p>` : ''}
    </section>`;
}

export async function onOfflineAct(b, render) {
  if (b.dataset.act === 'offInstall' && installEvt) { installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; return; }
  if (b.dataset.act === 'offLater') { localStorage.setItem('learnjap.installLater', '1'); return; }
  if (b.dataset.act !== 'offDownload') return;
  ui.offline = 'busy'; render();
  try { await downloadAll(); localStorage.setItem('learnjap.offlineAt', String(Date.now())); ui.offline = null; } catch { ui.offline = 'fail'; }
}

// Save every content file (and the account code) so the next week of study works with no internet.
export async function downloadAll() {
  const index = await fetch('data/content/index.json').then((r) => r.json());
  const urls = ['data/content/index.json', 'data/glossary.json', 'data/exam-settings.json', 'data/exam-words.json',
    ...Object.values(index).filter(Array.isArray).flat().map((p) => 'data/content/' + p)];
  if (cloud.available()) urls.push('vendor/firebase.js');
  if (!('caches' in window)) { await Promise.all(urls.map((u) => fetch(u))); return urls.length; }
  const cache = await caches.open('learnjap-v' + (window.APP_VERSION || ''));
  for (const u of urls) {
    const res = await fetch(u, { cache: 'reload' });
    if (!res.ok) throw new Error(u);
    await cache.put(new URL(u, location.href).href, res);
  }
  return urls.length;
}

// ---------- Admin page (owner only; the database rules enforce this too) ----------
const pct = ([c, n]) => (n ? Math.round((100 * c) / n) + '%' : '—');
function measuresCard(A) {
  if (!A.measures) return `<section class="card soft"><h2 class="h-small">${t('admin.measures')}</h2><p class="small">${t('admin.needRules')}</p></section>`;
  const m = summarise(A.measures);
  const groups = Object.entries(m.groups).sort(([a], [b]) => a - b);
  return `<section class="card" id="measures"><h2 class="h-small">${t('admin.measures')}</h2>
    <p class="small muted">${t('admin.measuresSub', { n: m.n })}</p>
    <ol class="bullets">
      <li>${t('admin.m1', { a: m.firstSession, b: m.started })}</li>
      <li>${t('admin.m2', { a: m.back7, b: m.old })}</li>
      <li>${t('admin.m3', { n: m.perWeek })}</li>
      <li>${t('admin.m4')}</li>
    </ol>
    ${groups.length ? `<table class="cmp"><thead><tr><th>${t('admin.group')}</th><th>${t('admin.early')}</th><th>${t('admin.recent')}</th></tr></thead><tbody>
      ${groups.map(([gi, g]) => `<tr><th scope="row">${Number(gi) + 1}</th><td>${pct(g.early)} <span class="muted small">(${g.early[1]})</span></td><td>${pct(g.recent)} <span class="muted small">(${g.recent[1]})</span></td></tr>`).join('')}</tbody></table>
      <p class="small muted">${t('admin.m4note')}</p>` : ''}
  </section>`;
}
function feedbackListCard(A) {
  if (!A.feedback) return '';
  const list = A.feedback;
  const avg = list.length ? (list.reduce((n, f) => n + (f.ease || 0), 0) / list.length).toFixed(1) : '—';
  const helped = {};
  for (const f of list) if (f.helped) helped[f.helped] = (helped[f.helped] || 0) + 1;
  return `<section class="card" id="feedbacklist"><h2 class="h-small">${t('admin.feedback', { n: list.length })}</h2>
    ${list.length ? `<p class="small">${t('admin.fbEase', { n: avg })}</p>
      <p class="small">${Object.entries(helped).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${t('fb.h.' + k)}: ${n}`).join(' · ')}</p>
      <ul class="list">${list.filter((f) => f.better).slice(0, 50).map((f) => `<li class="report-item"><span class="small muted">${when(f.createdAt)} · ${'★'.repeat(f.ease || 0)}</span><p>${esc(f.better)}</p></li>`).join('')}</ul>`
      : `<p class="muted small">${t('admin.noFeedback')}</p>`}
  </section>`;
}

// Review lists: open lists stay open after each tap, drafts-only filter, by subject,
// tick several (or all shown) and mark them reviewed in one save.
const openLists = new Set();
document.addEventListener('toggle', (e) => {
  const d = e.target; if (!(d instanceof HTMLDetailsElement) || !d.dataset.list) return;
  d.open ? openLists.add(d.dataset.list) : openLists.delete(d.dataset.list);
}, true);
const filt = { drafts: true, subject: '' };
document.addEventListener('change', (e) => {
  const sel = e.target.closest?.('[data-subject-filter]'); if (!sel) return;
  filt.subject = sel.value || ''; openLists.add(sel.dataset.subjectFilter);
  X.render?.();
});
const justMarked = new Set(); // marked during this visit: stay in the list so nothing seems to vanish
function shownItems(k, items, statusOf) {
  return items.filter((it) => (!filt.drafts || statusOf(it) !== 'reviewed' || justMarked.has(it.id)) && (!filt.subject || it.subject === filt.subject));
}
function reviewList(k, label, items, statusOf, title) {
  const done = items.filter((i) => statusOf(i) === 'reviewed').length;
  const shown = shownItems(k, items, statusOf);
  const subjects = [...new Set(items.map((i) => i.subject).filter(Boolean))].sort();
  const confirming = ui.bulkConfirm?.list === k;
  return `<details class="card" data-list="${k}"${openLists.has(k) ? ' open' : ''}><summary><b>${label}</b> · ${done}/${items.length} ${t('admin.reviewed')}</summary>
    <div class="adminfilters">
      <button class="choice${filt.drafts ? ' on' : ''}" data-act="adminFilter" data-list="${k}" data-f="drafts" aria-pressed="${filt.drafts}">${t('admin.onlyDrafts')}</button>
      ${subjects.length > 1 ? `<label class="small" for="subj-${k}">${t('admin.subject')}</label>
      <select id="subj-${k}" data-subject-filter="${k}"><option value="">${t('admin.allSubjects')}</option>${subjects.map((x) => `<option value="${esc(x)}"${filt.subject === x ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>` : ''}
    </div>
    ${shown.length ? `<div class="bulkbar">
      <button class="btn secondary" data-act="adminBulk" data-list="${k}" data-sel="1">${t('admin.markTicked')}</button>
      <button class="btn ghost" data-act="adminBulk" data-list="${k}">${t('admin.markAllShown', { n: shown.filter((i) => statusOf(i) !== 'reviewed').length })}</button>
      ${confirming ? `<div class="card confirm"><p>${t('admin.bulkSure', { n: ui.bulkConfirm.ids.length })}</p>
        <button class="btn" data-act="adminBulkYes" data-list="${k}">${t('admin.bulkYes')}</button>
        <button class="btn secondary" data-act="adminBulkNo">${t('mock.keep')}</button></div>` : ''}
    </div>` : `<p class="muted small">${t('admin.noneShown')}</p>`}
    <ul class="list">${shown.map((it) => {
      const st = statusOf(it);
      return `<li class="admin-item"><input type="checkbox" class="tick" data-tick="${esc(it.id)}" aria-label="${esc(it.id)}"${st === 'reviewed' ? ' disabled' : ''}>
        <span class="row-main"><b>${title(it)}</b><br><span class="small muted">${esc(it.id)}${it.addedOnline ? ' · ' + t('admin.online') : ''}</span></span>
        <button class="choice ${st === 'reviewed' ? 'on' : ''}" data-act="adminStatus" data-list="${k}" data-id="${esc(it.id)}" data-to="${st === 'reviewed' ? 'draft' : 'reviewed'}" aria-pressed="${st === 'reviewed'}">${st === 'reviewed' ? icon('check') + ' ' + t('admin.reviewed') : t('admin.markReviewed')}</button></li>`;
    }).join('')}</ul></details>`;
}

// Saves run one after another and always send the newest status, so quick taps
// on several items can never undo each other.
let saveChain = Promise.resolve();
function saveStatus(A) {
  ui.saving = true;
  const run = saveChain.then(() => cloud.adminSaveContent({ ...A.content, status: { ...A.content.status } }));
  saveChain = run.catch(() => {});
  return run.finally(() => { ui.saving = false; localStorage.removeItem('learnjap.public'); });
}

export async function adminScreen() {
  const back = `<a class="back" href="#/account">${icon('back')}${t('lesson.back')}</a><h1>${icon('admin')} ${t('admin.title')}</h1>`;
  if (!cloud.available()) return back + `<p class="card">${t('acct.soon')}</p>`;
  await cloud.init();
  const s = cloud.status();
  if (!s.user || !s.isAdmin) return back + `<p class="card" id="noaccess">${t('admin.noAccess')}</p>`;
  if (!ui.admin) {
    try { ui.admin = await cloud.adminData(); } catch (e) { return back + `<p class="card soft">${t('admin.loadFail')} (${esc(e.code || e.message)})</p>`; }
    resetContentCache(); // fresh file list once per visit, not on every tap
  }
  const A = ui.admin;
  const content = await loadAllContent();
  const lists = [['questions', t('admin.questions')], ['wordsets', t('admin.words')], ['scenes', t('admin.scenes')], ['work', t('admin.work')], ['lessons', t('admin.lessons')]];
  const statusOf = (it) => A.content.status?.[it.id] || it.status;
  // Hardest questions: wrong answers across all learners (counts only).
  const agg = {};
  for (const q of A.stats) for (const [id, r] of Object.entries(q)) { const a = agg[id] || (agg[id] = { c: 0, w: 0, learners: 0 }); a.c += r.c; a.w += r.w; a.learners++; }
  const hard = Object.entries(agg).filter(([, a]) => a.c + a.w >= 3).map(([id, a]) => ({ id, ...a, rate: a.w / (a.c + a.w) }))
    .sort((x, y) => y.rate - x.rate).slice(0, 15);
  const title = (it) => esc(typeof it.title === 'object' ? (it.title.en || it.title.ne) : (it.stem ? String(it.stem).replace(/\[([^|\]]+)\|[^\]]+\]/g, '$1').slice(0, 60) : it.id));
  return `${back}
    <p class="small muted">${t('admin.sub', { n: X.toNe(A.stats.length) })}</p>
    ${ui.adminMsg ? `<p class="ok small" role="status">${t(ui.adminMsg)}</p>` : ''}
    <section class="card"><h2 class="h-small">${t('admin.hardest')}</h2>
      ${hard.length ? `<table class="cmp"><thead><tr><th>${t('admin.q')}</th><th>${t('admin.wrong')}</th><th>${t('admin.learners')}</th></tr></thead><tbody>
        ${hard.map((h) => `<tr><th scope="row">${esc(h.id)}</th><td>${Math.round(h.rate * 100)}% (${h.w}/${h.c + h.w})</td><td>${h.learners}</td></tr>`).join('')}</tbody></table>`
        : `<p class="muted small">${t('admin.noStats')}</p>`}
    </section>
    ${measuresCard(A)}
    ${feedbackListCard(A)}
    <section class="card"><h2 class="h-small">${t('admin.reports', { n: A.reports.length })}</h2>
      ${A.reports.length ? `<ul class="list">${A.reports.map((r) => `<li class="report-item"><b>${esc(r.qid)}</b> · ${esc(r.kind)} · <span class="small muted">${when(r.createdAt)}</span>
        <p>${esc(r.text)}</p><button class="btn ghost" data-act="adminDelReport" data-id="${esc(r.id)}">${t('admin.done')}</button></li>`).join('')}</ul>
        <button class="btn secondary" data-act="adminReportsDl">${icon('download')} ${t('report.download')}</button>
        ${ui.delAllConfirm ? `<div class="card confirm"><p>${t('admin.delAllSure', { n: A.reports.length })}</p>
          <button class="btn danger" data-act="adminDelAllYes">${t('admin.delAllYes')}</button>
          <button class="btn secondary" data-act="adminDelAllNo">${t('mock.keep')}</button></div>`
        : `<button class="btn ghost" data-act="adminDelAll">${t('admin.delAll', { n: A.reports.length })}</button>`}` : `<p class="muted small">${t('admin.noReports')}</p>`}
    </section>
    <section class="card" id="backup"><h2 class="h-small">${t('admin.backup')}</h2>
      <p class="small muted">${t('admin.backupSub')}</p>
      <button class="btn secondary" data-act="adminBackup">${icon('download')} ${t('admin.backupBtn')}</button>
      <label class="small" for="adminrestore">${t('admin.restoreLabel')}</label>
      <input type="file" id="adminrestore" accept=".json,application/json">
      <button class="btn ghost" data-act="adminRestore">${t('admin.restoreBtn')}</button>
    </section>
    <section class="card"><h2 class="h-small">${t('admin.add')}</h2>
      <p class="small muted">${t('admin.addSub')}</p>
      <input type="file" id="adminfile" accept=".json,application/json">
      <button class="btn secondary" data-act="adminAdd">${t('admin.addBtn')}</button>
    </section>
    <h2>${t('admin.review')}</h2>
    <p class="small muted">${t('admin.reviewSub')}</p>
    ${ui.saving ? `<p class="small muted" id="adminsaving" role="status">${t('admin.saving')}</p>` : ''}
    ${lists.map(([k, label]) => reviewList(k, label, content[k], statusOf, title)).join('')}`;
}

export async function onAdminAct(b) {
  const A = ui.admin; if (!A) return;
  const act = b.dataset.act;
  try {
    if (b.dataset.list) openLists.add(b.dataset.list);
    if (act === 'adminStatus') {
      A.content.status = { ...(A.content.status || {}), [b.dataset.id]: b.dataset.to }; justMarked.add(b.dataset.id);
      await saveStatus(A); ui.adminMsg = 'admin.saved';
    } else if (act === 'adminFilter') {
      filt.drafts = !filt.drafts; justMarked.clear();
    } else if (act === 'adminBulk') {
      const content = await loadAllContent();
      const statusOf = (it) => A.content.status?.[it.id] || it.status;
      const k = b.dataset.list;
      const ticked = [...document.querySelectorAll(`details[data-list="${k}"] .tick:checked`)].map((x) => x.dataset.tick);
      const ids = b.dataset.sel ? ticked : shownItems(k, content[k], statusOf).filter((i) => statusOf(i) !== 'reviewed').map((i) => i.id);
      ui.bulkConfirm = ids.length ? { list: k, ids } : null;
      if (!ids.length) ui.adminMsg = 'admin.tickFirst';
    } else if (act === 'adminBulkYes' && ui.bulkConfirm) {
      const status = { ...(A.content.status || {}) };
      for (const id of ui.bulkConfirm.ids) { status[id] = 'reviewed'; justMarked.add(id); }
      A.content.status = status; const n = ui.bulkConfirm.ids.length; ui.bulkConfirm = null;
      await saveStatus(A); ui.adminMsg = 'admin.bulkSaved'; ui.adminN = n;
    } else if (act === 'adminBulkNo') {
      ui.bulkConfirm = null;
    } else if (act === 'adminDelAll') {
      ui.delAllConfirm = true;
    } else if (act === 'adminDelAllNo') {
      ui.delAllConfirm = false;
    } else if (act === 'adminDelAllYes') {
      // Download first, so nothing is lost by mistake; then clear the list (e.g. after spam).
      download(`learn-jap-reports-${store.today()}.json`, JSON.stringify(A.reports, null, 2));
      for (const r of [...A.reports]) { await cloud.adminDeleteReport(r.id); A.reports = A.reports.filter((x) => x.id !== r.id); }
      ui.delAllConfirm = false; ui.adminMsg = 'admin.saved';
    } else if (act === 'adminDelReport') {
      await cloud.adminDeleteReport(b.dataset.id); A.reports = A.reports.filter((r) => r.id !== b.dataset.id); ui.adminMsg = 'admin.saved';
    } else if (act === 'adminBackup') {
      // Free backup of what only lives online: review status, added items, reports, feedback, measures.
      download(`learn-jap-admin-backup-${store.today()}.json`, JSON.stringify({ made: new Date().toISOString(), appVersion: window.APP_VERSION,
        publicContent: A.content, reports: A.reports, feedback: A.feedback, measures: A.measures, questionStats: A.stats }, null, 2));
    } else if (act === 'adminRestore') {
      const file = document.getElementById('adminrestore')?.files?.[0]; if (!file) return;
      const bk = JSON.parse(await file.text());
      if (!bk.publicContent || typeof bk.publicContent.status !== 'object') throw Object.assign(new Error('bad file'), { code: 'bad-file' });
      await cloud.adminSaveContent(bk.publicContent); A.content = bk.publicContent; ui.adminMsg = 'admin.restored';
      localStorage.removeItem('learnjap.public');
    } else if (act === 'adminReportsDl') {
      download(`learn-jap-reports-${store.today()}.json`, JSON.stringify(A.reports, null, 2));
    } else if (act === 'adminAdd') {
      const file = document.getElementById('adminfile')?.files?.[0]; if (!file) return;
      const parsed = JSON.parse(await file.text());
      const list = (Array.isArray(parsed) ? parsed : [parsed]).filter((x) => x && x.id && x.subject && x.level && x.source);
      const items = [...(A.content.items || []).filter((s) => !list.some((x) => s.includes(`"id":"${x.id}"`)))];
      for (const x of list) items.push(JSON.stringify({ ...x, status: 'draft' }));
      await cloud.adminSaveContent({ ...A.content, items }); A.content.items = items; ui.adminMsg = 'admin.added';
      localStorage.removeItem('learnjap.public');
    }
  } catch (e) { ui.adminMsg = null; ui.err = e.code || 'unknown'; }
}
export function resetAdmin() { ui.admin = null; ui.adminMsg = null; }

// ---------- Privacy text (our draft: NEEDS CHECK by the owner) ----------
const PRIVACY = {
  ne: `<h2>गोपनीयता</h2>
    <p><b>खाता बिना:</b> तपाईंको प्रगति (शब्द, उत्तर, सेटिङ) यही फोनमा मात्र सेभ हुन्छ। हामीले हेर्न सक्दैनौँ।</p>
    <p><b>खाता बनाए:</b> तपाईंको इमेल र प्रगतिको प्रतिलिपि Google Firebase (टोकियो क्षेत्र) मा सेभ हुन्छ, ताकि अर्को फोनमा पनि प्रयोग गर्न सकियोस्। यो तपाईंले मात्र पढ्न सक्नुहुन्छ।</p>
    <p><b>हामी कहिल्यै सोध्दैनौँ:</b> भिसा, पासपोर्ट, काम गर्ने ठाउँ (रोजगारदाता), वा स्वास्थ्यको जानकारी। बासिन्दाको नाम वा स्वास्थ्य विवरण पनि कहिल्यै नलेख्नुहोस्।</p>
    <p><b>प्रशासक (एप चलाउने व्यक्ति) ले देख्ने:</b> नाम बिना, कुन प्रश्न धेरैले गल्ती गर्छन् भन्ने सङ्ख्या, खाता भएकाको अध्ययन सङ्ख्या (कति पटक पढ्नुभयो, कुन विषयमा कति सही), र तपाईंले पठाएको "गल्ती रिपोर्ट" र ३ प्रश्नको राय मात्र।</p>
    <p><b>तपाईंको अधिकार:</b> तलको बटनबाट आफ्नो सबै डाटा डाउनलोड गर्न वा मेटाउन सक्नुहुन्छ।</p>
    <p class="small muted">विज्ञापन छैन। डाटा बेचिँदैन।</p>`,
  ja: `<h2>プライバシー</h2>
    <p><b>アカウントなし：</b>学習の記録（ことば・答え・設定）はこの端末だけに保存されます。運営者は見ることができません。</p>
    <p><b>アカウントあり：</b>メールアドレスと学習記録のコピーが Google Firebase（東京リージョン）に保存され、ほかの端末でも続けられます。読めるのはご本人だけです。</p>
    <p><b>集めない情報：</b>在留資格・ビザ、パスポート、勤務先、健康に関する情報は集めません。利用者さんの名前や健康情報も書かないでください。</p>
    <p><b>運営者が見られるもの：</b>名前のない「どの問題をまちがえる人が多いか」の数、アカウントがある人の学習回数と分野ごとの正答数、送られた「まちがいの報告」と3つの質問へのご意見だけです。</p>
    <p><b>あなたの権利：</b>下のボタンで、自分のデータをダウンロード・削除できます。</p>
    <p class="small muted">広告はありません。データを売ることはありません。</p>`,
  en: `<h2>Privacy</h2>
    <p><b>Without an account:</b> your progress (words, answers, settings) is saved only on this phone. We cannot see it.</p>
    <p><b>With an account:</b> your email and a copy of your progress are saved in Google Firebase (Tokyo region), so you can continue on another phone. Only you can read it.</p>
    <p><b>We never ask for:</b> visa, passport, employer or health information. Please never write a resident's name or health details either.</p>
    <p><b>What the admin can see:</b> only counts of which questions many learners get wrong (no names), study counts for learners with an account (how many sessions, how many right per subject group), and the "report a mistake" notes and 3-question feedback you send.</p>
    <p><b>Your rights:</b> use the buttons below to download or delete all your data.</p>
    <p class="small muted">No ads. Your data is never sold.</p>`
};
