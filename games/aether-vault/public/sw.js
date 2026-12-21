// Offline support: cache the game's files the first time they load, then serve them from cache.
// Bump the number when this file changes, so phones drop the old cache.
const CACHE = "aether-vault-v1";
// "./index.html" is left out on purpose: Cloudflare redirects it to "./", and browsers refuse to
// open a page from a saved redirect.
const CORE = ["./", "./manifest.webmanifest", "./icon.svg", "./icon-192.png", "./icon-512.png"];

// On a first visit the page loads its scripts before this worker exists, so they would never be
// cached. Instead, read the page and save every ./assets/ file it points to, right away.
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(CORE);
      const html = await (await cache.match("./")).text();
      const assets = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => m[1]);
      await cache.addAll(assets);
      // Fonts are only named inside the stylesheet, so look there too.
      for (const css of assets.filter((a) => a.endsWith(".css"))) {
        const text = await (await cache.match(css)).text();
        const fonts = [...text.matchAll(/url\(([^)]+\.woff2)\)/g)].map((m) => new URL(m[1], new URL(css, self.location)).href);
        await cache.addAll(fonts);
      }
    })(),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("aether-vault-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

// Pages go to the network first so updates arrive; if offline, the cached copy is used.
// Scripts and styles have a content hash in their name, so they are served from cache first.
const isPage = (request) => request.mode === "navigate" || /\/(index\.html|manifest\.webmanifest)$/.test(new URL(request.url).pathname);

const store = (request, res) => {
  if (res.ok && new URL(request.url).origin === self.location.origin) {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(request, copy));
  }
  return res;
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  if (isPage(request)) {
    event.respondWith(
      fetch(request)
        .then((res) => store(request, res))
        .catch(() => caches.match(request).then((hit) => hit || caches.match("./"))),
    );
    return;
  }
  // ignoreVary: servers may tag files "Vary: Origin", and the page asks for scripts with an Origin
  // header the install step did not send, so a strict match would miss the saved copy.
  event.respondWith(caches.match(request, { ignoreVary: true }).then((hit) => hit || fetch(request).then((res) => store(request, res))));
});
