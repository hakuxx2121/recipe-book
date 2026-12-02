/* Recipe Book service worker. Scope is ./ so this works under a /<repo>/ GitHub Pages path.
   The app shell and recipe book are precached. Images are cached as you view them
   so already-seen recipes still work offline, without a huge first-load download. */
const CACHE = "recipebook-v10";
const IMAGE_CACHE = "recipebook-images-v10";
const PRECACHE = [
  "./",
  "./index.html",
  "./app.js",
  "./app.css",
  "./app-pwa.css",
  "./manifest.webmanifest",
  "./recipes.json",
  "./credits.json",
  "./CREDITS.csv",
  "./.nojekyll",
  "./fallback.svg",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192-maskable.png",
  "./icons/icon-192.png",
  "./icons/icon-512-maskable.png",
  "./icons/icon-512.png"
];

function toScopeUrl(path) {
  return new URL(path, self.registration.scope).href;
}

function isImageRequest(req, url) {
  if (req.destination === "image") return true;
  return /\/images\/[^/]+\.(?:jpe?g|png|webp|gif|avif)$/i.test(url.pathname);
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const urls = PRECACHE.map(toScopeUrl);
    await cache.addAll(urls);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keep = new Set([CACHE, IMAGE_CACHE]);
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !keep.has(k)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  event.respondWith((async () => {
    if (isImageRequest(req, url)) {
      const cache = await caches.open(IMAGE_CACHE);
      const cached = await cache.match(req, { ignoreSearch: true });
      if (cached) return cached;
      try {
        const res = await fetch(req);
        if (res && res.ok) {
          await cache.put(req, res.clone());
        }
        return res;
      } catch (err) {
        const fallback = await caches.match(toScopeUrl("./fallback.svg"));
        if (fallback) return fallback;
        throw err;
      }
    }
    const cached = await caches.match(req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      return await fetch(req);
    } catch (err) {
      if (req.mode === "navigate") {
        const fallback = await caches.match(toScopeUrl("./index.html"));
        if (fallback) return fallback;
      }
      throw err;
    }
  })());
});
