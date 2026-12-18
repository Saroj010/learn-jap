# Content schema

Every lesson and question is one JSON file under `data/content/`, listed in
`data/content/index.json`. The app shows **only `status: "reviewed"`** items.
Reviewers can see drafts by opening the site with `?preview=draft`.

## Required on every item

| Field | Meaning |
|---|---|
| `id` | Unique, never changes (saved progress uses it) |
| `subject` | A subject id from `data/exam-settings.json` (e.g. `ninchisho`) |
| `level` | `N5`–`N1` |
| `source` | Where it comes from. Official past question: exam number, year and question number. Our own: "Our own practice question" |
| `status` | `draft` or `reviewed` |

Optional: `needsCheck` (list of things to verify), `reviewedBy`, `reviewedOn`.

## Japanese text and furigana

Write `[漢字|よみ]`, and `[漢字|よみ|h]` for hard words.
Furigana setting: **all** shows every reading, **hard** shows only `|h`, **off** shows none.

## Word set (`data/content/words/*.json`)

```json
{
  "id": "…", "type": "wordset", "subject": "seikatsu", "level": "N3", "source": "…", "status": "draft",
  "words": [ { "id": "w-ijo", "term": "ijo",
    "example": { "ja": "ベッドから[車椅子|くるまいす]へ[移乗|いじょう|h]します。", "ne": "…", "en": "…" },
    "audio": "optional/path.mp3" } ]
}
```

`term` points to an entry in `data/glossary.json`, so the word and its Nepali meaning live in one place.

## Lesson

```json
{
  "id": "…", "type": "lesson", "track": "work | exam",
  "subject": "commu", "level": "N4", "source": "…", "status": "draft",
  "title": { "ne": "…", "en": "…" }, "minutes": 5,
  "items": [ { "ja": "[今日|きょう]の…", "ne": "…", "en": "…" } ],
  "ourNote": { "ne": "…", "en": "…" }
}
```

## Question (`data/content/questions/*.json`)

```json
{
  "id": "…", "type": "question",
  "origin": "official | practice",
  "subject": "…", "level": "…", "source": "…", "status": "draft",
  "stem": "exact original wording for official questions",
  "options": ["1", "2", "3", "4", "5"], "answer": 2,
  "explanation": { "ne": "…", "en": "…", "label": "our explanation, not from the exam centre" }
}
```

Rules: official past questions keep their exact wording; questions we write are
labelled "practice question"; never invent laws, numbers or medical facts —
mark `needsCheck` and tell the owner.

## Extra question fields (Prompt 6)

| Field | Meaning |
|---|---|
| `optionNotes` | 5 notes `{ne, en}`: why each option is right or wrong (shown after answering) |
| `keyPhrase` | The Japanese phrase to remember, with furigana markup |
| `lesson` | Scene id this question belongs to (used in today's session) |
| `examNumber`, `questionNumber` | Required when `origin` is `official` |

A question file may hold one question or a list of questions.

## Importing questions from a spreadsheet

- Template: `tools/questions-template.csv` (one row per question, `answer` = 1–5).
- In the browser: open `/tools/import.html` on the site, choose the CSV, download the JSON, upload it to `data/content/questions/` and add it to `index.json`.
- Or on a computer: `node tools/import-questions.mjs my.csv batch-name`.
- Exam wording tips live in `data/exam-words.json`.

## Japanese for work (Prompt 8)

Files live in `data/content/work/` and are listed under `work` in `index.json`.

**Situation** (`type: "situation"`, `track: "work"`): `topic`, `order`, `minutes`, `title`, `intro`, `cast` (fictional names only),
`listen.lines[] {who, ja, ne, en}` (optional `listen.modelRecord`), optional `task {prompt, facts[] {ja, ne, en, important}, note}`,
`keyPhrases[] {ja, ne, en}`, `roleplay[] {prompt, options[] {ja, ok, why}}`, `produce {prompt, model, checklist[]}`.
Progress: `progress.items[id] = {status, used: [dates]}` ("I used this at work"). Learners' own writing is never saved.

**Word pack** (`type: "pack"`): `packKind` = `elders` | `regional` | `dialect`, `title`, `intro`,
`groups[] {title, items[] {ja, std, ne, en, region?, ex? {ja, ne, en}}}`, `tip`.
To add a new region, copy `pack-kansai.json`, change the words, and add it to `index.json`.

## Progress data (Prompt 9)

- `progress.log[day] = { sec, c, n, words }`: active study seconds (gaps under 3 minutes count), exam answers right / total, words remembered (snapshot when the progress page opens).
- "Remembered" word = SRS card with 2+ good reviews. "Read without furigana" = rated good on a reading card (furigana hidden).
- `milestones[id] = day first reached`. `group = { name, goal, members[], me }` (local until accounts). `settings.reminder = { time, days[] }` (calendar file).
- Exam dates and the exam centre link come from `data/exam-settings.json` (`exams[].applicationOpened/Closed`, `examCentreUrl`).
