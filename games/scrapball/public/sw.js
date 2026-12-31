// Keeps a copy of everything the game has loaded, so it still opens on a train.
const CACHE = 'scrapball-3-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => /^(nightshift|scrapball)-/.test(k) && k !== CACHE).map((k) => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  // The page itself comes fresh when there is a connection; everything else has a name that changes with its contents.
  const fresh = () => fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; });
  e.respondWith(e.request.mode === 'navigate' ? fresh().catch(() => caches.match(e.request, { ignoreSearch: true, ignoreVary: true })) : caches.match(e.request, { ignoreVary: true }).then((hit) => hit ?? fresh()));
});
