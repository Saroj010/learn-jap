// Security rules test (Firestore emulator). Run: npm run test:rules (see tests/README-firebase.md)
// Needs FIRESTORE_EMULATOR_HOST, started by `firebase emulators:exec`.
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { doc, getDoc, setDoc, deleteDoc, collection, getDocs, addDoc } from 'firebase/firestore';

const env = await initializeTestEnvironment({ projectId: 'demo-learnjap', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
let fails = 0;
const ok = async (p, m) => { try { await p; console.log('PASS ' + m); } catch (e) { console.log('FAIL ' + m + ' ' + e.message); fails++; } };
const state = (x) => ({ state: JSON.stringify({ progress: { items: x } }), updatedAt: Date.now(), schema: 1 });

await env.withSecurityRulesDisabled(async (c) => {
  await setDoc(doc(c.firestore(), 'admins/owner'), { role: 'owner' });
  await setDoc(doc(c.firestore(), 'users/bob'), state({ q1: { correct: 1 } }));
  await setDoc(doc(c.firestore(), 'stats/bob'), { q: { q1: { c: 1, w: 0 } }, updatedAt: 1 });
  await setDoc(doc(c.firestore(), 'reports/r1'), { qid: 'q1', kind: 'fact', text: 'typo', lang: 'ne', createdAt: 1, appVersion: '0.9.0' });
});
const alice = env.authenticatedContext('alice').firestore();
const bob = env.authenticatedContext('bob').firestore();
const owner = env.authenticatedContext('owner').firestore();
const anon = env.unauthenticatedContext().firestore();

console.log('— One learner can never see another learner\'s data');
await ok(assertSucceeds(setDoc(doc(alice, 'users/alice'), state({ q2: { correct: 2 } }))), 'Alice saves her own progress');
await ok(assertSucceeds(getDoc(doc(alice, 'users/alice'))), 'Alice reads her own progress');
await ok(assertFails(getDoc(doc(alice, 'users/bob'))), 'Alice cannot read Bob\'s progress');
await ok(assertFails(setDoc(doc(alice, 'users/bob'), state({}))), 'Alice cannot overwrite Bob\'s progress');
await ok(assertFails(deleteDoc(doc(alice, 'users/bob'))), 'Alice cannot delete Bob\'s progress');
await ok(assertFails(getDocs(collection(alice, 'users'))), 'Alice cannot list all learners');
await ok(assertFails(getDoc(doc(alice, 'stats/bob'))), 'Alice cannot read Bob\'s question stats');
await ok(assertFails(getDocs(collection(alice, 'stats'))), 'Alice cannot list stats');
await ok(assertFails(getDoc(doc(anon, 'users/bob'))), 'Someone not signed in cannot read any progress');
await ok(assertFails(setDoc(doc(alice, 'users/alice'), { ...state({}), email: 'x@y.z', visa: 'x' })), 'Extra fields (e.g. visa) are refused');
await ok(assertSucceeds(deleteDoc(doc(bob, 'users/bob'))), 'Bob can delete his own data');

console.log('— Only the owner can open admin data');
await ok(assertFails(getDocs(collection(alice, 'reports'))), 'A learner cannot read mistake reports');
await ok(assertFails(getDoc(doc(anon, 'reports/r1'))), 'Someone not signed in cannot read reports');
await ok(assertSucceeds(getDocs(collection(owner, 'reports'))), 'Owner reads mistake reports');
await ok(assertSucceeds(getDocs(collection(owner, 'stats'))), 'Owner reads question stats (counts only)');
await ok(assertFails(getDoc(doc(owner, 'users/alice'))), 'Even the owner cannot read a learner\'s full progress');
await ok(assertFails(setDoc(doc(alice, 'public/content'), { status: { q1: 'reviewed' } })), 'A learner cannot mark content reviewed');
await ok(assertSucceeds(setDoc(doc(owner, 'public/content'), { status: { q1: 'reviewed' }, items: [], updatedAt: 1 })), 'Owner marks content reviewed');
await ok(assertSucceeds(getDoc(doc(anon, 'public/content'))), 'Everyone can read public content');
await ok(assertFails(setDoc(doc(alice, 'admins/alice'), { role: 'owner' })), 'Nobody can make themselves admin');
await ok(assertFails(getDoc(doc(alice, 'admins/owner'))), 'A learner cannot see who is admin');

console.log('— Launch measures and feedback');
const M = { m: JSON.stringify({ sessions: 3 }), updatedAt: 1 };
await ok(assertSucceeds(setDoc(doc(alice, 'measures/alice'), M)), 'Alice saves her own measures (counts only)');
await ok(assertFails(setDoc(doc(alice, 'measures/bob'), M)), 'Alice cannot write Bob\'s measures');
await ok(assertFails(getDocs(collection(alice, 'measures'))), 'A learner cannot list measures');
await ok(assertFails(setDoc(doc(alice, 'measures/alice'), { ...M, email: 'a@b.c' })), 'Measures cannot carry extra personal fields');
await ok(assertFails(setDoc(doc(anon, 'measures/x'), M)), 'Someone not signed in cannot write measures');
await ok(assertSucceeds(getDocs(collection(owner, 'measures'))), 'Owner reads measures');
const F = { ease: 4, helped: 'words', better: 'More questions', sessions: 5, lang: 'ne', createdAt: Date.now(), appVersion: '0.11.0' };
await ok(assertSucceeds(addDoc(collection(anon, 'feedback'), F)), 'Anyone can send feedback (no account needed)');
await ok(assertFails(addDoc(collection(anon, 'feedback'), { ...F, ease: 9 })), 'Feedback score must be 0 to 5');
await ok(assertFails(addDoc(collection(anon, 'feedback'), { ...F, better: 'x'.repeat(501) })), 'Very long feedback is refused');
await ok(assertFails(addDoc(collection(anon, 'feedback'), { ...F, name: 'Ram' })), 'Feedback cannot carry extra personal fields');
await ok(assertFails(getDocs(collection(alice, 'feedback'))), 'A learner cannot read feedback');
await ok(assertSucceeds(getDocs(collection(owner, 'feedback'))), 'Owner reads feedback');

console.log('— Mistake reports');
const R = { qid: 'q-38-001', kind: 'answer', text: 'Wrong option', lang: 'ne', createdAt: Date.now(), appVersion: '0.12.2' };
await ok(assertSucceeds(addDoc(collection(anon, 'reports'), R)), 'Anyone can send a report (no account needed)');
await ok(assertFails(addDoc(collection(anon, 'reports'), { ...R, createdAt: 1 })), 'Spam guard: a back-dated report is refused');
await ok(assertFails(addDoc(collection(anon, 'reports'), { ...R, createdAt: Date.now() + 3600000 })), 'Spam guard: a future-dated report is refused');
await ok(assertFails(addDoc(collection(anon, 'reports'), { ...R, kind: 'buy-now' })), 'Spam guard: unknown report kinds are refused');
await ok(assertFails(addDoc(collection(anon, 'reports'), { ...R, qid: '<a href=x>win</a>' })), 'Spam guard: links or HTML as question id are refused');
await ok(assertFails(addDoc(collection(anon, 'feedback'), { ...F, helped: 'casino' })), 'Spam guard: unknown feedback choice is refused');
await ok(assertFails(addDoc(collection(anon, 'feedback'), { ...F, createdAt: 5 })), 'Spam guard: back-dated feedback is refused');
await ok(assertFails(addDoc(collection(anon, 'reports'), { ...R, text: 'x'.repeat(1001) })), 'Very long reports are refused');
await ok(assertFails(addDoc(collection(anon, 'reports'), { ...R, email: 'a@b.c' })), 'Reports cannot carry extra personal fields');

await env.cleanup();
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
