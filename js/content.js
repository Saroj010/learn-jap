// Loads lessons and questions. Only items with status 'reviewed' are shown to
// learners. Add ?preview=draft to the address to see drafts (for reviewers).

const REQUIRED = ['id', 'subject', 'level', 'source', 'status'];
export const PREVIEW = new URLSearchParams(location.search).get('preview') === 'draft';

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
  const load = (paths) => Promise.all(paths.map((p) =>
    fetch(`data/content/${p}`).then((r) => r.json()).catch(() => null)));
  const [lessons, questions] = await Promise.all([load(index.lessons || []), load(index.questions || [])]);
  cache = {
    lessons: lessons.filter(Boolean).filter(isVisible),
    questions: questions.filter(Boolean).filter(isVisible)
  };
  return cache;
}

export async function loadJSON(path) {
  return fetch(path).then((r) => r.json());
}
