// Japanese for work test: node tests/work-test.mjs [siteDir]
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
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const wait = (ms = 150) => p.waitForTimeout(ms);
const state = () => p.evaluate(() => JSON.parse(localStorage.getItem('learnjap.state.v1') || '{}'));
const noOverflow = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

// Learners (no preview) see no drafts
await p.goto(base + '?preview=off#/work'); await wait(500);
ok(await p.locator('a.row[href^="#/work/"]').count() === 0, 'learners do not see draft work lessons');

await p.goto(base + '?preview=draft#/work'); await p.waitForSelector('a.row[href="#/work/work-handover"]');
const rows = await p.locator('a.row[href^="#/work/work-"]').count();
ok(rows === 5, `5 standard-Japanese situations listed (${rows})`);
ok(await p.locator('a.row[href^="#/work/pack/"]').count() === 4, '4 word packs: elders, regional, Kansai, Kanto');
const order = await p.locator('h2.h-small').allTextContents();
ok(order.length === 3 && /Standard|मानक/.test(order[0]), 'standard Japanese comes first, dialects last');
ok(await noOverflow(), 'work home fits phone width');
await p.screenshot({ path: 'shots/80-work-home.png', fullPage: true });

// Handover: listen + facts task
await p.click('a.row[href="#/work/work-handover"]'); await p.waitForSelector('.stepper');
ok(await p.locator('.stepper li').count() === 4, 'four steps: listen, phrases, role-play, your turn');
ok(await p.locator('.scene .line').count() >= 8, 'dialogue lines shown');
ok((await p.textContent('h1 + p')).includes('コミュニケーション'), 'linked to exam subject');
await p.locator('.fact').nth(0).click(); await wait();
await p.locator('.fact').nth(4).click(); await wait();
await p.click('[data-act=workCheckFacts]'); await wait();
ok(await p.locator('.fact.ok').count() === 1 && await p.locator('.fact.miss').count() === 2 && await p.locator('.fact.bad').count() === 1, 'facts task marks right, missed and not-urgent picks');
await p.screenshot({ path: 'shots/81-handover-listen.png', fullPage: true });

await p.click('[data-act=workNext]'); await wait();
ok(await p.locator('.phrases li').count() === 5, 'key phrases step');
await p.click('[data-act=workNext]'); await wait();
ok(await p.locator('.roleplay').count() === 3, 'three role-play choices');
await p.locator('.roleplay').nth(0).locator('.option').nth(1).click(); await wait();
ok(await p.locator('.roleplay').nth(0).locator('.option.wrong').count() === 1 && (await p.textContent('.roleplay')).includes('Casual') || (await p.textContent('.roleplay')).includes('साथी'), 'wrong pick explained');
await p.locator('.roleplay').nth(0).locator('.option').nth(0).click(); await wait();
ok(await p.locator('.roleplay').nth(0).locator('.option.right').count() === 1, 'can try again and get it right');
await p.screenshot({ path: 'shots/82-roleplay.png', fullPage: true });

await p.click('[data-act=workNext]'); await wait();
ok(await p.locator('textarea#worktext').count() === 1 && await p.locator('.needs').count() === 1, 'write/say step with "no real names" warning');
await p.fill('#worktext', 'テスト');
await p.click('.model summary'); await wait();
ok(await p.inputValue('#worktext') === 'テスト', 'opening the model answer keeps what you wrote');
ok(await p.locator('.checks input[type=checkbox]').count() === 5, 'self-check list');
await p.screenshot({ path: 'shots/83-produce.png', fullPage: true });
await p.click('[data-act=workNext]'); await wait();
let s = await state();
ok(s.progress.items['work-handover']?.status === 'done', 'situation marked done');
ok(!JSON.stringify(s).includes('テスト'), 'learner writing is not saved');
await p.click('[data-act=workUsed]'); await wait();
s = await state();
ok(s.progress.items['work-handover'].used?.length === 1, '"I used this at work" saved');
ok(await p.locator('a.row[href="#/practice/run/commu"]').count() === 1, 'link to exam practice on the same subject');
await p.screenshot({ path: 'shots/84-finish.png', fullPage: true });
await p.click('a.btn[href="#/work"]'); await wait(300);
ok((await p.textContent('a.row[href="#/work/work-handover"]')).includes('✓'), 'work list shows done ✓ and used count');

// Packs
await p.goto(base + '#/work/pack/pack-regional'); await wait(400);
ok(await p.locator('.packword').count() >= 10 && (await p.textContent('#app')).includes('なおす'), 'regional words pack');
ok(await p.locator('.packword .tag-line').count() >= 10, 'each regional word shows where it is used');
await p.goto(base + '#/work/pack/pack-kansai'); await wait(400);
ok((await p.textContent('#app')).includes('おおきに'), 'Kansai pack');
await p.goto(base + '#/work/pack/pack-kanto'); await wait(400);
ok((await p.textContent('#app')).includes('かたす'), 'Kanto pack');
await p.goto(base + '#/work/pack/pack-elders'); await wait(400);
ok((await p.textContent('#app')).includes('ずきずき'), 'older residents and pain words pack');
ok(await noOverflow(), 'pack fits phone width');
await p.screenshot({ path: 'shots/85-pack.png', fullPage: true });

// All five situations open without errors, in both languages, XL text
await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('learnjap.state.v1')); s.settings.textSize = 'xl'; s.settings.lang = 'en'; localStorage.setItem('learnjap.state.v1', JSON.stringify(s)); });
for (const id of ['work-records', 'work-koekake', 'work-report', 'work-family']) {
  await p.goto('about:blank'); await p.goto(base + '#/work/' + id); await p.waitForSelector('.stepper');
  for (let i = 0; i < 4; i++) { await p.click('[data-act=workNext]'); await wait(100); }
  ok(await p.locator('.finish').count() === 1 && await noOverflow(), `${id}: all steps work at XL text`);
}
ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
await b.close(); srv.kill();
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
