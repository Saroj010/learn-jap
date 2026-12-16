// Spreadsheet (CSV) → questions. Works in the browser (tools/import.html) and in Node.
// Columns: see tools/questions-template.csv. Save from Excel or Google Sheets as "CSV UTF-8".

export function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

const SUBJECTS = ['songen', 'kihon', 'shakai', 'ningenkankei', 'commu', 'seikatsu', 'kokoro', 'hattatsu', 'ninchisho', 'shogai', 'iryo', 'katei', 'sogo'];

// Returns { questions, errors }
export function rowsToQuestions(rows) {
  const [head, ...body] = rows;
  const col = Object.fromEntries(head.map((h, i) => [h.trim(), i]));
  const get = (r, k) => (col[k] === undefined ? '' : (r[col[k]] || '').trim());
  const questions = []; const errors = [];
  body.forEach((r, n) => {
    const line = n + 2;
    const id = get(r, 'id');
    const origin = get(r, 'origin') || 'practice';
    const options = [1, 2, 3, 4, 5].map((k) => get(r, 'option' + k));
    const answer = Number(get(r, 'answer')) - 1;
    const q = {
      id, type: 'question', origin, subject: get(r, 'subject'), level: get(r, 'level'),
      source: get(r, 'source'), status: get(r, 'status') || 'draft', stem: get(r, 'stem'), options, answer
    };
    if (origin === 'official') { q.examNumber = Number(get(r, 'exam_number')) || null; q.questionNumber = Number(get(r, 'question_number')) || null; }
    const ne = get(r, 'explanation_ne'), en = get(r, 'explanation_en');
    if (ne || en) q.explanation = { ne, en };
    const notes = [1, 2, 3, 4, 5].map((k) => ({ ne: get(r, `note${k}_ne`), en: get(r, `note${k}_en`) }));
    if (notes.some((x) => x.ne || x.en)) q.optionNotes = notes;
    if (get(r, 'key_phrase')) q.keyPhrase = get(r, 'key_phrase');
    if (get(r, 'lesson')) q.lesson = get(r, 'lesson');
    if (get(r, 'needs_check')) q.needsCheck = get(r, 'needs_check').split(';').map((x) => x.trim()).filter(Boolean);
    const bad = [];
    if (!id) bad.push('id');
    if (!SUBJECTS.includes(q.subject)) bad.push('subject (use: ' + SUBJECTS.join(', ') + ')');
    if (!q.level) bad.push('level');
    if (!q.source) bad.push('source');
    if (!['draft', 'reviewed'].includes(q.status)) bad.push('status (draft or reviewed)');
    if (!['practice', 'official'].includes(origin)) bad.push('origin (practice or official)');
    if (origin === 'official' && (!q.examNumber || !q.questionNumber)) bad.push('exam_number and question_number for official questions');
    if (!q.stem) bad.push('stem');
    if (options.some((o) => !o)) bad.push('all 5 options');
    if (!(answer >= 0 && answer <= 4)) bad.push('answer (1 to 5)');
    if (bad.length) errors.push(`Row ${line}${id ? ' (' + id + ')' : ''}: missing or wrong ${bad.join(', ')}`);
    else questions.push(q);
  });
  const ids = questions.map((q) => q.id);
  ids.forEach((id, i) => { if (ids.indexOf(id) !== i) errors.push(`Duplicate id: ${id}`); });
  return { questions, errors };
}
