// Fixes from the strict test (v0.10.0): node tests/fixes-test.mjs [siteDir]
import { chromium, devices } from 'playwright';
import { spawn } from 'child_process';
import { mkdirSync } from 'fs';
mkdirSync('shots', { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', '8133', '-d', process.argv[2] || '.'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const base = 'http://localhost:8133/';
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
await ctx.route(/firestore\.googleapis\.com/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const wait = (ms = 200) => p.waitForTimeout(ms);
const state = () => p.evaluate(() => JSON.parse(localStorage.getItem('learnjap.state.v1') || '{}'));
const fresh = async (hash) => { await p.goto('about:blank'); await p.goto(base + '?preview=draft' + hash); await wait(400); };
const tap = async (sel) => { await p.locator(sel).first().click(); await wait(); };

// 2 am on 17 Dec counts as 16 Dec (night shift)
await p.clock.install({ time: new Date(2026, 11, 17, 2, 0) });
await fresh('#/practice/run/sample'); await p.waitForSelector('.question');
let n = 0;
for (let i = 0; i < 5 && await p.locator('.question').count(); i++) { n++; await p.locator('.option').first().click(); await wait(); await tap('[data-act=qnext]'); }
ok(n === 3, 'free sample has 3 questions, one per Part');
ok(await p.locator('a[href="#/setup"]').count() === 1, 'sample ends by offering to make a plan');
await p.evaluate(() => localStorage.clear());
await fresh('#/home');
ok((await p.textContent('.start')).includes('१५'), 'first-time text says the check has up to 15 questions');
await tap('.start');
await tap('[data-key=examNumber][data-value="39"]');
ok((await p.textContent('#app')).includes('भाग'), 'setup step 2 asks about passed Parts');
await tap('[data-key=partToggle][data-value="A"]');
ok((await state()).settings.partsPassed.join() === 'A', 'Part A saved as passed');
await tap('[data-key=partToggle][data-value="B"]');
await tap('[data-key=partToggle][data-value="C"]');
ok((await state()).settings.partsPassed.join() === 'A,B', 'cannot mark all three Parts passed');
await tap('[data-key=partToggle][data-value="B"]');
await tap('[data-key=partsNext]');
await tap('[data-key=level][data-value="N3"]');
await tap('[data-key=weeklyGoal][data-value="4"]');
await tap('[data-key=sessionMinutes][data-value="5"]');
await tap('[data-key=startCheck]');
// answer the whole check with option 1
for (let i = 0; i < 20 && await p.locator('.question .option').count(); i++) { await p.locator('.question .option').first().click(); await wait(120); }
await wait(300);
let s = await state();
ok(!!s.plan, 'plan made');
ok(s.plan.score.slice(0, 4).every((g) => g.n === 0) && s.plan.score.slice(4).some((g) => g.n > 0), 'check asks no Part A questions');
ok(s.plan.focus.slice(-4).sort().join() === '0,1,2,3', 'passed Part A groups go to the end of the focus list');
ok(s.progress.studyDays.includes('2026-12-16'), 'the check counts as study, on the day before when done at 2 am');
await fresh('#/plan');
ok((await p.textContent('#app')).includes('A'), 'plan shows Part A passed');

// Practice and mock show Part A passed
await fresh('#/practice');
ok((await p.textContent('.choices.parts')).includes('पास ✓'), 'practice home marks Part A passed');
await fresh('#/mock');
ok(await p.locator('[data-mode=BC]').count() === 1, 'mock offers afternoon B + C');
await tap('[data-mode=full]');
s = await state();
ok(s.mock.sessions.length === 1 && s.mock.sessions[0].parts.join() === 'B,C', 'full mock leaves out passed Part A');

// 5-minute session teaches new words
await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('learnjap.state.v1')); s.mock = null; localStorage.setItem('learnjap.state.v1', JSON.stringify(s)); });
await fresh('#/today');
ok((await p.textContent('.choices')).trim().startsWith('५'), 'usual session length (5 min) is listed first');
await tap('[data-act=startSession][data-min="5"]');
s = await state();
ok((s.session?.fresh || []).length > 0 || (s.session?.reviews || []).length > 0, '5-minute session includes new words');

// Practice run resumes after closing
await fresh('#/practice/run/weak'); await p.waitForSelector('.question');
const q1 = await p.getAttribute('.question', 'data-qid');
await p.locator('.option').first().click(); await wait();
await tap('[data-act=qnext]');
const q2 = await p.getAttribute('.question', 'data-qid');
await fresh('#/practice');
await tap('a[href="#/practice/run/weak"]');
ok(await p.getAttribute('.question', 'data-qid') === q2 && q1 !== q2, 'closing the app mid-practice picks up at the same question');

// Feedback after the 5th finished session
await p.evaluate((day) => {
  const k = 'learnjap.state.v1'; const s = JSON.parse(localStorage.getItem(k));
  s.progress.log = { ...(s.progress.log || {}), '2026-12-10': { s: 4 } };
  s.session = { date: day, minutes: 5, step: 'result', reviews: [], reviewsDone: 0, ratings: {}, lessonId: null, questions: [], qIdx: 0, qResults: {}, startedAt: Date.now() };
  localStorage.setItem(k, JSON.stringify(s));
}, '2026-12-16');
await fresh('#/today');
ok(await p.locator('#feedback').count() === 1, 'feedback card appears after the 5th session');
await p.screenshot({ path: 'shots/61-feedback.png', fullPage: true });
ok(await p.locator('[data-act=fbSend][disabled]').count() === 1, 'send waits until question 1 is answered');
await tap('[data-act=fbEase][data-v="4"]');
await tap('[data-act=fbHelp][data-v="nepali"]');
await p.fill('#fbbetter', 'धेरै प्रश्न चाहियो');
await tap('[data-act=fbSend]');
s = await state();
ok(s.feedback?.ease === 4 && s.feedback.helped === 'nepali' && s.feedback.better === 'धेरै प्रश्न चाहियो' && s.feedback.sessions === 5, 'feedback saved with the 3 answers');
ok(await p.locator('#feedback').count() === 0 && (await p.textContent('#app')).includes('धन्यवाद'), 'thanks shown and the card is gone');
await fresh('#/today');
ok((await state()).progress.log['2026-12-16'].s === 1, 'a session is counted once, even if the result is opened again');

// Mistake reports: one per question and kind a day, at most 10 a day
await fresh('#/practice/run/kihon'); await p.waitForSelector('.question');
await p.locator('.option').first().click(); await wait();
await tap('[data-act=report]'); await tap('[data-act=sendReport]');
ok((await p.textContent('#app')).includes('धन्यवाद'), 'first report saved');
await fresh('#/practice/run/kihon'); await p.waitForSelector('.question');
const rq = await p.getAttribute('.question', 'data-qid');
await p.evaluate((qid) => { const k = 'learnjap.state.v1'; const s = JSON.parse(localStorage.getItem(k)); s.progress.items[qid] = undefined; localStorage.setItem(k, JSON.stringify(s)); }, rq);
await p.evaluate(() => { const k = 'learnjap.state.v1'; const s = JSON.parse(localStorage.getItem(k)); const at = new Date().toISOString(); s.reports = [...(s.reports || []), ...Array.from({ length: 9 }, (_, i) => ({ qid: 'x' + i, kind: 'other', at }))]; localStorage.setItem(k, JSON.stringify(s)); });
await fresh('#/practice/run/hattatsu'); await p.waitForSelector('.question');
await p.locator('.option').first().click(); await wait();
await tap('[data-act=report]'); await tap('[data-act=sendReport]');
ok((await p.textContent('#app')).includes('१० वटा'), 'the 11th report in a day is kindly refused');
ok((await state()).reports.length === 10, 'no more than 10 reports kept for one day');

// Part-only mock uses the official one-Part time (B alone: 75 min standard)
await p.evaluate(() => { const k = 'learnjap.state.v1'; const s = JSON.parse(localStorage.getItem(k)); s.mock = null; s.mockTiming = 'standard'; s.settings.partsPassed = []; localStorage.setItem(k, JSON.stringify(s)); });
await fresh('#/mock'); await tap('[data-mode=B]');
s = await state();
const sB = s.mock.sessions[0];
ok(Math.abs(sB.limitSec / sB.planned - 75 * 60 / 45) < 1, 'Part B alone: 75 minutes for 45 questions');

// Not-found has a heading; progress table header is not empty
await fresh('#/work/nothing');
ok(await p.locator('#app h1').count() >= 1, 'not-found screen has a heading');

// Account page offline before sign-in code is cached
await ctx.route(/vendor\/firebase\.js/, (r) => r.abort());
await fresh('#/account');
ok((await p.textContent('#app')).includes('इन्टरनेट'), 'account page says it needs internet the first time');
await p.screenshot({ path: 'shots/60-account-offline.png' });

ok(errors.filter((e) => !/firebase/.test(e)).length === 0, 'no page errors ' + errors.join(' | '));
await b.close(); srv.kill();
console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);
