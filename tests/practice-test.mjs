// Exam practice test: node tests/practice-test.mjs [siteDir]
import { chromium, devices } from 'playwright';
import { spawn } from 'child_process';
import { mkdirSync } from 'fs';
mkdirSync('shots', { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', '8126', '-d', process.argv[2] || '.'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const base = 'http://localhost:8126/';
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
await ctx.route(/firestore\.googleapis\.com/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const wait = (ms = 150) => p.waitForTimeout(ms);
const state = () => p.evaluate(() => JSON.parse(localStorage.getItem('learnjap.state.v1') || '{}'));
const fresh = async (hash) => { await p.goto('about:blank'); await p.goto(base + hash); await wait(400); };
// Skip forward (without answering) until question id shows; returns true if found.
async function reach(id) {
  for (let i = 0; i < 12; i++) {
    await p.waitForSelector('.question, .finish');
    if (await p.locator('.finish').count()) return false;
    if (await p.getAttribute('.question', 'data-qid') === id) return true;
    await p.evaluate(() => 0);
    // answer correctly to move on
    const qid = await p.getAttribute('.question', 'data-qid');
    const ans = await p.evaluate(async (q) => (await (await fetch('data/content/questions/' + (q === 'sample-reading-goen' ? 'sample-reading' : q) + '.json')).json()).answer, qid);
    await p.locator('.option').nth(ans).click(); await wait(); await p.click('[data-act=qnext]'); await wait();
  }
  return false;
}
await p.clock.install({ time: new Date(2026, 11, 16, 21, 0) });

await p.goto(base + '?preview=draft#/practice'); await p.waitForSelector('.small-start');
ok(await p.locator('.parts .choice').count() === 3, 'choose Part A, B or C');
ok(await p.locator('a.small-start[href="#/practice/run/weak"]').count() === 1, '"My weak areas" button');
await p.screenshot({ path: 'shots/30-practice-home.png' });

// Subject run: 介護の基本 has 1 question (ICF); 生活支援技術 has goen-1 first
await fresh('#/practice/run/seikatsu'); await p.waitForSelector('.question');
ok(await reach('q-goen-1'), 'subject practice: 生活支援技術 questions');
ok(await p.locator('.question .option').count() === 5, 'five options, in Japanese');
ok((await p.textContent('.tips')).includes('最も適切なもの'), 'tip on exam wording 最も適切なもの before answering');
await p.locator('.stem .w', { hasText: '誤嚥' }).first().click(); await wait();
ok((await p.textContent('.wordpop')).includes('श्वासनली'), 'tap a word: reading and Nepali meaning shown');
let s = await state();
ok(s.progress.items['w-goen']?.srs && s.progress.tapped['誤嚥'] === 1, 'tapped word recorded and added to word reviews');
await p.screenshot({ path: 'shots/31-tap-word.png' });
await p.locator('.option').nth(0).click(); await wait(); // wrong (answer is 4)
ok(await p.locator('.why li').count() === 5, 'after answering: a Nepali note for every option');
ok(await p.locator('.question .key').count() === 1, 'key Japanese phrase shown');
ok(await p.locator('[data-act=reason]').count() === 2, 'asks: fact or Japanese?');
await p.screenshot({ path: 'shots/32-wrong-feedback.png', fullPage: true });
await p.click('[data-act=reason][data-r=japanese]'); await wait();
ok((await p.textContent('.feedback')).includes('थपिए'), '"Japanese" reply: words added to word practice');
s = await state();
ok(s.progress.items['q-goen-1'].reason === 'japanese' && s.progress.items['q-goen-1'].wrongOpen, 'reason saved; mistake stays open');
// report a mistake
await p.click('[data-act=report]'); await wait();
await p.check('input[value=japanese]'); await p.fill('.report textarea', 'test report');
await p.click('[data-act=sendReport]'); await wait();
s = await state();
ok(s.reports.length === 1 && s.reports[0].kind === 'japanese' && s.reports[0].qid === 'q-goen-1', '"Report a mistake" saved');
await p.click('[data-act=qnext]'); await wait();

// Fact reason adds another question of the same subject
await fresh('#/practice/run/ninchisho'); await p.waitForSelector('.question');
const firstN = await p.getAttribute('.question', 'data-qid');
const ansN = (await p.evaluate(async (id) => (await (await fetch('data/content/questions/' + id + '.json')).json()).answer, firstN));
await p.locator('.option').nth((ansN + 1) % 5).click(); await wait();
await p.click('[data-act=reason][data-r=fact]'); await wait();
ok((await p.textContent('.feedback')).includes('अरू प्रश्न'), '"Fact" reply: more questions on the subject');

// Absolute word tip
await fresh('#/practice/run/hattatsu'); await p.waitForSelector('.question');
await p.locator('.option').nth(1).click(); await wait();
ok((await p.textContent('.feedback')).includes('必ず'), 'absolute word 必ず pointed out after answering');

// Wrong answers return until right on 2 different days
await fresh('#/practice/run/weak'); await p.waitForSelector('.question');
ok(await p.getAttribute('.question', 'data-qid') !== 'q-goen-1', 'same day: the missed question does not come back yet');
await p.clock.setSystemTime(new Date(2026, 11, 17, 21, 0));
await fresh('#/practice/run/weak'); await p.waitForSelector('.question');
ok(await p.getAttribute('.question', 'data-qid') === 'q-goen-1' || await p.getAttribute('.question', 'data-qid') === firstN, 'next day: missed questions come first in "my weak areas"');
await fresh('#/practice/run/seikatsu'); await p.waitForSelector('.question');
ok(await p.getAttribute('.question', 'data-qid') === 'q-goen-1', 'day 2: missed question comes first');
await p.locator('.option').nth(3).click(); await wait();
s = await state(); ok(s.progress.items['q-goen-1'].wrongOpen === true, 'right once: still comes back');
await p.clock.setSystemTime(new Date(2026, 11, 18, 21, 0));
await fresh('#/practice/run/seikatsu'); await p.waitForSelector('.question');
ok(await p.getAttribute('.question', 'data-qid') === 'q-goen-1', 'day 3: back again');
await p.locator('.option').nth(3).click(); await wait();
s = await state(); ok(s.progress.items['q-goen-1'].wrongOpen === false, 'right on 2 different days: done');

// Placement check has no tap/tips/report (keeps it simple)
// Learner view: drafts hidden
await p.evaluate(() => sessionStorage.removeItem('learnjap.preview'));
await fresh('#/practice'); await p.waitForSelector('h1');
ok(await p.locator('.small-start').count() === 0, 'learners see no draft questions');
ok(errors.length === 0, 'no page errors ' + JSON.stringify(errors));
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
await b.close(); srv.kill(); process.exit(fails ? 1 : 0);
