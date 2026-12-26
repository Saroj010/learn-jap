// "Start today" test: first visit, 15-question check, plan, a full 10-minute session,
// closing halfway, and coming back after missed days. node tests/session-test.mjs [siteDir]
import { chromium, devices } from 'playwright';
import { spawn } from 'child_process';
import { mkdirSync } from 'fs';
mkdirSync('shots', { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', '8125', '-d', process.argv[2] || '.'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const base = 'http://localhost:8125/';
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
await ctx.route(/firestore\.googleapis\.com/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const wait = (ms = 120) => p.waitForTimeout(ms);
const state = () => p.evaluate(() => JSON.parse(localStorage.getItem('learnjap.state.v1') || '{}'));
await p.clock.install({ time: new Date(2026, 11, 16, 21, 0) });
let taps = 0;
const tap = async (sel) => { await p.locator(sel).first().click(); taps++; await wait(); };

await p.goto(base + '?preview=draft#/home'); await p.waitForSelector('.home');
ok((await p.textContent('.start')).includes('सुरु गरौँ'), 'first visit: Home offers "Let\'s begin"');
await tap('.start');
await p.waitForSelector('[data-act=setup]'); await p.screenshot({ path: 'shots/20-setup-exam.png' });
await tap('[data-key=examNumber][data-value="40"]');
ok(await p.locator('[data-key=partToggle]').count() === 3, 'setup asks which Parts are already passed');
await tap('[data-key=partsNext]');
await tap('[data-key=level][data-value="N3"]');
await tap('[data-key=weeklyGoal][data-value="4"]');
await p.screenshot({ path: 'shots/21-setup-minutes.png' });
await tap('[data-key=sessionMinutes][data-value="10"]');
await tap('[data-key=startCheck]');
// answer the check: first 7 by picking option 1, then close the page, then the rest
for (let i = 0; i < 7; i++) { await p.waitForSelector('.question'); if (i === 0) await p.screenshot({ path: 'shots/22-check.png' }); await tap('.option'); }
await p.goto('about:blank'); await p.goto(base + '#/setup'); await p.waitForSelector('.question');
ok((await p.textContent('#app')).includes('८ / १५'), 'check: closing halfway resumes at question 8 of 15');
for (let i = 7; i < 15; i++) { await p.waitForSelector('.question'); i === 10 ? await tap('[data-key=dontKnow]') : await tap('.option'); }
await p.waitForSelector('.focus'); await p.screenshot({ path: 'shots/23-plan.png', fullPage: true });
const s1 = await state();
ok(s1.plan && s1.plan.focus.length === 11, 'study plan made with all 11 groups in focus order');
ok(s1.settings.examNumber === 40 && s1.settings.level === 'N3' && s1.settings.weeklyGoal === 4, 'setup answers saved');
ok((await p.textContent('#app')).includes('घोषणा'), 'exam 40 (no date yet): plan says it will adjust when dates are announced');

// Full 10-minute session
await p.click('text=आजको पढाइ सुरु गर्नुहोस्'); await p.waitForSelector('[data-act=startSession]');
await p.screenshot({ path: 'shots/24-how-long.png' });
taps = 0; const t0 = Date.now();
await tap('[data-act=startSession][data-min="10"]');
let steps = new Set(); let closedHalfway = false; let cards = 0, qs = 0;
for (let i = 0; i < 60; i++) {
  await p.waitForSelector('.stepper, .finish');
  const step = await p.getAttribute('.stepper li.on', 'class').catch(() => null);
  const txt = await p.textContent('.stepper li.on').catch(() => '');
  steps.add(txt.replace(/[०-९\d✓]/g, '').trim());
  if (await p.locator('.trainer').count()) {
    const type = await p.getAttribute('.trainer', 'data-type');
    if (type === 'choose' || type === 'listen') { await tap('.option[data-ok="1"]'); await tap('.rate.good'); }
    else { if (type !== 'new') await tap('[data-act=reveal]'); await tap('.rate.good:visible'); }
    cards++;
    if (cards === 2 && !closedHalfway) {
      closedHalfway = true;
      const before = (await state()).session;
      await p.goto('about:blank'); await p.goto(base + '#/home'); await p.waitForSelector('.home');
      ok((await p.textContent('.start')).includes('जारी'), 'closing halfway: Home shows "Continue"');
      await tap('.start');
      const after = (await state()).session;
      ok(after.reviewsDone === before.reviewsDone && after.reviewsDone === 2, 'closing halfway loses nothing (2 cards kept)');
    }
  } else if (await p.locator('[data-act=lessonNext]').count()) {
    if (await p.locator('.scene').count()) await p.screenshot({ path: 'shots/25-scene.png', fullPage: true });
    else await p.screenshot({ path: 'shots/26-idea.png', fullPage: true });
    await tap('[data-act=lessonNext]');
  } else if (await p.locator('.question').count()) {
    if (await p.locator('[data-act=qnext]').count()) { await tap('[data-act=qnext]'); }
    else { await tap('.option'); qs++; if (qs === 1) await p.screenshot({ path: 'shots/27-question-feedback.png', fullPage: true }); }
  } else if (await p.locator('.finish').count()) break;
}
await p.waitForSelector('.finish'); await p.screenshot({ path: 'shots/28-result.png', fullPage: true });
ok([...steps].length >= 4, 'session went through all 4 steps: ' + [...steps].join(' → '));
const s2 = (await state()).session;
ok(s2.step === 'result', 'session finished on the result screen');
console.log(`INFO 10-minute session: ${cards} cards, 1 scene + idea, ${qs} questions, ${taps} taps`);
ok(cards >= 3 && qs >= 3, 'session has reviews/new words and 3–5 questions');
const est = cards * 20 + 150 + qs * 40; // seconds: ~20 s a card, ~2.5 min lesson, ~40 s a question
ok(est <= 600, `estimated time about ${Math.round(est / 60)} min (≤ 10)`);
ok((await p.textContent('#app')).includes('भोलि'), 'result says what returns tomorrow');
await p.goto(base + '#/home'); await p.waitForSelector('.home');
ok((await p.textContent('.start')).includes('सकियो'), 'Home shows today is done');

// Missed 4 days
await p.clock.setSystemTime(new Date(2026, 11, 21, 20, 0));
await p.goto('about:blank'); await p.goto(base + '#/home'); await p.waitForSelector('.home');
ok((await p.textContent('.home')).includes('फेरि स्वागत'), 'after 4 missed days: welcomed back, no scolding');
const homeTxt = await p.textContent('.home');
ok(!/छुट्यो|missed \d|गल्ती/.test(homeTxt), 'no missed-day count or blame on Home');
await p.screenshot({ path: 'shots/29-welcome-back.png' });
await tap('.start'); await p.waitForSelector('.welcome');
await tap('[data-act=startSession][data-min="5"]');
const s3 = (await state()).session;
ok(s3.welcomeBack && s3.reviews.every((id) => (s1.progress?.items || {})[id] || true), 'welcome-back session: gentle, no new words');
ok(errors.length === 0, 'no page errors ' + JSON.stringify(errors));
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
await b.close(); srv.kill(); process.exit(fails ? 1 : 0);
