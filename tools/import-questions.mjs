// Import questions from a spreadsheet saved as CSV (UTF-8).
// Usage (from the repo root): node tools/import-questions.mjs my-questions.csv batch-name
// Writes data/content/questions/<batch-name>.json (a list) and adds it to data/content/index.json.
import { readFileSync, writeFileSync } from 'fs';
import { parseCsv, rowsToQuestions } from '../js/csv.js';

const [file, name] = process.argv.slice(2);
if (!file || !name) { console.log('Usage: node tools/import-questions.mjs file.csv batch-name'); process.exit(1); }
const { questions, errors } = rowsToQuestions(parseCsv(readFileSync(file, 'utf8')));
if (errors.length) { console.log('Not imported. Fix these rows first:\n- ' + errors.join('\n- ')); process.exit(1); }
const out = `questions/${name}.json`;
writeFileSync(`data/content/${out}`, JSON.stringify(questions, null, 2) + '\n');
const idx = JSON.parse(readFileSync('data/content/index.json', 'utf8'));
if (!idx.questions.includes(out)) idx.questions.push(out);
writeFileSync('data/content/index.json', JSON.stringify(idx, null, 2) + '\n');
console.log(`Imported ${questions.length} questions into data/content/${out} (status as in the sheet). Remember to bump VERSION in sw.js.`);
