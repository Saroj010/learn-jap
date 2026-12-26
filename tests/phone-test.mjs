// Phone-size test (Pixel 7) + a desktop check.
// Run from the repo root: node tests/phone-test.mjs [siteDir] [basePath]
// Needs Playwright with Chromium. Screenshots go to ./shots/
import { chromium, devices } from 'playwright';
import { spawn } from 'child_process';
import { mkdirSync } from 'fs';

const dir = process.argv[2] || '.';
const basePath = process.argv[3] || '/';
mkdirSync('shots', { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', '8123', '-d', dir], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const base = `http://localhost:8123${basePath}`;
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'] });
// Keep tests independent of the live Firebase project.
await ctx.route(/firestore\.googleapis\.com/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const shot = (n, full = false) => p.screenshot({ path: `shots/${n}.png`, fullPage: full });
const text = (sel = '#app') => p.textContent(sel);
const go = async (hash) => { await p.evaluate((h) => { location.hash = h; }, hash); await p.waitForTimeout(250); };
const noOverflow = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const smallTargets = () => p.evaluate(() => [...document.querySelectorAll('button, .tabbar a, .gear, a.row, a.btn, a.start')]
  .filter((e) => e.offsetParent && e.getBoundingClientRect().height < 48).map((e) => e.className + ':' + e.textContent.trim().slice(0, 15)));

await p.goto(base);
await p.waitForSelector('.home');
await p.evaluate(() => navigator.serviceWorker.ready);
await shot('00-welcome', true);
// First visit: who it is for, what a session looks like, a free sample
ok(await p.locator('.welcome-page').count() === 1, 'first visit shows the welcome page');
ok((await text()).includes('नेपाली केयरगिभर'), 'welcome says who it is for, in Nepali');
ok(await p.locator('.welcome-page .steps li').count() === 4, 'welcome shows what a 10-minute session looks like');
ok(await p.locator('a[href="#/practice/run/sample"]').count() === 1, 'free sample with no sign-up');
ok(await noOverflow(), 'welcome fits the phone width');
await go('#/practice/run/sample'); await p.waitForTimeout(400);
ok(await p.locator('.question').count() === 1 || (await text()).includes('३ प्रश्न'), 'sample opens without setup (questions show once reviewed)');
await go('#/home');
// From here on: a learner who has started setup sees the normal home
await p.evaluate(() => { const k = 'learnjap.state.v1'; const s = JSON.parse(localStorage.getItem(k)); s.setup = { step: 'exam', check: { ids: [], answers: {} } }; localStorage.setItem(k, JSON.stringify(s)); });
await p.reload(); await p.waitForSelector('.home .week');
await shot('01-home');

// Home
ok((await text('.tabbar')).includes('कामको भाषा'), 'Nepali bottom menu with 5 sections');
ok(await p.locator('.tabbar a:visible').count() === 5, '5 buttons in bottom menu, Settings behind the gear');
ok(await p.locator('.week .day').count() === 7, 'weekly goal shows 7 days');
const startBox = await p.locator('.start').boundingBox();
ok(startBox && startBox.y + startBox.height <= 915 - 68, 'Start button visible without scrolling, above the menu');
ok(startBox && startBox.height >= 80, 'Start button is large');

// Rest day
const firstFree = p.locator('.day:not([disabled])').first();
const dayKey = await firstFree.getAttribute('data-day');
await firstFree.click(); await p.waitForTimeout(150);
ok(await p.locator(`.day.rest[data-day="${dayKey}"]`).count() === 1, 'tap a day marks it as night shift / rest');
await p.reload(); await p.waitForSelector('.home');
ok(await p.locator(`.day.rest[data-day="${dayKey}"]`).count() === 1, 'rest day saved after reload');
await p.locator(`.day[data-day="${dayKey}"]`).click(); await p.waitForTimeout(150);

// Learner view hides drafts
await go('#/learn'); ok((await text()).includes('जाँच हुँदैछन्'), 'Learn: draft words hidden from learners');
await go('#/work'); ok(!(await text()).includes('बिहानको अभिवादन'), 'Work: draft lesson hidden from learners');
await shot('02-work');
await go('#/practice'); ok(await p.locator('.row-side:has-text("अभ्यास")').count() === 0, 'Practice: draft question hidden');
await shot('03-practice');
await go('#/progress'); ok(await p.locator('.map .group').count() === 11, 'Progress: 11 subject groups');
await shot('04-progress');
await go('#/exam'); ok((await text()).includes('१२५'), 'Exam info from settings file (125)');

// Settings
await go('#/settings');
const rubies = () => p.locator('.sample ruby').count();
ok(await rubies() === 3, 'furigana all: 3 readings');
await p.click('[data-set=furigana][data-value=hard]'); ok(await rubies() === 1, 'furigana hard words: 1 reading');
await p.click('[data-set=furigana][data-value=off]'); ok(await rubies() === 0, 'furigana off: 0 readings');
await p.click('[data-set=furigana][data-value=all]');
await p.click('[data-set=theme][data-value=dark]'); await p.waitForTimeout(150);
ok(await p.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'dark mode turns on');
await shot('05-settings-dark');
await p.click('[data-set=examNumber][data-value="40"]'); await go('#/home');
ok((await text('.chip')).includes('घोषणा'), 'choosing exam 40 shows "dates not announced"');
await go('#/settings'); await p.click('[data-set=examNumber][data-value="39"]');
await p.click('[data-set=lang][data-value=en]');
ok(await p.waitForFunction(() => document.querySelector('.tabbar').textContent.includes('Work Japanese'), null, { timeout: 3000 }).then(() => true, () => false), 'switch menus to English');
await p.click('[data-set=lang][data-value=ne]'); await p.waitForTimeout(300);

// Reviewer view with drafts, dark + largest text
await p.click('[data-set=textSize][data-value=xl]');
await p.goto(base + '?preview=draft#/wordset/words-body-care'); await p.waitForSelector('.word');
ok(await p.locator('.word').count() === 10, 'reviewer view: 10 body-care word cards');
await shot('06-learn-dark-xl');
ok(await noOverflow(), 'no sideways scrolling at largest text (Learn)');
await go('#/home'); await shot('07-home-dark-xl');
ok(await noOverflow(), 'no sideways scrolling at largest text (Home)');
const st = await smallTargets(); ok(st.length === 0, 'all tap targets at least 48px ' + JSON.stringify(st));
await go('#/practice/seikatsu'); await p.waitForSelector('.option');
await p.locator('.option').first().click(); await p.waitForSelector('.feedback:not([hidden])');
ok((await text('.feedback')).includes('सही'), 'answering a question gives Nepali feedback');
await shot('08-question-dark-xl', true);
ok(await noOverflow(), 'no sideways scrolling at largest text (Question)');
await go('#/progress');
ok(await p.locator('.group.learning').count() === 1, 'answered subject group shows "learning"');
await go('#/work'); await p.click('a.row[href^="#/lesson"]'); await p.waitForSelector('.phrases');
await p.click('[data-act=done]'); await p.waitForSelector('.done-msg');
await p.click('[data-set], [data-act=undo]').catch(() => {});
await p.click('[data-tab=settings]'); await p.click('[data-set=textSize][data-value=normal]'); await p.click('[data-set=theme][data-value=light]');
await go('#/home'); await shot('09-home-light');

// Offline
await ctx.setOffline(true);
await p.reload({ waitUntil: 'domcontentloaded' }).catch((e) => errors.push('offline: ' + e.message));
await p.waitForSelector('.home', { timeout: 5000 }).catch(() => {});
ok(await p.locator('.home').count() === 1, 'opens with no internet');
ok(!(await p.isHidden('#status')), 'offline notice shown');
await go('#/wordset/words-dementia'); ok(await p.locator('.word').count() === 10, 'word cards work offline');
await ctx.setOffline(false);

// Desktop side menu
const d = await b.newPage({ viewport: { width: 1280, height: 800 } });
await d.goto(base + '#/practice'); await d.waitForSelector('.row');
const nav = await d.locator('.tabbar').boundingBox();
ok(nav.width === 240 && nav.height > 700, 'side menu on computers');
ok(await d.locator('.tabbar a:visible').count() === 6, 'side menu includes Settings');
await d.screenshot({ path: 'shots/10-desktop.png' });

ok(errors.length === 0, 'no console errors ' + JSON.stringify(errors));
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
await b.close(); srv.kill();
process.exit(fails ? 1 : 0);
