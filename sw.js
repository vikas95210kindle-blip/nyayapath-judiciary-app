const CACHE_NAME = "nyayapath-v2-apple";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./data/questions.js",
  "./data/aids.js",
  "./media/visuals/visual_01_cpc_jurisdiction_res_judicata.jpg",
  "./media/visuals/visual_02_bnss_fir_remand_bail.jpg",
  "./media/visuals/visual_03_bns_homicide_exceptions.jpg",
  "./media/visuals/visual_04_bsa_confession_dying_digital.jpg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Never intercept cross-origin sync calls (GitHub Gist / Supabase) or byte-range video seeks
  if (url.origin !== self.location.origin) return;
  if (req.headers.has("range")) return;

  // Network-first for live coach-feed.js
  if (url.pathname.endsWith("coach-feed.js")) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Cache-first for offline-ready shell, visual boards & MCQ bundles
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.ok && !url.pathname.endsWith(".mp4")) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});
