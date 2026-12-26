// Optional account + sync (Firebase Auth + Firestore Lite). The app never needs
// this: everything works on the phone without an account. The Firebase code is
// loaded only when the learner opens the account page or has signed in before.
import * as store from './storage.js';
import { measuresOf } from './measures.js';
import { firebaseConfig, EMULATOR, emulatorConfig } from './firebase-config.js';

const CONFIG = EMULATOR ? emulatorConfig : firebaseConfig;
export const available = () => !!CONFIG;
const SIGNED_KEY = 'learnjap.signedIn';
export const wasSignedIn = () => localStorage.getItem(SIGNED_KEY) === '1';

let fb = null, app = null, auth = null, db = null;
let user = null, isAdminUser = false;
let lastSync = null, syncing = false, syncError = null;
const listeners = new Set();
export function onChange(fn) { listeners.add(fn); }
const emit = () => listeners.forEach((fn) => fn());

export const status = () => ({ user: user ? { uid: user.uid, email: user.email, google: user.providerData?.some((p) => p.providerId === 'google.com') } : null, isAdmin: isAdminUser, lastSync, syncing, syncError });

let ready = null;
export function init() {
  if (!CONFIG) return Promise.resolve(false);
  if (ready) return ready;
  ready = (async () => {
    fb = await import('../vendor/firebase.js');
    app = fb.initializeApp(CONFIG);
    auth = fb.initializeAuth(app, { persistence: [fb.indexedDBLocalPersistence, fb.browserLocalPersistence], popupRedirectResolver: fb.browserPopupRedirectResolver });
    db = fb.getFirestore(app);
    if (EMULATOR) {
      fb.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      fb.connectFirestoreEmulator(db, '127.0.0.1', 8080);
    }
    await new Promise((resolve) => {
      let first = true;
      fb.onAuthStateChanged(auth, async (u) => {
        user = u;
        if (u) { localStorage.setItem(SIGNED_KEY, '1'); await checkAdmin(); await syncNow(); startAutoSync(); }
        else { localStorage.removeItem(SIGNED_KEY); isAdminUser = false; store.setSyncAdapter(null); }
        emit();
        if (first) { first = false; resolve(); }
      });
    });
    return true;
  })().catch(() => {
    // Usually: offline before the sign-in code was ever downloaded. Try again next time.
    ready = null;
    return false;
  });
  return ready;
}

async function checkAdmin() {
  try { isAdminUser = (await fb.getDoc(fb.doc(db, 'admins', user.uid))).exists(); } catch { isAdminUser = false; }
}

// ---------- Sign in / out ----------
const errCode = (e) => (e && e.code ? e.code.replace('auth/', '') : 'unknown');
export async function signUpEmail(email, password) {
  await init();
  try { await fb.createUserWithEmailAndPassword(auth, email, password); return null; } catch (e) { return errCode(e); }
}
export async function signInEmail(email, password) {
  await init();
  try { await fb.signInWithEmailAndPassword(auth, email, password); return null; } catch (e) { return errCode(e); }
}
export async function signInGoogle() {
  await init();
  try { await fb.signInWithPopup(auth, new fb.GoogleAuthProvider()); return null; } catch (e) { return errCode(e); }
}
export async function resetPassword(email) {
  await init();
  try { await fb.sendPasswordResetEmail(auth, email); return null; } catch (e) { return errCode(e); }
}
export async function signOutNow() {
  if (!auth) return;
  await syncNow().catch(() => {});
  await fb.signOut(auth);
}

// ---------- Sync ----------
// The phone's copy is always the main copy. When online, it is merged with the
// account copy (newer change wins per item; study days and answer counts are kept
// from both) and saved back. Batched: at most one save every 2 minutes, plus when
// the page is hidden or the phone comes back online.
const SYNC_KEYS = ['settings', 'progress', 'milestones', 'setup', 'plan', 'mocks', 'group', 'feedback', 'updatedAt'];
function syncable(s) { const o = { schema: s.schema }; for (const k of SYNC_KEYS) o[k] = s[k]; return o; }

function statsOf(s) {
  // Question right/wrong counts only. Word cards and work lessons are left out.
  const q = {};
  for (const [id, r] of Object.entries(s.progress.items || {})) {
    if (r.srs || !(r.correct || r.wrong) || !r.subject) continue;
    q[id.replace(/[.~*/[\]]/g, '_')] = { c: r.correct || 0, w: r.wrong || 0 };
  }
  return q;
}

export async function syncNow() {
  if (!user || !db || syncing) return false;
  if (!navigator.onLine) { syncError = 'offline'; emit(); return false; }
  syncing = true; syncError = null; emit();
  try {
    const ref = fb.doc(db, 'users', user.uid);
    const snap = await fb.getDoc(ref);
    let local = store.getState();
    if (snap.exists()) {
      const remote = JSON.parse(snap.data().state || '{}');
      if (remote.progress) { store.replaceState(store.mergeStates(local, { ...local, ...remote })); local = store.getState(); }
    }
    const now = Date.now();
    await fb.setDoc(ref, { state: JSON.stringify(syncable(local)), updatedAt: now, schema: local.schema });
    await fb.setDoc(fb.doc(db, 'stats', user.uid), { q: statsOf(local), updatedAt: now });
    // Launch measures and feedback need newer rules; until the owner pastes them these fail quietly.
    fb.setDoc(fb.doc(db, 'measures', user.uid), { m: JSON.stringify(measuresOf(local, store.today())), updatedAt: now }).catch(() => {});
    sendPendingFeedback().catch(() => {});
    lastSync = now; dirty = false;
    return true;
  } catch (e) {
    syncError = errCode(e); return false;
  } finally { syncing = false; emit(); }
}

let dirty = false, timer = null, autoOn = false;
function schedule() {
  dirty = true;
  if (timer) return;
  const wait = Math.max(5000, 2 * 60000 - (Date.now() - (lastSync || 0)));
  timer = setTimeout(() => { timer = null; if (dirty) syncNow(); }, wait);
}
function startAutoSync() {
  store.setSyncAdapter({ push: async () => schedule(), pull: async () => null });
  if (autoOn) return;
  autoOn = true;
  window.addEventListener('online', () => { if (user) syncNow(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && dirty && user) syncNow(); });
}

// ---------- Privacy: delete everything ----------
export async function deleteAccount() {
  if (!user) return 'no-user';
  try {
    await fb.deleteDoc(fb.doc(db, 'users', user.uid));
    await fb.deleteDoc(fb.doc(db, 'stats', user.uid));
    await fb.deleteDoc(fb.doc(db, 'measures', user.uid)).catch(() => {});
    await fb.deleteUser(user);
    return null;
  } catch (e) { return errCode(e); }
}

export async function cloudCopy() {
  if (!user) return null;
  const snap = await fb.getDoc(fb.doc(db, 'users', user.uid));
  return snap.exists() ? JSON.parse(snap.data().state) : null;
}

// ---------- Mistake reports (no account needed) ----------
const REPORT_KINDS = ['answer', 'japanese', 'nepali', 'other'];
export async function sendReport(r) {
  if (!CONFIG || !navigator.onLine) return false;
  try {
    await init();
    await fb.addDoc(fb.collection(db, 'reports'), {
      qid: String(r.qid).replace(/[^A-Za-z0-9:_-]/g, '_').slice(0, 100), kind: REPORT_KINDS.includes(r.kind) ? r.kind : 'other', text: String(r.text || '').slice(0, 1000),
      lang: String(r.lang || '').slice(0, 5), createdAt: Date.now(), appVersion: String(window.APP_VERSION || '')
    });
    return true;
  } catch { return false; }
}

// ---------- Feedback (3 questions after the 5th session; no account needed) ----------
export async function sendPendingFeedback() {
  const f = store.getState().feedback;
  if (!CONFIG || !navigator.onLine || !f || !f.answeredAt || f.sent) return false;
  try {
    await init();
    await fb.addDoc(fb.collection(db, 'feedback'), {
      ease: Number(f.ease) || 0, helped: String(f.helped || '').slice(0, 20), better: String(f.better || '').slice(0, 500),
      sessions: Number(f.sessions) || 0, lang: String(store.getState().settings.lang || '').slice(0, 5),
      createdAt: Date.now(), appVersion: String(window.APP_VERSION || '')
    });
    store.setPart('feedback', { ...store.getState().feedback, sent: true });
    return true;
  } catch { return false; }
}

// ---------- Admin (the rules allow this only for admins) ----------
export async function adminData() {
  const [reports, stats, pub] = await Promise.all([
    fb.getDocs(fb.query(fb.collection(db, 'reports'), fb.orderBy('createdAt', 'desc'), fb.limit(200))),
    fb.getDocs(fb.collection(db, 'stats')),
    fb.getDoc(fb.doc(db, 'public', 'content'))
  ]);
  // Newer collections: if the rules are not updated yet, show the rest of the page anyway.
  const safe = (pr) => pr.then((x) => x.docs.map((d) => ({ id: d.id, ...d.data() }))).catch(() => null);
  const [measures, feedback] = await Promise.all([
    safe(fb.getDocs(fb.collection(db, 'measures'))),
    safe(fb.getDocs(fb.query(fb.collection(db, 'feedback'), fb.orderBy('createdAt', 'desc'), fb.limit(200))))
  ]);
  return {
    measures: measures && measures.map((d) => { try { return JSON.parse(d.m); } catch { return null; } }).filter(Boolean),
    feedback,
    reports: reports.docs.map((d) => ({ id: d.id, ...d.data() })),
    stats: stats.docs.map((d) => d.data().q || {}),
    content: pub.exists() ? pub.data() : { status: {}, items: [] }
  };
}
export async function adminSaveContent(content) {
  await fb.setDoc(fb.doc(db, 'public', 'content'), { status: content.status || {}, items: content.items || [], updatedAt: Date.now() });
}
export async function adminDeleteReport(id) { await fb.deleteDoc(fb.doc(db, 'reports', id)); }

// Public content changes, read without the Firebase library (one small request).
export async function fetchPublicContent() {
  if (!CONFIG) return null;
  const base = EMULATOR ? `http://127.0.0.1:8080/v1` : 'https://firestore.googleapis.com/v1';
  // List the small public collection (an empty list is a normal answer, not an error).
  const url = `${base}/projects/${CONFIG.projectId}/databases/(default)/documents/public`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const list = await res.json();
    const j = (list.documents || []).find((d) => d.name.endsWith('/public/content'));
    if (!j) return { status: {}, items: [] };
    const f = j.fields || {};
    const status = Object.fromEntries(Object.entries(f.status?.mapValue?.fields || {}).map(([k, v]) => [k, v.stringValue]));
    const items = (f.items?.arrayValue?.values || []).map((v) => { try { return JSON.parse(v.stringValue); } catch { return null; } }).filter(Boolean);
    return { status, items };
  } catch { return null; }
}
