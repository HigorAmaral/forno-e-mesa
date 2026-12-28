const STATIC_CACHE = "fm-static-v1";
const PAGE_CACHE = "fm-pages-v1";
const PRECACHE_URLS = [
  "/offline.html",
  "/images/brand/logo-forno-e-mesa.png",
  "/images/brand/logo-192.png",
  "/icon.png",
  "/manifest.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE && key !== PAGE_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "CLEAR_PRIVATE_CACHES") {
    event.waitUntil(caches.delete(PAGE_CACHE));
  }
});

function isStaticAsset(pathname) {
  return (
    pathname.startsWith("/images/") ||
    pathname === "/icon.png" ||
    pathname === "/apple-icon.png" ||
    pathname === "/favicon.ico" ||
    pathname === "/manifest.webmanifest"
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API calls, SSE streams, or Next.js RSC soft-navigation fetches
  if (url.pathname.startsWith("/api/")) return;
  if (request.headers.get("RSC") === "1") return;

  // Immutable Next.js build assets: cache-first
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok && response.type === "basic") {
          cache.put(request, response.clone());
        }
        return response;
      }),
    );
    return;
  }

  // Brand, product photos, icons, and manifest: stale-while-revalidate
  if (isStaticAsset(url.pathname)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response.ok && response.type === "basic") {
              cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        const net = await networkPromise;
        if (net) return net;
        return new Response("", { status: 504, statusText: "Offline" });
      }),
    );
    return;
  }

  // Full document navigations
  if (request.mode === "navigate") {
    const isPdvRoute = url.pathname === "/admin/pdv" || url.pathname === "/admin/pdv/";

    if (isPdvRoute) {
      event.respondWith(
        fetch(request)
          .then((response) => {
            try {
              const finalPath = new URL(response.url || request.url).pathname;
              const isSafePdvResponse =
                response.ok &&
                response.type === "basic" &&
                (finalPath === "/admin/pdv" || finalPath === "/admin/pdv/");
              if (isSafePdvResponse) {
                const clone = response.clone();
                event.waitUntil(
                  caches.open(PAGE_CACHE).then((cache) => cache.put("/admin/pdv", clone)),
                );
              }
            } catch {
              // ignore URL parse issues
            }
            return response;
          })
          .catch(async () => {
            const pdvCache = await caches.open(PAGE_CACHE);
            const cachedPdv = await pdvCache.match("/admin/pdv");
            if (cachedPdv) return cachedPdv;
            const staticCache = await caches.open(STATIC_CACHE);
            const fallback = await staticCache.match("/offline.html");
            return (
              fallback ||
              new Response("Sem conexão com a internet.", {
                status: 503,
                headers: { "Content-Type": "text/plain; charset=utf-8" },
              })
            );
          }),
      );
      return;
    }

    event.respondWith(
      fetch(request).catch(async () => {
        const staticCache = await caches.open(STATIC_CACHE);
        const fallback = await staticCache.match("/offline.html");
        return (
          fallback ||
          new Response("Sem conexão com a internet.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          })
        );
      }),
    );
  }
});
