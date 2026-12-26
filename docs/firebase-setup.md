# Switching on accounts (owner steps)

Free Spark plan, no card. The website keeps working with no account; these steps only switch accounts on.
Firebase has renamed some console menus. New name first, older name in brackets.

**Done already (checked 26 Dec 2026):** project `learn-jap-15ba2`, web app config (now in `js/firebase-config.js`),
Google sign-in on, email/password sign-in looks on, Firestore database created in production mode.
Please double-check that `saroj010.github.io` is in **Authorized domains** (step 3): I can't check that from outside.

1. https://console.firebase.google.com → **Add project** → `learn-jap`. ✓
2. **Security → Authentication** (older: Build → Authentication) → **Sign-in method** → enable **Email/Password** and **Google**. ✓
3. **Authentication → Settings → Authorized domains** → add `saroj010.github.io`.
4. **Databases & Storage → Firestore** (older: Build → Firestore Database) → create database, **asia-northeast1 (Tokyo)**, **production mode**. ✓
5. **Project settings → Your apps → </>** → web app config. ✓
6. **Rules:** in **Firestore → Rules**, delete everything in the box, paste the whole block below, then press **Publish**.
7. **Make yourself admin:** on the website open **Settings → Account** and make your account (or continue with Google).
   Then in **Authentication → Users**, copy your **User UID**.
   In **Firestore → Data**: **Start collection** → Collection ID `admins` → Document ID = paste your UID →
   add a field: name `role`, type `string`, value `owner` → **Save**.
   Back on the website, open **Settings → Account → Admin page**.

Nobody can make themselves admin from the website: the rules refuse every write to `admins`.

**Update for v0.11.0 (launch measures and feedback):** paste the rules below again (same way as step 6).
They add two collections: `measures` (counts and dates only, one per signed-in learner) and `feedback`
(the 3 questions after the 5th session). Until you paste them, the app works as before and the admin page
says the rules need updating.

## Rules to paste (step 6, updated for v0.11.0)

```
rules_version = '2';
// Learn Jap security rules. Paste into Firebase console → Firestore → Rules, or `firebase deploy --only firestore:rules`.
// - A learner can read and write only their own documents.
// - Only an admin (a document in /admins/{uid}, created by hand in the console) can read reports and statistics,
//   or change public content. Nobody can make themselves admin from the website.
service cloud.firestore {
  match /databases/{db}/documents {
    function signedIn() { return request.auth != null; }
    function isOwner(uid) { return signedIn() && request.auth.uid == uid; }
    function isAdmin() { return signedIn() && exists(/databases/$(db)/documents/admins/$(request.auth.uid)); }
    function only(keys) { return request.resource.data.keys().hasOnly(keys); }

    // One saved copy of each learner's progress.
    match /users/{uid} {
      allow get, delete: if isOwner(uid);
      allow create, update: if isOwner(uid) && only(['state', 'updatedAt', 'schema'])
        && request.resource.data.state is string && request.resource.data.state.size() < 800000;
    }

    // Per-question right/wrong counts only (no names, no email): used for "questions most learners get wrong".
    match /stats/{uid} {
      allow get, delete: if isOwner(uid);
      allow create, update: if isOwner(uid) && only(['q', 'updatedAt']) && request.resource.data.q is map;
      allow read: if isAdmin();
    }

    // "Report a mistake" notes. Anyone can send one (no account needed); only the admin can read them.
    match /reports/{id} {
      allow create: if only(['qid', 'kind', 'text', 'lang', 'createdAt', 'appVersion'])
        && request.resource.data.qid is string && request.resource.data.qid.size() <= 100
        && request.resource.data.kind is string && request.resource.data.kind.size() <= 20
        && request.resource.data.text is string && request.resource.data.text.size() <= 1000;
      allow read, delete: if isAdmin();
    }

    // Launch measures: counts and dates only (see js/measures.js). One document per signed-in learner.
    match /measures/{uid} {
      allow get, delete: if isOwner(uid);
      allow create, update: if isOwner(uid) && only(['m', 'updatedAt'])
        && request.resource.data.m is string && request.resource.data.m.size() < 4000;
      allow read: if isAdmin();
    }

    // 3-question feedback after the 5th session. Anyone can send one; only the admin can read them.
    match /feedback/{id} {
      allow create: if only(['ease', 'helped', 'better', 'sessions', 'lang', 'createdAt', 'appVersion'])
        && request.resource.data.ease is int && request.resource.data.ease >= 0 && request.resource.data.ease <= 5
        && request.resource.data.helped is string && request.resource.data.helped.size() <= 20
        && request.resource.data.better is string && request.resource.data.better.size() <= 500;
      allow read, delete: if isAdmin();
    }

    // Public content changes made on the admin page (status changes, added items). Everyone can read.
    match /public/{docId} {
      allow read: if true;
      allow write: if isAdmin();
    }

    // Admin list: a person can check only whether they themselves are admin. Created only in the console.
    match /admins/{uid} {
      allow get: if isOwner(uid);
      allow write: if false;
    }
  }
}
```
