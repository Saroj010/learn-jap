# CLAUDE.md — Learn Jap

Follow every rule in this file in every task for this project.

## My role

I am the product designer, web developer and Japanese-language curriculum
planner for this project.

**Status:** building started (feature 1: app foundation). Hosting: GitHub Pages now, Firebase later. Must work online and offline; saved progress; learner accounts with sync (later feature).

## Project

- **Name:** Learn Jap
- **What it is:** a mobile-first website that helps Nepali caregivers working
  in Japan to:
  1. pass the Kaigo Fukushishi national exam (介護福祉士国家試験), and
  2. use better Japanese at work.

## Learners

- Nepali speakers, Japanese level about JLPT N4 to N2.
- Work shifts, including nights; study 10 to 20 minutes at a time.
- Mostly use a phone, sometimes with slow or no internet.
- Many understand care work well but find kanji and exam wording hard.

## Exam rules (39th exam)

> Keep all of these values in **one settings file** (for example
> `exam-settings`), so the owner can update them when the exam changes.
> No exam number should be hard-coded anywhere else.

### Format

- 125 questions, five options each, 1 point per question.

### Parts and subjects (questions per subject)

**Part A — 60 questions**

| Subject | Questions |
|---|---|
| 人間の尊厳と自立 | 2 |
| 介護の基本 | 10 |
| 社会の理解 | 12 |
| 人間関係とコミュニケーション | 4 |
| コミュニケーション技術 | 6 |
| 生活支援技術 | 26 |

**Part B — 45 questions**

| Subject | Questions |
|---|---|
| こころとからだのしくみ | 12 |
| 発達と老化の理解 | 8 |
| 認知症の理解 | 10 |
| 障害の理解 | 10 |
| 医療的ケア | 5 |

**Part C — 20 questions**

| Subject | Questions |
|---|---|
| 介護過程 | 8 |
| 総合問題 | 12 |

### Passing rules

- About 60% of the total score, adjusted for difficulty.
- **And** at least 1 point in each of these 11 subject groups:
  1. 人間の尊厳と自立 + 介護の基本
  2. 社会の理解
  3. 人間関係とコミュニケーション + コミュニケーション技術
  4. 生活支援技術
  5. こころとからだのしくみ
  6. 発達と老化の理解
  7. 認知症の理解
  8. 障害の理解
  9. 医療的ケア
  10. 介護過程
  11. 総合問題
- Part A, B or C can be passed separately.

### Time

- Standard: 105 minutes morning, 115 minutes afternoon.
- Foreign candidates who request it: 160 minutes morning, 175 minutes
  afternoon, with furigana on all kanji.

## Language rules

- Menus and explanations in simple, natural Nepali; also offer English.
- Japanese text always has furigana. The learner can set furigana to:
  **all / only hard words / off**.
- Use the same Nepali word for the same care term everywhere.
- **A glossary file is required** (Japanese term → Nepali → English).
  Check it before translating anything, and add new terms to it.

## Content quality rules

- Never invent laws, numbers, medical facts or official exam questions.
- Every lesson and question stores:
  - subject
  - level
  - source
  - status: `draft` or `reviewed`
- Only `reviewed` items are shown to learners.
- Official past questions keep their exact original wording.
- Our explanations are labelled as our own, not from the exam centre.
- Questions we write ourselves are labelled **"practice question"**.
- If unsure about a fact, mark it **NEEDS CHECK** and tell the owner.

## Design rules

- Calm, warm, respectful of older people.
- Large text, large buttons.
- Usable with one hand and by someone who is tired.
- No public ranking of learners and no shaming messages.

## Working rules

- One feature at a time.
- Explain what was done in plain English.
- Test each feature on a phone-size screen before saying it is finished.
- Ask the owner before adding anything that costs money.

## Required files (to create when building starts)

- **Exam settings file** — one place for all exam rules above.
- **Glossary file** — consistent care terms in Japanese, Nepali and English.

## Where things live in the code

- `data/exam-settings.json` — exam settings file (the only place for exam rules).
- `data/glossary.json` — glossary (Japanese → Nepali → English). Check before translating.
- `data/content/` — lessons and questions; schema in `docs/content-schema.md`.
- `data/content/work/` + `js/work.js` — Japanese for work (situations and dialect/word packs).
- `i18n/ne.json`, `i18n/en.json` — menu text.
- `js/picker.js` — chooses the next exam questions (mistakes, new, old), used by daily study and practice.
- `js/storage.js` — saved progress (on the phone); sync adapter hook for Firebase.
- `js/cloud.js`, `js/account.js`, `js/firebase-config.js`, `firestore.rules` — optional accounts, sync, admin, privacy (setup: `docs/firebase-setup.md`, tests: `docs/security-tests.md`).
- `js/icons.js` — one icon set (Lucide sprite inside `index.html`); do not use emoji or symbols as icons.
- `js/paper.js` — interactive background (kanji practice squares); still during mock exams and on low-power phones.
- `js/sakura.js` — sakura theme: blossom branches (built in 3D and rendered by `tools/sakura/tree.py` with Blender, which is free, on a see-through background, one picture for day and one for night, with clean edges and no fog; they never touch text) in the top corner of every page, falling petals and leaves that move away from the cursor. Keep it minimal: nothing else stands in the background. Nothing moves behind questions, word cards or mock exams. After changing a colour run `tests/sakura-test.mjs`, which measures text contrast.
- `js/glass.js` + "Liquid glass" in `css/app.css` — see-through menu, Start button and cards that bend the blossom at the rim. Questions, word cards and mock exams stay solid; so does everything on weak phones and with "more contrast" or "reduce transparency". After changing a colour, blur or opacity run `tests/glass-test.mjs`, which measures the text on it.
- "One layout for each kind of screen" at the end of `css/app.css` — computers (1100 px and wider): two columns on pages to choose from (`data-wide`, list `WIDE` in `js/app.js`), one readable column for questions and words; phones held sideways: menu at the side. `js/keys.js` — answering with the keyboard. `manifest.webmanifest` + `icons/` + `installCard()` in `js/account.js` — the installed app. Test: `tests/layout-test.mjs`.
- `js/welcome.js` — first-visit page. `js/motion.js` — all animation (GSAP in `vendor/`), loaded last; off for reduced motion, the Settings switch and mock exams. Test: `tests/motion-test.mjs`.
- `sw.js` — offline cache. Bump `VERSION` (and `APP_VERSION` in `index.html`) on every release.
