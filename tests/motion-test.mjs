// Motion (GSAP): node tests/motion-test.mjs [siteDir]
// The page must be complete with motion on, off, refused by the phone, and offline.
import { chromium, devices } from 'playwright';
import { spawn } from 'child_process';
import { mkdirSync } from 'fs';
mkdirSync('shots', { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', '8141', '-d', process.argv[2] || '.'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const base = 'http://localhost:8141/';
const b = await chromium.launch();
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const errors = [];
async function phone(opts = {}, saved = null) {
  const ctx = await b.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block', ...opts });
  await ctx.route(/firestore\.googleapis\.com/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  if (saved) await ctx.addInitScript((s) => { if (!localStorage.getItem('learnjap.state.v1')) localStorage.setItem('learnjap.state.v1', JSON.stringify(s)); }, saved);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.text().includes('[motion]')) errors.push(m.text()); });
  return { ctx, p };
}
const scrollAll = (p) => p.evaluate(async () => { for (let y = 0; y <= document.body.scrollHeight; y += 150) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } await new Promise((r) => setTimeout(r, 2800)); });
const faded = (p) => p.evaluate(() => [...document.querySelectorAll('#app *')].filter((e) => getComputedStyle(e).opacity === '0' && !e.closest('.petals')).map((e) => e.className || e.tagName));
const hasGsap = (p) => p.evaluate(() => !!window.gsap);
const word = (p) => p.textContent('.tw-ne');
const started = { schema: 1, plan: { focus: [], score: [] }, setup: { step: 'done', check: { ids: [], answers: {} } } };

// ---------- First visit, motion on ----------
{
  const { ctx, p } = await phone();
  await p.goto(base + '?preview=draft'); await p.waitForSelector('.story.live');
  ok(await p.locator('.s-dot').first().isVisible() && await p.locator('.story li.on').count() === 0, 'scroll story starts empty');
  const w1 = await word(p);
  await p.locator('.tapword-card').click(); await p.waitForTimeout(1600);
  const w2 = await word(p);
  ok(w1 !== w2, 'tapping the card shows another word');
  await p.waitForTimeout(3000);
  ok(await word(p) === w2, 'the card stops turning by itself once tapped');
  await p.evaluate(() => scrollTo(0, 500)); await p.waitForTimeout(900);
  const part = await p.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.s-line i')).transform).d);
  ok(part > 0.02 && part < 0.98, 'the side line follows the scroll');
  ok(await p.evaluate(() => { const s = document.querySelector('.start').getBoundingClientRect(); return s.bottom <= innerHeight && s.top > 0; }), 'Start button stays in reach while scrolling');
  await scrollAll(p);
  ok(await p.locator('.story li.on').count() === 4, 'all four steps light up');
  ok((await faded(p)).length === 0, 'nothing on the first page stays hidden');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling');
  // Leave half way through, come back
  await p.evaluate(() => { location.hash = '#/exam'; }); await p.waitForTimeout(500);
  await scrollAll(p);
  ok((await faded(p)).length === 0, 'exam page: nothing stays hidden');
  await ctx.close();
}

// ---------- Study screens ----------
{
  const { ctx, p } = await phone({}, started);
  await p.goto(base + '?preview=draft#/home'); await p.waitForFunction(() => window.ScrollTrigger); await p.waitForTimeout(200);
  for (const h of ['#/progress', '#/learn', '#/work', '#/practice', '#/settings', '#/plan']) {
    await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(300); await scrollAll(p);
    const f = await faded(p); ok(f.length === 0, h + ': nothing stays hidden ' + f.join());
  }
  // Jump about quickly: old animations must not touch the next screen
  for (const h of ['#/progress', '#/home', '#/learn', '#/progress', '#/home']) { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(60); }
  await p.waitForTimeout(1200);
  ok((await faded(p)).length === 0, 'fast switching leaves a complete page');
  await p.evaluate(() => { location.hash = '#/practice/run/seikatsu'; }); await p.waitForSelector('.question');
  await p.locator('.option').first().click(); await p.waitForTimeout(1200);
  ok((await faded(p)).length === 0 && await p.locator('.feedback').isVisible(), 'answer and explanation fully shown');
  await p.locator('[data-act=qnext]').click(); await p.waitForTimeout(700);
  ok((await faded(p)).length === 0 && await p.locator('.question').isVisible(), 'next question fully shown');
  // Mock exam: nothing moves
  await p.evaluate(() => { location.hash = '#/mock'; }); await p.waitForSelector('[data-act=mockMode]'); await p.waitForTimeout(500);
  await p.locator('[data-act=mockMode]').first().click(); await p.waitForTimeout(150);
  if (!(await p.evaluate(() => location.hash)).includes('run')) { const s = p.locator('[data-act=mockMode][data-sure="1"]'); if (await s.count()) await s.first().click(); }
  await p.waitForSelector('.mockbar'); await p.waitForTimeout(3500);
  const frames = await p.evaluate(async () => { let n = 0; const raf = window.requestAnimationFrame; window.requestAnimationFrame = (f) => { n++; return raf.call(window, f); }; await new Promise((r) => setTimeout(r, 1000)); return n; });
  ok(frames < 5, 'mock exam: the phone rests, no hidden drawing loop (saves battery) ' + frames);
  ok(await p.evaluate(() => gsap.globalTimeline.getChildren(true, true, false).filter((x) => x.isActive()).length) === 0, 'mock exam: no animation running');
  await ctx.close();
}

// ---------- Background paper ----------
{
  const lit = (p) => p.evaluate(() => { const c = document.querySelector('.paper-light'); if (!c) return -1; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
  const frames = (p) => p.evaluate(async () => { let n = 0; const raf = window.requestAnimationFrame; window.requestAnimationFrame = (f) => { n++; return raf.call(window, f); }; await new Promise((r) => setTimeout(r, 1000)); window.requestAnimationFrame = raf; return n; });
  const { ctx, p } = await phone({ viewport: { width: 1200, height: 800 }, isMobile: false, hasTouch: false }, started);
  await p.goto(base + '?preview=draft#/learn'); await p.waitForSelector('.paper-light', { state: 'attached' });
  await p.waitForTimeout(3500);
  ok(await lit(p) === 0, 'paper at rest draws nothing');
  await p.mouse.move(1100, 300); await p.mouse.move(1100, 340); await p.waitForTimeout(80);
  ok(await lit(p) > 500, 'squares light up near the cursor');
  await p.waitForTimeout(2500);
  ok(await lit(p) === 0, 'and fade away again');
  const at = await p.evaluate(() => document.querySelector('.paper').getBoundingClientRect().top);
  await p.evaluate(() => scrollTo(0, 200)); await p.waitForTimeout(100);
  const moved = at - await p.evaluate(() => document.querySelector('.paper').getBoundingClientRect().top);
  ok(moved > 20 && moved < 40, 'the paper drifts slower than the page ' + moved);
  ok(await p.evaluate(() => getComputedStyle(document.querySelector('.paper-light')).pointerEvents) === 'none', 'the paper never catches a click');
  await p.evaluate(() => { location.hash = '#/settings'; }); await p.waitForSelector('[data-set=motion]');
  await p.locator('[data-set=motion][data-value=off]').click();
  ok(await p.locator('.paper-light').count() === 0, 'motion off removes the moving layer, the still paper stays');
  await p.locator('[data-set=motion][data-value=on]').click(); await p.waitForTimeout(300);
  ok(await p.locator('.paper-light').count() === 1, 'and back on again');
  await p.evaluate(() => { location.hash = '#/mock'; }); await p.waitForSelector('[data-mode=C]'); await p.locator('[data-mode=C]').click(); await p.waitForSelector('.mockbar'); await p.waitForTimeout(1500);
  await p.mouse.click(1100, 500); await p.waitForTimeout(80);
  ok(await lit(p) === 0, 'mock exam: the paper stays still');
  // Keyboard: skip link first, then a visible ring
  // (on a page just opened: after a click, Tab goes on from the place of the click)
  await p.evaluate(() => { location.hash = '#/home'; }); await p.reload(); await p.waitForSelector('.home'); await p.waitForTimeout(500);
  await p.keyboard.press('Tab');
  ok(await p.evaluate(() => document.activeElement.className) === 'skip', 'first Tab reaches the skip link');
  await p.keyboard.press('Enter');
  ok(await p.evaluate(() => document.activeElement.id === 'app' && location.hash === '#/home'), 'skip link goes to the main part');
  await ctx.close();
  const weak = await phone({}, started);
  await weak.ctx.addInitScript(() => Object.defineProperty(navigator, 'deviceMemory', { get: () => 2 }));
  await weak.p.goto(base + '?preview=draft#/home'); await weak.p.waitForFunction(() => window.ScrollTrigger); await weak.p.waitForTimeout(500);
  ok(await weak.p.locator('.paper-light').count() === 0, 'low-power phone keeps the still paper');
  await weak.ctx.close();
}

// ---------- Motion refused ----------
for (const [name, opts, saved] of [['phone asks for less motion', { reducedMotion: 'reduce' }, null], ['turned off in Settings', {}, { schema: 1, settings: { motion: 'off' } }]]) {
  const { ctx, p } = await phone(opts, saved);
  await p.goto(base + '?preview=draft'); await p.waitForSelector('.story'); await p.waitForTimeout(1500);
  ok(!(await hasGsap(p)), name + ': animation library not even downloaded');
  ok((await faded(p)).length === 0 && await p.locator('.d-check').count() === 1, name + ': page complete');
  const w = await word(p); await p.locator('.tapword-card').click();
  ok(await word(p) !== w, name + ': word card still works');
  await ctx.close();
}
// The switch works at once, both ways
{
  const { ctx, p } = await phone({}, { schema: 1, settings: { motion: 'off' } });
  await p.goto(base + '?preview=draft#/settings'); await p.waitForSelector('[data-set=motion]'); await p.waitForTimeout(600);
  await p.locator('[data-set=motion][data-value=on]').click(); await p.waitForFunction(() => window.ScrollTrigger);
  await p.locator('[data-set=motion][data-value=off]').click();
  await p.evaluate(() => { location.hash = '#/home'; }); await p.waitForSelector('.story'); await p.waitForTimeout(200);
  ok(await p.locator('.story.live').count() === 0, 'switching off in Settings works at once');
  await ctx.close();
}

// ---------- Library cannot be fetched ----------
{
  const { ctx, p } = await phone();
  await ctx.route(/ScrollTrigger/, (r) => r.abort());
  const before = errors.length;
  await p.goto(base + '?preview=draft'); await p.waitForSelector('.story'); await p.waitForTimeout(1500);
  ok((await faded(p)).length === 0, 'library missing: page complete');
  errors.length = before;
  await ctx.close();
}

// ---------- Short screen: Start comes before the long story ----------
{
  const { ctx, p } = await phone({ viewport: { width: 360, height: 560 } });
  await p.goto(base + '?preview=draft'); await p.waitForSelector('.story');
  ok(await p.evaluate(() => document.querySelector('.start').getBoundingClientRect().bottom < document.querySelector('.story').getBoundingClientRect().top), 'short screen: Start is above the story');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'short screen: no sideways scrolling');
  await ctx.close();
}

// ---------- Offline ----------
{
  const { ctx, p } = await phone({ serviceWorkers: 'allow' });
  await p.goto(base + '?preview=draft'); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(1500);
  await ctx.setOffline(true); await p.goto('about:blank'); await p.goto(base + '?preview=draft');
  await p.waitForSelector('.story.live', { timeout: 8000 }).catch(() => {});
  ok(await p.locator('.story.live').count() === 1, 'motion works in flight mode');
  await ctx.close();
}

ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
await b.close(); srv.kill();
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
