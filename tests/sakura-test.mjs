// Sakura branches, falling petals and the theme's contrast: node tests/sakura-test.mjs [siteDir]
// Run it alone: on a busy computer the page draws fewer petals (as on a slow phone), and the cursor check needs them.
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
  p.on('console', (m) => { if (/\[(sakura|motion)\]/.test(m.text())) errors.push(m.text()); });
  await p.goto(base + hash); await p.waitForSelector('.sky.ready img');
  return { ctx, p };
}
const COMPUTER = { viewport: { width: 1440, height: 860 }, isMobile: false, hasTouch: false };
const go = (p, h) => p.evaluate((x) => { location.hash = x; }, h);
// How many pixels of petals are drawn, on the whole screen or within a circle [x, y, radius]
const shown = (p, circle = null) => p.evaluate((o) => {
  const c = document.querySelector('.falling'); if (!c) return -1;
  const k = +c.dataset.scale, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let m = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 20) { if (o) { const q = (i - 3) / 4, x = (q % c.width) / k, y = Math.floor(q / c.width) / k; if (Math.hypot(x - o[0], y - o[1]) > o[2]) continue; } m++; }
  return m;
}, circle);
const frames = (p) => p.evaluate(async () => { let n = 0; const raf = window.requestAnimationFrame; window.requestAnimationFrame = (f) => { n++; return raf.call(window, f); }; await new Promise((r) => setTimeout(r, 1000)); window.requestAnimationFrame = raf; return n; });

const moving = async () => {
  const { ctx, p } = await open('#/work');
  await p.waitForSelector('.falling', { state: 'attached' }); await p.waitForTimeout(2500);
  ok(await shown(p) > 200, 'petals and leaves fall');
  ok(await p.evaluate(() => ['.sky', '.falling'].every((s) => { const e = document.querySelector(s); return getComputedStyle(e).pointerEvents === 'none' && e.getAttribute('aria-hidden') === 'true'; })), 'the branches and petals never catch a tap and are silent for screen readers');
  await go(p, '#/practice/run/seikatsu'); await p.waitForSelector('.question'); await p.waitForTimeout(300);
  ok(await shown(p) === 0, 'nothing falls behind a question');
  await p.mouse.click(5, 300); await p.waitForTimeout(700);
  ok(await shown(p) === 0, 'also not after a tap');
  await go(p, '#/settings'); await p.waitForSelector('[data-set=motion]');
  await p.locator('[data-set=motion][data-value=off]').click();
  ok(await p.locator('.falling').count() === 0 && await p.locator('.sky img').isVisible(), 'motion off: no petals, the still branches stay');
  await p.locator('[data-set=motion][data-value=on]').click(); await p.waitForTimeout(1200);
  ok(await shown(p) > 0, 'and back on again');
  const drawn = () => p.evaluate(() => { const im = document.querySelector('.sky img'); return im.complete && im.naturalWidth ? im.getAttribute('src') : ''; });
  await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await p.waitForTimeout(500); const night = await drawn();
  await p.evaluate(() => { document.documentElement.dataset.theme = 'light'; }); await p.waitForTimeout(500);
  ok(night === 'img/sakura-night.webp' && await drawn() === 'img/sakura.webp', 'the branches have a day and a night picture');
  await go(p, '#/mock'); await p.waitForSelector('[data-mode=C]'); await p.locator('[data-mode=C]').click(); await p.waitForSelector('.mockbar'); await p.waitForTimeout(3500);
  ok(await shown(p) === 0 && await frames(p) < 5, 'mock exam: everything still');
  await ctx.close();
};
// The cursor clears the air around itself; a click shakes petals loose
const cursor = async () => {
  const { ctx, p } = await open('#/home', COMPUTER); await p.waitForSelector('.falling', { state: 'attached' }); await p.waitForTimeout(3500);
  // Clicks shake petals loose at an empty spot. They float there, unless the cursor stays and stirs.
  const spot = [1240, 640, 90]; let alone = 0, stirred = 0;
  for (let i = 0; i < 6; i++) {
    await p.mouse.click(spot[0], spot[1]);
    if (i % 2) for (let k = 0; k < 24; k++) { await p.mouse.move(spot[0] + (k % 2) * 6, spot[1]); await p.waitForTimeout(25); }
    else { await p.mouse.move(400, 300); await p.waitForTimeout(700); }
    const seen = await shown(p, spot); if (i % 2) stirred += seen; else alone += seen;
    await p.mouse.move(400, 300); await p.waitForTimeout(2500);
  }
  ok(alone > 100 && stirred < alone * 0.5, `petals move away from the cursor (${alone} pixels without it, ${stirred} with it)`);
  await p.mouse.move(700, 600); await p.waitForTimeout(1500);
  const was = await shown(p, [1180, 560, 100]); await p.mouse.click(1180, 560); await p.waitForTimeout(60);
  ok(await shown(p, [1180, 560, 100]) > was + 100, 'a click shakes petals loose');
  ok(await p.evaluate(() => /matrix|rotate|skew/.test(document.querySelector('.sky span').style.transform)), 'the branches sway');
  await ctx.close();
};
const resting = async () => {
  const { ctx, p } = await open('#/work');
  await p.waitForTimeout(30000 + 36000);
  const f = await frames(p);
  ok(await shown(p) === 0 && f < 5, 'petals stop after a while and the phone rests ' + f);
  await p.mouse.click(5, 300); await p.waitForTimeout(1500);
  ok(await shown(p) > 0, 'a tap wakes them');
  await ctx.close();
};
const still = async () => {
  for (const [name, opts, set, setup] of [['less motion', { reducedMotion: 'reduce' }, {}, null], ['turned off', {}, { motion: 'off' }, null], ['low-power phone', {}, {}, () => Object.defineProperty(navigator, 'deviceMemory', { get: () => 2 })]]) {
    const { ctx, p } = await open('#/learn', opts, set, setup); await p.waitForTimeout(3000);
    ok(await p.locator('.falling').count() === 0 && await p.locator('.sky img').isVisible(), name + ': still branches, no petals');
    await ctx.close();
  }
};
// A petal may pass behind text without a card. Small grey and pink text must keep 4.5:1 on the paper and on every petal.
const contrast = async (theme) => {
  const { ctx, p } = await open('#/learn', {}, { theme, motion: 'off' });
  const worst = await p.evaluate(async () => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const lum = (c) => 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
    const css = getComputedStyle(document.documentElement);
    const hex = (k) => { const h = css.getPropertyValue(k).trim(); return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); };
    const ratio = (a, c) => (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05);
    const strip = new Image(); strip.src = 'img/petals.webp'; await strip.decode();
    const c = document.createElement('canvas'); c.width = strip.width; c.height = strip.height; const y = c.getContext('2d'); y.drawImage(strip, 0, 0);
    // Behind text a petal is drawn at 0.2 (js/sakura.js), at night the whole layer at 0.8 as well
    const page = hex('--bg'), alpha = 0.2 * (document.documentElement.dataset.theme === 'dark' ? 0.8 : 1), S = strip.height;
    // The middle colour of each petal and leaf
    const petals = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const q = y.getImageData(i * S, 0, S, S).data, sum = [0, 0, 0]; let m = 0; for (let j = 0; j < q.length; j += 4) if (q[j + 3] > 200) { m++; for (const e of [0, 1, 2]) sum[e] += q[j + e]; } return lum(sum.map((v, e) => (v / m) * alpha + page[e] * (1 - alpha))); });
    return Math.min(...['--muted', '--accent'].flatMap((k) => [lum(page), ...petals].map((v) => ratio(lum(hex(k)), v))));
  });
  ok(worst >= 4.5, `${theme}: small text on the paper or a petal at least 4.5:1 (${worst.toFixed(2)})`);
  await ctx.close();
};
// Every text that has no card of its own stays easy to read where the branches are: 4.5:1, or 3:1 for large text,
// against the darkest and the lightest point of the picture behind it. On every page, size and theme.
const beside = async (name, opts, set = {}) => {
  const { ctx, p } = await open('#/home', opts, { motion: 'off', ...set });
  const wrong = []; let least = 99;
  for (const h of ['#/home', '#/learn', '#/practice', '#/work', '#/progress', '#/settings', '#/mock']) {
    await go(p, h); await p.waitForTimeout(900);
    const texts = await p.evaluate(() => {
      const range = document.createRange();
      const solid = (e) => { for (; e && e.id !== 'app'; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c !== 'transparent' && !/, 0(\.[0-4]\d*)?\)$/.test(c)) return true; } return false; };
      return [...document.querySelectorAll('.brand, #app *')].filter((e) => [...e.childNodes].some((c) => c.nodeType === 3 && c.data.trim()) && !solid(e)).map((e) => {
        range.selectNodeContents(e); const q = range.getBoundingClientRect(), c = getComputedStyle(e), size = parseFloat(c.fontSize);
        return { box: [q.left, q.top, q.right, q.bottom], colour: c.color.match(/[\d.]+/g).slice(0, 3).map(Number), need: size >= 24 || (size >= 18.7 && +c.fontWeight >= 700) ? 3 : 4.5, name: e.textContent.trim().slice(0, 20) };
      }).filter((t) => t.box[2] > t.box[0] && t.box[1] < document.querySelector('.sky').getBoundingClientRect().bottom && t.box[3] < innerHeight);
    });
    const hide = await p.addStyleTag({ content: 'body > *:not(.sky):not(.paper) { visibility: hidden !important } body > *:not(.sky):not(.paper) * { visibility: hidden !important }' });
    const png = (await p.screenshot()).toString('base64');
    await hide.evaluate((e) => e.remove());
    const bad = await p.evaluate(async ([src, list]) => {
      const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const lum = (c) => 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
      const ratio = (a, c) => (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05);
      const img = new Image(); img.src = 'data:image/png;base64,' + src; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      return list.map((t) => {
        const [x, y, r, b] = t.box.map(Math.round), d = g.getImageData(Math.max(0, x), Math.max(0, y), Math.max(1, r - x), Math.max(1, b - y)).data;
        let low = 1, high = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const v = lum([d[i], d[i + 1], d[i + 2]]); if (v < low) low = v; if (v > high) high = v; }
        const v = lum(t.colour); return { name: t.name, spare: Math.min(ratio(v, low), ratio(v, high)) / t.need };
      });
    }, [png, texts]);
    if (!texts.length) wrong.push(h, 'no text found');
    bad.forEach((t) => { least = Math.min(least, t.spare); if (t.spare < 1) wrong.push(h, t.name, (t.spare * 4.5).toFixed(2)); });
    if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) wrong.push(h, 'sideways scrolling');
  }
  ok(!wrong.length, `${name}: text beside and on the branches is easy to read (tightest is ${least.toFixed(2)} times the limit) ${wrong.join(' | ')}`);
  await ctx.close();
};
const offline = async () => {
  const { ctx, p } = await open('#/home', { serviceWorkers: 'allow' }); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(1500); await ctx.setOffline(true); await p.reload();
  ok(await p.waitForSelector('.sky.ready', { timeout: 8000 }).then(() => true, () => false), 'the branches are there in flight mode'); await ctx.close();
};
const small = { viewport: { width: 360, height: 640 } };
await Promise.all([moving(), resting(), (async () => {
  await still();
  await Promise.all([beside('phone', {}), beside('phone, dark', {}, { theme: 'dark' }), beside('small phone', small), beside('small phone, dark', small, { theme: 'dark' }), beside('largest text', small, { textSize: 'xl' })]);
  await Promise.all([beside('computer', COMPUTER), beside('computer, dark', COMPUTER, { theme: 'dark' }), beside('tablet', { viewport: { width: 768, height: 1024 } }), offline(), contrast('light'), contrast('dark')]);
})()]);
await cursor();
ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
await b.close(); srv.kill();
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
