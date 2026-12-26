// Furigana markup: [漢字|かんじ] or [漢字|かんじ|h] (h = hard word).
// mode: 'all' shows every reading, 'hard' shows only |h readings, 'off' shows none.

const TOKEN = /\[([^\[\]|]+)\|([^\[\]|]+)(\|h)?\]/g;

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

// hide: a Set of readings to leave out (and not tappable), for questions that ask for the reading.
// tappable: wrap each kanji word so the learner can tap it for reading + meaning.
export function renderJa(text, mode = 'all', { tappable = false, hide = null } = {}) {
  let out = '';
  let last = 0;
  for (const m of String(text).matchAll(TOKEN)) {
    out += escapeHtml(text.slice(last, m.index));
    const [, base, reading, hard] = m;
    const secret = hide?.has(reading);
    const show = !secret && (mode === 'all' || (mode === 'hard' && hard));
    let piece = show
      ? `<ruby>${escapeHtml(base)}<rt>${escapeHtml(reading)}</rt></ruby>`
      : escapeHtml(base);
    if (tappable && !secret) piece = `<span class="w" role="button" tabindex="0" data-act="tapword" data-base="${escapeHtml(base)}" data-reading="${escapeHtml(reading)}">${piece}</span>`;
    out += piece;
    last = m.index + m[0].length;
  }
  out += escapeHtml(String(text).slice(last));
  return `<span lang="ja">${out}</span>`;
}

// Plain text without markup (for search, titles, screen readers).
export function plainJa(text) {
  return String(text).replace(TOKEN, '$1');
}
