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
// First visit only: without this list nothing counts as reviewed, so slow internet gets
// plenty of time, and a real failure is reported (loadContent throws) instead of
// showing the learner an empty app.
const FIRST_WAIT = 30000;
async function publicContent() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(PUB_KEY) || 'null'); } catch { /* ignore */ }
  const waitMs = saved || PREVIEW ? 3000 : FIRST_WAIT;
  const refresh = (async () => {
    try {
      const { fetchPublicContent } = await import('./cloud.js');
      const fresh = await Promise.race([fetchPublicContent(), new Promise((r) => setTimeout(() => r(null), waitMs))]);
      if (fresh) { localStorage.setItem(PUB_KEY, JSON.stringify(fresh)); return fresh; }
    } catch { /* offline */ }
    return null;
  })();
  // With a saved copy, show it at once and update it in the background (used from
  // the next screen load). Reviewers always wait for the newest copy.
  if (saved && !PREVIEW) return saved;
  const pub = (await refresh) || saved;
  if (!pub && !PREVIEW) throw new Error('review list not reachable');
  return pub || { status: {}, items: [] };
}

// Which list an item belongs in, by its type.
const LIST_OF = { wordset: 'wordsets', lesson: 'lessons', question: 'questions', scene: 'scenes', situation: 'work', pack: 'work' };

let all = null, cache = null, loading = null;

// Everything, including drafts (admin page and reviewers).
export function loadAllContent() {
  if (all) return Promise.resolve(all);
  loading ??= readAll().then((a) => (all = a)).finally(() => { loading = null; });
  return loading;
}

async function readAll() {
  const index = await loadJSON('data/content/index.json');
  const load = (paths) => Promise.all((paths || []).map((p) =>
    loadJSON(`data/content/${p}`).catch(() => loadJSON(`data/content/${p}`)).catch(() => null)));
  const [words, lessons, questions, scenes, work, pub] = await Promise.all([load(index.words), load(index.lessons), load(index.questions), load(index.scenes), load(index.work), publicContent()]);
  // A file may hold one item or a list of items (spreadsheet imports make lists).
  const flat = (arr) => arr.flat().filter(Boolean);
  const list = { wordsets: flat(words), lessons: flat(lessons), questions: flat(questions), scenes: flat(scenes), work: flat(work) };
  for (const it of pub.items || []) {
    const kind = LIST_OF[it.type] || (it.options ? 'questions' : null);
    if (!kind) continue;
    list[kind] = [...list[kind].filter((x) => x.id !== it.id), { ...it, addedOnline: true }];
  }
  for (const arr of Object.values(list)) for (const it of arr) if (pub.status?.[it.id]) it.status = pub.status[it.id];
  return list;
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

// First visit: fetch every content file once more after the service worker has taken over,
// so it is saved for offline use (the first downloads can finish before it is ready).
export async function saveForOffline() {
  const index = await loadJSON('data/content/index.json');
  await Promise.all(Object.values(index).filter(Array.isArray).flat().map(async (p) => {
    if (!(await fetch(`data/content/${p}`)).ok) throw new Error(p);
  }));
}
