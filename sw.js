// =====================================================================
//  sw.js – the "service worker"
//  ---------------------------------------------------------------------
//  A small helper script the browser runs in the background. It:
//   • lets your phone install Calm Days on the home screen
//   • keeps a copy of the app's files, so it opens fast and still
//     shows the app even with a weak connection
//  Your DATA is never cached here – it always comes live from Supabase.
//
//  The app's own files are fetched fresh whenever you're online, so
//  updates you deploy show up automatically. If you ever rename or add
//  files, update the APP_FILES list and the version (for example v2 -> v3) below.
// =====================================================================

const CACHE = 'calm-days-v3';

// The app's own files
const APP_FILES = [
  './',
  './index.html',
  './css/style.css',
  './manifest.webmanifest',
  './js/app.js',
  './js/config.js',
  './js/db.js',
  './js/panel.js',
  './js/state.js',
  './js/theme.js',
  './js/utils.js',
  './js/views/day.js',
  './js/views/tasks.js',
  './js/views/progress.js',
  './js/views/settings.js',
  './js/workout/wdb.js',
  './js/workout/plan-seed.js',
  './js/workout/common.js',
  './js/workout/charts.js',
  './js/workout/dashboard.js',
  './js/workout/session.js',
  './js/workout/history.js',
  './js/workout/exercise.js',
  './js/workout/plan.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

// 1. Install: save the app files
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(APP_FILES)));
  self.skipWaiting();
});

// 2. Activate: delete old versions of the cache
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

// 3. Fetch: decide where each request is answered from
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;          // saving data: always go to the internet
  const url = new URL(req.url);
  if (url.hostname.endsWith('supabase.co')) return; // your data: always live

  // Our own files: try the internet first (so you get updates),
  // and use the saved copy if you're offline.
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  // Libraries and fonts from other sites: use the saved copy if we have it.
  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok || res.type === 'opaque') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    }))
  );
});
