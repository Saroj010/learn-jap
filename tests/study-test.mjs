// Fixes from the second critique (v0.12.0): node tests/study-test.mjs [siteDir]
import { chromium } from 'playwright';
import { spawn } from 'child_process';
import { readFileSync } from 'fs';
const dir = process.argv[2] || '.';
const srv = spawn('python3', ['-m', 'http.server', '8137', '-d', dir], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const base = 'http://localhost:8137/';
const b = await chromium.launch();
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const errors = [];

// The owner's published review list, as the learner's phone gets it. Everything is reviewed here.
const index = JSON.parse(readFileSync(`${dir}/data/content/index.json`));
const all = Object.values(index).filter(Array.isArray).flat().flatMap((f) => JSON.parse(readFileSync(`${dir}/data/content/${f}`)));
const key = Object.fromEntries(all.map((q) => [q.id, q.answer]));
const reviewList = (skip = []) => JSON.stringify({ documents: [{ name: 'x/public/content', fields: { status: { mapValue: { fields:
  Object.fromEntries(all.filter((x) => !skip.includes(x.id)).map((x) => [x.id, { stringValue: 'reviewed' }])) } } } }] });
const send = (r, body) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body });
const phone = async (handler, sw = 'block') => {
  const ctx = await b.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, serviceWorkers: sw });
  await ctx.route(/firestore\.googleapis\.com/, handler);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message));
  return { ctx, p, wait: (ms = 250) => p.waitForTimeout(ms), state: () => p.evaluate(() => JSON.parse(localStorage.getItem('learnjap.state.v1') || '{}')) };
};
const PLAN = { score: Array(11).fill({ n: 0, c: 0 }), focus: [...Array(11).keys()], weeks: 4 };

{ // First visit on very slow internet
  const { ctx, p } = await phone(async (r) => { await new Promise((x) => setTimeout(x, 5000)); await send(r, reviewList()).catch(() => {}); });
  await p.goto(base + '#/practice'); await p.waitForTimeout(1000);
  ok((await p.textContent('#app')).includes('खोल्दै'), 'slow first visit: says it is loading');
  await p.waitForSelector('.small-start', { timeout: 10000 });
  ok(true, 'slow first visit: the questions appear after 5 seconds (was: empty app)');
  await ctx.close();
}
{ // First visit, review list cannot be reached
  let down = true;
  const { ctx, p } = await phone((r) => (down ? r.abort() : send(r, reviewList())));
  await p.goto(base + '#/home'); await p.waitForSelector('.start');
  await p.goto(base + '#/learn'); await p.waitForSelector('[data-act=retryContent]');
  ok(true, 'no connection on first visit: clear message with "Try again"');
  down = false; await p.click('[data-act=retryContent]'); await p.waitForSelector('.today');
  ok(true, '"Try again" loads the lessons');
  await ctx.close();
}
{ // First visit, then no internet, without pressing "download"
  const { ctx, p } = await phone((r) => send(r, reviewList()), 'allow');
  let loads = 0; p.on('load', () => loads++);
  await p.goto(base); await p.waitForFunction(() => !document.getElementById('status').hidden, null, { timeout: 15000 });
  ok(loads === 1, 'first visit: the page does not reload itself');
  await ctx.setOffline(true);
  await p.goto('about:blank'); await p.goto(base + '#/practice/run/iryo');
  ok(await p.waitForSelector('.question', { timeout: 5000 }).then(() => true, () => false), 'offline after one visit: questions open');
  await ctx.close();
}
{
  let list = reviewList();
  const { ctx, p, wait, state } = await phone((r) => send(r, list));
  await p.goto(base + '#/practice/run/sample'); await p.waitForSelector('.question');
  // Reading question: no furigana on the asked word until answered
  await p.evaluate(() => { const s = JSON.parse(localStorage['learnjap.state.v1'] || '{}'); s.practiceRun = null; localStorage['learnjap.state.v1'] = JSON.stringify(s); });
  await p.reload(); await p.waitForSelector('.question');
  let right = 0;
  for (let i = 0; i < 3; i++) {
    await p.waitForSelector('.question:not([data-answered])');
    const id = await p.getAttribute('.question', 'data-qid');
    await p.locator('.option').nth(i === 1 ? (key[id] + 1) % 5 : key[id]).click(); if (i !== 1) right++;
    await p.waitForSelector('.feedback');
    const y = await p.evaluate(() => document.querySelector('.feedback p').getBoundingClientRect());
    if (i === 0) ok(y.top >= 0 && y.bottom < 740 - 70, 'right / wrong is on the screen after answering');
    await p.click('[data-act=qnext]'); await wait();
  }
  await p.reload(); await p.waitForSelector('.finish');
  ok((await p.textContent('.finish')).includes('३ प्रश्नमध्ये २ सही') && right === 2, 'practice result is still 2 of 3 after reopening (was: 0)');

  await p.evaluate(() => { const s = JSON.parse(localStorage['learnjap.state.v1']); s.practiceRun = null; s.mock = { id: 1, mode: 'C', timing: 'extended', sessions: [{ name: 'pm', parts: ['C'], qids: ['sample-reading-goen'], limitSec: 999, elapsed: 0, done: false }], cur: 0, idx: 0, answers: {}, flags: {} }; localStorage['learnjap.state.v1'] = JSON.stringify(s); });
  await p.reload(); await p.goto(base + '#/mock/run'); await p.waitForSelector('.mockq');
  ok(!(await p.textContent('.stem')).includes('ごえん'), 'mock: a reading question does not show its own answer');

  // Mock mistakes come back in daily study
  await p.evaluate((plan) => { localStorage['learnjap.state.v1'] = JSON.stringify({ plan }); }, PLAN);
  await p.goto('about:blank'); await p.goto(base + '#/mock'); await p.click('[data-act=mockMode][data-mode=C]'); await p.waitForSelector('.mockq');
  const qids = (await state()).mock.sessions[0].qids;
  for (let i = 0; i < 3; i++) { await p.locator('.mockq .option').nth((key[qids[i]] + (i < 2 ? 1 : 0)) % 5).click(); await wait(80); await p.click('[data-act=mockGo][data-d="1"]'); await wait(80); }
  await p.click('[data-act=mockEnd]'); await p.click('[data-act=mockEnd][data-sure="1"]'); await p.waitForSelector('.bigscore'); await wait();
  const items = (await state()).progress.items;
  ok(items[qids[0]]?.wrongOpen && items[qids[1]]?.wrongOpen && items[qids[2]]?.correct === 1, 'mock answers are saved: 2 mistakes will come back, 1 right');
  ok(!items[qids[3]], 'blank mock answers are not counted as studied');
  await p.goto(base + '#/mock'); await p.click('[data-act=mockMode][data-mode=C]'); await p.waitForSelector('.mockq');
  const again = (await state()).mock.sessions[0].qids;
  ok(!qids.slice(0, 3).some((id) => again.includes(id)), 'the next mock uses questions not answered yet');

  // The reviewer takes a question back while a mock is open
  list = reviewList([again[0]]);
  await p.reload(); await p.waitForTimeout(1200); await p.reload(); await p.waitForSelector('.mockq', { timeout: 5000 }).catch(() => {});
  ok(await p.locator('.mockq').count() === 1 && !(await state()).mock.sessions[0].qids.includes(again[0]), 'a question taken back by the reviewer does not break an open mock');

  // Small things
  await p.goto(base + '#/exam'); await p.waitForSelector('.groups');
  ok((await p.textContent('#app')).includes('२०२७ जनवरी ३१'), 'exam date is in Nepali');
  await p.goto(base + '#/words'); await p.waitForSelector('ul.list');
  ok(await p.locator('ul.list li').count() >= 30 && !(await p.textContent('ul.list')).includes('DRAFT'), 'glossary shows the words of reviewed sets');
  await p.goto(base + '#/home'); await p.waitForSelector('.week');
  ok(await p.evaluate(() => { const w = document.querySelector('.week').getBoundingClientRect(); return [...document.querySelectorAll('.day b')].every((d) => d.getBoundingClientRect().right <= w.right + 0.5); }), '7 day circles fit a 360 px phone');
  await ctx.close();
}
ok(errors.length === 0, 'no page errors ' + JSON.stringify(errors));
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
await b.close(); srv.kill(); process.exit(fails ? 1 : 0);
