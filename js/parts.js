// Parts (A/B/C) the learner has already passed. A passed Part stays valid for the
// next two exams (see exam-settings partPassValidity), so the app stops spending time on it.
import * as store from './storage.js';

let exam = null;
export function initParts(e) { exam = e; }
export const passedParts = () => store.getState().settings.partsPassed || [];
export function partOfSubject(subj) { return exam?.parts.find((p) => p.subjects.some((s) => s.id === subj))?.id || null; }
export const isPassedSubject = (subj) => passedParts().includes(partOfSubject(subj));
// A subject group belongs to one Part; it is "passed" if that Part is passed.
export const isPassedGroup = (gi) => !!exam && exam.passRules.groups[gi].every((sid) => isPassedSubject(sid));
export const neededParts = () => (exam?.parts || []).map((p) => p.id).filter((id) => !passedParts().includes(id));
export function togglePart(id) {
  const cur = passedParts();
  const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].sort();
  // Never mark all Parts passed by accident: that would leave nothing to study.
  if (exam && next.length >= exam.parts.length) return;
  store.setSetting('partsPassed', next);
}
