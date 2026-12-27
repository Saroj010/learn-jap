// Offline support. Bump VERSION whenever any file changes so phones get the update.
const VERSION = 'v0.16.0';
const CACHE = `learnjap-${VERSION}`;
// The app cannot open without these: they are saved all together or not at all.
const CORE = [
  './',
  'index.html',
  'css/app.css',
  'js/app.js', 'js/furigana.js', 'js/i18n.js', 'js/storage.js', 'js/content.js', 'js/audio.js', 'js/srs.js', 'js/trainer.js', 'js/today.js', 'js/question.js', 'js/practice.js', 'js/picker.js', 'js/mock.js', 'js/work.js', 'js/progress.js', 'js/parts.js', 'js/feedback.js', 'js/measures.js', 'js/cloud.js', 'js/account.js', 'js/firebase-config.js', 'js/welcome.js', 'js/motion.js', 'js/paper.js', 'js/glass.js', 'js/sakura.js', 'js/keys.js', 'js/icons.js', 'data/exam-words.json',
  'i18n/ne.json', 'i18n/en.json',
  'data/exam-settings.json', 'data/glossary.json', 'data/content/index.json',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png'
];
// Pictures and movement. On a weak connection one of these may fail: the app is saved all the same,
// and the file is fetched again the next time it is needed.
const EXTRA = ['img/petals.webp', 'img/sakura.webp', 'img/sakura-night.webp', 'vendor/gsap.min.js', 'vendor/ScrollTrigger.min.js'];
const CORE_PATHS = new Set(CORE.map((u) => new URL(u, location.href).pathname));
// Ask the server, not the browser's 10-minute cache, so an update never mixes old and new files.
const fresh = (u) => new Request(u, { cache: 'no-cache' });

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await c.addAll(CORE.map(fresh));
    await Promise.allSettled(EXTRA.map((u) => c.add(fresh(u))));
  }));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    // Carry the saved lessons and questions over, so an update never empties the offline copy.
    const cache = await caches.open(CACHE);
    for (const k of keys.filter((x) => x.startsWith('learnjap-') && x !== CACHE)) {
      const old = await caches.open(k);
      for (const req of await old.keys()) {
        const path = new URL(req.url).pathname;
        if ((path.includes('/data/content/') || path.includes('/vendor/') || path.includes('/img/')) && !(await cache.match(req, { ignoreSearch: true }))) await cache.put(req, await old.match(req));
      }
    }
    await Promise.all(keys.filter((k) => k.startsWith('learnjap-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });

// App files: only the saved copy, so all of them stay from the same version and cost no internet.
// Content data: show the saved copy at once, then refresh it in the background.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const { pathname } = new URL(req.url);
  const isData = pathname.includes('/data/');
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached && !isData && CORE_PATHS.has(pathname)) return cached;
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
