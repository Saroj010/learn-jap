// Firebase web config (from Firebase console → Project settings → Your apps).
// These values are public by design; security comes from firestore.rules.
// Leave as null until the project exists: the app then works fully without accounts.
export const firebaseConfig = null;

// Local testing only: on localhost with ?emulator=1 the app talks to the Firebase emulators.
const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
if (local && new URLSearchParams(location.search).get('emulator') === '1') sessionStorage.setItem('learnjap.emulator', '1');
export const EMULATOR = local && sessionStorage.getItem('learnjap.emulator') === '1';
export const emulatorConfig = { apiKey: 'demo-key', authDomain: 'localhost', projectId: 'demo-learnjap', appId: 'demo-app' };
