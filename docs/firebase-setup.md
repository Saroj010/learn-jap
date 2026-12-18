# Switching on accounts (owner steps)

Free Spark plan, no card. The website keeps working with no account; these steps only switch accounts on.

1. https://console.firebase.google.com → **Add project** → `learn-jap` (Google Analytics can be off).
2. **Build → Authentication → Get started** → enable **Email/Password** and **Google**.
3. **Authentication → Settings → Authorized domains** → add `saroj010.github.io`.
4. **Build → Firestore Database → Create database** → location **asia-northeast1 (Tokyo)** → **production mode**.
5. **Project settings → Your apps → </>** → register the web app → send the `firebaseConfig` block to Claude (it goes into `js/firebase-config.js`; it is public by design).
6. **Firestore → Rules** → paste the whole of `firestore.rules` from the repo → **Publish**.
7. Make yourself admin: sign up on the website (Settings → Account), then in **Authentication → Users** copy your **User UID**.
   In **Firestore → Data** → **Start collection** `admins` → Document ID = your UID → field `role` (string) = `owner` → Save.
   Then open Settings → Account → **Admin page**.

Nobody can make themselves admin from the website: the rules refuse every write to `admins`.
