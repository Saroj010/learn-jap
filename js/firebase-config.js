// Firebase web config (from Firebase console → Project settings → Your apps).
// These values are public by design; security comes from firestore.rules.
// Set to null to switch accounts off: the app then works fully without accounts.
export const firebaseConfig = {
  apiKey: 'AIzaSyDM2iK2eZpblTP4G7BYurKo0Oob_AEVFv0',
  authDomain: 'learn-jap-15ba2.firebaseapp.com',
  projectId: 'learn-jap-15ba2',
  storageBucket: 'learn-jap-15ba2.firebasestorage.app',
  messagingSenderId: '44217475952',
  appId: '1:44217475952:web:752e8558db6634dcd025b5'
};

// Local testing only: on localhost with ?emulator=1 the app talks to the Firebase emulators.
const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
if (local && new URLSearchParams(location.search).get('emulator') === '1') sessionStorage.setItem('learnjap.emulator', '1');
export const EMULATOR = local && sessionStorage.getItem('learnjap.emulator') === '1';
export const emulatorConfig = { apiKey: 'demo-key', authDomain: 'localhost', projectId: 'demo-learnjap', appId: 'demo-app' };
