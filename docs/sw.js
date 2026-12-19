const version="a23ae6a3972fd205",files=["assets/felt-DGvoIZH5.webp","assets/index-D8mBVwu4.css","assets/index-t1ZYie3G.js","assets/paper-BpDMAxkP.webp","assets/portraits-DhtjhFNN.webp","assets/scenery-GpQROI-a.webp","fonts/font.css","fonts/noto-sans-jp-japanese-400-normal.woff2","fonts/noto-sans-jp-japanese-700-normal.woff2","icon-192.png","icon-512.png","index.html","licenses/Lucide-ISC.txt","licenses/Mei.txt","licenses/NOTICE.txt","licenses/NotoSansJP-OFL.txt","licenses/React-MIT.txt","licenses/application-MIT.txt","licenses/index.html","licenses/majiang-core-MIT.txt","licenses/tiles-CC0.txt","manifest.webmanifest","tiles/Back.svg","tiles/Blank.svg","tiles/Chun.svg","tiles/Front.svg","tiles/Haku.svg","tiles/Hatsu.svg","tiles/Man1.svg","tiles/Man2.svg","tiles/Man3.svg","tiles/Man4.svg","tiles/Man5-Dora.svg","tiles/Man5.svg","tiles/Man6.svg","tiles/Man7.svg","tiles/Man8.svg","tiles/Man9.svg","tiles/Nan.svg","tiles/Pei.svg","tiles/Pin1.svg","tiles/Pin2.svg","tiles/Pin3.svg","tiles/Pin4.svg","tiles/Pin5-Dora.svg","tiles/Pin5.svg","tiles/Pin6.svg","tiles/Pin7.svg","tiles/Pin8.svg","tiles/Pin9.svg","tiles/Shaa.svg","tiles/Sou1.svg","tiles/Sou2.svg","tiles/Sou3.svg","tiles/Sou4.svg","tiles/Sou5-Dora.svg","tiles/Sou5.svg","tiles/Sou6.svg","tiles/Sou7.svg","tiles/Sou8.svg","tiles/Sou9.svg","tiles/Ton.svg"];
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
