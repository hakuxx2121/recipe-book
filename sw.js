/* Recipe Book service worker. Scope is ./ so this works under a /<repo>/ GitHub Pages path.
   The app shell and recipe book are precached. Images are cached as you view them
   so already-seen recipes still work offline, without a huge first-load download.
   v25: original recipe link moves to the top of the recipe page (app.js, app.css).
   v24: adds dark mode files (theme.css, theme.js) to the precache.
   v23: navigations and app files are network-first (cache: "no-store"), so every
   visit shows the newest version while online. The saved cache is only used when
   the network fails (offline). Images stay cache-first. */
const CACHE = "recipebook-v25";
const IMAGE_CACHE = "recipebook-images-v25";
const PRECACHE = [
  "./",
  "./index.html",
  "./app.js",
  "./app.css",
  "./app-pwa.css",
  "./theme.css",
  "./theme.js",
  "./rp-books.js",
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
    // Bypass the HTTP cache while precaching so a new install stores fresh files.
    await cache.addAll(urls.map((u) => new Request(u, { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keep = new Set([CACHE, IMAGE_CACHE]);
    const keys = await caches.keys();
    // v23: if caches from an older version exist, this activation is an upgrade.
    const upgrading = keys.some((k) => k.startsWith("recipebook-") && !keep.has(k));
    await Promise.all(keys.filter((k) => !keep.has(k)).map((k) => caches.delete(k)));
    await self.clients.claim();
    if (upgrading) {
      // Pages opened under the old service worker were served stale files and may
      // not reload themselves, so reload open pages once, now that this
      // network-first worker controls them. Not awaited: a navigation waits for
      // activation to finish, so awaiting it here would deadlock the upgrade.
      self.clients.matchAll({ type: "window" }).then((wins) => {
        wins.forEach((c) => c.navigate(c.url).catch(() => {}));
      }).catch(() => {});
    }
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
    return networkFirst(req);
  })());
});

const NETWORK_TIMEOUT_MS = 8000;

function fetchFresh(req) {
  // cache: "no-store" skips the browser HTTP cache (GitHub Pages sends max-age=600).
  const attempt = fetch(req.url, { cache: "no-store", credentials: "same-origin" });
  // If the network hangs (weak signal), fall back to the saved copy after a timeout.
  const timeout = new Promise((_, reject) =>
    setTimeout(() => reject(new Error("network timeout")), NETWORK_TIMEOUT_MS));
  return Promise.race([attempt, timeout]);
}

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  const isNav = req.mode === "navigate";
  try {
    const res = await fetchFresh(req);
    if (res && res.ok && res.type === "basic" && !res.redirected) {
      await cache.put(req, res.clone());
      if (isNav) await cache.put(toScopeUrl("./index.html"), res.clone());
    }
    if (res && res.status >= 500) {
      const cached = await cachedFallback(cache, req, isNav);
      if (cached) return cached;
    }
    return res;
  } catch (err) {
    const cached = await cachedFallback(cache, req, isNav);
    if (cached) return cached;
    throw err;
  }
}

async function cachedFallback(cache, req, isNav) {
  const cached = await cache.match(req, { ignoreSearch: true });
  if (cached) return cached;
  if (isNav) {
    const index = await cache.match(toScopeUrl("./index.html"), { ignoreSearch: true });
    if (index) return index;
    const root = await cache.match(toScopeUrl("./"), { ignoreSearch: true });
    if (root) return root;
  }
  return null;
}
