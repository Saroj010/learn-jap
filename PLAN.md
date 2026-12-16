# Learn Jap — build plan

Status: owner answered the open questions on 16 Dec 2026; building step 1 (Prompt 3).
Written 16 Dec 2026. Follows `CLAUDE.md` and the owner's step-by-step guideline.

## 0. Where we are now

- **Done (Prompt 1):** `CLAUDE.md` brief.
- **Already built (foundation, live at https://saroj010.github.io/learn-jap/):** phone layout with a
  bottom menu, Nepali/English menus, furigana setting (all / hard / off), 3 text sizes, offline use,
  progress saved on the phone, one exam settings file, a glossary file, and the draft/reviewed content
  rule. This covers part of Prompt 3. The rest of Prompt 3 is in step 1 below.

## 1. Pages and how a learner moves between them

Bottom menu on phones (5 large buttons, thumb reach), side menu on computers.
Settings opens from a gear at the top right, so the bottom menu stays at 5.

| Page | What the learner does there |
|---|---|
| **Home** | One large **Start today** button, days until the exam, this week's goal. Nothing else competes. |
| ↳ **Today's session** | Opened by Start today: due reviews → a 1-minute care-home scene + one exam idea in Nepali → 3–5 exam questions → result screen ("what improved, what returns tomorrow"), then stop. |
| ↳ **First visit setup** | Only once: exam year, Japanese level, study days per week, minutes per day, then a 15-question check. Builds the study plan. |
| **Learn** | Word and kanji cards by subject, with spaced review (Again / Hard / Good / Easy). |
| **Exam practice** | Choose a subject, a Part (A/B/C) or "my weak areas". Five-option questions in Japanese. Later: mock exam. |
| **Work Japanese** | Real situations: handover, care records, 声かけ, reporting to a nurse, families and phone calls. |
| **My progress** | Map of the 11 subject groups (not started / learning / strong), minutes, words remembered, weekly goal, key exam dates. |
| **Settings** | Language, furigana level, text size, dark mode, night-shift and rest days, backup / account. |

Movement: Home → Start today → session → result → back to Home. Any page can be reached in one tap
from the bottom menu. The back button always works, and leaving halfway loses nothing.

## 2. First version: the smallest site that helps a learner study daily

**In the first version (guideline Prompts 3–6, then test with 5 caregivers):**

1. Full page structure and style, with 2 Home designs for you to choose from (Prompt 3)
2. Word and kanji trainer with spaced review, 30 draft sample words (Prompt 4)
3. Today's session: first-visit setup, 15-question check, daily session in 5 / 10 / 20 minute versions (Prompt 5)
4. Exam practice by subject, with tap-a-word help, Nepali explanations, "Report a mistake" and spreadsheet import (Prompt 6)
5. A simple 11-group map on My progress (enough to warn about a zero group)

**Left for later:**

- Full mock exam with timer and Part scores (Prompt 7)
- Full Work Japanese section: listening, role-play, dialect pack (Prompt 8; the first version shows 2–3 sample scenes only)
- Motivation extras: milestones, study groups, reminders, weekly summary (Prompt 9)
- Accounts and sync, admin page, privacy page (Prompt 10). Until then, progress stays on the phone and a backup file can be downloaded.
- Recorded audio (the first version uses the phone's own Japanese voice, which is free)
- Japanese-language menus, analytics, custom domain

## 3. How content and progress are stored

**Learning content = data files, never inside code.** You can add more without touching code.

| File | Holds |
|---|---|
| `data/exam-settings.json` | All exam rules, dates and links (the only place) |
| `data/glossary.json` | One Nepali word per care term (Japanese → Nepali → English) |
| `data/content/words/<subject>.json` | Word cards: word, furigana, Nepali, example sentence + Nepali, subject, level, source, status |
| `data/content/lessons/*.json` | Care-home scenes + one exam idea |
| `data/content/questions/<subject>.json` | Questions: `official` (exact original wording + exam number and question number) or `practice` (labelled "practice question") |
| `data/content/index.json` | List of all content files |
| `tools/import-questions` | Turns a spreadsheet (CSV from Excel or Google Sheets) into question files |

Every item has `subject`, `level`, `source`, `status: draft | reviewed`. Only reviewed items reach
learners. `?preview=draft` shows drafts to reviewers.

**Progress = on the phone first, synced later.**

- Each answer is saved straight away, so closing the page loses nothing.
- Card review schedule, answers, tapped words, session in progress, weekly goal and settings are stored on the phone.
  I'll move from simple browser storage to IndexedDB (the phone's built-in database) when the answer log grows. It's free and works offline.
- Every record has a time stamp, so when accounts come (Prompt 10), two phones can merge: the newer change wins. The hook for this is already built in `js/storage.js`.

## 4. Tools, why, and monthly cost

| Need | Tool | Why |
|---|---|---|
| Website | Plain HTML, CSS and JavaScript, no build step | Fast on cheap Android phones, nothing to install, easy to host |
| Hosting now | GitHub Pages | Free, already live, updates from GitHub |
| Hosting at accounts step | Firebase Hosting | GitHub says Pages should not be used for passwords or paid services. We move when accounts arrive (your plan) |
| Accounts + sync | Firebase Authentication (email, Google) + Cloud Firestore | Popular, free tier, works offline |
| Audio | The phone's built-in Japanese voice | Free; can be swapped for recordings later |
| Offline | Service worker (already built) | Free, part of the browser |
| Fonts | The phone's own Nepali and Japanese fonts (Noto on Android) | No download, so it works offline and stays fast |

**Monthly cost estimate**

| | 100 learners | 5,000 learners |
|---|---|---|
| GitHub Pages / Firebase Hosting | $0 | $0 (assuming about 1 MB per learner per month after install; Pages allows 100 GB a month, Firebase Hosting 360 MB a day) **NEEDS CHECK** once real audio exists |
| Firebase Authentication | $0 | $0 (free up to 50,000 monthly active users) |
| Cloud Firestore | $0 | **$0 if sync is batched**: about 3 writes per learner per day gives 15,000 a day, under the free 20,000. Reads stay under the free 50,000 a day. Unbatched sync would go over the limit and need the paid Blaze plan |
| Admin statistics ("which questions most learners get wrong") | $0 | Can stay $0 if counted in the admin page. Automatic server jobs (Cloud Functions) need the paid Blaze plan, **ask owner first** |
| Custom domain (optional) | about $10–15 a year **NEEDS CHECK** | same |

Nothing that costs money will be turned on without asking you first.
Sources: [Firebase pricing](https://firebase.google.com/pricing), [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) (both checked 16 Dec 2026).

## 5. Build order, each with a "finished when" check

| Step | Guideline | Build | Finished when |
|---|---|---|---|
| 1 | Prompt 3 | 2 Home designs, then 6 pages, side menu on computers, dark mode, Nepali + Japanese fonts with room for furigana | Nepali, kanji and furigana are all easy to read on a phone (tested at phone size, light and dark, largest text) |
| 2 | Prompt 4 | Word/kanji trainer, 4 practice types, spaced review, 5–15 new words a day, gentle backlog, phone voice; 30 draft words (body care, dementia, care insurance) with a list of the ones I'm unsure about | A word marked "Again" comes back, and one marked "Easy" stays away for days (automated test with a fake clock) |
| 3 | Prompt 5 | Start today: setup, 15-question check, study plan to exam date, daily session in 5 / 10 / 20 minutes, quiet catch-up after missed days | A full session takes 10 minutes, and closing the page halfway loses nothing |
| 4 | Prompt 6 | Exam practice, tap-a-word, Nepali explanations for every option, key exam wording (最も適切なもの, 必ず, すべて), "fact or Japanese?" question, wrong answers return until right on 2 different days, report a mistake, spreadsheet import, 10 draft practice questions | **Pause: show to 5 Nepali caregivers**, then fix what confused them |
| 5 | Prompt 7 | Mock exam: morning/afternoon, standard or extended time with full furigana, one-Part and 25-question versions, results by Part and 11 groups, practice target 75/125 | A test learner with a zero in one group sees the warning |
| 6 | Prompt 8 | Work Japanese situations with listening, role-play, model answer and checklist; never asks for real resident data | A working caregiver uses a phrase on their next shift |
| 7 | Prompt 9 | My progress map, weekly goal with night-shift and rest days, milestones, optional group of 5 (no ranking), reminders, weekly summary, exam dates from settings file | A learner who missed 4 days feels invited back, not scolded |
| 8 | Prompt 10 | Move to Firebase Hosting; optional account (email/Google) that keeps existing progress; download 7 days ahead; admin page; privacy page (ne/ja/en), download or delete my data | Study in flight mode, and the answers appear on a second device later; one learner can never read another's data (tested) |
| 9 | Prompt 11 | Strict tester review, list ordered by harm, then fixes | No draft visible to learners, every scoring test correct |
| 10 | Prompt 12 | Launch: front page in Nepali, update/backup/undo steps, speed on cheap Android, 4 simple measures, 3-question feedback form, 30-day plan | 20 learners have an account and we know how many returned in week 2 |

Content batches (the guideline's content prompt, 10 items at a time) run alongside, from step 2 onward.

## 6. Exam facts to add to the settings file in step 1 (from your guideline, NEEDS CHECK against the exam centre)

- Pass mark at the 38th exam: 64 / 125
- Application period for the 39th exam closed 2 Sep 2026 (MHLW page confirms: online until 2 Sep 2026 23:59)
- A passed Part stays valid until the end of the second year after that exam
- Practice target for mocks: 75 / 125 (our own target, not official)
- Link learners to the ministry page about the Specified Skilled Worker visa; no visa advice in the app

## 7. Owner's answers (16 Dec 2026)

1. **Reviewer:** the owner reviews content. Items stay `draft` until the owner marks them `reviewed`.
2. **Free or paid:** free while testing. (Ask again before anything paid; paid use would need a check of the exam centre's past-question rules and a move off GitHub Pages.)
3. **Target exam:** any year: 2027, 2028 or 2029. The learner picks their exam year in first-visit setup. The settings file will hold one entry per exam (dates, links), and the study plan counts down to the learner's chosen exam. Years with no official dates yet show "dates not announced" rather than a guessed date.
