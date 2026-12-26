let strings = {};
let fallback = {};
let lang = 'ne';

export async function loadLang(code) {
  lang = code;
  // English is only a fallback for a missing key (Nepali has them all), so it
  // loads after the page is shown instead of slowing the first screen.
  strings = await fetch(`i18n/${code}.json`).then((r) => r.json());
  if (code === 'en') fallback = strings;
  else setTimeout(() => fetch('i18n/en.json').then((r) => r.json()).then((f) => { fallback = f; }).catch(() => {}), 1500);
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
