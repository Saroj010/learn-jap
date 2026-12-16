// Local-first saved progress. Everything is stored on the phone (localStorage),
// so the app works with no internet. A sync adapter (e.g. Firebase) can be
// plugged in later with setSyncAdapter() without changing the rest of the app.

const KEY = 'learnjap.state.v1';
const SCHEMA = 1;

const DEFAULT_STATE = () => ({
  schema: SCHEMA,
  deviceId: (crypto.randomUUID && crypto.randomUUID()) || String(Date.now()) + Math.random(),
  settings: { lang: 'ne', furigana: 'all', textSize: 'normal', theme: 'auto', examNumber: null, weeklyGoal: 4, newPerDay: 8, sessionMinutes: 10, level: null, updatedAt: 0 },
  // progress.items[itemId] = { status: 'done'|'seen', correct, wrong, updatedAt }
  progress: { items: {}, studyDays: [], restDays: [] },
  setup: null,   // first-visit answers + placement check
  plan: null,    // study plan made from the check
  session: null, // today's session in progress (saved after every answer)
  reports: [],   // "Report a mistake" notes, kept on the phone until accounts exist
  updatedAt: 0
});

let state = load();
const listeners = new Set();
let syncAdapter = null;

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_STATE();
    const s = JSON.parse(raw);
    return migrate(s);
  } catch (e) {
    console.warn('[storage] could not read saved state, starting fresh', e);
    return DEFAULT_STATE();
  }
}

function migrate(s) {
  const base = DEFAULT_STATE();
  return {
    ...base,
    ...s,
    settings: { ...base.settings, ...(s.settings || {}) },
    progress: { ...base.progress, ...(s.progress || {}) },
    schema: SCHEMA
  };
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('[storage] save failed', e);
  }
  listeners.forEach((fn) => fn(state));
  if (syncAdapter && navigator.onLine) syncAdapter.push(state).catch(() => {});
}

export function getState() { return state; }
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function setSetting(key, value) {
  state.settings = { ...state.settings, [key]: value, updatedAt: Date.now() };
  state.updatedAt = Date.now();
  persist();
}

export function today() { return dayKey(new Date()); }

export function markStudiedToday() {
  const t = today();
  if (!state.progress.studyDays.includes(t)) {
    state.progress.studyDays = [...state.progress.studyDays, t];
    state.updatedAt = Date.now();
    persist();
  }
}

export function setItemProgress(itemId, patch) {
  const prev = state.progress.items[itemId] || { correct: 0, wrong: 0 };
  state.progress.items = {
    ...state.progress.items,
    [itemId]: { ...prev, ...patch, updatedAt: Date.now() }
  };
  state.updatedAt = Date.now();
  markStudiedToday();
  persist();
}

// Night shift / rest days never count as missed.
export function toggleRestDay(day) {
  const set = new Set(state.progress.restDays || []);
  set.has(day) ? set.delete(day) : set.add(day);
  state.progress.restDays = [...set].sort();
  state.updatedAt = Date.now();
  persist();
}

export function dayKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getItemProgress(itemId) {
  return state.progress.items[itemId] || null;
}

// Merge two states item by item: the newer change wins.
// Used when a learner signs in on a second phone.
export function mergeStates(a, b) {
  const items = { ...a.progress.items };
  for (const [id, rec] of Object.entries(b.progress.items || {})) {
    if (!items[id] || (rec.updatedAt || 0) > (items[id].updatedAt || 0)) items[id] = rec;
  }
  const union = (k) => [...new Set([...(a.progress[k] || []), ...(b.progress[k] || [])])].sort();
  const studyDays = union('studyDays');
  const restDays = union('restDays'); // NOTE: an un-marked rest day can come back after merge; fix with per-day timestamps at the sync step
  const settings = (b.settings?.updatedAt || 0) > (a.settings?.updatedAt || 0) ? b.settings : a.settings;
  return { ...a, settings, progress: { items, studyDays, restDays }, updatedAt: Math.max(a.updatedAt || 0, b.updatedAt || 0) };
}

// adapter: { push(state) => Promise, pull() => Promise<state|null> }
export async function setSyncAdapter(adapter) {
  syncAdapter = adapter;
  if (!adapter) return;
  const remote = await adapter.pull().catch(() => null);
  if (remote) { state = mergeStates(state, migrate(remote)); persist(); }
}

export function setPart(key, value) {
  state[key] = value;
  state.updatedAt = Date.now();
  persist();
}

export function exportBackup() {
  return JSON.stringify(state, null, 2);
}
