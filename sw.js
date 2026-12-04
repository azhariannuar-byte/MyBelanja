const CACHE_NAME = "mybelanja-v2";
const SHARED_RECEIPT_URL = new URL("./__mybelanja_shared_receipt__", self.location.href).href;
const CORE = ["./","./index.html","./manifest.json","./icons/icon-192.png","./icons/icon-512.png"];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("mybelanja-") && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method === "POST" && url.pathname.endsWith("/")) {
    event.respondWith((async () => {
      try {
        const form = await request.formData();
        const file = form.get("receipt");
        if (file && typeof file.arrayBuffer === "function") {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(SHARED_RECEIPT_URL, new Response(file, {headers: {"Content-Type": file.type || "image/jpeg"}}));
        }
      } catch (e) {}
      return Response.redirect(new URL("./?shared=1", self.location.href).href, 303);
    })());
    return;
  }
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.href === SHARED_RECEIPT_URL) {
    event.respondWith(caches.open(CACHE_NAME).then(cache => cache.match(SHARED_RECEIPT_URL)).then(r => r || new Response("", {status:404})));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response && response.ok) { const copy = response.clone(); caches.open(CACHE_NAME).then(cache => cache.put(request, copy)); }
    return response;
  }).catch(() => caches.match("./index.html"))));
});
