// Local-first saved progress. Everything is stored on the phone (localStorage),
// so the app works with no internet. A sync adapter (e.g. Firebase) can be
// plugged in later with setSyncAdapter() without changing the rest of the app.

const KEY = 'learnjap.state.v1';
const SCHEMA = 1;

const DEFAULT_STATE = () => ({
  schema: SCHEMA,
  deviceId: (crypto.randomUUID && crypto.randomUUID()) || String(Date.now()) + Math.random(),
  settings: { lang: 'ne', furigana: 'all', textSize: 'normal', theme: 'auto', motion: 'on', examNumber: null, weeklyGoal: 4, newPerDay: 8, partsPassed: [], sessionMinutes: 10, level: null, updatedAt: 0 },
  // progress.items[itemId] = { status: 'done'|'seen', correct, wrong, updatedAt }
  progress: { items: {}, studyDays: [], restDays: [], log: {} },
  // progress.log[day] = { sec: active study seconds, c: right answers, n: answers, words: words remembered (snapshot) }
  milestones: {}, // milestone id -> day first reached
  group: null,    // optional study group { name, goal, members[] } (local until accounts exist)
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

// A study day starts at 4 am, the same as word reviews (srs.js): a night-shift
// session at 2 am still counts for the day before.
export function today() {
  const d = new Date();
  if (d.getHours() < 4) d.setDate(d.getDate() - 1);
  return dayKey(d);
}

export function markStudiedToday() {
  const t = today();
  if (!state.progress.studyDays.includes(t)) {
    state.progress.studyDays = [...state.progress.studyDays, t];
    state.updatedAt = Date.now();
    persist();
  }
}

// Active study time: time between actions counts if the gap is under 3 minutes.
let lastActive = 0;
function addActiveTime() {
  const now = Date.now();
  const gap = now - lastActive;
  const add = lastActive && gap > 0 && gap < 3 * 60000 ? gap / 1000 : 20;
  lastActive = now;
  const d = today();
  const log = state.progress.log || {};
  const rec = log[d] || {};
  state.progress.log = { ...log, [d]: { ...rec, sec: Math.round((rec.sec || 0) + add) } };
}

// Called after every exam-question answer (practice, session, mock).
// gi = subject group (0-10), kept per day so accuracy by group can be compared over time.
export function logAnswer(right, gi = -1) {
  const d = today();
  const log = state.progress.log || {};
  const rec = log[d] || {};
  const g = { ...(rec.g || {}) };
  if (gi >= 0) { const [c = 0, n = 0] = g[gi] || []; g[gi] = [c + (right ? 1 : 0), n + 1]; }
  state.progress.log = { ...log, [d]: { ...rec, c: (rec.c || 0) + (right ? 1 : 0), n: (rec.n || 0) + 1, g } };
  state.updatedAt = Date.now();
  persist();
}

// A finished daily session (reached the result screen).
export function countSession() {
  const d = today();
  const log = state.progress.log || {};
  const rec = log[d] || {};
  state.progress.log = { ...log, [d]: { ...rec, s: (rec.s || 0) + 1 } };
  state.updatedAt = Date.now();
  persist();
}
export const sessionsDone = () => Object.values(state.progress.log || {}).reduce((n, r) => n + (r.s || 0), 0);

export function snapshotWords(count) {
  const d = today();
  const log = state.progress.log || {};
  if (log[d]?.words === count) return;
  state.progress.log = { ...log, [d]: { ...(log[d] || {}), words: count } };
  persist();
}

export function setItemProgress(itemId, patch) {
  addActiveTime();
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
  const log = { ...(a.progress.log || {}) };
  for (const [d, r] of Object.entries(b.progress.log || {})) {
    const x = log[d] || {};
    const g = { ...(x.g || {}) };
    for (const [k, v] of Object.entries(r.g || {})) g[k] = (g[k]?.[1] || 0) >= v[1] ? g[k] : v;
    log[d] = { sec: Math.max(x.sec || 0, r.sec || 0), c: Math.max(x.c || 0, r.c || 0), n: Math.max(x.n || 0, r.n || 0), words: Math.max(x.words || 0, r.words || 0), s: Math.max(x.s || 0, r.s || 0), g };
  }
  const milestones = { ...(b.milestones || {}), ...(a.milestones || {}) };
  // Things set once (first-visit setup, plan, group): keep this phone's, else take the other's.
  const pickOne = (k) => a[k] ?? b[k] ?? null;
  // Mock history: keep every mock from both phones (same date + mode + score = same mock).
  const mockKey = (m) => `${m.date}|${m.mode}|${m.right}|${m.total}`;
  const mocks = [...new Map([...(b.mocks || []), ...(a.mocks || [])].map((m) => [mockKey(m), m])).values()]
    .sort((x, y) => (x.date < y.date ? -1 : 1)).slice(-20);
  return { ...a, settings, milestones, setup: pickOne('setup'), plan: pickOne('plan'), group: pickOne('group'), feedback: pickOne('feedback'), mocks,
    progress: { items, studyDays, restDays, log }, updatedAt: Math.max(a.updatedAt || 0, b.updatedAt || 0) };
}

// adapter: { push(state) => Promise, pull() => Promise<state|null> }
export async function setSyncAdapter(adapter) {
  syncAdapter = adapter;
  if (!adapter) return;
  const remote = await adapter.pull().catch(() => null);
  if (remote) { state = mergeStates(state, migrate(remote)); persist(); }
}

// Replace the saved state (after merging with the account copy).
export function replaceState(next) {
  state = migrate(next);
  persist();
}

// Remove everything saved on this phone (privacy: delete my data).
export function clearAll() {
  localStorage.removeItem(KEY);
  state = DEFAULT_STATE();
  listeners.forEach((fn) => fn(state));
}

export function setPart(key, value) {
  state[key] = value;
  state.updatedAt = Date.now();
  persist();
}

export function exportBackup() {
  return JSON.stringify(state, null, 2);
}
