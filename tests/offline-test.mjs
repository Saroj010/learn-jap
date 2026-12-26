// Install + "download the next 7 days" + study in flight mode (service worker on).
import { chromium, devices } from 'playwright';
import { spawn } from 'child_process';
const srv = spawn('python3', ['-m', 'http.server', '8131', '-d', process.argv[2] || '.'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const base = 'http://localhost:8131/';
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'] });
await ctx.route(/firestore\.googleapis\.com/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
await p.goto(base + '?preview=draft#/settings');
await p.evaluate(() => navigator.serviceWorker.ready);
await p.waitForTimeout(1000); await p.reload().catch(() => {}); await p.waitForTimeout(500); await p.goto(base + '?preview=draft#/settings'); await p.waitForSelector('#offline');
await p.click('[data-act=offDownload]');
await p.waitForSelector('#offline .ok', { timeout: 20000 });
ok(true, 'download for offline finished');
await ctx.setOffline(true);
for (const h of ['#/work/work-report', '#/practice/run/seikatsu', '#/work/pack/pack-kansai', '#/learn']) {
  await p.goto('about:blank'); await p.goto(base + '?preview=draft' + h).catch(() => {});
  await p.waitForTimeout(800);
  const text = await p.textContent('#app').catch(() => '');
  ok(text.length > 50 && !/not found|Offline/.test(text), 'flight mode opens ' + h);
}
await p.goto(base + '?preview=draft#/practice/run/seikatsu'); await p.waitForSelector('.question');
await p.locator('.option').nth(0).click(); await p.waitForTimeout(200);
const s = await p.evaluate(() => JSON.parse(localStorage.getItem('learnjap.state.v1')));
ok(Object.values(s.progress.items).some((r) => r.subject && (r.correct || r.wrong)), 'answers saved on the phone in flight mode');
ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
await b.close(); srv.kill();
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
