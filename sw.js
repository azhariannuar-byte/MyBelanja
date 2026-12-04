const CACHE_NAME = "mybelanja-v7";
const APP_BASE = new URL("./", self.registration.scope);
const CORE = [
  new URL("./", APP_BASE).href,
  new URL("./index.html", APP_BASE).href,
  new URL("./manifest.json", APP_BASE).href,
  new URL("./icon-192.png", APP_BASE).href,
  new URL("./icon-512.png", APP_BASE).href
];
const SHARED_RECEIPT_URL = new URL("./__mybelanja_shared_receipt__", APP_BASE).href;

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(CORE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.startsWith("mybelanja-") && key !== CACHE_NAME)
            .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  // Android Web Share Target: store an incoming receipt image for the app to OCR.
  if (request.method === "POST" && url.origin === APP_BASE.origin &&
      url.pathname === APP_BASE.pathname.replace(/\/?$/, "/")) {
    event.respondWith((async () => {
      try {
        const form = await request.formData();
        const file = form.get("receipt");
        if (file && typeof file.arrayBuffer === "function") {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(
            SHARED_RECEIPT_URL,
            new Response(file, {headers: {"Content-Type": file.type || "image/jpeg"}})
          );
        }
      } catch (error) {
        // Return to the app; manual receipt upload remains available as a fallback.
      }
      return Response.redirect(new URL("./?shared=1", APP_BASE).href, 303);
    })());
    return;
  }

  if (request.method !== "GET" || url.origin !== APP_BASE.origin) return;

  if (url.href === SHARED_RECEIPT_URL) {
    event.respondWith(
      caches.open(CACHE_NAME)
        .then(cache => cache.match(SHARED_RECEIPT_URL))
        .then(response => response || new Response("", {status: 404}))
    );
    return;
  }

  if (!url.pathname.startsWith(APP_BASE.pathname)) return;
  // Page navigations are network-first so GitHub Pages deployments are picked up
  // instead of showing an older cached index.html. Fall back to the offline app shell.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          caches.open(CACHE_NAME).then(cache => cache.put(new URL("./index.html", APP_BASE).href, response.clone()));
        }
        return response;
      }).catch(() => caches.match(request).then(cached =>
        cached || caches.match(new URL("./index.html", APP_BASE).href)
      ))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => cached || fetch(request).then(response => {
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
      }
      return response;
    }).catch(() => caches.match(new URL("./index.html", APP_BASE).href)))
  );
});
