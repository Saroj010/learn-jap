let strings = {};
let fallback = {};
let lang = 'ne';

export async function loadLang(code) {
  lang = code;
  const [s, f] = await Promise.all([
    fetch(`i18n/${code}.json`).then((r) => r.json()),
    fetch('i18n/en.json').then((r) => r.json())
  ]);
  strings = s; fallback = f;
  document.documentElement.lang = code;
}

export function currentLang() { return lang; }

export function t(key, vars = {}) {
  const s = strings[key] ?? fallback[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
}

// Pick the right language from an object like { ne: '...', en: '...' }.
export function pick(obj) {
  if (!obj) return '';
  return obj[lang] ?? obj.en ?? '';
}
