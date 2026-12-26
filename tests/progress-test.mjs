// Progress and motivation test: node tests/progress-test.mjs [siteDir]
import { chromium, devices } from 'playwright';
import { spawn } from 'child_process';
import { mkdirSync, readFileSync } from 'fs';
mkdirSync('shots', { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', '8129', '-d', process.argv[2] || '.'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const base = 'http://localhost:8129/';
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block', acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
await ctx.route(/firestore\.googleapis\.com/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const wait = (ms = 200) => p.waitForTimeout(ms);
const state = () => p.evaluate(() => JSON.parse(localStorage.getItem('learnjap.state.v1') || '{}'));
const noOverflow = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const NOW = new Date(2026, 11, 16, 21, 0);
await p.clock.install({ time: NOW });
const key = (n) => { const d = new Date(NOW); d.setHours(12); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// A learner who studied for weeks, then missed 4 days.
const words = ['w-jokuso', 'w-goen', 'w-ijo', 'w-taiihenkan', 'w-seishiki', 'w-kokucare', 'w-haisetsu', 'w-nyuyoku', 'w-enge', 'w-dassui', 'w-chukaku', 'w-kaigohoken'];
const items = {};
words.forEach((w, i) => { items[w] = { srs: { reps: 2, interval: 3, ease: 2.5, due: NOW.getTime() + 86400000, lapses: 0 }, correct: 2, wrong: 0, readOk: i < 10 ? 1 : 0, updatedAt: 1 }; });
items['q-goen-1'] = { correct: 3, wrong: 1, subject: 'seikatsu', updatedAt: 1 };
items['q-kihon-icf'] = { correct: 1, wrong: 1, subject: 'kihon', updatedAt: 1 };
const log = {};
for (let i = 28; i <= 41; i += 2) log[key(i)] = { sec: 600, c: 2, n: 4 };
for (let i = 4; i <= 13; i += 2) log[key(i)] = { sec: 900, c: 4, n: 5 };
log[key(34)].words = 3;
const studyDays = Object.keys(log).sort();
await p.goto(base + '#/home'); await wait(300);
await p.evaluate(({ items, log, studyDays }) => {
  const s = JSON.parse(localStorage.getItem('learnjap.state.v1') || '{"settings":{},"progress":{}}');
  s.progress = { ...s.progress, items, log, studyDays, restDays: [] };
  s.setup = { done: true }; s.plan = { focus: [5, 4], score: {} };
  localStorage.setItem('learnjap.state.v1', JSON.stringify(s));
}, { items, log, studyDays });
await p.goto('about:blank'); await p.goto(base + '?preview=draft#/progress'); await p.waitForSelector('.map');
const text = await p.textContent('#app');
ok(await p.locator('.welcome').count() === 1 && await p.locator('.welcome [data-act=startSession][data-min="5"]').count() === 1, 'missed 4 days: warm welcome back with a 5-minute start');
ok(!/you missed|streak|failed|lazy|अल्छी|असफल/i.test(text), 'no scolding or streak words on the page');
ok(await p.locator('.summary').count() === 1 && (await p.textContent('.summary')).includes('५'), 'weekly summary in Nepali: one improvement, one thing to do');
ok(await p.locator('.map .group').count() === 11, 'map of 11 subject groups');
ok(await p.locator('.map .group.ns').count() === 9 && await p.locator('.map .group.learning').count() === 2, 'groups: not started / learning');
const cmp = await p.locator('.cmp tbody tr').allTextContents();
ok(cmp.length === 3, 'minutes, words remembered, accuracy: now vs 4 weeks ago');
ok(cmp[2].includes('८०%') && cmp[2].includes('५०%'), 'accuracy 80% now vs 50% four weeks ago: ' + cmp[2]);
ok(cmp[1].includes('१२') && cmp[1].includes('३'), 'words remembered 12 now vs 3 then');
ok(!/सम्भावना\s*\d|chance of passing:/i.test(text) && (await p.textContent('.cmp ~ p')).length > 0, 'no single chance-of-passing number');
ok(await p.locator('.ms li.got').count() === 2, 'milestones earned: 10 words remembered, 10 read without furigana');
ok((await p.textContent('.ms')).includes('फुरिगाना'), 'milestone tied to real ability (read without furigana)');
ok(await p.locator('.week .day').count() === 7, 'weekly goal row with rest days');
ok(/2027|२०२७/.test(text) && await p.locator('a[href="https://www.sssc.or.jp/kaigo/"]').count() === 1, 'exam dates from settings + exam centre link');
ok(/आवेदन/.test(text), 'application period shown');
ok(await noOverflow(), 'progress page fits phone width');
await p.screenshot({ path: 'shots/90-progress.png', fullPage: true });
let s = await state();
ok(s.milestones?.words10 && s.milestones?.read10, 'milestones saved with the day reached');

// Rest day never counts as missed: marking it lowers this week's goal
await p.locator('.week .day:not([disabled])').first().click(); await wait();
s = await state();
ok(s.progress.restDays.length === 1, 'learner can mark a night shift / rest day');

// Study group
await p.click('a.row[href="#/group"]'); await p.waitForSelector('.groupform');
await p.fill('#gname', 'Osaka friends'); await p.fill('#gnick', 'Suni');
await p.click('[data-act=groupCreate]'); await wait();
s = await state();
ok(s.group?.name === 'Osaka friends' && s.group.goal === 15 && s.group.members[0] === 'Suni', 'group created with one shared weekly goal');
for (const f of ['A', 'B', 'C', 'D', 'E']) { if (await p.locator('#gfriend').count()) { await p.fill('#gfriend', f); await p.click('[data-act=groupAdd]'); await wait(); } }
s = await state();
ok(s.group.members.length === 5 && await p.locator('#gfriend').count() === 0, 'group limited to 5 people');
ok(!/rank\s*\d|#1|1st/i.test(await p.textContent('#app')) && (await p.textContent('#app')).includes('र्‍याङ्किङ'), 'no ranking');
await p.click('[data-act=groupShare]'); await wait(400);
const clip = await p.evaluate(() => navigator.clipboard.readText().catch(() => ''));
ok(clip.includes('Osaka friends') || (await state()).group.copied === false, 'share my week text: ' + clip.slice(0, 60));
await p.screenshot({ path: 'shots/91-group.png', fullPage: true });
// Invite link joins on another phone
const link = await p.evaluate(async () => (await import('./js/progress.js')).joinLink(JSON.parse(localStorage.getItem('learnjap.state.v1')).group));
const p2 = await (await b.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' })).newPage();
await p2.goto(link.replace(/^https?:\/\/[^/]+\//, base)); await p2.waitForSelector('[data-act=groupJoin]');
await p2.fill('#gnick', 'Mina'); await p2.click('[data-act=groupJoin]'); await p2.waitForTimeout(400);
const s2 = await p2.evaluate(() => JSON.parse(localStorage.getItem('learnjap.state.v1')).group);
ok(s2?.name === 'Osaka friends' && s2.goal === 15, 'invite link joins the same group and goal');
// Leave asks first, in the page
await p.click('[data-act=groupLeave]'); await wait();
ok(await p.locator('.confirm').count() === 1 && (await state()).group, 'leaving asks first (no pop-up)');
await p.click('[data-act=groupLeaveNo]'); await wait();

// Reminders
await p.goto(base + '#/settings/reminders'); await p.waitForSelector('#reminders');
await p.fill('#remtime', '21:30');
await p.locator('.remdays input').nth(0).uncheck();
const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-act=remSave]')]);
const ics = readFileSync(await dl.path(), 'utf8');
ok(/RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA/.test(ics) && /T213000/.test(ics) && ics.includes('BEGIN:VALARM'), 'reminder at chosen time and days (calendar file)');
s = await state();
ok(s.settings.reminder?.time === '21:30', 'reminder time saved');
await p.screenshot({ path: 'shots/92-reminder.png' });

// Answers are logged for "accuracy now vs before"
await p.goto(base + '?preview=draft#/practice/run/seikatsu'); await p.waitForSelector('.question');
const before = (await state()).progress.log[key(0)]?.n || 0;
await p.locator('.option').nth(0).click(); await wait();
ok(((await state()).progress.log[key(0)]?.n || 0) === before + 1, 'each answer is logged by day');
ok(((await state()).progress.log[key(0)]?.sec || 0) > 0, 'study minutes are counted');
// Back today: no welcome card any more
await p.goto(base + '#/progress'); await wait(400);
ok(await p.locator('.welcome').count() === 0, 'after studying today the welcome-back card goes away');

// English works
await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('learnjap.state.v1')); s.settings.lang = 'en'; s.settings.textSize = 'xl'; localStorage.setItem('learnjap.state.v1', JSON.stringify(s)); });
await p.goto('about:blank'); await p.goto(base + '#/progress'); await p.waitForSelector('.map');
ok((await p.textContent('h1')).includes('My progress') && await noOverflow(), 'English + XL text fits');
ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
await b.close(); srv.kill();
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
