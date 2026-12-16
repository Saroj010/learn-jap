// Phone-size test (Pixel 7). Run: npx playwright install chromium; node tests/phone-test.mjs .
// Needs a 'shots' folder.
import { chromium, devices } from 'playwright';
import { spawn } from 'child_process';
const srv = spawn('python3', ['-m', 'http.server', '8123', '-d', 'process.argv[2] || '.''], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 800));
const base = 'http://localhost:8123/';
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'] });
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', e => errors.push(e.message));
p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) process.exitCode = 1; };
const shot = (n) => p.screenshot({ path: `shots/${n}.png`, fullPage: false });

await p.goto(base);
await p.waitForSelector('.hello');
await p.evaluate(() => navigator.serviceWorker.ready);
await shot('1-home-ne');
ok(await p.textContent('.tabbar') .then(t => t.includes('परीक्षा')), 'Nepali menu by default');
ok(!(await p.textContent('#app')).includes('बिहानको अभिवादन'), 'draft lesson hidden from learners');
ok((await p.textContent('.countdown')).includes('दिन'), 'exam countdown shown');

await p.click('[data-tab=exam]'); await p.waitForSelector('.groups');
await shot('2-exam');
ok(await p.locator('.groups li').count() === 11, '11 pass groups from settings file');
ok((await p.textContent('#app')).includes('125'), '125 questions from settings file');
await p.evaluate(() => window.scrollTo(0, 900)); await shot('2b-exam-scrolled');

await p.click('[data-tab=settings]'); await p.waitForSelector('.choices');
const rubies = () => p.locator('.sample ruby').count();
ok(await rubies() === 3, 'furigana all: 3 readings');
await p.click('[data-value=hard]'); ok(await rubies() === 1, 'furigana hard: 1 reading');
await p.click('[data-value=off]'); ok(await rubies() === 0, 'furigana off: 0 readings');
await p.click('[data-value=all]');
await p.click('[data-value=en]');
ok(await p.waitForFunction(() => document.querySelector('.tabbar').textContent.includes('Exam'), null, {timeout:3000}).then(()=>true,()=>false), 'switch to English');
await shot('3-settings-en');
await p.click('[data-value=xl]'); await shot('3b-settings-xl');
await p.click('[data-value=normal]');
await p.click('[data-value=ne]');

// tap target sizes
const small = await p.evaluate(() => [...document.querySelectorAll('button, .tabbar a')].filter(e => { const r = e.getBoundingClientRect(); return r.height < 48; }).length);
ok(small === 0, 'all buttons at least 48px tall');
const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
ok(!overflow, 'no sideways scrolling');

// reviewer preview + progress
await p.goto(base + '?preview=draft#/home'); await p.waitForSelector('.row');
await p.click('a.row'); await p.waitForSelector('.phrases');
await shot('4-lesson-draft');
await p.click('[data-act=done]'); await p.waitForSelector('.done-msg');
await p.reload(); await p.waitForSelector('.done-msg');
ok(true, 'lesson progress saved after reload');

// offline
await ctx.setOffline(true);
await p.goto(base + '?preview=draft#/home', { waitUntil: 'domcontentloaded' }).catch(e => errors.push('offline nav: ' + e.message));
await p.waitForSelector('.hello', { timeout: 5000 }).catch(() => {});
await p.waitForTimeout(500);
await shot('5-offline-home');
ok((await p.textContent('#app')).includes('1 पाठ'), 'works offline with saved progress');
ok(!(await p.isHidden('#status')), 'offline notice shown');
await p.click('[data-tab=exam]'); await p.waitForSelector('.groups');
ok(true, 'exam screen offline');
await ctx.setOffline(false);
ok(errors.length === 0, 'no console errors ' + JSON.stringify(errors));
await b.close(); srv.kill();
