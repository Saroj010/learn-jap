// Mock exam test: node tests/mock-test.mjs [siteDir]
import { chromium, devices } from 'playwright';
import { spawn } from 'child_process';
import { mkdirSync } from 'fs';
mkdirSync('shots', { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', '8128', '-d', process.argv[2] || '.'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const base = 'http://localhost:8128/';
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
await ctx.route(/firestore\.googleapis\.com/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
p.on('dialog', (d) => { errors.push('unexpected dialog: ' + d.message()); d.dismiss(); });
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const wait = (ms = 120) => p.waitForTimeout(ms);
const state = () => p.evaluate(() => JSON.parse(localStorage.getItem('learnjap.state.v1') || '{}'));
await p.clock.install({ time: new Date(2026, 11, 16, 9, 0) });

await p.goto(base + '?preview=draft#/settings'); await p.waitForSelector('.choices');
await p.click('[data-set=furigana][data-value=off]'); await wait();
// answer key
const key = await p.evaluate(async () => {
  const idx = await (await fetch('data/content/index.json')).json();
  const out = {};
  for (const f of idx.questions) { let d = await (await fetch('data/content/' + f)).json(); for (const q of [].concat(d)) out[q.id] = { a: q.answer, s: q.subject }; }
  return out;
});

await p.goto(base + '#/practice'); await p.waitForSelector('.mockrow');
await p.click('.mockrow'); await p.waitForSelector('.mockmode');
await p.screenshot({ path: 'shots/40-mock-home.png', fullPage: true });
await p.click('[data-act=mockTiming][data-v=extended]'); await wait();
await p.click('[data-act=mockMode][data-mode=full]'); await p.waitForSelector('.mockq');
ok((await p.textContent('.mockbar')).includes('बाँकी समय'), 'time left is shown');
ok(await p.locator('.mockq ruby').count() > 0, 'extended time shows furigana even though the setting is off');
ok(await p.locator('.feedback, .why').count() === 0, 'no explanations during the exam');
await p.screenshot({ path: 'shots/41-mock-question.png' });
const s0 = await state(); const am = s0.mock.sessions[0].qids, pm = s0.mock.sessions[1].qids;
ok(am.every((id) => ['songen', 'kihon', 'shakai', 'ningenkankei', 'commu', 'seikatsu'].includes(key[id].s)), 'morning = Part A subjects only');
ok(pm.every((id) => ['kokoro', 'hattatsu', 'ninchisho', 'shogai', 'iryo', 'katei', 'sogo'].includes(key[id].s)), 'afternoon = Parts B and C');
ok(s0.mock.sessions[0].limitSec > 0 && s0.mock.sessions[1].limitSec > s0.mock.sessions[0].limitSec / 3, 'time limits set from the settings file');

// flag, move, jump
await p.click('[data-act=mockFlag]'); await wait();
ok((await state()).mock.flags[am[0]] === true, 'flag a question');
await p.click('[data-act=mockGo][data-d="1"]'); await wait();
ok((await state()).mock.idx === 1, 'move to the next question');
await p.click('.grid-wrap summary'); await p.click('.qcell >> nth=0'); await wait();
ok((await state()).mock.idx === 0 && await p.locator('.flag.on').count() === 1, 'jump back with the question grid; flag kept');

const answerAll = async (ids, wrongSubj) => {
  for (let i = 0; i < ids.length; i++) {
    await p.waitForSelector('.mockq');
    const id = await p.getAttribute('.mockq', 'data-qid');
    const k = key[id]; const pick = k.s === wrongSubj ? (k.a + 1) % 5 : k.a;
    await p.locator('.mockq .option').nth(pick).click(); await wait(60);
    if (i < ids.length - 1) { await p.click('[data-act=mockGo][data-d="1"]'); await wait(60); }
  }
};
await answerAll(am.slice(0, 2));
// close the page halfway
await p.goto('about:blank'); await p.goto(base + '#/mock'); await p.waitForSelector('h1');
ok((await p.textContent('#app')).includes('जारी राख्नुहोस्'), 'closing halfway: Continue offered');
await p.click('a.small-start'); await p.waitForSelector('.mockq');
ok(Object.keys((await state()).mock.answers).length === 2, 'answers kept after closing');
await p.click('.grid-wrap summary'); await p.click('.qcell >> nth=0'); await wait();
await answerAll(am, 'none');
await p.click('[data-act=mockEnd]'); await wait();
ok(await p.locator('.confirm').count() === 1, 'asks before ending (in the page, no pop-up)');
await p.click('[data-act=mockEnd][data-sure="1"]'); await wait();
ok(await p.locator('[data-act=mockNextSession]').count() === 1, 'break between morning and afternoon');
await p.click('[data-act=mockNextSession]'); await wait();
await answerAll(pm, 'ninchisho'); // every 認知症 question wrong → zero in group 7
await p.click('[data-act=mockEnd]'); await wait(); await p.click('[data-act=mockEnd][data-sure="1"]'); await wait(400);
await p.waitForSelector('.bigscore');
await p.screenshot({ path: 'shots/42-mock-result.png', fullPage: true });
const zero = p.locator('.group.zero');
ok(await zero.count() === 1 && (await zero.textContent()).includes('認知症'), 'learner with a zero in one group (認知症の理解) sees the warning');
ok((await zero.textContent()).includes('फेल'), 'warning explains one zero group means failing');
ok(await p.locator('#mockparts .partrow').count() === 3, 'scores for Parts A, B and C');
ok(await p.locator('#mockhead.warnbox').count() === 1 && !(await p.textContent('#mockhead')).includes('राम्रो'), 'a zero group replaces "well done" with a clear warning');
ok((await p.textContent('#app')).includes('६४'), 'explains the 38th pass mark (64)');
ok((await p.textContent('#app')).includes('भविष्यवाणी होइन'), 'says it is practice, not a prediction');
const nextRows = p.locator('a.row[href^="#/practice/run/"]');
ok(await nextRows.count() === 3 && (await nextRows.first().textContent()).includes('認知症'), '3 next steps, weakest (zero) first, each starts practice');
const total = am.length + pm.length;
const s1 = await state();
ok(s1.mocks.length === 1 && s1.mocks[0].total === total, 'mock saved in history');
await p.click('details.card summary'); await wait();
ok(await p.locator('.why').count() > 0, 'explanations shown at the end');

// Time runs out (Part C only, standard time)
await p.goto(base + '#/mock'); await p.waitForSelector('.mockmode');
await p.click('[data-act=mockTiming][data-v=standard]'); await wait();
await p.click('[data-act=mockMode][data-mode=C]'); await p.waitForSelector('.mockq');
const lim = (await state()).mock.sessions[0].limitSec;
await p.clock.runFor((lim + 3) * 1000); await wait(500);
ok((await state()).mock.finished && (await state()).mock.sessions[0].timeUp, 'when time runs out the Part ends');
await p.goto('about:blank'); await p.goto(base + '#/mock/result'); await p.waitForSelector('.bigscore');
ok((await p.textContent('#app')).includes('समय सकियो'), 'result says time ran out');

// Short version
await p.goto(base + '#/mock'); await p.waitForSelector('.mockmode');
await p.click('[data-act=mockMode][data-mode=short]'); await p.waitForSelector('.mockq');
const ss = (await state()).mock.sessions;
ok(ss[0].planned + ss[1].planned === 25, 'short version plans 25 questions');
const groupsCovered = new Set(ss.flatMap((x) => x.qids).map((id) => key[id].s));
ok(groupsCovered.size >= 10, 'short version covers the groups available in the bank: ' + groupsCovered.size);
ok(errors.length === 0, 'no page errors ' + JSON.stringify(errors));
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
await b.close(); srv.kill(); process.exit(fails ? 1 : 0);
