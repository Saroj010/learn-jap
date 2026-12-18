# How accounts, privacy and the admin page were tested (Prompt 10)

All tests run against the official Firebase emulators (local copies of Firebase Auth and Firestore) with the real `firestore.rules`.

## 1. Security rules — `tests/rules-test.mjs` (24 checks, all pass)

**One learner can never see another learner's data**
- ✅ Alice saves her own progress
- ✅ Alice reads her own progress
- ✅ Alice cannot read Bob's progress
- ✅ Alice cannot overwrite Bob's progress
- ✅ Alice cannot delete Bob's progress
- ✅ Alice cannot list all learners
- ✅ Alice cannot read Bob's question stats
- ✅ Alice cannot list stats
- ✅ Someone not signed in cannot read any progress
- ✅ Extra fields (e.g. visa) are refused
- ✅ Bob can delete his own data

**Only the owner can open admin data**
- ✅ A learner cannot read mistake reports
- ✅ Someone not signed in cannot read reports
- ✅ Owner reads mistake reports
- ✅ Owner reads question stats (counts only)
- ✅ Even the owner cannot read a learner's full progress
- ✅ A learner cannot mark content reviewed
- ✅ Owner marks content reviewed
- ✅ Everyone can read public content
- ✅ Nobody can make themselves admin
- ✅ A learner cannot see who is admin

**Mistake reports**
- ✅ Anyone can send a report (no account needed)
- ✅ Very long reports are refused
- ✅ Reports cannot carry extra personal fields

## 2. Two phones, flight mode, admin and privacy in the browser — `tests/sync-test.mjs` (all pass)

Two phone-size browsers (Pixel 7) use the real website code with the emulators.

- ✅ phone A: studied without an account
- ✅ account created: progress made before signing up is saved to the account
- ✅ flight mode: told "saved on this phone, will sync later"
- ✅ flight mode: nothing sent while offline
- ✅ back online: offline answers synced by themselves
- ✅ phone B: answers made on phone A (also in flight mode) appear
- ✅ phone B: its own progress is kept after signing in
- ✅ phone A: gets phone B's answers on the next sync
- ✅ mistake report reaches the owner (no account needed)
- ✅ a learner cannot open the admin page
- ✅ owner sees mistake reports
- ✅ owner sees "questions most learners get wrong" (counts only)
- ✅ admin page shows no learner emails
- ✅ owner marks a question reviewed
- ✅ learners now see the reviewed question (and no drafts)
- ✅ privacy page in Nepali, Japanese and English
- ✅ download my data: phone copy and account copy
- ✅ delete my account: cloud data gone
- ✅ delete: phone data gone too
- ✅ no page errors 

## 3. Offline — `tests/offline-test.mjs`
With the service worker on: "Download the next 7 days of study", then flight mode: work lessons, practice, dialect packs and word review all open, and answers are saved on the phone.

## How to run
```
npm i -D firebase-tools firebase @firebase/rules-unit-testing   # once (needs Java for the Firestore emulator)
npx firebase emulators:exec --only firestore --project demo-learnjap "node tests/rules-test.mjs"
npx firebase emulators:exec --only auth,firestore --project demo-learnjap "node tests/sync-test.mjs"
node tests/offline-test.mjs
```

## Known limit
If the same question is answered on two phones while both are offline, the newer phone's count for that one question wins when they sync. Study days, minutes and daily answer totals are kept from both.
