// Accounts + flight-mode sync + admin test against the Firebase emulators.
// Run: firebase emulators:exec --only auth,firestore --project demo-learnjap "node tests/sync-test.mjs"
import { chromium, devices } from 'playwright';
import { spawn } from 'child_process';
import { mkdirSync } from 'fs';
mkdirSync('shots', { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', '8130', '-d', '.'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const base = 'http://localhost:8130/';
const FS = 'http://127.0.0.1:8080/v1/projects/demo-learnjap/databases/(default)/documents';
const asOwner = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }; // emulator admin bypass
const b = await chromium.launch();
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const errors = [];
async function phone(name) {
  const ctx = await b.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block', acceptDownloads: true });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(name + ': ' + e.message));
  return { ctx, p };
}
const st = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('learnjap.state.v1') || '{}'));
const answered = async (p) => Object.entries((await st(p)).progress?.items || {}).filter(([, r]) => r.subject && (r.correct || r.wrong)).map(([id]) => id).sort();
async function answerOne(p, mode = 'seikatsu', pickIdx = 0) {
  await p.goto(base + '?emulator=1&preview=draft#/practice/run/' + mode); await p.waitForSelector('.question');
  await p.locator('.option').nth(pickIdx).click(); await p.waitForTimeout(200);
  return p.getAttribute('.question', 'data-qid');
}
async function signUp(p, email, pass = 'secret-pass-1', mode = 'signup') {
  await p.goto(base + '?emulator=1#/account'); await p.waitForSelector('#aemail, [data-act=acctSignout]');
  if (mode === 'signin') { await p.click('[data-act=acctMode]'); await p.waitForTimeout(200); }
  await p.fill('#aemail', email); await p.fill('#apass', pass);
  await p.click(mode === 'signup' ? '[data-act=acctSignup]' : '[data-act=acctSignin]');
  await p.waitForSelector('[data-act=acctSignout]', { timeout: 15000 });
  await p.waitForFunction(() => /Synced|सिंक भयो/.test(document.getElementById('syncline')?.textContent || ''), null, { timeout: 15000 });
}
const uidOf = (p) => p.evaluate(async () => (await import('./js/cloud.js')).status().user?.uid);
const cloudDoc = async (path) => fetch(`${FS}/${path}`, { headers: asOwner }).then((r) => r.ok ? r.json() : null);

// 1. Try without an account, then make one: progress already made is kept.
const A = await phone('A');
const q0 = await answerOne(A.p, 'seikatsu', 0);
ok((await answered(A.p)).includes(q0), 'phone A: studied without an account');
await signUp(A.p, 'learner@test.example');
await A.p.screenshot({ path: 'shots/100-account.png' });
const uidA = await uidOf(A.p);
let d = await cloudDoc('users/' + uidA);
ok(d && JSON.parse(d.fields.state.stringValue).progress.items[q0], 'account created: progress made before signing up is saved to the account');

// 2. Flight mode: study offline, answers stay on the phone, then sync later.
await A.ctx.setOffline(true);
const q1 = await answerOne(A.p, 'kihon', 1);
const q2 = await answerOne(A.p, 'katei', 2);
await A.p.goto(base + '?emulator=1#/account'); await A.p.waitForSelector('[data-act=acctSync]');
await A.p.click('[data-act=acctSync]'); await A.p.waitForTimeout(500);
ok(/No internet|इन्टरनेट छैन/.test(await A.p.textContent('#app')), 'flight mode: told "saved on this phone, will sync later"');
d = await cloudDoc('users/' + uidA);
ok(!JSON.parse(d.fields.state.stringValue).progress.items[q1], 'flight mode: nothing sent while offline');
await A.ctx.setOffline(false);
await A.p.waitForFunction(() => /Synced|सिंक भयो/.test(document.getElementById('syncline')?.textContent || ''), null, { timeout: 15000 });
d = await cloudDoc('users/' + uidA);
const cloudItems = JSON.parse(d.fields.state.stringValue).progress.items;
ok(cloudItems[q1] && cloudItems[q2], 'back online: offline answers synced by themselves');

// 3. Second phone: has its own progress, signs in, sees phone A's answers and keeps its own.
const B = await phone('B');
const qb = await answerOne(B.p, 'iryo', 0);
await signUp(B.p, 'learner@test.example', 'secret-pass-1', 'signin');
const onB = await answered(B.p);
ok([q0, q1, q2].every((q) => onB.includes(q)), 'phone B: answers made on phone A (also in flight mode) appear');
ok(onB.includes(qb), 'phone B: its own progress is kept after signing in');
await A.p.click('[data-act=acctSync]'); await A.p.waitForTimeout(800);
ok((await answered(A.p)).includes(qb), 'phone A: gets phone B\'s answers on the next sync');

// 4. Mistake report from a learner without an account
const C = await phone('C');
await C.p.goto(base + '?emulator=1&preview=draft#/practice/run/seikatsu'); await C.p.waitForSelector('.question');
await C.p.locator('.option').nth(0).click(); await C.p.waitForTimeout(200);
await C.p.click('[data-act=report]'); await C.p.waitForSelector('.report textarea');
await C.p.fill('.report textarea', 'Option 3 has a typo');
await C.p.locator('.report input[type=radio]').first().check().catch(() => {});
await C.p.click('[data-act=sendReport]'); await C.p.waitForTimeout(1200);
const reps = await fetch(`${FS}/reports`, { headers: asOwner }).then((r) => r.json());
ok((reps.documents || []).some((x) => x.fields.text.stringValue.includes('typo')), 'mistake report reaches the owner (no account needed)');

// 5. Admin page: a learner is refused; the owner sees reports and hardest questions and can mark content reviewed.
await A.p.goto(base + '?emulator=1#/admin'); await A.p.waitForSelector('#noaccess, .cmp', { timeout: 15000 });
ok(await A.p.locator('#noaccess').count() === 1, 'a learner cannot open the admin page');
const O = await phone('Owner');
await signUp(O.p, 'owner@test.example');
const uidO = await uidOf(O.p);
await fetch(`${FS}/admins?documentId=${uidO}`, { method: 'POST', headers: asOwner, body: JSON.stringify({ fields: { role: { stringValue: 'owner' } } }) });
const intField = (n) => ({ integerValue: String(n) });
await fetch(`${FS}/stats?documentId=fake1`, { method: 'POST', headers: asOwner, body: JSON.stringify({ fields: { q: { mapValue: { fields: { 'q-kihon-icf': { mapValue: { fields: { c: intField(1), w: intField(4) } } } } } }, updatedAt: intField(1) } }) });
await O.p.goto('about:blank'); await O.p.goto(base + '?emulator=1#/admin');
await O.p.waitForSelector('.admin-item', { state: 'attached', timeout: 15000 });
await O.p.locator('details.card summary').first().click();
const adminText = await O.p.textContent('#app');
ok(adminText.includes('typo'), 'owner sees mistake reports');
ok((await O.p.textContent('.cmp tbody')).includes('q-kihon-icf'), 'owner sees "questions most learners get wrong" (counts only)');
ok(!adminText.includes('learner@test.example'), 'admin page shows no learner emails');
ok(await O.p.locator('#measures').count() === 1, 'owner sees the launch measures');
ok(/[1-9]\d* /.test(await O.p.textContent('#measures')), 'measures count signed-in learners');
ok(await O.p.locator('#feedbacklist').count() === 1, 'owner sees the feedback list');
ok(await O.p.locator('[data-act=adminBackup]').count() === 1, 'owner can download a backup');
await O.p.screenshot({ path: 'shots/101-admin.png', fullPage: true });
const qBtn = O.p.locator('[data-act=adminStatus][data-id="q-goen-1"]');
await qBtn.click(); await O.p.waitForTimeout(800);
const pub = await cloudDoc('public/content');
ok(pub?.fields.status.mapValue.fields['q-goen-1'].stringValue === 'reviewed', 'owner marks a question reviewed');
// learner without preview now sees exactly that one question
const L = await phone('L');
await L.p.goto(base + '?emulator=1#/practice/run/seikatsu'); await L.p.waitForSelector('.question, .finish, .card', { timeout: 10000 });
ok(await L.p.getAttribute('.question', 'data-qid') === 'q-goen-1', 'learners now see the reviewed question (and no drafts)');

// Admin review: quick taps on several items all stay saved; the list stays open; tick + mark in one go
await O.p.goto('about:blank'); await O.p.goto(base + '?emulator=1#/admin');
await O.p.waitForSelector('details[data-list=questions]', { state: 'attached', timeout: 15000 });
await O.p.locator('details[data-list=questions] summary').click();
const drafts = await O.p.locator('details[data-list=questions] [data-act=adminStatus][data-to=reviewed]').evaluateAll((els) => els.map((e) => e.dataset.id));
ok(drafts.length >= 5 && !drafts.includes('q-goen-1'), 'drafts-only list: already reviewed items are hidden');
const three = drafts.slice(0, 3);
for (const id of three) await O.p.locator(`[data-act=adminStatus][data-id="${id}"]`).click({ noWaitAfter: true });
await O.p.waitForTimeout(2500);
let rs = (await cloudDoc('public/content'))?.fields.status.mapValue.fields || {};
ok(three.every((id) => rs[id]?.stringValue === 'reviewed') && rs['q-goen-1']?.stringValue === 'reviewed', 'three quick taps: all three saved, earlier one kept');
ok(await O.p.locator('details[data-list=questions][open]').count() === 1, 'the list stays open after marking');
ok(await O.p.locator(`[data-act=adminStatus][data-id="${three[0]}"][data-to=draft]`).count() === 1, 'a marked item stays in view, shown as reviewed');
await O.p.waitForTimeout(2000);
const two = drafts.slice(3, 5);
for (const id of two) await O.p.locator(`.tick[data-tick="${id}"]`).check({ force: true }); // the bottom menu can cover it in a test viewport
await O.p.click('details[data-list=questions] [data-act=adminBulk][data-sel="1"]'); await O.p.waitForSelector('[data-act=adminBulkYes]');
ok((await O.p.textContent('.bulkbar .confirm')).includes('2'), 'asks once before marking the 2 ticked items');
await O.p.click('[data-act=adminBulkYes]'); await O.p.waitForTimeout(2000);
rs = (await cloudDoc('public/content'))?.fields.status.mapValue.fields || {};
ok(two.every((id) => rs[id]?.stringValue === 'reviewed') && three.every((id) => rs[id]?.stringValue === 'reviewed'), 'ticked items saved as reviewed in one go');
await O.p.goto('about:blank'); await O.p.goto(base + '?emulator=1#/admin');
await O.p.waitForSelector('details[data-list=questions]', { state: 'attached', timeout: 15000 });
await O.p.locator('details[data-list=questions] summary').click();
await O.p.click('details[data-list=questions] [data-act=adminFilter]');
ok(await O.p.locator(`[data-act=adminStatus][data-id="${two[1]}"][data-to=draft]`).count() === 1, 'after reopening the page they are still reviewed');
const [ex] = [await O.p.locator('details[data-list=questions] [data-act=adminBulk]:not([data-sel])').textContent()];
ok(/\d/.test(ex), 'mark-all button shows how many');
await O.p.setViewportSize({ width: 360, height: 760 });
ok(await O.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'admin review fits a phone screen');
await O.p.screenshot({ path: 'shots/103-admin-review.png' });

// 6. Privacy: download and delete
await B.p.goto(base + '?emulator=1#/privacy'); await B.p.waitForSelector('#priv-ja');
ok(await B.p.locator('#priv-ne').count() && await B.p.locator('#priv-ja').count() && await B.p.locator('#priv-en').count(), 'privacy page in Nepali, Japanese and English');
const [dl] = await Promise.all([B.p.waitForEvent('download'), B.p.click('[data-act=privDownload]')]);
const mine = JSON.parse(await (await import('fs')).promises.readFile(await dl.path(), 'utf8'));
ok(mine.onThisPhone && mine.inMyAccount, 'download my data: phone copy and account copy');
await B.p.screenshot({ path: 'shots/102-privacy.png', fullPage: true });
await B.p.click('[data-act=privDeleteAll]'); await B.p.waitForSelector('.confirm');
await B.p.click('[data-act=privDeleteAll][data-sure="1"]'); await B.p.waitForTimeout(1500);
ok(!(await cloudDoc('users/' + uidA)) && !(await cloudDoc('stats/' + uidA)), 'delete my account: cloud data gone');
ok(!(await B.p.evaluate(() => localStorage.getItem('learnjap.state.v1'))) || (await answered(B.p)).length === 0, 'delete: phone data gone too');

ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
await b.close(); srv.kill();
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
