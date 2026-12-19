const prefix = "yukkuri-" + self.registration.scope + "-";
const name = prefix + version;
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(name)
      .then((cache) =>
        cache.addAll(
          files.map(
            (f) =>
              new Request(new URL(f, self.registration.scope), {
                cache: "reload",
              }),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith(prefix) && k !== name) await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || !req.url.startsWith(self.registration.scope))
    return;
  const path = req.url.split("?")[0].slice(self.registration.scope.length);
  event.respondWith(
    (async () => {
      const cache = await caches.open(name);
      if (!path || path === "index.html") {
        try {
          const res = await fetch(req, { cache: "no-cache" });
          if (res.ok) return res;
        } catch {}
        return cache.match("index.html");
      }
      // The install requests for these static files have no Origin header.
      // Match by that same URL even when a module request sends Origin.
      return (await cache.match(req.url)) || fetch(req);
    })(),
  );
});
