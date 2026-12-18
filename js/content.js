// Loads words, lessons and questions. Only items with status 'reviewed' are
// shown to learners. Reviewers open the site with ?preview=draft to see drafts
// (it stays on until the tab is closed; ?preview=off turns it off).

const REQUIRED = ['id', 'subject', 'level', 'source', 'status'];
const q = new URLSearchParams(location.search).get('preview');
if (q === 'draft') sessionStorage.setItem('learnjap.preview', '1');
if (q === 'off') sessionStorage.removeItem('learnjap.preview');
export const PREVIEW = sessionStorage.getItem('learnjap.preview') === '1';

export function isValid(item) {
  const missing = REQUIRED.filter((k) => !item[k]);
  if (missing.length) console.warn(`[content] ${item.id || '?'} missing: ${missing.join(', ')}`);
  return missing.length === 0 && ['draft', 'reviewed'].includes(item.status);
}

export function isVisible(item) {
  return isValid(item) && (item.status === 'reviewed' || PREVIEW);
}

let cache = null;

export async function loadContent() {
  if (cache) return cache;
  const index = await fetch('data/content/index.json').then((r) => r.json());
  const load = (paths) => Promise.all((paths || []).map((p) =>
    fetch(`data/content/${p}`).then((r) => r.json()).catch(() => null)));
  const [words, lessons, questions, scenes, work] = await Promise.all([load(index.words), load(index.lessons), load(index.questions), load(index.scenes), load(index.work)]);
  // A file may hold one item or a list of items (spreadsheet imports make lists).
  const keep = (arr) => arr.flat().filter(Boolean).filter(isVisible);
  cache = { wordsets: keep(words), lessons: keep(lessons), questions: keep(questions), scenes: keep(scenes), work: keep(work) };
  return cache;
}

export async function loadJSON(path) {
  return fetch(path).then((r) => r.json());
}
