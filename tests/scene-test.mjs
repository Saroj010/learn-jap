// Japanese landscape and petals: node tests/scene-test.mjs [siteDir]
import { chromium, devices } from 'playwright';
import { spawn } from 'child_process';
const srv = spawn('python3', ['-m', 'http.server', '8143', '-d', process.argv[2] || '.'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const base = 'http://localhost:8143/?preview=draft';
const b = await chromium.launch();
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const errors = [];
async function open(hash, opts = {}, settings = {}, setup = null) {
  const ctx = await b.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1, serviceWorkers: 'block', ...opts });
  await ctx.route(/firestore\.googleapis\.com/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await ctx.addInitScript((s) => { if (!localStorage.getItem('learnjap.state.v1')) localStorage.setItem('learnjap.state.v1', JSON.stringify(s)); },
    { schema: 1, plan: { focus: [0], score: [] }, setup: { step: 'done', check: { ids: [], answers: {} } }, settings });
  const p = await ctx.newPage();
  if (setup) await p.addInitScript(setup);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (/\[(scene|motion)\]/.test(m.text())) errors.push(m.text()); });
  await p.goto(base + hash); await p.waitForSelector('.scene > svg', { state: 'attached' });
  return { ctx, p };
}
const COMPUTER = { viewport: { width: 1440, height: 860 }, isMobile: false, hasTouch: false };
const go = (p, h) => p.evaluate((x) => { location.hash = x; }, h);
const shown = (p) => p.evaluate(() => [...document.querySelectorAll('.petal')].filter((e) => +e.style.opacity > 0).length);
const manX = (p) => p.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.samurai')).transform).e);
const frames = (p) => p.evaluate(async () => { let n = 0; const raf = window.requestAnimationFrame; window.requestAnimationFrame = (f) => { n++; return raf.call(window, f); }; await new Promise((r) => setTimeout(r, 1000)); window.requestAnimationFrame = raf; return n; });
const soft = (p) => p.evaluate(() => document.querySelector('.scene').classList.contains('soft'));

const moving = async () => {
  const { ctx, p } = await open('#/work');
  await p.waitForSelector('.petal', { state: 'attached' }); await p.waitForTimeout(6000);
  ok(await shown(p) >= 3, 'petals fall');
  ok(await p.evaluate(() => ['.scene', '.sky'].every((s) => { const e = document.querySelector(s); return getComputedStyle(e).pointerEvents === 'none' && e.getAttribute('aria-hidden') === 'true'; })), 'the picture never catches a tap and is silent for screen readers');
  const x1 = await manX(p);
  await p.evaluate(() => scrollTo(0, 99999)); await p.waitForTimeout(1500);
  ok(await manX(p) > x1 + 60, 'the samurai walks on as the page is scrolled');
  ok(await p.evaluate(() => { const last = [...document.querySelector('#app').children].at(-1).getBoundingClientRect(); return innerHeight - 68 - last.bottom > 120; }), 'room for the landscape at the end of a page');
  ok(!(await soft(p)), 'full colour where nothing is written on it');
  await go(p, '#/practice/run/seikatsu'); await p.waitForSelector('.question'); await p.waitForTimeout(300);
  ok(await shown(p) === 0, 'nothing falls behind a question');
  await p.mouse.click(5, 300); await p.waitForTimeout(700);
  ok(await shown(p) === 0, 'also not after a tap');
  await go(p, '#/settings'); await p.waitForSelector('[data-set=motion]');
  await p.locator('[data-set=motion][data-value=off]').click();
  ok(await p.locator('.petal').count() === 0 && await p.locator('.scene > svg').count() > 0, 'motion off: no petals, the still picture stays');
  await p.locator('[data-set=motion][data-value=on]').click(); await p.waitForTimeout(300);
  ok(await p.locator('.petal').count() > 0, 'and back on again');
  await go(p, '#/mock'); await p.waitForSelector('[data-mode=C]'); await p.locator('[data-mode=C]').click(); await p.waitForSelector('.mockbar'); await p.waitForTimeout(3500);
  ok(await shown(p) === 0 && await frames(p) < 5, 'mock exam: everything still');
  await ctx.close();
};
const resting = async () => {
  const { ctx, p } = await open('#/work');
  await p.waitForTimeout(30000 + 16000 + 6000);
  const f = await frames(p);
  ok(await shown(p) === 0 && f < 5, 'petals stop after a while and the phone rests ' + f);
  await p.mouse.click(5, 300); await p.waitForTimeout(3000);
  ok(await shown(p) > 0, 'a tap wakes them');
  await ctx.close();
};
const still = async () => {
  for (const [name, opts, set, setup] of [['less motion', { reducedMotion: 'reduce' }, {}, null], ['turned off', {}, { motion: 'off' }, null], ['low-power phone', {}, {}, () => Object.defineProperty(navigator, 'deviceMemory', { get: () => 2 })]]) {
    const { ctx, p } = await open('#/home', opts, set, setup); await p.waitForTimeout(3000);
    ok(await p.locator('.petal').count() === 0 && await p.locator('.branch').count() === 1, name + ': still picture, no petals');
    await ctx.close();
  }
  const { ctx, p } = await open('#/home', COMPUTER, { motion: 'off' });
  ok(await p.evaluate(() => { const r = document.querySelector('main').getBoundingClientRect(), a = document.querySelector('.branch').getBoundingClientRect(); return a.left >= r.right - 24; }), 'computer: the branch stays clear of the text');
  await p.setViewportSize({ width: 1000, height: 700 }); await p.waitForTimeout(500);
  ok(await p.evaluate(() => Math.abs(document.querySelector('.scene > svg').clientWidth - document.querySelector('.scene').clientWidth) < 2 && document.documentElement.scrollWidth <= innerWidth), 'the picture follows the window size, no sideways scrolling');
  await ctx.close();
};
// Text without a card may stand on the picture. The veil must close, and then every colour of the picture
// must leave small grey and green text at 4.5:1 or more.
const contrast = async (theme, width) => {
  const { ctx, p } = await open('#/learn', { viewport: { width, height: 800 }, isMobile: false, hasTouch: false }, { theme, motion: 'off' });
  await p.waitForTimeout(400);
  const vars = await p.evaluate(() => { const c = getComputedStyle(document.documentElement); return Object.fromEntries(['--muted', '--accent', '--petal'].map((k) => [k, c.getPropertyValue(k).trim()])); });
  const box = await p.evaluate(() => { const r = document.querySelector('main').getBoundingClientRect(); return [Math.floor(r.left), Math.ceil(r.right)]; });
  await p.addStyleTag({ content: 'body > *:not(.scene):not(.paper) { visibility: hidden !important } .scene { transform: none !important }' });
  await p.evaluate(() => document.querySelector('.scene').classList.add('soft')); await p.waitForTimeout(900);
  const png = (await p.screenshot()).toString('base64');
  const worst = await p.evaluate(async ([src, [l, r], colours]) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const lum = (c) => 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
    const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const ratio = (a, c) => (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05);
    const img = new Image(); img.src = 'data:image/png;base64,' + src; await img.decode();
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    const x = cv.getContext('2d'); x.drawImage(img, 0, 0);
    const d = x.getImageData(l, 0, r - l, img.height).data;
    let low = 1, high = 0;
    for (let i = 0; i < d.length; i += 4) { const v = lum([d[i], d[i + 1], d[i + 2]]); if (v < low) low = v; if (v > high) high = v; }
    const petal = lum(hex(colours['--petal']));
    return Math.min(...['--muted', '--accent'].flatMap((k) => [low, high, petal].map((v) => ratio(lum(hex(colours[k])), v))));
  }, [png, box, vars]);
  ok(worst >= 4.5, `${theme} ${width}px: small text on the picture or a petal at least 4.5:1 (${worst.toFixed(2)})`);
  await ctx.close();
};
const veil = async () => {
  const { ctx, p } = await open('#/work', { viewport: { width: 360, height: 640 } }); await p.waitForTimeout(1500);
  let wrong = 0, closed = 0;
  for (let y = 0; y < 3000; y += 170) {
    await p.evaluate((v) => scrollTo(0, v), y); await p.waitForTimeout(250);
    const r = await p.evaluate(() => {
      const s = document.querySelector('.scene'), top = s.getBoundingClientRect().top + 26;
      const text = [...document.querySelectorAll('#app :is(h1, h2, p, a, li, b)')].some((e) => { const q = e.getBoundingClientRect(); return !e.closest('.card, .list, .btn, .start, .row') && e.textContent.trim() && q.bottom > top && q.top < innerHeight - 68; });
      return [text, s.classList.contains('soft')];
    });
    if (r[0] && !r[1]) wrong++; if (r[1]) closed++;
  }
  ok(wrong === 0 && closed > 0, `the veil is closed whenever text stands on the picture (closed ${closed} times)`);
  await ctx.close();
};
await Promise.all([moving(), resting(), still(), veil()]);
await Promise.all(['light', 'dark'].flatMap((t) => [360, 768, 1280].map((w) => contrast(t, w))));
ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
await b.close(); srv.kill();
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
