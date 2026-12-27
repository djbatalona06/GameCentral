// Keeps a full copy of the game on the device so it plays with no internet.
// BUILD and FILES are filled in by scripts/build.mjs.
const BUILD = '__BUILD__';
const FILES = ['__FILES__'];
const NAME = `scrapball-${BUILD}`;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(NAME);
    await Promise.all(FILES.map(async (file) => {
      // Files under play/ have their contents in their name, so an old copy with the same name is still right.
      const kept = file.startsWith('play/') && (await caches.match(file));
      const got = kept || (await fetch(file, file.startsWith('play/') ? {} : { cache: 'reload' }));
      if (!got.ok) throw new Error(`${file}: ${got.status}`);
      await cache.put(file, got);
    }));
    if (!self.registration.active) await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('scrapball-') && key !== NAME) await caches.delete(key);
    await self.clients.claim();
  })());
});

// Sent by the page only while it is starting, never during a game.
self.addEventListener('message', (event) => {
  if (event.data === 'take over') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  const page = event.request.mode === 'navigate';
  event.respondWith((async () => {
    const cache = await caches.open(NAME);
    const kept = await cache.match(page && !url.pathname.endsWith('offline.html') ? 'index.html' : event.request, { ignoreSearch: true });
    if (kept) return kept;
    try {
      return await fetch(event.request);
    } catch (error) {
      const sorry = page && (await cache.match('offline.html'));
      if (sorry) return sorry;
      throw error;
    }
  })());
});
