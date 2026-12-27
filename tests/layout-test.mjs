// Phones, phones held sideways, computers and the installed app: node tests/layout-test.mjs  (from the repo root)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { chromium } from 'playwright';

const PORT = 8145, URL0 = `http://localhost:${PORT}/`;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp' };
let broken = null; // a file the server refuses to send, to test a bad connection
const asked = [];
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, URL0).pathname).replace(/\/$/, '/index.html').slice(1);
  asked.push(path);
  if (path === broken) { res.writeHead(500).end(); return; }
  try { res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'text/plain' }).end(await readFile(path)); } catch { res.writeHead(404).end(); }
}).listen(PORT);

let bad = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(info)}`); if (!ok) bad++; };

const browser = await chromium.launch();
const STATE = { schema: 1, plan: { focus: [0], score: [] }, setup: { step: 'done', check: { ids: [], answers: {} } }, settings: { theme: 'light', motion: 'off' } };
async function open(width, height, { touch = false, state = {}, serviceWorkers = 'block', hash = 'home' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch, serviceWorkers });
  await ctx.route(/firestore/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await ctx.addInitScript((s) => { if (!localStorage.getItem('learnjap.state.v1')) localStorage.setItem('learnjap.state.v1', JSON.stringify(s)); }, { ...STATE, ...state });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => check('no page error', false, e.message));
  await page.goto(`${URL0}?preview=draft#/${hash}`);
  await page.waitForSelector('main h1');
  return { ctx, page };
}
const go = async (page, hash) => { await page.evaluate((h) => { location.hash = '#/' + h; }, hash); await page.waitForTimeout(350); };
const box = (page, sel, n = 0) => page.locator(sel).nth(n).boundingBox();
const PAGES = ['home', 'learn', 'words', 'practice', 'exam', 'work', 'progress', 'settings', 'mock', 'practice/run/seikatsu', 'review', 'mock/run'];

// ---------- Nothing is cut off, on any page and size, also with the largest text ----------
async function sizes() {
  await Promise.all([[320, 568, true], [390, 844, true], [740, 360, true], [932, 430, true], [820, 1180, true], [1100, 700, false], [1440, 900, false]].map(async ([w, h, touch]) => {
    const { ctx, page } = await open(w, h, { touch });
    const out = [];
    for (const size of ['normal', 'xl']) {
      await page.evaluate((s) => { document.documentElement.dataset.size = s; }, size);
      for (const p of PAGES) {
        await go(page, p);
        const r = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth,
          cut: [...document.querySelectorAll('main *')].filter((e) => e.getClientRects().length && (e.getBoundingClientRect().right > innerWidth + 1 || e.getBoundingClientRect().left < -1)).length }));
        if (r.over > 0 || r.cut) out.push([size, p, r]);
      }
    }
    check(`nothing cut off at ${w}x${h}`, !out.length, out);
    await ctx.close();
  }));
}

// ---------- Computer: two columns to choose from, one column to read ----------
async function computer() {
  const { ctx, page } = await open(1440, 900);
  const left = (await box(page, 'main h1')).x;
  for (const [p, sel] of [['practice', '.part'], ['settings', 'main > .card'], ['learn', '.list > .row'], ['work', 'main > section'], ['progress', '.group'], ['mock', '.choices.col >> nth=0 >> .choice']]) {
    await go(page, p);
    const [a, b, h] = [await box(page, sel, 0), await box(page, sel, 1), await box(page, 'main h1')];
    check(`${p}: two columns, same left edge`, Math.abs(a.y - b.y) < 2 && b.x >= a.x + a.width - 2 && Math.abs(h.x - left) < 1, { a, b, h, left });
  }
  await go(page, 'practice/run/seikatsu');
  check('question stays one readable column', (await box(page, '.question')).width <= 610);
  check('keyboard hint is shown', await page.locator('.keyhint').isVisible());

  // Keyboard
  await page.keyboard.press('Control+2');
  check('Ctrl+2 answers nothing', !(await page.locator('.feedback').count()));
  await page.keyboard.press('2');
  await page.waitForSelector('.feedback');
  check('2 chooses the second answer', await page.evaluate(() => [...document.querySelectorAll('.option')].findIndex((o) => o.matches('.wrong')) === 1 || document.querySelectorAll('.option')[1].matches('.right')));
  const before = await page.locator('.question').getAttribute('data-qid');
  await page.locator('[data-act=report]').click();
  if (await page.locator('.question textarea').count()) {
    await page.locator('.question textarea').first().focus(); await page.keyboard.press('1'); await page.keyboard.press('Enter');
    check('keys do nothing while typing', await page.locator('.question').getAttribute('data-qid') === before);
    await page.evaluate(() => document.activeElement.blur());
  }
  await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  check('Enter goes to the next question', await page.locator('.question').getAttribute('data-qid') !== before);

  await go(page, 'review');
  const word = () => page.locator('.trainer').getAttribute('data-id');
  const first = await word();
  await page.keyboard.press('3'); await page.waitForTimeout(400);
  check('3 rates a new word', await word() !== first);
  await ctx.close();

  const m = await open(1440, 900, { hash: 'mock' });
  await m.page.locator('[data-mode=short], .mockmode').nth(1).click(); await m.page.waitForSelector('.mockq');
  const q = await m.page.locator('.mockq').getAttribute('data-qid');
  await m.page.keyboard.press('4'); await m.page.waitForTimeout(200);
  check('mock: 4 chooses the fourth answer', await m.page.locator('.option').nth(3).getAttribute('aria-pressed') === 'true');
  await m.page.keyboard.press('ArrowRight'); await m.page.waitForTimeout(200);
  const q2 = await m.page.locator('.mockq').getAttribute('data-qid');
  await m.page.keyboard.press('ArrowLeft'); await m.page.waitForTimeout(200);
  check('mock: arrows change the question', q2 !== q && await m.page.locator('.mockq').getAttribute('data-qid') === q);
  await m.ctx.close();
}

// ---------- Phones ----------
async function phone() {
  const { ctx, page } = await open(740, 360, { touch: true });
  const bar = await box(page, '.tabbar'), start = await box(page, '.start');
  check('sideways: the menu stands at the side', bar.width < 100 && bar.height > 300, bar);
  check('sideways: Start is on the screen', start.y + start.height <= 360, start);
  const links = await page.locator('.tabbar a:visible').evaluateAll((l) => l.map((a) => [a.offsetWidth, a.offsetHeight]));
  check('sideways: five menu buttons, large enough', links.length === 5 && links.every(([w, h]) => w >= 48 && h >= 48), links);
  await go(page, 'practice/run/seikatsu');
  check('no keyboard hint on phones', !(await page.locator('.keyhint').count()));
  await ctx.close();
  const s = await open(320, 568, { touch: true });
  const day = await box(s.page, '.week .day', 3);
  check('small phone: days are wide enough to tap', day.width >= 36, day);
  await s.ctx.close();
}

// ---------- Installed app ----------
async function app() {
  const m = JSON.parse(await readFile('manifest.webmanifest', 'utf8'));
  const shell = await readFile('sw.js', 'utf8');
  const files = [...m.icons, ...m.screenshots, ...m.shortcuts.flatMap((s) => s.icons)];
  const sizes = await Promise.all(files.map(async (f) => {
    const page = await browser.newPage(); await page.goto(URL0 + 'icons/icon.svg');
    const real = await page.evaluate(async (src) => { const i = await createImageBitmap(await (await fetch('/' + src)).blob()); return `${i.width}x${i.height}`; }, f.src);
    await page.close(); return real === f.sizes || [f.src, real, f.sizes];
  }));
  check('manifest pictures have the size they say', sizes.every((x) => x === true), sizes.filter((x) => x !== true));
  check('manifest has its own maskable icon', m.icons.some((i) => i.purpose === 'maskable' && i.src.includes('maskable')));
  const names = [...shell.matchAll(/'((?:js|vendor)\/[\w.-]+\.js)'/g)].map((x) => x[1]);
  const used = [...(await readFile('index.html', 'utf8')).matchAll(/modulepreload" href="([^"]+)"/g)].map((x) => x[1]);
  check('every start file is in the offline copy', used.every((f) => names.includes(f)), used.filter((f) => !names.includes(f)));

  // The way to install: only after the first day of study, and "not now" is remembered
  const day = { progress: { studyDays: ['2026-01-05'], restDays: [], items: {}, log: {}, milestones: {} } };
  const { ctx, page } = await open(390, 844, { touch: true, state: day });
  check('no install row where the phone cannot install', !(await page.locator('.install').count()));
  const offer = () => page.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.asked = true; }; e.userChoice = Promise.resolve(); dispatchEvent(e); });
  await offer(); await page.waitForSelector('.install');
  const row = await box(page, '.install'), start = await box(page, '.start');
  check('install row does not touch Start', row.y + row.height <= start.y, { row, start });
  await page.locator('[data-act=offInstall]').click(); await page.waitForTimeout(200);
  check('install row opens the phone\'s own question', await page.evaluate(() => window.asked === true));
  await offer(); await page.locator('[data-act=offLater]').click(); await page.waitForTimeout(200);
  await offer(); await page.waitForTimeout(200);
  check('"not now" is remembered', !(await page.locator('.install').count()));
  await ctx.close();

  // Offline copy: one picture fails, the app is saved all the same
  broken = 'img/sakura-night.webp';
  const o = await open(390, 844, { touch: true, serviceWorkers: 'allow' });
  await o.page.evaluate(() => navigator.serviceWorker.ready);
  await o.page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 });
  check('a missing picture does not stop the offline copy', true);
  broken = null;
  await o.page.waitForTimeout(500);
  asked.length = 0;
  await o.page.reload(); await o.page.waitForSelector('main h1'); await o.page.waitForTimeout(800);
  const again = asked.filter((f) => /^(js|css|i18n)\//.test(f));
  check('the saved app costs no internet to open', !again.length, again);
  await o.ctx.setOffline(true); await o.page.reload(); await o.page.waitForSelector('main h1');
  check('opens in flight mode', await o.page.locator('.start').isVisible());
  await o.ctx.close();
}

await Promise.all([sizes(), computer(), phone()]);
await app();
await browser.close(); server.close();
console.log(bad ? `${bad} FAILED` : 'All layout checks passed');
process.exit(bad ? 1 : 0);
