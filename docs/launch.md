# Launch guide (owner)

Plain steps for releasing, backing up, undoing, and a first 30-day test with 20 learners.
Everything here is free. Anything that costs money is marked **(paid: ask first)**.

## 1. Release an update

1. Make the change (or ask Claude to).
2. Bump the version in two places: `VERSION` in `sw.js` and `APP_VERSION` in `index.html`.
   Phones only fetch new files when this changes.
3. Run the phone tests (`node tests/<name>-test.mjs` from the repo root, see each file's first line).
4. Push to `main`. GitHub Pages publishes in about 1 minute
   (check **Actions** on GitHub: the newest run should be green).
5. Learners get the update the next time they open the app with internet. Nothing else to do.

If the update changes `firestore.rules`, also paste the new rules in the Firebase console
(**Firestore → Rules → Publish**), see `docs/firebase-setup.md`.

## 2. Undo a bad release

- **Fastest:** ask Claude "undo the last release". It runs `git revert` on the bad commit and pushes.
- **By yourself on GitHub:** open the bad commit → **Revert** → merge the pull request it makes.
- Bump the version again in the undo (step 1.2) so phones replace the bad files at once.
- Saved progress is not touched by a code undo: it lives on each phone and in each learner's account.

## 3. Backups

| What | Where it lives | How it is backed up |
|---|---|---|
| App code and content files | GitHub | Every change is kept in the history. Nothing to do. |
| Review status, items added on the admin page, reports, feedback, measures | Firestore | **Admin page → Backup → Download backup**, once a week. Keep the files in Google Drive. |
| Each learner's progress | Their phone (+ their account if signed in) | Learners can use **Settings → Privacy → Download my data**. |

- **Undo a wrong review change:** Admin page → Backup → choose an older backup file → **Put back review status**.
- Automatic daily Firestore exports need the Blaze plan **(paid: ask first)**. Not needed for 20 learners.

## 4. Before the 20-learner test (week 0)

- [ ] Paste the v0.11.0 rules (adds measures and feedback): `docs/firebase-setup.md`.
- [ ] Check `saroj010.github.io` is in **Authentication → Settings → Authorized domains**.
- [ ] Go through the open **NEEDS CHECK** notes on reviewed items (admin page) and in `data/exam-settings.json`
      (exam minutes, the 4/6 split).
- [ ] Ask one Nepali speaker to read the menus and the front page once (no Nepali text is native-reviewed yet).
- [ ] Ask learners to **sign in** (Google or email). Measures are only counted for signed-in learners.
- [ ] A custom web address is not needed for the test. A domain costs money **(paid: ask first)**.

## 5. The 30-day plan

| Day | What you do | What you look at (admin page) |
|---|---|---|
| 0 | Send the invite message (below) to 20 caregivers: mixed N4–N2, at least 5 who work nights. | — |
| 1–3 | Answer questions. Help anyone stuck at sign-in. | **Measure 1:** how many finished a first session. |
| 7 | Short message: "How is it going?" Fix the most reported mistakes. | **Measure 3:** sessions per week. Reports. |
| 10–14 | Read the 3-question feedback (arrives after each learner's 5th session). | Feedback, hardest questions. |
| 14 | Decide the top 3 fixes with Claude. Release them (section 1). | **Measure 2:** came back 7+ days after starting. |
| 21 | Second short message. Add questions for the subjects with the most wrong answers. | Hardest questions. |
| 28–30 | Compare with the targets below. Decide: wider launch, or another 30 days. | **Measure 4:** accuracy by group, first 2 weeks vs last 2 weeks. |

**Targets (our suggestion, change them if you like):**
1. 16 of 20 finish a first session.
2. 10 of 20 come back 7 or more days after starting.
3. On average 3 sessions per week.
4. Accuracy goes up in at least 6 of the 11 subject groups.

These are a guide for the test, not a promise about exam results.

### Invite message (Nepali draft, NEEDS CHECK by a Nepali reader)

> नमस्ते! जापानमा काम गर्ने नेपाली केयरगिभरका लागि **Learn Jap** भन्ने निःशुल्क अध्ययन एप परीक्षण गर्दैछौँ।
> दिनको १०–२० मिनेट पढेर कइगो फुकुशिशी परीक्षाको तयारी र कामको जापानी सिक्न सकिन्छ।
> ३० दिन प्रयोग गरेर आफ्नो राय दिन सक्नुहुन्छ? लिंक: https://saroj010.github.io/learn-jap/
> पहिलो पटक खोल्दा "अहिले ३ प्रश्न गरेर हेर्नुहोस्" थिच्नुहोस्। अनि **सेटिङ → खाता** मा Google बाट साइन इन गर्नुहोस्।
> बासिन्दाको नाम वा स्वास्थ्य विवरण कहिल्यै नलेख्नुहोस्। धन्यवाद!

## 6. What learners' data the owner can and cannot see

- Can see: which questions many learners get wrong (counts), study counts per signed-in learner
  (sessions, right answers per group, no names), mistake reports, 3-question feedback.
- Cannot see: anyone's email on the admin page, anyone's full progress, anything from learners who do not sign in.
