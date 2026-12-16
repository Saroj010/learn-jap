// Furigana markup: [漢字|かんじ] or [漢字|かんじ|h] (h = hard word).
// mode: 'all' shows every reading, 'hard' shows only |h readings, 'off' shows none.

const TOKEN = /\[([^\[\]|]+)\|([^\[\]|]+)(\|h)?\]/g;

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

export function renderJa(text, mode = 'all') {
  let out = '';
  let last = 0;
  for (const m of String(text).matchAll(TOKEN)) {
    out += escapeHtml(text.slice(last, m.index));
    const [, base, reading, hard] = m;
    const show = mode === 'all' || (mode === 'hard' && hard);
    out += show
      ? `<ruby>${escapeHtml(base)}<rt>${escapeHtml(reading)}</rt></ruby>`
      : escapeHtml(base);
    last = m.index + m[0].length;
  }
  out += escapeHtml(String(text).slice(last));
  return `<span lang="ja">${out}</span>`;
}

// Plain text without markup (for search, titles, screen readers).
export function plainJa(text) {
  return String(text).replace(TOKEN, '$1');
}
