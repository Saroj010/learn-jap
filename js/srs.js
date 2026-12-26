// Spaced review (a simple, well-known SM-2 style schedule).
// Pure functions: no storage, no DOM, so they are easy to test.
//
// Card state: { due: ms, interval: days, ease, reps, lapses, introduced: 'YYYY-MM-DD' }
// Ratings: 'again' | 'hard' | 'good' | 'easy'

export const MIN = 60 * 1000;
export const DAY = 24 * 60 * MIN;

export const DEFAULTS = {
  newPerDay: 8,        // learner can choose 5–15
  maxReviewsPerDay: 40 // after a break the backlog is spread over several days
};

export function newCard() {
  return { due: 0, interval: 0, ease: 2.5, reps: 0, lapses: 0 };
}

// Start of the learner's next local day (so "1 day" means "tomorrow", not "in 24 hours").
function daysFromToday(now, days) {
  const d = new Date(now);
  d.setHours(4, 0, 0, 0); // a study "day" starts at 4 am, so a night shift counts as one day
  if (new Date(now).getHours() < 4) d.setDate(d.getDate() - 1);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

export function schedule(card, rating, now = Date.now()) {
  const c = { ...newCard(), ...card };
  const learning = c.reps === 0 || c.interval === 0;
  if (rating === 'again') {
    c.lapses += c.reps > 0 ? 1 : 0;
    c.ease = Math.max(1.3, c.ease - 0.2);
    c.interval = 0;
    c.due = now + 1 * MIN;            // comes back in this session
    c.reps = 0;
    return c;
  }
  if (learning) {
    if (rating === 'hard') { c.due = now + 5 * MIN; c.interval = 0; return c; }
    c.interval = rating === 'easy' ? 4 : 1;
  } else if (rating === 'hard') {
    c.ease = Math.max(1.3, c.ease - 0.15);
    c.interval = Math.max(1, Math.round(c.interval * 1.2));
  } else if (rating === 'good') {
    c.interval = Math.max(c.interval + 1, Math.round(c.interval * c.ease));
  } else if (rating === 'easy') {
    c.ease += 0.15;
    c.interval = Math.max(c.interval + 2, Math.round(c.interval * c.ease * 1.3));
  }
  c.reps += 1;
  c.due = daysFromToday(now, c.interval);
  return c;
}

// Build today's queue.
// cards: { [wordId]: state }, allIds: every word id in reviewed content order.
export function buildQueue({ cards, allIds, now = Date.now(), newPerDay = DEFAULTS.newPerDay,
  maxReviewsPerDay = DEFAULTS.maxReviewsPerDay, today }) {
  const endOfToday = daysFromToday(now, 1);
  const due = allIds
    .filter((id) => cards[id] && cards[id].due < endOfToday)
    .sort((a, b) => cards[a].due - cards[b].due);
  const reviews = due.slice(0, maxReviewsPerDay);
  const introducedToday = allIds.filter((id) => cards[id]?.introduced === today).length;
  const newLeft = Math.max(0, Math.min(15, Math.max(5, newPerDay)) - introducedToday);
  // While old words are still waiting (after a break), add no new ones: either too many
  // for one day, or some that have waited 3 days or more.
  const longWait = due.length > 0 && cards[due[0]].due < now - 3 * DAY;
  const fresh = due.length > reviews.length || longWait ? [] : allIds.filter((id) => !cards[id]).slice(0, newLeft);
  return { reviews, fresh, backlog: due.length - reviews.length };
}

// Short label for when a card would come back, e.g. for the rating buttons.
export function whenLabel(card, rating, now = Date.now()) {
  const next = schedule(card, rating, now);
  const mins = Math.round((next.due - now) / MIN);
  if (mins < 60) return { unit: 'min', n: mins };
  return { unit: 'day', n: next.interval };
}

// Which practice type to use for a review, so the learner sees each word in different ways.
// seed: any number that differs per word (so one day's reviews mix the types).
export function pickType(card, { hasKanji, canListen, seed = 0 }) {
  const types = ['meaning', 'choose'];
  if (canListen) types.push('listen');
  if (hasKanji) types.push('reading');
  return types[(card.reps + card.lapses + seed) % types.length];
}
