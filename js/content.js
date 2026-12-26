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

// Changes made on the admin page (draft → reviewed, added items) live online in
// one small public document. The last copy is kept on the phone for offline use.
const PUB_KEY = 'learnjap.public';
async function publicContent() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(PUB_KEY) || 'null'); } catch { /* ignore */ }
  const refresh = (async () => {
    try {
      const { fetchPublicContent } = await import('./cloud.js');
      const fresh = await Promise.race([fetchPublicContent(), new Promise((r) => setTimeout(() => r(null), 3000))]);
      if (fresh) { localStorage.setItem(PUB_KEY, JSON.stringify(fresh)); return fresh; }
    } catch { /* offline */ }
    return null;
  })();
  // With a saved copy, show it at once and update it in the background (used from
  // the next screen load). Reviewers always wait for the newest copy.
  if (saved && !PREVIEW) return saved;
  return (await refresh) || saved || { status: {}, items: [] };
}

// Which list an item belongs in, by its type.
const LIST_OF = { wordset: 'wordsets', lesson: 'lessons', question: 'questions', scene: 'scenes', situation: 'work', pack: 'work' };

let all = null, cache = null;

// Everything, including drafts (admin page and reviewers).
export async function loadAllContent() {
  if (all) return all;
  const index = await fetch('data/content/index.json').then((r) => r.json());
  const load = (paths) => Promise.all((paths || []).map((p) =>
    fetch(`data/content/${p}`).then((r) => r.json()).catch(() => null)));
  const [words, lessons, questions, scenes, work, pub] = await Promise.all([load(index.words), load(index.lessons), load(index.questions), load(index.scenes), load(index.work), publicContent()]);
  // A file may hold one item or a list of items (spreadsheet imports make lists).
  const flat = (arr) => arr.flat().filter(Boolean);
  all = { wordsets: flat(words), lessons: flat(lessons), questions: flat(questions), scenes: flat(scenes), work: flat(work) };
  for (const it of pub.items || []) {
    const list = LIST_OF[it.type] || (it.options ? 'questions' : null);
    if (!list) continue;
    all[list] = [...all[list].filter((x) => x.id !== it.id), { ...it, addedOnline: true }];
  }
  for (const list of Object.values(all)) for (const it of list) if (pub.status?.[it.id]) it.status = pub.status[it.id];
  return all;
}

export async function loadContent() {
  if (cache) return cache;
  const a = await loadAllContent();
  const keep = (arr) => arr.filter(isVisible);
  cache = { wordsets: keep(a.wordsets), lessons: keep(a.lessons), questions: keep(a.questions), scenes: keep(a.scenes), work: keep(a.work) };
  return cache;
}

export function resetContentCache() { all = null; cache = null; }

export async function loadJSON(path) {
  return fetch(path).then((r) => r.json());
}
