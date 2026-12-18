# Rebuild vendor/firebase.js

```
mkdir /tmp/fb && cd /tmp/fb && npm init -y && npm i firebase@12 esbuild
cat > entry.js <<'X'
export { initializeApp } from 'firebase/app';
export { getAuth, initializeAuth, connectAuthEmulator, GoogleAuthProvider, signInWithPopup, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, onAuthStateChanged, signOut, deleteUser, indexedDBLocalPersistence, browserLocalPersistence, browserPopupRedirectResolver } from 'firebase/auth';
export { getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, deleteDoc, collection, getDocs, addDoc, query, limit, orderBy } from 'firebase/firestore/lite';
X
npx esbuild entry.js --bundle --format=esm --minify --legal-comments=eof --outfile=PATH/TO/learn-jap/vendor/firebase.js
```
