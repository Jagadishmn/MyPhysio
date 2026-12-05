// Offline support. The app shell is fetched fresh when online (so updates arrive)
// and served from cache when offline. The pose library and model (about 25 MB)
// never change for a given build, so they are cached on first use and reused.
const BUILD = '20261205012811';
const SHELL = `myphysio-shell-${BUILD}`;
const HEAVY = 'myphysio-heavy-v1';
const SHELL_FILES = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest',
  'src/app.js', 'src/exercises.js', 'src/feedback.js', 'src/geometry.js', 'src/sim.js', 'src/sources.js', 'src/tracker.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('myphysio-') && key !== SHELL && key !== HEAVY) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  const heavy = /\/(vendor|models)\//.test(url.pathname);
  event.respondWith(heavy ? cacheFirst(event.request) : networkFirst(event.request));
});

async function cacheFirst(request) {
  const cache = await caches.open(HEAVY);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

async function networkFirst(request) {
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(request, { ignoreSearch: true });
    if (hit) return hit;
    throw err;
  }
}
