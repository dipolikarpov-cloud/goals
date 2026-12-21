// Service worker «Цели». При каждом релизе поднимать VERSION (совпадает с APP_VERSION в js/main.js).
const VERSION = '0.17.0';
const CACHE = 'goals-' + VERSION;

// Оболочка приложения: всё, что нужно для офлайн-запуска. Пути относительно sw.js.
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './data/seed.json',
  './js/main.js',
  './js/store.js',
  './js/schema.js',
  './js/ids.js',
  './js/dates.js',
  './js/recurrence.js',
  './js/selectors.js',
  './js/io/backup.js',
  './js/sync/github.js',
  './js/sync/controller.js',
  './js/ui/dom.js',
  './js/ui/strategy.js',
  './js/ui/goalCard.js',
  './js/ui/goalForm.js',
  './js/ui/metrics.js',
  './js/ui/income.js',
  './js/ui/tactics.js',
  './js/ui/lock.js',
  './js/ui/calendar.js',
  './js/ui/taskForm.js',
  './js/ui/settings.js',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('goals-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  // Только GET и только файлы своего origin. Запросы к GitHub API не перехватываем.
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch {
      const cached = await cache.match(req, { ignoreSearch: true });
      if (cached) return cached;
      if (req.mode === 'navigate') {
        const shell = await cache.match('./index.html');
        if (shell) return shell;
      }
      return Response.error();
    }
  })());
});
