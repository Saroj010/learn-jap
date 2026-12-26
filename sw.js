// Offline support. Bump VERSION whenever any file changes so phones get the update.
const VERSION = 'v0.11.0';
const CACHE = `learnjap-${VERSION}`;
const SHELL = [
  './',
  'index.html',
  'css/app.css',
  'js/app.js', 'js/furigana.js', 'js/i18n.js', 'js/storage.js', 'js/content.js', 'js/audio.js', 'js/srs.js', 'js/trainer.js', 'js/today.js', 'js/question.js', 'js/practice.js', 'js/mock.js', 'js/work.js', 'js/progress.js', 'js/parts.js', 'js/feedback.js', 'js/measures.js', 'js/cloud.js', 'js/account.js', 'js/firebase-config.js', 'data/exam-words.json',
  'i18n/ne.json', 'i18n/en.json',
  'data/exam-settings.json', 'data/glossary.json', 'data/content/index.json',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('learnjap-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });

// App files: cache first (fast on slow internet).
// Content data: show the saved copy at once, then refresh it in the background.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const isData = new URL(req.url).pathname.includes('/data/');
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });
    const network = fetch(req).then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    if (cached) {
      if (isData) e.waitUntil(network);
      return cached;
    }
    const res = await network;
    if (res) return res;
    if (req.mode === 'navigate') return cache.match('index.html');
    return new Response('Offline', { status: 503 });
  })());
});
