// Liquid glass: text on it stays easy to read, and it turns solid where it should: node tests/glass-test.mjs [siteDir]
import { chromium, devices } from 'playwright';
import { spawn } from 'child_process';
const srv = spawn('python3', ['-m', 'http.server', '8144', '-d', process.argv[2] || '.'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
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
  p.on('console', (m) => { if (/\[(glass|sakura|motion)\]/.test(m.text())) errors.push(m.text()); });
  await p.goto('http://localhost:8144/?preview=draft' + hash); await p.waitForSelector('.sky.ready img');
  return { ctx, p };
}
const COMPUTER = { viewport: { width: 1366, height: 768 }, isMobile: false, hasTouch: false };
const go = async (p, h) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(900); };
const filterOf = (p, s) => p.evaluate((q) => getComputedStyle(document.querySelector(q)).backdropFilter, s);

// Photographs each page without its letters, then compares each text with the darkest and the lightest point behind it.
const readable = async (name, opts, settings) => {
  const { ctx, p } = await open('#/home', opts, { motion: 'off', ...settings });
  const wrong = []; let least = 99, count = 0;
  for (const h of ['#/home', '#/learn', '#/practice', '#/work', '#/progress', '#/settings', '#/mock']) for (const down of [0, 260]) {
    if (!down) await go(p, h);
    await p.evaluate((y) => scrollTo(0, y), down); await p.waitForTimeout(250);
    const texts = await p.evaluate(() => {
      const range = document.createRange(), menu = document.querySelector('.tabbar').getBoundingClientRect(), start = document.querySelector('.start')?.getBoundingClientRect();
      const under = (q, r, el, own) => r && !el.closest(own) && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top;
      return [...document.querySelectorAll('.tabbar .lbl, #app *')].filter((e) => [...e.childNodes].some((c) => c.nodeType === 3 && c.data.trim()) && e.closest('.card, .list, .tabbar, .start') && !e.closest(':disabled')).map((e) => {
        range.selectNodeContents(e); const q = range.getBoundingClientRect(), c = getComputedStyle(e), size = parseFloat(c.fontSize);
        return { hidden: under(q, menu, e, '.tabbar') || under(q, start, e, '.start'), box: [q.left, q.top, q.right, q.bottom], colour: c.color.match(/[\d.]+/g).slice(0, 3).map(Number), need: size >= 24 || (size >= 18.7 && +c.fontWeight >= 700) ? 3 : 4.5, name: e.textContent.trim().slice(0, 20) };
      }).filter((t) => !t.hidden && t.box[2] > t.box[0] && t.box[1] > 0 && t.box[3] < innerHeight);
    });
    // Letters, icons and lines inside the cards go; the glass and everything behind it stay
    const hide = await p.addStyleTag({ content: '.tabbar *, #app * { color: transparent !important; } .tabbar svg, #app svg { visibility: hidden !important }' });
    const png = (await p.screenshot()).toString('base64');
    await hide.evaluate((e) => e.remove());
    const found = await p.evaluate(async ([src, list]) => {
      const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const lum = (c) => 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
      const ratio = (a, c) => (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05);
      const img = new Image(); img.src = 'data:image/png;base64,' + src; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      return list.map((t) => {
        const [x, y, r, q] = t.box.map(Math.round), d = g.getImageData(x, y, Math.max(1, r - x), Math.max(1, q - y)).data, all = [];
        for (let i = 0; i < d.length; i += 4) all.push(lum([d[i], d[i + 1], d[i + 2]]));
        all.sort((m, n) => m - n); // one point in a hundred may be a thin line of the card
        const v = lum(t.colour); return { name: t.name, spare: Math.min(ratio(v, all[Math.floor(all.length * 0.01)]), ratio(v, all[Math.floor(all.length * 0.99)])) / t.need };
      });
    }, [png, texts]);
    count += found.length;
    found.forEach((t) => { least = Math.min(least, t.spare); if (t.spare < 1) wrong.push(h, down, t.name, (t.spare * 4.5).toFixed(2)); });
  }
  ok(count > 60 && !wrong.length, `${name}: ${count} texts on glass are easy to read (tightest is ${least.toFixed(2)} times the limit) ${wrong.join(' | ')}`);
  await ctx.close();
};
const where = async () => {
  const { ctx, p } = await open('#/home', COMPUTER); await p.waitForTimeout(800);
  ok(/blur.*url/.test(await filterOf(p, '.card')) && /blur/.test(await filterOf(p, '.tabbar')), 'computer: cards and menu are glass, and the card bends the blossom');
  const drop = () => p.evaluate(() => { const q = document.querySelector('.drop').getBoundingClientRect(), a = document.querySelector('.tabbar a.on').getBoundingClientRect(); return Math.abs(q.top - a.top) + Math.abs(q.left - a.left) + Math.abs(q.height - a.height); });
  ok(await drop() < 4, 'the drop lies behind the chosen part of the menu');
  await go(p, '#/work'); ok(await drop() < 4, 'and flows to the next one');
  await go(p, '#/practice/run/seikatsu'); await p.waitForSelector('.question');
  ok(await filterOf(p, '.question') === 'none' && await p.evaluate(() => !/, 0?\.\d+\)$/.test(getComputedStyle(document.querySelector('.question')).backgroundColor)), 'questions stand on a solid card');
  await go(p, '#/review'); ok(await p.evaluate(() => [...document.querySelectorAll('#app .card')].every((e) => getComputedStyle(e).backdropFilter === 'none') || !document.querySelector('.trainer')), 'word cards too');
  await ctx.close();
};
const solid = async () => {
  for (const [name, opts, setup] of [['low-power phone', {}, () => Object.defineProperty(navigator, 'deviceMemory', { get: () => 2 })], ['"more contrast"', { contrast: 'more' }, null]]) {
    const { ctx, p } = await open('#/home', opts, {}, setup); await p.waitForTimeout(500);
    ok(await filterOf(p, '.card') === 'none' && await filterOf(p, '.tabbar') === 'none' && await p.evaluate(() => /^rgb\(/.test(getComputedStyle(document.querySelector('.card')).backgroundColor)), name + ': solid cards and menu');
    await ctx.close();
  }
};
const small = { viewport: { width: 360, height: 640 } };
await Promise.all([where(), solid(), readable('phone', {}, {}), readable('phone, dark', {}, { theme: 'dark' })]);
await Promise.all([readable('computer', COMPUTER, {}), readable('computer, dark', COMPUTER, { theme: 'dark' }), readable('small phone, largest text', small, { textSize: 'xl' }), readable('tablet, dark', { viewport: { width: 768, height: 1024 } }, { theme: 'dark' })]);
ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
await b.close(); srv.kill();
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
