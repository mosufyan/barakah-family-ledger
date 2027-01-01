const CACHE = "family-ledger-v65";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./favicon.ico",
  "./favicon-16x16.png",
  "./favicon-32x32.png",
  "./favicon.svg",
  "./apple-touch-icon.png",
  "./pwa-192x192.png",
  "./pwa-512x512.png",
  "./pwa-maskable-512x512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Never intercept third-party APIs (FX, metals, Turnstile, Sentry, Grok).
  // Cache-first here previously froze "Fetch latest FX" on a stale Frankfurter day.
  if (url.origin !== self.location.origin) return;

  // Never cache same-origin API responses — they are session/cookie-specific.
  if (url.pathname.includes("/api/")) return;
  // The Barakah admin's console is never kept on a device.
  if (url.pathname.endsWith("/console.html")) return;

  const isCode =
    url.pathname.endsWith(".js") ||
    url.pathname.endsWith(".css") ||
    url.pathname.includes("/src/") ||
    url.pathname.includes("/assets/");

  // Always prefer network for app code so UI fixes are not stuck behind cache-first.
  if (isCode || req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && req.mode === "navigate") {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(
      (cached) =>
        cached ||
        fetch(req)
          .then((res) => {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
            return res;
          })
          .catch(() => cached)
    )
  );
});

/** Pages an alert may open. Anything else opens the app's first page. */
const OPEN_PAGES = ["activity", "access", "chat"];

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data.json();
  } catch {
    // Show something anyway: browsers block apps that receive alerts silently.
  }
  event.waitUntil(
    self.registration.showNotification(String(data.title || "Barakah"), {
      body: String(data.body || "Open the app to see what's new."),
      icon: "./pwa-192x192.png",
      tag: String(data.tag || "ledger"),
      data: { open: OPEN_PAGES.includes(data.open) ? data.open : "" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const open = event.notification.data?.open || "";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (pages) => {
      const page = pages.find((p) => p.url.startsWith(self.registration.scope));
      if (!page) return self.clients.openWindow(open ? `./?open=${open}` : "./");
      // The page saves pending edits before it moves.
      page.postMessage({ type: "open-alert", open });
      return page.focus();
    })
  );
});
