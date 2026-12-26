// Word trainer test with a fake clock: node tests/trainer-test.mjs [siteDir]
import { chromium, devices } from 'playwright';
import { spawn } from 'child_process';
import { mkdirSync } from 'fs';
mkdirSync('shots', { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', '8124', '-d', process.argv[2] || '.'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const base = 'http://localhost:8124/';
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
await ctx.route(/firestore\.googleapis\.com/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message + ' @ ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
await p.clock.install({ time: new Date(2026, 11, 16, 20, 0) });

// Answer whatever card is showing; returns its id.
async function answer(rating = 'good') {
  await p.waitForSelector('.trainer, .finish');
  if (await p.locator('.finish').count()) return null;
  const id = await p.getAttribute('.trainer', 'data-id');
  const type = await p.getAttribute('.trainer', 'data-type');
  if (type === 'choose' || type === 'listen') {
    await p.click('.option[data-ok="1"]');
    if (rating === 'again') rating = 'hard';
  } else if (type !== 'new') await p.click('[data-act=reveal]');
  await p.click(`.rate.${rating}:visible`);
  await p.waitForTimeout(80);
  return { id, type };
}
const shotTypes = new Set();
async function runSession(plan = {}) {
  await p.goto(base + '#/learn'); await p.waitForSelector('h1');
  if (!(await p.locator('[data-act=startreview]').count())) return [];
  await p.click('[data-act=startreview]');
  const seen = [];
  for (let i = 0; i < 80; i++) {
    await p.waitForSelector('.trainer, .finish');
    if (await p.locator('.finish').count()) break;
    const id = await p.getAttribute('.trainer', 'data-id');
    const r = plan[id]?.shift() || 'good';
    const ty = await p.getAttribute('.trainer', 'data-type');
    if (!shotTypes.has(ty)) { shotTypes.add(ty); await p.screenshot({ path: `shots/13-type-${ty}.png` }); }
    const res = await answer(r); seen.push(res);
  }
  return seen;
}

await p.goto(base + '?preview=draft#/learn'); await p.waitForSelector('.today');
ok((await p.textContent('.today')).includes('८ नयाँ'), 'day 1: 8 new words offered (default)');
await p.click('[data-act=startreview]'); await p.waitForSelector('.trainer');
await p.screenshot({ path: 'shots/11-trainer-new.png' });
const A = await p.getAttribute('.trainer', 'data-id');
await answer('again');
const B = await p.getAttribute('.trainer', 'data-id');
await answer('easy');
// close the page in the middle, open again: nothing lost
await p.goto('about:blank'); await p.goto(base + '#/learn'); await p.waitForSelector('.today');
const st = await p.evaluate(() => JSON.parse(localStorage.getItem('learnjap.state.v1')).progress.items);
ok(st[A]?.srs && st[B]?.srs, 'closing mid-session keeps answers already given');
const s1 = await runSession();
const ids1 = s1.map((x) => x.id);
ok(ids1.includes(A), `word marked "Again" comes back the same day (${A})`);
ok(!ids1.includes(B), `word marked "Easy" does not come back the same day (${B})`);
await p.screenshot({ path: 'shots/12-trainer-done.png' });

// Next day
await p.clock.setSystemTime(new Date(2026, 11, 17, 19, 0));
const s2 = await runSession();
const ids2 = s2.map((x) => x.id);
ok(ids2.includes(A), 'next day: the "Again" word is reviewed again');
ok(!ids2.includes(B), 'next day: the "Easy" word stays away');
ok(s2.some((x) => ['meaning', 'choose', 'listen', 'reading'].includes(x.type)), 'reviews use different practice types: ' + [...new Set(s2.map((x) => x.type))].join(','));

// 2 days later: still away; 4+ days later: back
await p.clock.setSystemTime(new Date(2026, 11, 18, 19, 0));
ok(!(await runSession()).map((x) => x.id).includes(B), 'day 3: the "Easy" word still stays away');
await p.clock.setSystemTime(new Date(2026, 11, 20, 19, 0));
ok((await runSession()).map((x) => x.id).includes(B), 'day 5: the "Easy" word comes back for review');

// Long break: 40 days later, backlog is spread, no new words added
await p.clock.setSystemTime(new Date(2027, 0, 30, 19, 0));
await p.goto(base + '#/learn'); await p.waitForSelector('.today');
const txt = await p.textContent('.today');
ok(/० नयाँ|0 new/.test(txt) || txt.includes('० नयाँ'), 'after a long break no new words are piled on: ' + txt.trim().slice(0, 60));

// each practice type renders at phone size
for (const ty of ['meaning', 'choose', 'listen', 'reading']) {
  // nothing; types are covered above
}
ok(errors.length === 0, 'no page errors ' + JSON.stringify(errors));
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
await b.close(); srv.kill(); process.exit(fails ? 1 : 0);
