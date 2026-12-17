/* SALLE DES FÊTES — Service Worker
   يخزّن هيكل التطبيق فقط ليعمل دون شبكة.
   لا يخزّن أبدًا طلبات Supabase أو أي واجهة برمجية (API):
   كل طلب إلى نطاق آخر، أو طلب غير GET، يمرّ مباشرة إلى الشبكة. */

const VERSION = "v7";
const CACHE = "salle-des-fetes-" + VERSION;

/* هيكل التطبيق المخزَّن عند التثبيت (مسارات نسبية لنطاق التطبيق) */
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./logo.png",
  "./bg-logo.png",
  "./cinematic-logo.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png",
  "./apple-touch-icon-180.png",
  "./apple-touch-icon-167.png",
  "./apple-touch-icon-152.png",
  "./apple-touch-icon-120.png",
  "./privacy.html",
  "./terms.html"
];

/* امتدادات الأصول الثابتة التي تُقدَّم من الكاش أولًا */
const STATIC_RE = /\.(?:png|jpe?g|gif|svg|webp|ico|css|js|woff2?|ttf|webmanifest)$/i;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name !== CACHE)
            .map((name) => caches.delete(name))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  /* لا نتدخل إلا في طلبات GET من نفس النطاق.
     طلبات Supabase وأي API خارجي تمرّ كما هي دون تخزين. */
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch (e) {
    return;
  }
  if (url.origin !== self.location.origin) return;

  /* حماية إضافية: أي مسار يبدو واجهة برمجية لا يُخزَّن */
  if (/\/(?:rest|auth|realtime|storage)\/v\d+\//.test(url.pathname)) return;

  /* التنقل بين الصفحات: الشبكة أولًا، وعند غيابها النسخة المخزنة */
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() =>
          caches
            .match(request, { ignoreSearch: true })
            .then((cached) => cached || caches.match("./index.html"))
        )
    );
    return;
  }

  /* الأصول الثابتة: الكاش أولًا، ثم الشبكة مع حفظ نسخة */
  if (STATIC_RE.test(url.pathname)) {
    event.respondWith(
      caches.match(request, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
    return;
  }

  /* بقية طلبات نفس النطاق: الشبكة أولًا مع رجوع للكاش عند الانقطاع */
  event.respondWith(
    fetch(request).catch(() => caches.match(request, { ignoreSearch: true }))
  );
});
