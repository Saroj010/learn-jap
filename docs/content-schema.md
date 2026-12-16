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

## Question (planned, next features)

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
